import { useRoadWorker } from './workers/useRoadWorker'
import { facadePlane } from './FacadeAtlas'
import { acquireArtTexture } from './ArtTextures'
import { useTerrainMaterial, FinishMaterial, wallFinish, roofFinish } from './SurfaceMaterials'
import { destinationColliderStatus } from './Teleport'
import { usePreparedResource } from './usePreparedResource'
import type { ResidentDem } from './DemStreaming'
import { terrainBlocks, requiredTerrainBlocks, type TerrainBlock } from './TerrainBlocks'
import { updateSpatialSnapshot, type SpatialSnapshot } from './IncrementalSpatial'
import { recordStreamingStage } from './WorldStreaming'
import { WaterMaterial } from './WaterMaterial'
import { waterKind, waterSurfaceElevation } from './Hydrography'
import { TerritorialRaster } from './TerritorialRaster'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { areaDisplayColor, buildingDisplayColor, buildingVisualIdentity, classifyBuilding, createVegetationTreePositions, mapFeatureKey, sampleTerrainElevation, JsonMapLoader, type MapArea, type MapPointOfInterest, type MapRoad, type MapSector, type MapSectorLoadMetrics, type MapTerrain } from './MapData'
import { buildRoadNeighborhoods, type RoadNeighborhood } from './RoadNeighborhood'
import { buildingCollisionLod, createRenderProfile, distanceToCell, resolveWorldLod, shouldCellCollide, WORLD_CELL_SIZE_METERS, type WorldCell, type WorldLod } from './SpatialRendering'
import { classifyCellFrustum, updateCameraFrustum, type CellFrustumRelation } from './FrustumCulling'
import type { GameRuntime } from '../input/runtime'
import type { GraphicsQuality } from '../../shared/types/game'
import type { DiagnosticLayers, DiagnosticPhysics } from './WorldDiagnostics'
import { useRigidBodyEnabled } from './useRigidBodyEnabled'
import { HlodBuildings } from './HlodBuildings'
import { emptyHlodStats } from './Hlod'

const loader = new JsonMapLoader()
const skipRaycast: THREE.Object3D['raycast'] = () => {}
export interface GeometryBuildMetrics { buildingBuildMs: number; roadBuildMs: number; buildingBuilds: number; roadBuilds: number }
const geometryBuildMetrics: GeometryBuildMetrics = { buildingBuildMs: 0, roadBuildMs: 0, buildingBuilds: 0, roadBuilds: 0 }
export function resetGeometryBuildMetrics() {
  geometryBuildMetrics.buildingBuildMs = 0; geometryBuildMetrics.roadBuildMs = 0
  geometryBuildMetrics.buildingBuilds = 0; geometryBuildMetrics.roadBuilds = 0
}
export function readGeometryBuildMetrics(): GeometryBuildMetrics { return { ...geometryBuildMetrics } }

function polygonShape(rings: [number, number][][]) {
  const shape = new THREE.Shape()
  rings[0]?.forEach(([x, north], index) => index ? shape.lineTo(x, north) : shape.moveTo(x, north))
  shape.closePath()
  for (const ring of rings.slice(1)) {
    const hole = new THREE.Path()
    ring.forEach(([x, north], index) => index ? hole.lineTo(x, north) : hole.moveTo(x, north))
    hole.closePath(); shape.holes.push(hole)
  }
  return shape
}

function GeoArea({ area, water, terrain, visible, shadowsEnabled, quality, runtime }: { runtime:GameRuntime; area: MapArea; water: boolean; terrain?: MapTerrain; visible: boolean; shadowsEnabled: boolean; quality: GraphicsQuality }) {
  const geometry = usePreparedResource(runtime, () => {
    const geometry = new THREE.ShapeGeometry(polygonShape(area.rings))
    geometry.rotateX(-Math.PI / 2)
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute
    for (let index = 0; index < positions.count; index++) {
      const east = positions.getX(index), north = -positions.getZ(index)
      const terrainHeight = sampleTerrainElevation(terrain, east, north)
      const ground = terrainHeight ?? 0
      positions.setY(index, water ? waterSurfaceElevation(area, terrain, east, north) : terrainHeight === undefined ? 0.012 : ground + 0.025)
    }
    positions.needsUpdate = true
    geometry.computeVertexNormals()
    return geometry
  },g=>g.dispose(),{geometries:1},[area, terrain, water])
  if(!geometry)return null
  return <mesh visible={visible} position={[0, 0, 0]} receiveShadow={shadowsEnabled}>
    <primitive object={geometry} attach="geometry" />
    {water ? <WaterMaterial color={areaDisplayColor(area.kind, true)} quality={quality} calm={["lake", "lagoon"].includes(waterKind(area))} /> : <meshStandardMaterial color={areaDisplayColor(area.kind)} side={THREE.DoubleSide} flatShading roughness={.95} />}
  </mesh>
}

function Roads({ cellId, roads, neighborhood, terrain, demSignature, lod = 'near', visible, shadowsEnabled, runtime, quality, options }: { cellId: string; runtime:GameRuntime; roads: MapRoad[]; neighborhood: RoadNeighborhood; terrain?: MapTerrain; demSignature: string; lod?: Exclude<WorldLod, 'culled'>; visible: boolean; shadowsEnabled: boolean; quality: GraphicsQuality; options: DiagnosticLayers }) {
  const prepared = useRoadWorker({ roads, neighborhood, terrain, lod, quality, options }, demSignature)
  if (!prepared) return null
  return <ReadyRoads cellId={cellId} prepared={prepared} visible={visible} shadowsEnabled={shadowsEnabled} runtime={runtime} />
}

function ReadyRoads({ cellId, prepared, visible, shadowsEnabled, runtime }: { cellId: string; prepared: NonNullable<ReturnType<typeof useRoadWorker>>; visible: boolean; shadowsEnabled: boolean; runtime: GameRuntime }) {
  const layers = usePreparedResource(runtime, () => {
    const started = performance.now()
    const result = prepared.map(layer => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(layer.positions, 3))
      geometry.setAttribute('normal', new THREE.BufferAttribute(layer.normals, 3))
      geometry.computeBoundingSphere()
      return { ...layer, geometry }
    })
    geometryBuildMetrics.roadBuildMs += performance.now() - started
    geometryBuildMetrics.roadBuilds++
    return result
  }, v => v.forEach(l => l.geometry.dispose()), { geometries: prepared.length }, [prepared])
  useEffect(() => { if (!layers) return; runtime.streaming.roadReady.add(cellId); return () => { runtime.streaming.roadReady.delete(cellId) } }, [layers, cellId, runtime])
  if(!layers)return null
  return <group visible={visible}>{layers.map(({ color, geometry, finish }) => <mesh key={`${color}:${finish}`} geometry={geometry} raycast={skipRaycast} receiveShadow={shadowsEnabled}>
    {finish === 'detail' ? <meshStandardMaterial color={color} roughness={.92} /> : <FinishMaterial color={color} kind={finish} />}
  </mesh>)}</group>
}

function VegetationTrees({ positions, terrain, visible, shadowsEnabled, runtime }: { runtime:GameRuntime; positions: [number, number][]; terrain?: MapTerrain; visible: boolean; shadowsEnabled: boolean }) {
  const admitted=usePreparedResource(runtime,()=>true,()=>{},{geometries:4},[positions])
  const trunks = useRef<THREE.InstancedMesh>(null)
  const cones = useRef<THREE.InstancedMesh>(null)
  const crowns = useRef<THREE.InstancedMesh>(null)
  const shrubs = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const helper = new THREE.Object3D()
    let coneIndex = 0, crownIndex = 0, shrubIndex = 0
    positions.forEach(([east, north], index) => {
      const seed = index * 17 + Math.round(east * 10) + Math.round(north * 3)
      const scale = 0.82 + (Math.abs(seed) % 6) * 0.075
      const ground = sampleTerrainElevation(terrain, east, north) ?? 0
      helper.position.set(east, ground + 0.72 * scale, -north); helper.scale.set(scale, scale, scale); helper.rotation.set(0, (seed % 360) * Math.PI / 180, 0); helper.updateMatrix()
      trunks.current?.setMatrixAt(index, helper.matrix)
      const variant = Math.abs(seed) % 3
      helper.position.set(east, ground + (variant === 2 ? 1.05 : 2.0) * scale, -north)
      helper.scale.setScalar(variant === 2 ? scale * 0.58 : scale)
      helper.updateMatrix()
      if (variant === 0) cones.current?.setMatrixAt(coneIndex++, helper.matrix)
      else if (variant === 1) crowns.current?.setMatrixAt(crownIndex++, helper.matrix)
      else shrubs.current?.setMatrixAt(shrubIndex++, helper.matrix)
      const color = new THREE.Color(['#4f8058', '#638e5d', '#789c66'][variant])
      if (variant === 0) cones.current?.setColorAt(coneIndex - 1, color)
      else if (variant === 1) crowns.current?.setColorAt(crownIndex - 1, color)
      else shrubs.current?.setColorAt(shrubIndex - 1, color)
    })
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
    if (cones.current) cones.current.count = coneIndex
    if (crowns.current) crowns.current.count = crownIndex
    if (shrubs.current) shrubs.current.count = shrubIndex
    for (const mesh of [cones.current, crowns.current, shrubs.current]) if (mesh) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }, [positions, terrain, admitted])
  if (!positions.length) return null
  if(!admitted)return null
  return <group visible={visible}>
    <instancedMesh ref={trunks} args={[undefined, undefined, positions.length]} castShadow={shadowsEnabled} receiveShadow={shadowsEnabled}><cylinderGeometry args={[0.08, 0.12, 1.45, 5]} /><meshStandardMaterial color="#806447" flatShading roughness={1} /></instancedMesh>
    <instancedMesh ref={cones} args={[undefined, undefined, positions.length]} castShadow={shadowsEnabled}><coneGeometry args={[0.82, 2.1, 5]} /><meshStandardMaterial color="#fff" flatShading roughness={1} /></instancedMesh>
    <instancedMesh ref={crowns} args={[undefined, undefined, positions.length]} castShadow={shadowsEnabled}><icosahedronGeometry args={[0.82, 0]} /><meshStandardMaterial color="#fff" flatShading roughness={1} /></instancedMesh>
    <instancedMesh ref={shrubs} args={[undefined, undefined, positions.length]}><dodecahedronGeometry args={[0.82, 0]} /><meshStandardMaterial color="#fff" flatShading roughness={1} /></instancedMesh>
  </group>
}

function gableRoof(footprint: [number, number][], height: number) {
  const xs = footprint.map(([x]) => x), ns = footprint.map(([, north]) => north)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minNorth = Math.min(...ns), maxNorth = Math.max(...ns)
  const boxArea = (maxX - minX) * (maxNorth - minNorth)
  const area = Math.abs(footprint.reduce((sum, [x, y], index) => {
    const [nx, ny] = footprint[(index + 1) % footprint.length]
    return sum + x * ny - nx * y
  }, 0)) / 2
  if (boxArea <= 1 || area / boxArea < 0.84) return null
  const width = maxX - minX, depth = maxNorth - minNorth, ridgeHeight = Math.min(1.25, Math.min(width, depth) * 0.24)
  const z0 = -maxNorth, z1 = -minNorth, xm = (minX + maxX) / 2, zm = (z0 + z1) / 2
  const vertices: number[] = []
  const tri = (...points: [number, number, number][]) => points.forEach((point) => vertices.push(...point))
  if (width >= depth) {
    const a: [number, number, number] = [minX, height, z0], b: [number, number, number] = [maxX, height, z0]
    const c: [number, number, number] = [maxX, height, z1], d: [number, number, number] = [minX, height, z1]
    const ridgeA: [number, number, number] = [minX, height + ridgeHeight, zm]
    const ridgeB: [number, number, number] = [maxX, height + ridgeHeight, zm]
    tri(a, b, ridgeB, a, ridgeB, ridgeA, d, c, ridgeB, d, ridgeB, ridgeA)
    tri(a, d, ridgeA, b, c, ridgeB, a, d, c, a, c, b)
  } else {
    const a: [number, number, number] = [minX, height, z0], b: [number, number, number] = [maxX, height, z0]
    const c: [number, number, number] = [maxX, height, z1], d: [number, number, number] = [minX, height, z1]
    const ridgeA: [number, number, number] = [xm, height + ridgeHeight, z0]
    const ridgeB: [number, number, number] = [xm, height + ridgeHeight, z1]
    tri(a, ridgeA, ridgeB, a, ridgeB, d, b, ridgeA, ridgeB, b, ridgeB, c)
    tri(a, b, c, a, c, d, a, b, ridgeA, d, c, ridgeB)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.computeVertexNormals()
  return geometry
}

export function buildingResourceCount(buildings:MapSector['buildings']) { return new Set(buildings.map(b=>buildingDisplayColor(b.buildingType,b.id))).size+3 }

export function buildingGeometryLayers(buildings: MapSector['buildings'], lod: Exclude<WorldLod, 'culled'> = 'near') {
  const walls = new Map<string, THREE.BufferGeometry[]>(), roofs = new Map<string, THREE.BufferGeometry[]>()
  for (const building of buildings) {
    const elevation = building.elevation ?? 0
    const wallColor = buildingDisplayColor(building.buildingType, building.id)
    if (lod !== 'near') {
      const xs = building.footprint.map(([x]) => x), ns = building.footprint.map(([, north]) => north)
      const minX = Math.min(...xs), maxX = Math.max(...xs), minNorth = Math.min(...ns), maxNorth = Math.max(...ns)
      const height = Math.max(2, lod === 'far' ? Math.min(12, building.height) : building.height)
      const box = new THREE.BoxGeometry(Math.max(1, maxX - minX), height, Math.max(1, maxNorth - minNorth))
      box.translate((minX + maxX) / 2, elevation + height / 2, -(minNorth + maxNorth) / 2)
      const layer = walls.get(wallColor) ?? []; layer.push(box); walls.set(wallColor, layer)
      continue
    }
    const wall = new THREE.ExtrudeGeometry(polygonShape([building.footprint, ...(building.holes ?? [])]), {
      depth: building.height, bevelEnabled: false, curveSegments: 1,
    })
    wall.rotateX(-Math.PI / 2); wall.translate(0, elevation, 0)
    const wallGroup = walls.get(wallColor) ?? []; wallGroup.push(wall); walls.set(wallColor, wallGroup)

    const category = classifyBuilding(building.buildingType)
    if (building.holes?.length || (building.roofShape && ['flat', 'skillion', 'sawtooth'].includes(building.roofShape))) continue
    const roof = building.roofShape === 'gabled' || category === 'residential'
      ? gableRoof(building.footprint, building.height) : null
    if (!roof) continue
    roof.translate(0, elevation, 0)
    const roofColor = buildingVisualIdentity(building.buildingType, building.id).roofColor
    const roofGroup = roofs.get(roofColor) ?? []; roofGroup.push(roof); roofs.set(roofColor, roofGroup)
  }
  const merge = (groups: Map<string, THREE.BufferGeometry[]>) => [...groups].map(([color, geometries]) => {
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false)
    if (!geometry) throw new Error(`Could not merge building geometry group ${color}`)
    if (geometries.length > 1) geometries.forEach((source) => source.dispose())
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return { color, geometry }
  })
  return { walls: merge(walls), roofs: merge(roofs) }
}

function CellBuildings({ cell, lod, collidable, collisionEnabled, visible, shadowsEnabled, runtime }: { runtime:GameRuntime; cell: WorldCell; lod: Exclude<WorldLod, 'culled'>; collidable: boolean; collisionEnabled: boolean; visible: boolean; shadowsEnabled: boolean }) {
  const collisionBody = useRigidBodyEnabled(collisionEnabled)
  const layers = usePreparedResource(runtime, () => {
    const started = performance.now()
    const result = buildingGeometryLayers(cell.buildings, lod)
    geometryBuildMetrics.buildingBuildMs += performance.now() - started
    geometryBuildMetrics.buildingBuilds++
    return result
  },v=>[...v.walls,...v.roofs].forEach(l=>l.geometry.dispose()),{geometries:22},[cell.buildings,lod])
  // At mid LOD the visual geometry is already the simplified collision representation.
  // Reuse it instead of extruding and merging the same cell a second time.
  const collisionLod = buildingCollisionLod(lod, collidable)
  const collisionLayers = useMemo(() => {
    if (!collisionLod || collisionLod === lod) return null
    const started = performance.now()
    const result = buildingGeometryLayers(cell.buildings, collisionLod)
    geometryBuildMetrics.buildingBuildMs += performance.now() - started
    geometryBuildMetrics.buildingBuilds++
    return result
  }, [cell, collisionLod, lod])
  useEffect(() => () => {
    if (collisionLayers) for (const layer of [...collisionLayers.walls, ...collisionLayers.roofs]) layer.geometry.dispose()
  }, [collisionLayers])
  if(!layers)return null
  const collision = collisionLod === lod ? layers : collisionLayers
  return <>
    {collidable && collision && <RigidBody ref={collisionBody} type="fixed" colliders="trimesh" includeInvisible>
      {[...collision.walls, ...collision.roofs].map(({ color, geometry }, index) => <mesh key={`collision:${index}:${color}`} geometry={geometry} visible={false} raycast={skipRaycast} />)}
    </RigidBody>}
    <group visible={visible}>
    {layers.walls.map(({ color, geometry }) => <mesh key={`wall:${color}`} geometry={geometry} userData={lod === 'near' ? { cameraOccluder: true } : undefined} raycast={lod === 'near' ? undefined : skipRaycast} castShadow={shadowsEnabled && lod === 'near'} receiveShadow={shadowsEnabled && lod === 'near'}>
      <FinishMaterial color={color} kind={wallFinish(color)} />
    </mesh>)}
    {layers.roofs.map(({ color, geometry }) => <mesh key={`roof:${color}`} geometry={geometry} raycast={skipRaycast} castShadow={shadowsEnabled && lod === 'near'} receiveShadow={shadowsEnabled && lod === 'near'}>
      <FinishMaterial color={color} kind={roofFinish(color)} />
    </mesh>)}
    {lod === 'near' && <BuildingFacadeDetails buildings={cell.buildings} />}
    </group>
  </>
}

/** Physics owns a stable detailed representation, independent of camera/visual LOD. */
function CollisionBatch({ buildings, cell, enabled, runtime, ready, index }: { buildings: MapSector['buildings']; cell: WorldCell; enabled: boolean; runtime: GameRuntime; ready: Set<number>; index: number }) {
  const body = useRigidBodyEnabled(enabled)
  const geometry = usePreparedResource(runtime, () => {
    const layers = buildingGeometryLayers(buildings, 'near')
    const parts = [...layers.walls, ...layers.roofs].map(layer => layer.geometry)
    for (const part of parts) for (const name of Object.keys(part.attributes)) if (name !== 'position') part.deleteAttribute(name)
    const result = mergeGeometries(parts, false)
    parts.forEach(part => part.dispose())
    if (!result) throw Error('Falha na geometria física')
    return result
  }, g => g.dispose(), { geometries: 1, colliders: 1 }, [buildings])
  useEffect(() => { if(!geometry)return;ready.add(index);return()=>{ready.delete(index)} }, [geometry,ready,index])
  if(!geometry)return null
  return <RigidBody ref={body} type="fixed" colliders="trimesh" includeInvisible userData={{category:'building',owner:cell.id,source:'OSM/Microsoft building footprints'}}><mesh geometry={geometry} visible={false} raycast={skipRaycast}/></RigidBody>
}
const CellCollision = memo(function CellCollision({ cell, enabled, runtime }: { cell: WorldCell; enabled: boolean; runtime: GameRuntime }) {
  useLayoutEffect(() => { if (runtime.streaming.active) recordStreamingStage(runtime.streaming, 'cellCollisionCommittedRender', 0) })
  const batches = useMemo(() => Array.from({length:Math.ceil(cell.buildings.length/24)}, (_,i)=>cell.buildings.slice(i*24,(i+1)*24)), [cell.buildings])
  const ready = useMemo(()=>new Set<number>(),[batches])
  useFrame(()=>{if(ready.size===batches.length)runtime.teleport.collisionCells.add(cell.id);else runtime.teleport.collisionCells.delete(cell.id)})
  useEffect(() => { if(runtime.streaming.active)recordStreamingStage(runtime.streaming,'cellCollisionMount',0);return()=>{if(runtime.streaming.active)recordStreamingStage(runtime.streaming,'cellCollisionUnmount',0)} }, [runtime])
  useEffect(()=>{runtime.debug.cellBounds.set(cell.id,cell);return()=>{runtime.teleport.collisionCells.delete(cell.id);runtime.debug.cellBounds.delete(cell.id)}},[cell,runtime,batches])
  return <>{batches.map((buildings,index)=><CollisionBatch key={index} buildings={buildings} index={index} ready={ready} cell={cell} runtime={runtime} enabled={enabled}/>)}</>
})

export function buildingFacadeMatrices(buildings: MapSector['buildings']) {
  const windows: THREE.Matrix4[] = [], doors: THREE.Matrix4[] = []
  const byBuilding = new Map<string, { windows: THREE.Matrix4[]; doors: THREE.Matrix4[] }>()
  const helper = new THREE.Object3D()
  for (const building of buildings) {
    const firstWindow = windows.length, firstDoor = doors.length
    if (classifyBuilding(building.buildingType) === 'industrial' || building.footprint.length < 3) continue
    const levels = Math.max(1, Math.min(8, Math.round(building.height / 3)))
    const centerX = building.footprint.reduce((sum, point) => sum + point[0], 0) / building.footprint.length
    const centerZ = -building.footprint.reduce((sum, point) => sum + point[1], 0) / building.footprint.length
    let longest: { a: [number, number]; b: [number, number]; length: number } | undefined
    for (let edge = 0; edge < building.footprint.length; edge++) {
      const a = building.footprint[edge], b = building.footprint[(edge + 1) % building.footprint.length]
      const dx = b[0] - a[0], dz = -(b[1] - a[1]), length = Math.hypot(dx, dz)
      if (!longest || length > longest.length) longest = { a, b, length }
      if (length < 2.5) continue
      const columns = Math.max(1, Math.min(16, Math.floor(length / 3.2)))
      let nx = dz / length, nz = -dx / length
      const mx = (a[0] + b[0]) / 2, mz = -(a[1] + b[1]) / 2
      if (nx * (mx - centerX) + nz * (mz - centerZ) < 0) { nx = -nx; nz = -nz }
      helper.rotation.set(0, Math.atan2(nx, nz), 0)
      helper.scale.set(Math.min(1.15, length / (columns + 1) * 0.55), 0.82, 1)
      for (let floor = 0; floor < levels; floor++) for (let column = 0; column < columns; column++) {
        const t = (column + 1) / (columns + 1)
        helper.position.set(a[0] + (b[0] - a[0]) * t + nx * 0.018,
          (building.elevation ?? 0) + Math.min(building.height - 0.65, 1.15 + floor * 2.8),
          -a[1] - (b[1] - a[1]) * t + nz * 0.018)
        helper.updateMatrix(); windows.push(helper.matrix.clone())
      }
    }
    if (longest && longest.length > 2.5) {
      const { a, b, length } = longest, dx = b[0] - a[0], dz = -(b[1] - a[1])
      let nx = dz / length, nz = -dx / length
      const mx = (a[0] + b[0]) / 2, mz = -(a[1] + b[1]) / 2
      if (nx * (mx - centerX) + nz * (mz - centerZ) < 0) { nx = -nx; nz = -nz }
      helper.position.set((a[0] + b[0]) / 2 + nx * 0.025, (building.elevation ?? 0) + Math.min(1.05, building.height / 2), -(a[1] + b[1]) / 2 + nz * 0.025)
      helper.rotation.set(0, Math.atan2(nx, nz), 0); helper.scale.set(0.72, Math.min(1.7, building.height * 0.32), 1)
      helper.updateMatrix(); doors.push(helper.matrix.clone())
    }
    byBuilding.set(building.id, { windows: windows.slice(firstWindow), doors: doors.slice(firstDoor) })
  }
  return { windows, doors, byBuilding }
}

export type BuildingFacadeMatrices = ReturnType<typeof buildingFacadeMatrices>
export function selectFacadeMatrices(all: BuildingFacadeMatrices, buildings: MapSector['buildings'], detailLevel: 0 | 1): BuildingFacadeMatrices {
  const windows: THREE.Matrix4[] = [], doors: THREE.Matrix4[] = []
  for (const building of buildings) {
    const prepared = all.byBuilding.get(building.id)
    if (!prepared) continue
    if (detailLevel === 0) windows.push(...prepared.windows)
    else for (let index = 0; index < prepared.windows.length; index += 4) windows.push(prepared.windows[index])
    doors.push(...prepared.doors)
  }
  return { windows, doors, byBuilding: new Map() }
}
export function BuildingFacadeDetails({ buildings, prepared, detailLevel = 0 }: { buildings: MapSector['buildings']; prepared?: BuildingFacadeMatrices; detailLevel?: 0 | 1 }) {
  const windows = useRef<THREE.InstancedMesh>(null), doors = useRef<THREE.InstancedMesh>(null)
  const complete = useMemo(() => prepared ?? buildingFacadeMatrices(buildings), [prepared, buildings])
  const matrices = useMemo(() => prepared || detailLevel === 0 ? complete : {
    windows: complete.windows.filter((_, index) => index % 4 === 0), doors: complete.doors,
  }, [complete, detailLevel, prepared])
  const windowGeometry = useMemo(() => facadePlane('window'), [])
  const doorGeometry = useMemo(() => facadePlane('door'), [])
  useEffect(() => () => { windowGeometry.dispose(); doorGeometry.dispose() }, [windowGeometry, doorGeometry])
  const [atlas, setAtlas] = useState<THREE.Texture>()
  useEffect(() => acquireArtTexture('facades', setAtlas), [])
  useLayoutEffect(() => {
    matrices.windows.forEach((matrix, index) => windows.current?.setMatrixAt(index, matrix))
    matrices.doors.forEach((matrix, index) => doors.current?.setMatrixAt(index, matrix))
    if (windows.current) windows.current.instanceMatrix.needsUpdate = true
    if (doors.current) doors.current.instanceMatrix.needsUpdate = true
  }, [matrices])
  return <>
    {matrices.windows.length > 0 && <instancedMesh ref={windows} args={[undefined, undefined, matrices.windows.length]}><primitive object={windowGeometry} attach="geometry" /><meshStandardMaterial map={atlas} transparent alphaTest={0.1} side={THREE.DoubleSide} roughness={0.45} /></instancedMesh>}
    {matrices.doors.length > 0 && <instancedMesh ref={doors} args={[undefined, undefined, matrices.doors.length]}><primitive object={doorGeometry} attach="geometry" /><meshStandardMaterial map={atlas} transparent alphaTest={0.1} roughness={0.9} side={THREE.DoubleSide} /></instancedMesh>}
  </>
}

function PoiMarkers({ points, terrain, visible, runtime }: { runtime:GameRuntime; points: MapPointOfInterest[]; terrain?: MapTerrain; visible: boolean }) {
  const admitted=usePreparedResource(runtime,()=>true,()=>{},{geometries:1},[points])
  const mesh = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!mesh.current) return
    const marker = new THREE.Object3D()
    points.forEach(({ position }, index) => {
      marker.position.set(position[0], (sampleTerrainElevation(terrain, ...position) ?? 0) + 0.8, -position[1]); marker.scale.setScalar(1); marker.updateMatrix()
      mesh.current!.setMatrixAt(index, marker.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  }, [points, terrain, admitted])
  if (!points.length || !admitted) return null
  return <instancedMesh visible={visible} ref={mesh} args={[undefined, undefined, points.length]}>
    <icosahedronGeometry args={[0.22, 0]} /><meshStandardMaterial color="#d7844e" flatShading />
  </instancedMesh>
}

const TERRAIN_TILE_CELLS = 32
function makeTerrainGeometry(terrain: MapTerrain, colStart: number, rowStart: number, colEnd: number, rowEnd: number, stride: number) {
  if(terrain.surfacePositions!==undefined){
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(terrain.surfacePositions,3))
    const colors:number[]=[];for(let i=0;i<terrain.surfacePositions.length;i+=3)new THREE.Color('#b5b18f').toArray(colors,colors.length)
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere()
    return geometry
  }
  const cols = Array.from({ length: Math.ceil((colEnd - colStart) / stride) + 1 }, (_, i) => Math.min(colEnd, colStart + i * stride))
  if (cols[cols.length - 1] !== colEnd) cols.push(colEnd)
  const rows = Array.from({ length: Math.ceil((rowEnd - rowStart) / stride) + 1 }, (_, i) => Math.min(rowEnd, rowStart + i * stride))
  if (rows[rows.length - 1] !== rowEnd) rows.push(rowEnd)
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const stops = [[0, '#d8c9a9'], [12, '#b5b18f'], [38, '#91a078'], [90, '#758b70'], [160, '#888b7a']] as const
  for (const row of rows) for (const col of cols) {
    const elevation = terrain.elevationMeters[row * terrain.cols + col]
    positions.push(terrain.minEast + col * terrain.spacingX, elevation, -(terrain.maxNorth - row * terrain.spacingY))
    let stop = 0
    while (stop < stops.length - 2 && elevation > stops[stop + 1][0]) stop++
    const [low, lowColor] = stops[stop], [high, highColor] = stops[stop + 1]
    new THREE.Color(lowColor).lerp(new THREE.Color(highColor), THREE.MathUtils.clamp((elevation - low) / (high - low), 0, 1)).toArray(colors, colors.length)
  }
  const rowCols = cols.length
  for (let row = 0; row < rows.length - 1; row++) for (let col = 0; col < cols.length - 1; col++) {
    const index = row * rowCols + col, nextRow = index + rowCols
    indices.push(index, nextRow, index + 1, nextRow, nextRow + 1, index + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere()
  return geometry
}

function TerrainTile({ terrain, colStart, rowStart, colEnd, rowEnd, profile, runtime, visible, shadowsEnabled, fixedGrid = false, material }: {
  material?: THREE.Material;
  terrain: MapTerrain; colStart: number; rowStart: number; colEnd: number; rowEnd: number
  fixedGrid?: boolean; profile: ReturnType<typeof createRenderProfile>; runtime: GameRuntime; visible: boolean; shadowsEnabled: boolean
}) {
  const [stride, setStride] = useState<1 | 2 | 4>(1)
  const geometry = usePreparedResource(runtime, () => makeTerrainGeometry(terrain, colStart, rowStart, colEnd, rowEnd, stride),g=>g.dispose(),{geometries:1},[terrain, colStart, rowStart, colEnd, rowEnd, stride])
  const elapsed = useRef(0)
  const centerX = terrain.minEast + (colStart + colEnd) * 0.5 * terrain.spacingX
  const centerZ = -(terrain.maxNorth - (rowStart + rowEnd) * 0.5 * terrain.spacingY)
  useFrame((_, delta) => {
    elapsed.current += delta
    if (elapsed.current < 0.35) return
    elapsed.current = 0
    const d = Math.hypot(runtime.player.position.x - centerX, runtime.player.position.z - centerZ)
    const desired = fixedGrid || d <= profile.terrainNearDistance ? 1 : d <= profile.terrainMidDistance ? 2 : 4
    if (desired !== stride) setStride(desired)
  })
  if(!geometry)return null
  return <mesh visible={visible} geometry={geometry} raycast={skipRaycast} receiveShadow={shadowsEnabled}>{material ? <primitive object={material} attach="material" dispose={null} /> : <meshStandardMaterial vertexColors flatShading roughness={1} />}</mesh>
}

function TerrainVisual({ sectorId, terrain, runtime, quality, visibilityDistance, visible, shadowsEnabled, streamedTiles }: { sectorId:string; streamedTiles?: ResidentDem[]; terrain: MapTerrain; runtime: GameRuntime; quality: GraphicsQuality; visibilityDistance: number; visible: boolean; shadowsEnabled: boolean }) {
  const material = useTerrainMaterial(sectorId, quality, runtime)
  const profile = useMemo(() => createRenderProfile(quality, visibilityDistance), [quality, visibilityDistance])
  const tiles = useMemo(() => {
    const result: Array<{ key: string; colStart: number; rowStart: number; colEnd: number; rowEnd: number }> = []
    for (let row = 0; row < terrain.rows - 1; row += TERRAIN_TILE_CELLS) for (let col = 0; col < terrain.cols - 1; col += TERRAIN_TILE_CELLS) {
      const rowEnd = Math.min(terrain.rows - 1, row + TERRAIN_TILE_CELLS), colEnd = Math.min(terrain.cols - 1, col + TERRAIN_TILE_CELLS)
      result.push({ key: `${row}:${col}`, colStart: col, rowStart: row, colEnd, rowEnd })
    }
    return result
  }, [terrain])
  if(streamedTiles)return <>{streamedTiles.map(({page,terrain:t})=><TerrainTile material={material} key={page.id} terrain={t} colStart={0} rowStart={0} colEnd={32} rowEnd={32} profile={profile} runtime={runtime} visible={visible} shadowsEnabled={shadowsEnabled} fixedGrid />)}</>
  return <>{tiles.map(({ key, ...tile }) => <TerrainTile material={material} key={key} terrain={terrain} {...tile} profile={profile} runtime={runtime} visible={visible} shadowsEnabled={shadowsEnabled} />)}</>
}

function TerrainCollider({ terrain, enabled, block, runtime }: { terrain: MapTerrain; enabled: boolean; block: TerrainBlock; runtime: GameRuntime }) {
  const body = useRigidBodyEnabled(enabled)
  const empty=terrain.surfacePositions?.length===0
  const geometry = usePreparedResource(runtime,()=>makeTerrainGeometry(terrain,block.colStart,block.rowStart,block.colEnd,block.rowEnd,1),g=>g.dispose(),{geometries:1,colliders:empty?0:1},[terrain,block],runtime.teleport.destination!==undefined&&['preparing','ready'].includes(runtime.teleport.status)&&requiredTerrainBlocks([block],runtime.teleport.destination,180).length>0)
  useEffect(() => { if(!geometry)return;runtime.terrainReady.add(block.id);runtime.debug.blockBounds.set(block.id,block);return()=>{runtime.terrainReady.delete(block.id);runtime.debug.blockBounds.delete(block.id)} }, [runtime,block,geometry])
  if(!geometry||empty)return null
  return <RigidBody ref={body} type="fixed" colliders="trimesh" includeInvisible userData={{category:"terrain",owner:block.id,source:terrain.source}}><mesh geometry={geometry} visible={false} raycast={skipRaycast} /></RigidBody>
}
const residentBlocks=new WeakMap<MapTerrain,TerrainBlock>()
function residentBlock(tile:ResidentDem){
 let b=residentBlocks.get(tile.terrain)
 if(!b){b={...terrainBlocks(tile.terrain)[0],id:tile.page.id};residentBlocks.set(tile.terrain,b)}
 return b
}

function TerrainPhysics({terrain,runtime,enabled,streamedTiles}:{terrain:MapTerrain;runtime:GameRuntime;enabled:boolean;streamedTiles?:ResidentDem[]}) {
  const blocks=useMemo(()=>streamedTiles?streamedTiles.map(residentBlock):terrainBlocks(terrain),[terrain,streamedTiles])
  const [active,setActive]=useState<TerrainBlock[]>([])
  useEffect(()=>{
    runtime.terrainAvailable=p=>{const required=requiredTerrainBlocks(blocks,p);return required.length>0 && required.every(b=>runtime.terrainReady.has(b.id))}
    return()=>{runtime.terrainAvailable=undefined}
  },[blocks,runtime])
  useFrame(()=>{
    const points=[runtime.player.position]
    if(runtime.vehicle.ahead)points.push(runtime.vehicle.ahead)
    if(['preparing','ready'].includes(runtime.teleport.status)&&runtime.teleport.destination)points.push(runtime.teleport.destination)
    const wanted=[...new Map(points.flatMap(p=>requiredTerrainBlocks(blocks,p,180)).map(b=>[b.id,b])).values()].slice(0,16)
    const next=wanted.filter(b=>active.some(previous=>previous.id===b.id))
    const addition=wanted.find(b=>!next.includes(b))
    if(addition)next.push(addition)
    if(next.length!==active.length||next.some((b,i)=>b!==active[i]))setActive(next)
  })
  return <>{active.filter(b=>!streamedTiles||streamedTiles.some(t=>t.page.id===b.id)).map(block=><TerrainCollider key={block.id} block={block} terrain={streamedTiles?.find(t=>t.page.id===block.id)?.terrain??terrain} runtime={runtime} enabled={enabled}/>)}</>
}

const SpatialCell = memo(function SpatialCell({ cell, neighborhood, demSignature, lod, visible, terrain, layers, physics, quality, runtime }: { runtime:GameRuntime; quality: GraphicsQuality; cell: WorldCell; neighborhood: RoadNeighborhood; demSignature: string; lod: WorldLod; collidable: boolean; visible: boolean; terrain?: MapTerrain; layers: DiagnosticLayers; physics: DiagnosticPhysics }) {
  useLayoutEffect(() => { if (runtime.streaming.active) recordStreamingStage(runtime.streaming, 'spatialCellCommittedRender', 0) })
  useEffect(() => { if(runtime.streaming.active)recordStreamingStage(runtime.streaming,'spatialCellMount',0);return()=>{if(runtime.streaming.active)recordStreamingStage(runtime.streaming,'spatialCellUnmount',0)} }, [runtime])
  const treePositions = useMemo(() => lod === 'near' ? cell.trees : lod === 'mid' ? cell.trees.filter((_, i) => i % 3 === 0) : [], [cell, lod])
  if (lod === 'culled') return null
  return <group visible={visible}>
    {cell.roads.length > 0 && <Roads cellId={cell.id} runtime={runtime} roads={cell.roads} neighborhood={neighborhood} terrain={terrain} demSignature={demSignature} lod={lod} visible={layers.roads} shadowsEnabled={layers.shadows} quality={quality} options={layers} />}
    {cell.buildings.length > 0 && layers.buildings && <CellBuildings runtime={runtime} cell={cell} lod={lod} collidable={false} collisionEnabled={physics.buildingColliders} visible={layers.buildings} shadowsEnabled={layers.shadows} />}
    {/* Land cover is sampled on the rendered DEM, never a second floating polygon. */}
    {cell.water.map((area) => <GeoArea runtime={runtime} quality={quality} key={mapFeatureKey('water', area.id)} area={area} water terrain={terrain} visible={layers.water} shadowsEnabled={layers.shadows} />)}
    {cell.trees.length > 0 && <VegetationTrees runtime={runtime} positions={treePositions} terrain={terrain} visible={layers.vegetation} shadowsEnabled={layers.shadows} />}
    {cell.pois.length > 0 && <PoiMarkers runtime={runtime} points={cell.pois} terrain={terrain} visible={layers.pois} />}
  </group>
})

type CellViewState = { lod: WorldLod; collidable: boolean; visible: boolean }
const SpatialCellEntry = memo(function SpatialCellEntry({ cell, state, neighborhood, demSignature, terrain, layers, physics, quality, runtime }: {
  cell: WorldCell; state: CellViewState; neighborhood: RoadNeighborhood; demSignature: string; terrain?: MapTerrain;
  layers: DiagnosticLayers; physics: DiagnosticPhysics; quality: GraphicsQuality; runtime: GameRuntime
}) {
  useLayoutEffect(() => { if (runtime.streaming.active) recordStreamingStage(runtime.streaming, 'cellEntryCommittedRender', 0) })
  return <group>
    {state.collidable && cell.buildings.length > 0 && <CellCollision runtime={runtime} cell={cell} enabled={physics.buildingColliders} />}
    <SpatialCell runtime={runtime} quality={quality} cell={cell} neighborhood={neighborhood} demSignature={demSignature} lod={state.lod} collidable={false} visible={state.visible} terrain={terrain} layers={layers} physics={physics} />
  </group>
})

export interface SpatialVisibilityStats {
  cellsNear: number; cellsMid: number; cellsFar: number; cellsCulled: number
  totalCells: number; cellsInsideFrustum: number; cellsPartialFrustum: number; cellsOutsideFrustum: number
  cellsCulledByFrustum: number; cellsDistanceCulled: number
  buildingsVisible: number; buildingsCulled: number; buildingsFrustumCulled: number; buildingsDistanceCulled: number
  collisionCells: number; cellSizeMeters: number; vegetationGenerationMs: number; partitionMs: number; visibilityUpdateMs: number; lodUpdateMs: number; frustumCullingEnabled: boolean; reactVisibilityUpdates: number
}

export function SpatialBuildings({ sector, runtime, quality, visibilityDistance, frustumCullingEnabled, onStats, layers, physics }: {
  sector: MapSector; runtime: GameRuntime; quality: GraphicsQuality; visibilityDistance: number; frustumCullingEnabled: boolean; onStats?: (stats: SpatialVisibilityStats) => void; layers: DiagnosticLayers; physics: DiagnosticPhysics
}) {
  const { camera } = useThree()
  const visualLayers = useMemo(() => ({ ...layers, buildings: layers.buildings && runtime.hlod.options.legacy }), [layers, runtime.hlod.options.legacy])
  const committedPartition = useRef<SpatialSnapshot | undefined>(undefined)
  const trees = useMemo(() => {
    if (sector.preparedTrees) return { positions: sector.preparedTrees, ms: 0 }
    const started = performance.now()
    return { positions: createVegetationTreePositions(sector), ms: performance.now() - started }
  }, [sector.preparedTrees, sector.buildings, sector.roads, sector.vegetation, sector.water])
  const partition = useMemo(() => {
    const partitionStarted = performance.now()
    const snapshot = updateSpatialSnapshot(committedPartition.current, sector, trees.positions)
    const partitionMs = performance.now() - partitionStarted
    if (runtime.streaming.active) recordStreamingStage(runtime.streaming, 'spatialPartitionRender', partitionMs)
    return { ...snapshot, vegetationGenerationMs: trees.ms, partitionMs }
  }, [sector.buildings, sector.roads, sector.vegetation, sector.water, sector.pointsOfInterest, trees])
  useLayoutEffect(() => { committedPartition.current = partition }, [partition])
  const cells = partition.cells
  const committedRoadNeighborhoods = useRef<Map<string, RoadNeighborhood> | undefined>(undefined)
  const roadNeighborhoods = useMemo(() => {
    const started = performance.now()
    const result = buildRoadNeighborhoods(cells, committedRoadNeighborhoods.current)
    if (runtime.streaming.active) recordStreamingStage(runtime.streaming, 'roadNeighborhoodRender', performance.now() - started)
    return result
  }, [cells])
  useLayoutEffect(() => { committedRoadNeighborhoods.current = roadNeighborhoods }, [roadNeighborhoods])
  const profile = useMemo(() => createRenderProfile(quality, visibilityDistance), [quality, visibilityDistance])
  const [active, setActive] = useState<Record<string, { lod: WorldLod; collidable: boolean; visible: boolean }>>({})
  const legacyMode = useRef(runtime.hlod.options.legacy)
  const reactVisibilityUpdates = useRef(0)
  const elapsed = useRef(0)
  const frustum = useRef(new THREE.Frustum())
  const projectionView = useRef(new THREE.Matrix4())
  const lastPosition = useRef(new THREE.Vector3(Number.POSITIVE_INFINITY, 0, 0))
  const lastDirection = useRef(new THREE.Vector3(0, 0, -1))
  const direction = useRef(new THREE.Vector3())
  useFrame((_, delta) => {
    elapsed.current += delta
    camera.getWorldDirection(direction.current)
    const positionChanged = camera.position.distanceToSquared(lastPosition.current) > 0.04
    const directionChanged = direction.current.dot(lastDirection.current) < 0.99999
    if (elapsed.current < 0.1 && !positionChanged && !directionChanged) return
    elapsed.current = 0
    lastPosition.current.copy(camera.position)
    lastDirection.current.copy(direction.current)

    const visibilityStarted = performance.now()
    updateCameraFrustum(camera, frustum.current, projectionView.current)
    const relations: CellFrustumRelation[] = cells.map((cell) => classifyCellFrustum(cell, frustum.current, 48,
      Math.min(-10, (sector.terrain?.minElevation ?? 0) - 5), Math.max(120, (sector.terrain?.maxElevation ?? 0) + 60)))
    const visibilityUpdateMs = performance.now() - visibilityStarted

    const lodStarted = performance.now()
    const teleporting=(runtime.teleport.status==='preparing'||runtime.teleport.status==='ready')&&Boolean(runtime.teleport.destination)
    runtime.vehicleCollidersReady=(p)=>{
      const status=destinationColliderStatus(cells,p,runtime.teleport.collisionCells)
      return physics.buildingColliders && physics.terrainCollider && status.needed===status.ready
    }
    const player=runtime.player.position
    const target=teleporting?runtime.teleport.destination:runtime.vehicle.ahead
    const next: Record<string, { lod: WorldLod; collidable: boolean; visible: boolean }> = {}
    const counts = {
      cellsNear: 0, cellsMid: 0, cellsFar: 0, cellsCulled: 0, totalCells: cells.length,
      cellsInsideFrustum: 0, cellsPartialFrustum: 0, cellsOutsideFrustum: 0, cellsCulledByFrustum: 0, cellsDistanceCulled: 0,
      buildingsVisible: 0, buildingsCulled: 0, buildingsFrustumCulled: 0, buildingsDistanceCulled: 0,
      collisionCells: 0, cellSizeMeters: WORLD_CELL_SIZE_METERS, vegetationGenerationMs: partition.vegetationGenerationMs, partitionMs: partition.partitionMs, visibilityUpdateMs,
      lodUpdateMs: 0, frustumCullingEnabled, reactVisibilityUpdates: reactVisibilityUpdates.current,
    }
    // A cruising helicopter needs building physics along its immediate path,
    // not throughout the full visual horizon. Restore the ground radius before
    // descending so landing and low flight retain collision coverage.
    const cruising = runtime.vehicle.driving && runtime.vehicle.modelId === 'fire-helicopter'
      && runtime.vehicle.agl > 35 && runtime.vehicle.verticalSpeed >= -1
    const collisionRadius = cruising ? 450 : 950
    for (let index = 0; index < cells.length; index++) {
      const cell = cells[index]
      const relation = relations[index]
      const previous = active[cell.id]
      const collidable = shouldCellCollide(player,cell,previous?.collidable,collisionRadius) || Boolean(target && distanceToCell(target.x,target.z,cell)<240)
      if (relation === 'inside') counts.cellsInsideFrustum++
      else if (relation === 'partial') counts.cellsPartialFrustum++
      else counts.cellsOutsideFrustum++
      let lod: WorldLod
      let visible = false
      const cellFrustumCulled = frustumCullingEnabled && relation === 'outside'
      if (cellFrustumCulled) {
        counts.cellsCulledByFrustum++
        lod = previous && previous.lod !== 'culled' ? previous.lod : 'culled'
      } else {
        const cameraDistance = distanceToCell(camera.position.x, camera.position.z, cell)
        lod = resolveWorldLod(cameraDistance, previous?.lod, profile)
        visible = lod !== 'culled'
        if (lod === 'culled') counts.cellsDistanceCulled++
      }
      next[cell.id] = previous && previous.lod === lod && previous.collidable === collidable && previous.visible === visible
        ? previous : { lod, collidable, visible }
      if (!cellFrustumCulled) {
        if (lod === 'near') counts.cellsNear++
        else if (lod === 'mid') counts.cellsMid++
        else if (lod === 'far') counts.cellsFar++
      }
      if (cellFrustumCulled) counts.buildingsFrustumCulled += cell.buildings.length
      else if (!visible) counts.buildingsDistanceCulled += cell.buildings.length
      else counts.buildingsVisible += cell.buildings.length
      counts.buildingsCulled = counts.buildingsFrustumCulled + counts.buildingsDistanceCulled
      if (collidable && cell.buildings.length) counts.collisionCells++
    }
    if(teleporting&&target){const essential=destinationColliderStatus(cells,target,runtime.teleport.collisionCells,80)
      runtime.teleport.collidersNeeded=essential.needed;runtime.teleport.collidersReady=essential.ready
      if(runtime.teleport.status==='preparing' && runtime.teleport.validated
        && runtime.teleport.pagesReady===runtime.teleport.pagesNeeded && runtime.teleport.demReady===runtime.teleport.demNeeded
        && (!runtime.streaming.active||runtime.streaming.canEnter?.(target,runtime.teleport.destination?.fly??false))
        && essential.ready===essential.needed){runtime.teleport.status='ready';runtime.teleport.stage='Prontidão física confirmada';runtime.teleport.lastProgress=performance.now()}
    }
    counts.cellsCulled = counts.cellsCulledByFrustum + counts.cellsDistanceCulled
    counts.lodUpdateMs = performance.now() - lodStarted
    const changed = legacyMode.current !== runtime.hlod.options.legacy || Object.keys(next).length !== Object.keys(active).length || Object.keys(next).some((key) => next[key].lod !== active[key]?.lod || next[key].collidable !== active[key]?.collidable || next[key].visible !== active[key]?.visible)
    legacyMode.current = runtime.hlod.options.legacy
    if (legacyMode.current) {
      const hlod = emptyHlodStats(sector.buildings.length)
      hlod.distance = counts.buildingsDistanceCulled; hlod.frustum = counts.buildingsFrustumCulled
      hlod.candidates = counts.buildingsVisible
      for (const cell of cells) { const state = next[cell.id]; if (state.visible) hlod.lods[state.lod === 'near' ? 0 : state.lod === 'mid' ? 1 : 2] += cell.buildings.length }
      hlod.updateMs = counts.lodUpdateMs
      runtime.hlod.stats = hlod
    }
    if (changed) { reactVisibilityUpdates.current++; setActive(next) }
    counts.reactVisibilityUpdates = reactVisibilityUpdates.current
    onStats?.(counts)
  })
  return <><HlodBuildings sector={sector} runtime={runtime} quality={quality} visibilityDistance={visibilityDistance} frustumCullingEnabled={frustumCullingEnabled} visible={layers.buildings} shadows={layers.shadows} />{cells.map((cell) => {
    const state = active[cell.id]
    if (!state) return null
    return <SpatialCellEntry key={cell.id} runtime={runtime} quality={quality} cell={cell} state={state} neighborhood={roadNeighborhoods.get(cell.id)!} demSignature={(sector.terrainTiles ?? []).filter(({page}) => page.bounds[0] <= cell.maxX + 20 && page.bounds[2] >= cell.minX - 20 && page.bounds[1] <= -cell.minZ + 20 && page.bounds[3] >= -cell.maxZ - 20).map(({page}) => page.id).join('|')} terrain={sector.terrain} layers={visualLayers} physics={physics} />
  })}</>
}

export function LoadedMap({ sector, runtime, quality, visibilityDistance, frustumCullingEnabled = true, onSpatialStats, layers, physics }: { sector: MapSector; runtime: GameRuntime; quality: GraphicsQuality; visibilityDistance: number; frustumCullingEnabled?: boolean; onSpatialStats?: (stats: SpatialVisibilityStats) => void; layers: DiagnosticLayers; physics: DiagnosticPhysics }) {
  const width = sector.bounds?.width ?? 1000, height = sector.bounds?.height ?? 1000
  const minEast = sector.bounds?.minEast ?? 0, maxEast = sector.bounds?.maxEast ?? minEast + width
  const minNorth = sector.bounds?.minNorth ?? 0, maxNorth = sector.bounds?.maxNorth ?? minNorth + height
  const centerEast = (minEast + maxEast) / 2, centerNorth = (minNorth + maxNorth) / 2
  const terrain = sector.terrain
  useEffect(()=>{runtime.surfaces.coverage=layers.greenAreas},[runtime,layers.greenAreas])
  return <>
    {terrain ? <><TerrainPhysics streamedTiles={sector.terrainTiles} terrain={terrain} runtime={runtime} enabled={physics.terrainCollider} /><TerrainVisual sectorId={sector.id} streamedTiles={sector.terrainTiles} terrain={terrain} runtime={runtime} quality={quality} visibilityDistance={visibilityDistance} visible={layers.terrain} shadowsEnabled={layers.shadows} /></> : <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[width / 2, 0.1, height / 2]} position={[centerEast, -0.1, -centerNorth]} />
      <mesh visible={layers.terrain} receiveShadow={layers.shadows} rotation={[-Math.PI / 2, 0, 0]} position={[centerEast, 0, -centerNorth]}><planeGeometry args={[width, height]} /><meshStandardMaterial color="#d8c9a9" roughness={1} /></mesh>
    </RigidBody>}
    <TerritorialRaster sector={sector} runtime={runtime} />
    <SpatialBuildings sector={sector} runtime={runtime} quality={quality} visibilityDistance={visibilityDistance} frustumCullingEnabled={frustumCullingEnabled} onStats={onSpatialStats} layers={layers} physics={physics} />
  </>
}

export function GeoWorld({ sectorId, onLoaded, onLoadMetrics }: { sectorId: string; onLoaded: (sector: MapSector | null) => void; onLoadMetrics?: (metrics: MapSectorLoadMetrics) => void }) {
  const [state, setState] = useState<{ sector?: MapSector; error?: string }>({})
  useEffect(() => {
    const controller = new AbortController()
    loader.loadSectorWithMetrics(sectorId, controller.signal)
      .then(({ sector, metrics }) => { if (!controller.signal.aborted) { onLoadMetrics?.(metrics); setState({ sector }); onLoaded(sector) } })
      .catch((error: unknown) => { if (!controller.signal.aborted) { setState({ error: error instanceof Error ? error.message : String(error) }); onLoaded(null) } })
    return () => controller.abort()
  }, [sectorId, onLoaded, onLoadMetrics])
  if (state.error) throw new Error(`Mapa geográfico indisponível: ${state.error}`)
  return null
}
