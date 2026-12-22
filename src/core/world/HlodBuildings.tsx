import { FinishMaterial, wallFinish, roofFinish } from './SurfaceMaterials'
import { updateUrbanSnapshot, type UrbanSnapshot } from './IncrementalHlod'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import type { GraphicsQuality } from '../../shared/types/game'
import { buildingVisualIdentity, type MapBuilding, type MapSector } from './MapData'
import { sampleTerrainElevation } from './MapData'
import { buildingGeometryLayers, buildingFacadeMatrices, selectFacadeMatrices, BuildingFacadeDetails, type BuildingFacadeMatrices } from './GeoWorld'
import { WORLD_OVERRIDES } from '../../world/overrides'
import { HlodResourceCache } from './HlodResources'
import { recordStreamingStage } from './WorldStreaming'
import { pilotMeshForGroup } from './Vcbm1'
import { buildingBaseColor, buildingStructureKey, dominantBuildingColor, emptyHlodStats, hlodProfile, HLOD_RULES, selectBuilding, type BuildingLod, type BuildingRenderMode, type PreparedBuilding, type UrbanGroup } from './Hlod'

type BuildingLayers = ReturnType<typeof buildingGeometryLayers>
const layerBytes = (layers: BuildingLayers) => [...layers.walls, ...layers.roofs].reduce((sum, layer) => {
  const geometry = layer.geometry
  return sum + geometry.getAttribute('position').count * 12 + (geometry.getAttribute('normal')?.count ?? 0) * 12
    + (geometry.getAttribute('uv')?.count ?? 0) * 8 + (geometry.index?.count ?? 0) * 4
}, 0)
const detailBytes = (detail: BuildingFacadeMatrices) => (detail.windows.length + detail.doors.length) * 80 + detail.byBuilding.size * 64
const cacheBytesByQuality: Record<GraphicsQuality, [number, number]> = { low: [4, 3], balanced: [8, 6], high: [12, 9], ultra: [16, 12] }
interface NearItem { key: string; buildings: MapBuilding[]; layers: BuildingLayers; original: boolean; detail0?: { buildings: MapBuilding[]; matrices: BuildingFacadeMatrices }; detail1?: { buildings: MapBuilding[]; matrices: BuildingFacadeMatrices } }
const NearBuildings = memo(function NearBuildings({ item, shadows, tint, simple }: { item: NearItem; shadows: boolean; tint: boolean; simple: boolean }) {
  const { buildings, layers } = item
  return <group>
    {[...layers.walls, ...layers.roofs].map((l, i) => <mesh key={i} castShadow={shadows} receiveShadow={shadows} userData={{ cameraOccluder: true }}>
      <primitive object={l.geometry} attach="geometry" />
      <FinishMaterial color={tint ? '#63cb85' : l.color} kind={i < layers.walls.length ? wallFinish(l.color) : roofFinish(l.color)} untextured={simple} />
    </mesh>)}
    {item.original ? <BuildingFacadeDetails buildings={buildings} /> : <>
      {item.detail0 && <BuildingFacadeDetails buildings={item.detail0.buildings} prepared={item.detail0.matrices} />}
      {item.detail1 && <BuildingFacadeDetails buildings={item.detail1.buildings} prepared={item.detail1.matrices} detailLevel={1} />}
    </>}
  </group>
})
interface Instance { x: number; y: number; z: number; width: number; height: number; depth: number; color: string }
/** One shared unit box per batch; selection changes update matrices, never rebuild thousands of geometries. */
function Volumes({ items, onMatrices }: { items: Instance[]; onMatrices: (ms: number) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const capacity = Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(1, items.length))))
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const started = performance.now()
    const helper = new THREE.Object3D(), color = new THREE.Color()
    items.forEach((p, i) => {
      helper.position.set(p.x, p.y, p.z); helper.scale.set(p.width, p.height, p.depth); helper.updateMatrix()
      mesh.setMatrixAt(i, helper.matrix); mesh.setColorAt(i, color.set(p.color))
    })
    mesh.count = items.length; mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingBox(); mesh.computeBoundingSphere()
    onMatrices(performance.now() - started)
  }, [items, capacity])
  return <instancedMesh key={capacity} ref={ref} args={[undefined, undefined, capacity]}>
    <boxGeometry /><meshStandardMaterial roughness={1} flatShading />
  </instancedMesh>
}
interface Selection { near: NearItem[]; boxes: Instance[]; roofs: Instance[]; proxies: Instance[]; signature: string; mode: BuildingRenderMode }
const EMPTY: Selection = { near: [], boxes: [], roofs: [], proxies: [], signature: '', mode: 'incremental' }
const COLORS = ['#63cb85', '#dfca72', '#d88b59', '#a273cf']
const hasRoof = (building: MapBuilding) => !building.holes?.length && !['flat', 'skillion', 'sawtooth'].includes(building.roofShape ?? '')
  && (building.roofShape === 'gabled' || ['house', 'detached', 'semidetached_house', 'residential', 'apartments', 'bungalow'].includes(building.buildingType ?? ''))
export const HlodBuildings = memo(function HlodBuildings({ sector, runtime, quality, visibilityDistance, frustumCullingEnabled, visible, shadows }: {
  sector: MapSector; runtime: GameRuntime; quality: GraphicsQuality; visibilityDistance: number; frustumCullingEnabled: boolean; visible: boolean; shadows: boolean
}) {
  useLayoutEffect(() => { if (runtime.streaming.active) recordStreamingStage(runtime.streaming, 'hlodCommittedRender', 0) })
  useEffect(() => { if(runtime.streaming.active)recordStreamingStage(runtime.streaming,'hlodMount',0);return()=>{if(runtime.streaming.active)recordStreamingStage(runtime.streaming,'hlodUnmount',0)} }, [runtime])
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
  const disposeLayers = (layers: BuildingLayers) => { [...layers.walls, ...layers.roofs].forEach(l => l.geometry.dispose()); leases.get(layers)?.() }
  const [structureMiB, detailMiB] = cacheBytesByQuality[quality]
  const originalCache = useMemo(() => new HlodResourceCache<BuildingLayers>(16, disposeLayers, structureMiB * 1048576, layerBytes), [sector.id, leases, structureMiB])
  const structureCache = useMemo(() => new HlodResourceCache<BuildingLayers>(12, disposeLayers, structureMiB * 1048576, layerBytes), [sector.id, leases, structureMiB])
  const detailCache = useMemo(() => new HlodResourceCache<BuildingFacadeMatrices>(48, () => {}, detailMiB * 1048576, detailBytes), [sector.id, detailMiB])
  useEffect(() => () => { originalCache.clear(); structureCache.clear(); detailCache.clear() }, [originalCache, structureCache, detailCache])
  const structureKeys = useMemo(() => new WeakMap<UrbanGroup, string>(), [sector.id])
  const structureKeyOf = (group: UrbanGroup) => {
    let key = structureKeys.get(group)
    if (!key) { key = buildingStructureKey(group); structureKeys.set(group, key) }
    return key
  }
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
  const matrixMs = useRef(0)
  useEffect(() => {
    if (selection.mode === 'original') { structureCache.clear(); detailCache.clear() }
    else { originalCache.clear(); if (selection.mode === 'structure') detailCache.clear() }
  }, [selection.mode, originalCache, structureCache, detailCache])
  const elapsed = useRef(1), transitions = useRef(0)
  const frustum = useMemo(() => new THREE.Frustum(), []), matrix = useMemo(() => new THREE.Matrix4(), []), bounds = useMemo(() => new THREE.Box3(), [])
  useFrame(({clock}, delta) => {
    const mode = runtime.hlod.options.mode
    const buildStructure = (create: () => BuildingLayers) => {
      const p = runtime.player.position
      const currentCell = `${Math.floor(p.x / 800)}:${Math.floor(p.z / 800)}:800`
      const roadReserve = runtime.streaming.roadReady.has(currentCell) ? 140 : 280
      if (runtime.streaming.active && runtime.resources.used.geometries > runtime.resources.limits.geometries - roadReserve) return
      const release=runtime.resources.reserve({geometries:22});if(!release)return
      try{
        const result=runtime.resources.run(clock.elapsedTime,create)
        if(!result){release();return}
        release()
        const actual=runtime.resources.reserve({geometries:result.value.walls.length+result.value.roofs.length+2})
        if(!actual){disposeLayers(result.value);return}
        leases.set(result.value,actual);return result.value
      }catch(e){release();throw e}
    }
    if (mode === 'original') originalCache.process(2,4,buildStructure)
    else structureCache.process(2,4,buildStructure)
    if (mode === 'incremental') detailCache.process(1,2,create=>runtime.resources.run(clock.elapsedTime,create,false,'detail')?.value)
    elapsed.current += delta
    if (elapsed.current < HLOD_RULES.updateSeconds) return
    elapsed.current = 0
    const start = performance.now(), options = runtime.hlod.options
    if (options.legacy) {
      originalCache.request(new Map()); structureCache.request(new Map()); detailCache.request(new Map())
      if (selection.signature) setSelection({ ...EMPTY, mode })
      return
    }
    const originalRequests = new Map<string, () => BuildingLayers>()
    const structureRequests = new Map<string, () => BuildingLayers>()
    const structureDistances = new Map<string, number>()
    const detailRequests = new Map<string, () => BuildingFacadeMatrices>()
    const stats = emptyHlodStats(sector.buildings.length)
    const next: Selection = { near: [], boxes: [], roofs: [], proxies: [], signature: '', mode }
    let hashA = 2166136261, hashB = 0x9e3779b9
    const mix = (value: number) => {
      hashA = Math.imul(hashA ^ value, 16777619)
      hashB = Math.imul(hashB + value, 2246822519)
    }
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
        const near0: PreparedBuilding[] = [], near1: PreparedBuilding[] = [], mid: PreparedBuilding[] = [], far: PreparedBuilding[] = []
        for (const p of g.buildings) {
          const old = previous.current.get(p.building.id)
          const result = selectBuilding(p, camera.position, fov, size.height * gl.getPixelRatio(), profile, options, old?.lod, old?.visible)
          stats.candidates++
          if (old && (old.lod !== result.lod || old.visible !== !result.reason)) transitions.current++
          previous.current.set(p.building.id, { lod: result.lod, visible: !result.reason })
          mix(versionOf(p.building)); mix(result.lod); mix(result.reason === null ? 0 : result.reason === 'distance' ? 1 : result.reason === 'frustum' ? 2 : result.reason === 'screen' ? 3 : 4)
          if (result.reason) { stats[result.reason]++; if (result.reason !== 'distance') discarded.push(p); continue }
          stats.lods[result.lod]++
          if (p.relevance === 3) stats.landmarks++
          if (result.lod === 0) near0.push(p)
          else if (result.lod === 1) near1.push(p)
          else if (result.lod === 2) mid.push(p)
          else far.push(p)
        }
        const box = (p: PreparedBuilding, lod: BuildingLod, original = false) => {
          next.boxes.push({ x: p.x, y: p.y, z: p.z, width: p.width, depth: p.depth, height: p.building.height,
            color: options.landmarks && p.relevance === 3 ? '#ff39d0' : options.regions ? COLORS[lod] : original ? '#c9b89d' : buildingBaseColor(p.building) })
          if (!original && !options.regions && !options.landmarks && hasRoof(p.building)) next.roofs.push({
            x: p.x, y: p.y + p.building.height / 2 + .035, z: p.z, width: p.width, depth: p.depth, height: .07,
            color: buildingVisualIdentity(p.building.buildingType, p.building.id).roofColor })
        }
        let structuralReady = false
        if (mode === 'original') {
          for (const p of [...near1, ...mid, ...far]) box(p, previous.current.get(p.building.id)!.lod, true)
          if (near0.length) {
            const buildings = near0.map(p => p.building)
            const key = buildings.map(b => `${b.id}@${versionOf(b)}`).join('|')
            originalRequests.set(key, () => buildingGeometryLayers(buildings, 'near'))
            const layers = originalCache.get(key)
            if (layers) { next.near.push({ key, buildings, layers, original: true }); mix(0x11001) }
            else {
              stats.lods[0] -= near0.length; stats.lods[1] += near0.length
              near0.forEach(p => box(p, 1, true))
            }
          }
        } else {
          const structural = near0.length + near1.length > 0
          let layers: BuildingLayers | undefined
          let key = ''
          if (structural) {
            key = structureKeyOf(g)
            structureRequests.set(key, () => {
              const offline = mode === 'incremental' && runtime.hlod.options.dataMode === 'mesh' ? pilotMeshForGroup(g) : undefined
              if (offline) { runtime.streaming.pilotMeshIntegrations = (runtime.streaming.pilotMeshIntegrations ?? 0) + 1; return offline }
              return buildingGeometryLayers(g.buildings.map(p => p.building), 'near')
            })
            structureDistances.set(key, bounds.distanceToPoint(camera.position))
            layers = structureCache.get(key)
          }
          if (layers) {
            structuralReady = true
            const item: NearItem = { key, buildings: g.buildings.map(p => p.building), layers, original: false }
            if (mode === 'incremental' && (near0.length || near1.length)) {
              const detailKey = `detail:${key}`
              detailRequests.set(detailKey, () => buildingFacadeMatrices(item.buildings))
              const all = detailCache.get(detailKey)
              if (all) for (const [lod, entries] of [[0, near0], [1, near1]] as const) {
                if (!entries.length) continue
                const buildings = entries.map(p => p.building)
                const matrices = selectFacadeMatrices(all, buildings, lod)
                if (lod === 0) item.detail0 = { buildings, matrices }
                else item.detail1 = { buildings, matrices }
                mix(lod === 0 ? 0x22001 : 0x22002)
              }
            }
            next.near.push(item); mix(0x33001)
          } else {
            for (const p of near0) box(p, 0)
            for (const p of near1) box(p, 1)
            for (const p of mid) box(p, 2)
          }
          if (!structural) for (const p of mid) box(p, 2)
          if (far.length && !structural) {
            const volume = groupVolume(g, far, options.regions ? COLORS[3] : dominantBuildingColor(far))
            next.proxies.push(volume)
            const roofExample = far.find(p => hasRoof(p.building))
            if (!options.regions && !options.landmarks && roofExample) next.roofs.push({ ...volume, y: volume.y + volume.height / 2 + .035,
              height: .07, color: buildingVisualIdentity(roofExample.building.buildingType, roofExample.building.id).roofColor })
            stats.proxies++; mix(0x44000 + far.length)
          }
        }
        const covered = discarded.every(p=>p.building.footprint.every(([x,n])=>runtime.raster.ready.has(`${Math.floor(x/800)}_${Math.floor(n/800)}`)))
        if (discarded.length && !structuralReady && !(runtime.raster.enabled && covered)) {
          next.proxies.push(occupationProxy(g, discarded, sector, mode === 'original' ? undefined : dominantBuildingColor(discarded))); stats.proxies++
          mix(0x55000 + discarded.length)
        }
      }
    }
    next.signature = `${mode}:${hashA >>> 0}:${hashB >>> 0}:${options.regions}:${options.landmarks}`
    originalCache.request(mode === 'original' ? originalRequests : new Map())
    structureCache.request(mode === 'original' ? new Map() : new Map([...structureRequests].sort((a, b) =>
      (structureDistances.get(a[0]) ?? Infinity) - (structureDistances.get(b[0]) ?? Infinity)).slice(0, structureCache.capacity)))
    detailCache.request(mode === 'incremental' ? detailRequests : new Map())
    stats.buildMs = originalCache.buildMs + structureCache.buildMs + detailCache.buildMs
    stats.structureBuilds = originalCache.builds + structureCache.builds
    stats.detailBuilds = detailCache.builds
    stats.structureHits = originalCache.hits + structureCache.hits
    stats.detailHits = detailCache.hits
    stats.structureDisposals = originalCache.disposals + structureCache.disposals
    stats.detailDisposals = detailCache.disposals
    stats.matrixMs = matrixMs.current
    stats.transitions = transitions.current; stats.updateMs = performance.now() - start
    runtime.hlod.stats = stats
    if (next.signature !== selection.signature) {
      // Preserve detailed geometry while only distant matrices change.
      next.near = next.near.map(n => selection.near.find(old => old.key === n.key && old.layers === n.layers
        && old.original === n.original && old.detail0?.matrices === n.detail0?.matrices
        && old.detail1?.matrices === n.detail1?.matrices) ?? n)
      setSelection(next)
    }
  })
  return <group visible={visible && !runtime.hlod.options.legacy}>
    {selection.near.map(n => <NearBuildings key={n.key} item={n} shadows={shadows} tint={runtime.hlod.options.regions} simple={selection.mode === 'structure'} />)}
    <Volumes items={selection.boxes} onMatrices={ms => { matrixMs.current += ms }} /><Volumes items={selection.roofs} onMatrices={ms => { matrixMs.current += ms }} /><Volumes items={selection.proxies} onMatrices={ms => { matrixMs.current += ms }} />
  </group>
}, (previous, next) => previous.sector.id === next.sector.id && previous.sector.buildings === next.sector.buildings &&
  previous.sector.terrain === next.sector.terrain && previous.runtime === next.runtime && previous.quality === next.quality &&
  previous.visibilityDistance === next.visibilityDistance && previous.frustumCullingEnabled === next.frustumCullingEnabled &&
  previous.visible === next.visible && previous.shadows === next.shadows)
/** Temporary occupation contract: one low volume per leaf, replaced by geographic tiles in 03.6. */
function occupationProxy(group: UrbanGroup, discarded: PreparedBuilding[], sector: MapSector, color = '#a79782'): Instance {
  const x = discarded.reduce((s, p) => s + p.x, 0) / discarded.length, z = discarded.reduce((s, p) => s + p.z, 0) / discarded.length
  const area = discarded.reduce((s, p) => s + p.area, 0), side = Math.sqrt(area)
  return { x, z, y: (sampleTerrainElevation(sector.terrain, x, -z) ?? group.minY) + 0.25,
    width: Math.min(group.maxX - group.minX, side), depth: Math.min(group.maxZ - group.minZ, side), height: 0.5, color }
}
function groupVolume(_group: UrbanGroup, represented: PreparedBuilding[], color: string): Instance {
  const minX = Math.min(...represented.map(p => p.x - p.width / 2))
  const maxX = Math.max(...represented.map(p => p.x + p.width / 2))
  const minZ = Math.min(...represented.map(p => p.z - p.depth / 2))
  const maxZ = Math.max(...represented.map(p => p.z + p.depth / 2))
  const minY = Math.min(...represented.map(p => p.building.elevation ?? 0))
  const maxY = Math.max(...represented.map(p => (p.building.elevation ?? 0) + p.building.height))
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, y: (minY + maxY) / 2,
    width: Math.max(1, maxX - minX), depth: Math.max(1, maxZ - minZ), height: Math.max(2, maxY - minY), color }
}
