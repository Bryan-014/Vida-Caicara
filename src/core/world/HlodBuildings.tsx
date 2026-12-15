import { FinishMaterial, wallFinish, roofFinish } from './SurfaceMaterials'
import { updateUrbanSnapshot, type UrbanSnapshot } from './IncrementalHlod'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import type { GraphicsQuality } from '../../shared/types/game'
import type { MapBuilding, MapSector } from './MapData'
import { sampleTerrainElevation } from './MapData'
import { buildingGeometryLayers, BuildingFacadeDetails } from './GeoWorld'
import { WORLD_OVERRIDES } from '../../world/overrides'
import { HlodResourceCache } from './HlodResources'
import { emptyHlodStats, hlodProfile, HLOD_RULES, selectBuilding, type BuildingLod, type PreparedBuilding, type UrbanGroup } from './Hlod'

type BuildingLayers = ReturnType<typeof buildingGeometryLayers>
const NearBuildings = memo(function NearBuildings({ buildings, layers, shadows, tint }: { buildings: MapBuilding[]; layers: BuildingLayers; shadows: boolean; tint: boolean }) {
  return <group>
    {[...layers.walls, ...layers.roofs].map((l, i) => <mesh key={i} castShadow={shadows} receiveShadow={shadows} userData={{ cameraOccluder: true }}>
      <primitive object={l.geometry} attach="geometry" />
      <FinishMaterial color={tint ? '#63cb85' : l.color} kind={i < layers.walls.length ? wallFinish(l.color) : roofFinish(l.color)} />
    </mesh>)}
    <BuildingFacadeDetails buildings={buildings} />
  </group>
})
interface Instance { x: number; y: number; z: number; width: number; height: number; depth: number; color: string }
/** One shared unit box per batch; selection changes update matrices, never rebuild thousands of geometries. */
function Volumes({ items }: { items: Instance[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const capacity = Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(1, items.length))))
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const helper = new THREE.Object3D(), color = new THREE.Color()
    items.forEach((p, i) => {
      helper.position.set(p.x, p.y, p.z); helper.scale.set(p.width, p.height, p.depth); helper.updateMatrix()
      mesh.setMatrixAt(i, helper.matrix); mesh.setColorAt(i, color.set(p.color))
    })
    mesh.count = items.length; mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingBox(); mesh.computeBoundingSphere()
  }, [items, capacity])
  return <instancedMesh key={capacity} ref={ref} args={[undefined, undefined, capacity]}>
    <boxGeometry /><meshStandardMaterial roughness={1} flatShading />
  </instancedMesh>
}
interface Selection { near: Array<{ key: string; buildings: MapBuilding[]; layers: BuildingLayers }>; boxes: Instance[]; proxies: Instance[]; signature: string }
const EMPTY: Selection = { near: [], boxes: [], proxies: [], signature: '' }
const COLORS = ['#63cb85', '#dfca72', '#d88b59', '#a273cf']
export function HlodBuildings({ sector, runtime, quality, visibilityDistance, frustumCullingEnabled, visible, shadows }: {
  sector: MapSector; runtime: GameRuntime; quality: GraphicsQuality; visibilityDistance: number; frustumCullingEnabled: boolean; visible: boolean; shadows: boolean
}) {
  const { camera, gl, size } = useThree()
  const committed = useRef<UrbanSnapshot | undefined>(undefined)
  const snapshot = useMemo(() => updateUrbanSnapshot(committed.current, sector.buildings, WORLD_OVERRIDES[sector.id]), [sector.buildings, sector.id])
  useLayoutEffect(() => { committed.current = snapshot }, [snapshot])
  const parentBounds = useMemo(() => new WeakMap<UrbanGroup[], THREE.Box3>(), [])
  const hierarchy = useMemo(() => [...snapshot.parents.values()].map(({ groups }) => {
    let bounds = parentBounds.get(groups)
    if (!bounds) {
      bounds = new THREE.Box3()
      for (const g of groups) { bounds.expandByPoint(new THREE.Vector3(g.minX, g.minY, g.minZ)); bounds.expandByPoint(new THREE.Vector3(g.maxX, g.maxY, g.maxZ)) }
      parentBounds.set(groups, bounds)
    }
    return { groups, bounds }
  }), [snapshot, parentBounds])
  const leases=useMemo(()=>new WeakMap<BuildingLayers,()=>void>(),[sector.id])
  const resourceCache = useMemo(() => new HlodResourceCache<BuildingLayers>(16, layers => { [...layers.walls, ...layers.roofs].forEach(l => l.geometry.dispose());leases.get(layers)?.() }), [sector.id,leases])
  useEffect(() => () => resourceCache.clear(), [resourceCache])
  const versions = useRef(new WeakMap<MapBuilding, number>())
  const nextVersion = useRef(0)
  const versionOf = (building: MapBuilding) => {
    let version = versions.current.get(building)
    if (version === undefined) { version = ++nextVersion.current; versions.current.set(building, version) }
    return version
  }
  const profile = useMemo(() => hlodProfile(quality, visibilityDistance, runtime.settings.distantBuildingDensity ?? 1), [quality, visibilityDistance, runtime.settings.distantBuildingDensity])
  const previous = useRef(new Map<string, { lod: BuildingLod; visible: boolean }>())
  useLayoutEffect(() => {
    const ids = new Set(sector.buildings.map(b => b.id))
    for (const id of previous.current.keys()) if (!ids.has(id)) previous.current.delete(id)
  }, [sector.buildings])
  const [selection, setSelection] = useState<Selection>(EMPTY)
  const elapsed = useRef(1), transitions = useRef(0)
  const frustum = useMemo(() => new THREE.Frustum(), []), matrix = useMemo(() => new THREE.Matrix4(), []), bounds = useMemo(() => new THREE.Box3(), [])
  useFrame(({clock}, delta) => {
    resourceCache.process(2,4,create=>{
      const release=runtime.resources.reserve({geometries:22});if(!release)return
      try{const result=runtime.resources.run(clock.elapsedTime,create);if(!result){release();return}release();const actual=runtime.resources.reserve({geometries:result.value.walls.length+result.value.roofs.length+2})!;leases.set(result.value,actual);return result.value}catch(e){release();throw e}
    })
    elapsed.current += delta
    if (elapsed.current < HLOD_RULES.updateSeconds) return
    elapsed.current = 0
    const start = performance.now(), options = runtime.hlod.options
    if (options.legacy) { resourceCache.request(new Map()); if (selection.signature) setSelection(EMPTY); return }
    const requests = new Map<string, () => BuildingLayers>()
    const stats = emptyHlodStats(sector.buildings.length)
    const next: Selection = { near: [], boxes: [], proxies: [], signature: '' }
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(matrix)
    const fov = (camera as THREE.PerspectiveCamera).fov || 58
    for (const parent of hierarchy) {
      const { groups } = parent
      bounds.copy(parent.bounds)
      const parentDistance = bounds.distanceToPoint(camera.position)
      const parentHidden = frustumCullingEnabled && !frustum.intersectsBox(bounds)
      if (parentDistance > visibilityDistance || parentHidden) {
        for (const g of groups) { stats[parentDistance > visibilityDistance ? 'distance' : 'frustum'] += g.buildings.length }
        continue
      }
      for (const g of groups) {
        bounds.min.set(g.minX, g.minY, g.minZ); bounds.max.set(g.maxX, g.maxY, g.maxZ)
        if (bounds.distanceToPoint(camera.position) > visibilityDistance) { stats.distance += g.buildings.length; continue }
        if (frustumCullingEnabled && !frustum.intersectsBox(bounds)) { stats.frustum += g.buildings.length; continue }
        stats.groups++
        const discarded: PreparedBuilding[] = []
        const detailed: PreparedBuilding[] = []
        for (const p of g.buildings) {
          const old = previous.current.get(p.building.id)
          const result = selectBuilding(p, camera.position, fov, size.height * gl.getPixelRatio(), profile, options, old?.lod, old?.visible)
          stats.candidates++
          if (old && (old.lod !== result.lod || old.visible !== !result.reason)) transitions.current++
          previous.current.set(p.building.id, { lod: result.lod, visible: !result.reason })
          next.signature += `version:${versionOf(p.building)};`
          if (result.reason) { stats[result.reason]++; if (result.reason !== 'distance') discarded.push(p); continue }
          stats.lods[result.lod]++
          if (p.relevance === 3) stats.landmarks++
          next.signature += `${p.building.id}@${versionOf(p.building)}:${result.lod};`
          if (result.lod === 0) detailed.push(p)
          else next.boxes.push({ x: p.x, y: p.y, z: p.z, width: p.width, depth: p.depth, height: p.building.height,
            color: options.landmarks && p.relevance === 3 ? '#ff39d0' : options.regions ? COLORS[result.lod] : '#c9b89d' })
        }
        if (detailed.length) {
          const buildings = detailed.map(p => p.building)
          const key = buildings.map(b => `${b.id}@${versionOf(b)}`).join('|')
          requests.set(key, () => buildingGeometryLayers(buildings, 'near'))
          const layers = resourceCache.get(key)
          if (layers) { next.near.push({ key, buildings, layers }); next.signature += `ready:${key};` }
          else {
            // A single simplified fallback while the detail queue is pending; no duplicate representations.
            stats.lods[0] -= detailed.length; stats.lods[1] += detailed.length
            detailed.forEach(p => next.boxes.push({ x: p.x, y: p.y, z: p.z, width: p.width, depth: p.depth, height: p.building.height, color: '#c9b89d' }))
          }
        }
        const covered = discarded.every(p=>p.building.footprint.every(([x,n])=>runtime.raster.ready.has(`${Math.floor(x/800)}_${Math.floor(n/800)}`)))
        if (discarded.length && !(runtime.raster.enabled && covered)) {
          next.proxies.push(occupationProxy(g, discarded, sector)); stats.proxies++
          next.signature += `proxy:${g.id}:${discarded.length};`
        }
      }
    }
    next.signature += `${options.regions}:${options.landmarks}`
    resourceCache.request(requests)
    stats.buildMs = resourceCache.buildMs
    stats.transitions = transitions.current; stats.updateMs = performance.now() - start
    runtime.hlod.stats = stats
    if (next.signature !== selection.signature) {
      // Preserve detailed geometry while only distant matrices change.
      next.near = next.near.map(n => selection.near.find(old => old.key === n.key && old.layers === n.layers) ?? n)
      setSelection(next)
    }
  })
  return <group visible={visible && !runtime.hlod.options.legacy}>
    {selection.near.map(n => <NearBuildings key={n.key} buildings={n.buildings} layers={n.layers} shadows={shadows} tint={runtime.hlod.options.regions} />)}
    <Volumes items={selection.boxes} /><Volumes items={selection.proxies} />
  </group>
}
/** Temporary occupation contract: one low volume per leaf, replaced by geographic tiles in 03.6. */
function occupationProxy(group: UrbanGroup, discarded: PreparedBuilding[], sector: MapSector): Instance {
  const x = discarded.reduce((s, p) => s + p.x, 0) / discarded.length, z = discarded.reduce((s, p) => s + p.z, 0) / discarded.length
  const area = discarded.reduce((s, p) => s + p.area, 0), side = Math.sqrt(area)
  return { x, z, y: (sampleTerrainElevation(sector.terrain, x, -z) ?? group.minY) + 0.25,
    width: Math.min(group.maxX - group.minX, side), depth: Math.min(group.maxZ - group.minZ, side), height: 0.5, color: '#a79782' }
}
