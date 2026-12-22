import { VehicleManager } from './vehicles/VehicleManager'
import { CollisionDebug } from './world/CollisionDebug'
import { RegionalPanorama, PANORAMA_RANGE } from './world/RegionalPanorama'
import { StreamedGeoWorld } from './world/StreamedGeoWorld'
import { Canvas } from '@react-three/fiber'
import { Physics, useRapier } from '@react-three/rapier'
import { memo, Profiler, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameRuntime } from './input/runtime'
import type { CameraMode, GraphicsQuality } from '../shared/types/game'
import { Player } from './player/Player'
import { FollowCamera } from './camera/FollowCamera'
import { DemoWorld } from '../world/demo/DemoWorld'
import type { WorldMapId } from '../shared/types/game'
import { sampleTerrainElevation, type MapSector, type MapSectorLoadMetrics } from './world/MapData'
import { LoadedMap, readGeometryBuildMetrics, resetGeometryBuildMetrics, type SpatialVisibilityStats } from './world/GeoWorld'
import { WorldLighting } from './world/WorldLighting'
import { createRenderProfile, WORLD_CELL_SIZE_METERS } from './world/SpatialRendering'
import { DEFAULT_DIAGNOSTIC_LAYERS, DEFAULT_DIAGNOSTIC_PHYSICS, type DiagnosticLayers, type DiagnosticPhysics } from './world/WorldDiagnostics'
import { consumeFrameTaskMetrics, resetFrameTaskMetrics } from './FrameTaskMetrics'
import { FrameHistory, type FrameHistorySnapshot } from './world/FrameHistory'
import { worldWorkerStats } from './world/workers/WorldWorkerPool'
import { recordStreamingStage } from './world/WorldStreaming'
import type { HlodStats } from './world/Hlod'
import type { WorldStageListener } from './world/WorldStartup'

export interface RenderDiagnostics {
  hlod?: HlodStats
  fpsAverage: number; fpsMinimum: number; frameTimeMs: number; frameTimeP95Ms: number; frameTimeMaxMs: number
  drawCalls: number; triangles: number; points: number; geometries: number; textures: number
  drawCallsPerFrame: number; trianglesPerFrame: number; pointsPerFrame: number
  cellsTotal: number; cellsInsideFrustum: number; cellsPartialFrustum: number; cellsOutsideFrustum: number
  cellsCulledByFrustum: number; cellsDistanceCulled: number
  cellsNear: number; cellsMid: number; cellsFar: number; cellsCulled: number
  buildingsVisible: number; buildingsCulled: number; buildingsFrustumCulled: number; buildingsDistanceCulled: number; collisionCells: number
  visibilityUpdateMs: number; lodUpdateMs: number; frustumCullingEnabled: boolean
  configuredDistance: number; maxCameraDistance: number; cellSizeMeters: number
  vegetationGenerationMs: number; partitionMs: number; responseMs: number; bodyReadMs: number; jsonParseMs: number; jsonBytes: number
  buildingGeometryMs: number; roadGeometryMs: number; buildingGeometryBuilds: number; roadGeometryBuilds: number
  cpuRenderSubmitMs: number; gpuRenderMs: number | null; gpuTimerSupported: boolean
  longTaskCount: number; longTaskTotalMs: number; longTaskMaxMs: number
  longTaskSupported: boolean; reactVisibilityUpdates: number
  rigidBodies: number; enabledRigidBodies: number; colliders: number; enabledColliders: number
  shadowCasters: number; shadowReceivers: number; pixelRatio: number
  playerUpdateMs: number; cameraUpdateMs: number
  frameHistory: FrameHistorySnapshot; instantFrameMs: number; instantFps: number; playerSpeedKmh: number; playerAltitude: number; heapMiB: number | null
  workers: ReturnType<typeof worldWorkerStats>
}

function BenchmarkFrameProbe({ onFrame }: { onFrame?: (timestamp: number) => void }) {
  useFrame(() => onFrame?.(performance.now()), -100)
  return null
}

export function RendererDiagnostics({ enabled, runtime, profile, spatialStats, loadMetrics, onUpdate }: {
  runtime: GameRuntime; enabled: boolean; profile: ReturnType<typeof createRenderProfile>; spatialStats: React.MutableRefObject<SpatialVisibilityStats | null>
  loadMetrics: React.MutableRefObject<MapSectorLoadMetrics | null>
  onUpdate?: (stats: RenderDiagnostics) => void
}) {
  const { gl, camera, scene } = useThree()
  const { world: physicsWorld } = useRapier()
  const collecting = enabled && Boolean(onUpdate)
  const samples = useRef<{ frames: number; seconds: number; frameTimes: number[] }>({ frames: 0, seconds: 0, frameTimes: [] })
  const history = useRef(new FrameHistory())
  const lastFrameAt = useRef<number | null>(null)
  const timerExtension = useRef<{ TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null>(null)
  const pendingQuery = useRef<WebGLQuery | null>(null)
  const gpuSamples = useRef<number[]>([])
  const cpuSubmitSamples = useRef<number[]>([])
  const longTasks = useRef({ count: 0, totalMs: 0, maxMs: 0 })
  const longTaskSupported = useRef(false)
  useEffect(() => {
    const previousAutoReset = gl.info.autoReset
    gl.info.autoReset = !collecting
    gl.info.reset()
    samples.current = { frames: 0, seconds: 0, frameTimes: [] }
    history.current.clear(); lastFrameAt.current = null
    gpuSamples.current = []; cpuSubmitSamples.current = []; longTasks.current = { count: 0, totalMs: 0, maxMs: 0 }
    if (!collecting) { gl.info.autoReset = previousAutoReset; return }
    const context = gl.getContext() as WebGL2RenderingContext
    const extension = context.getExtension('EXT_disjoint_timer_query_webgl2') as (WebGL2RenderingContext & { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }) | null
    timerExtension.current = extension
    const originalRender = gl.render.bind(gl)
    gl.render = ((renderScene: THREE.Scene, renderCamera: THREE.Camera) => {
      const query = extension && !pendingQuery.current ? context.createQuery() : null
      const started = Boolean(query && extension)
      if (query && extension) {
        pendingQuery.current = query
        context.beginQuery(extension.TIME_ELAPSED_EXT, query)
      }
      const cpuStarted = performance.now()
      originalRender(renderScene, renderCamera)
      cpuSubmitSamples.current.push(performance.now() - cpuStarted)
      if (started && extension) context.endQuery(extension.TIME_ELAPSED_EXT)
    }) as typeof gl.render
    let observer: PerformanceObserver | undefined
    const onVisibility = () => { history.current.clear(); lastFrameAt.current = null; samples.current = { frames: 0, seconds: 0, frameTimes: [] } }
    document.addEventListener('visibilitychange', onVisibility)
    try {
      if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
        longTaskSupported.current = true
        observer = new PerformanceObserver((list) => list.getEntries().forEach((entry) => {
          longTasks.current.count++; longTasks.current.totalMs += entry.duration
          longTasks.current.maxMs = Math.max(longTasks.current.maxMs, entry.duration)
        }))
        observer.observe({ type: 'longtask', buffered: false })
      }
    } catch { longTaskSupported.current = false /* Long Task API is optional and not available in every browser. */ }
    return () => {
      gl.render = originalRender
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      if (pendingQuery.current) context.deleteQuery(pendingQuery.current)
      pendingQuery.current = null; timerExtension.current = null
      gl.info.autoReset = previousAutoReset
    }
  }, [collecting, gl])
  useFrame((_, delta) => {
    if (!collecting || !onUpdate) return
    const context = gl.getContext() as WebGL2RenderingContext
    const extension = timerExtension.current
    const query = pendingQuery.current
    if (extension && query && context.getQueryParameter(query, context.QUERY_RESULT_AVAILABLE)) {
      const disjoint = context.getParameter(extension.GPU_DISJOINT_EXT) as boolean
      if (!disjoint) {
        gpuSamples.current.push(Number(context.getQueryParameter(query, context.QUERY_RESULT)) / 1_000_000)
      }
      context.deleteQuery(query); pendingQuery.current = null
    }
    const now = performance.now()
    const frameTime = lastFrameAt.current === null ? Math.max(0, delta * 1000) : now - lastFrameAt.current
    lastFrameAt.current = now
    history.current.add(frameTime, now, runtime.streaming.lastEvent)
    samples.current.frames++; samples.current.seconds += delta; samples.current.frameTimes.push(frameTime)
    if (samples.current.seconds < 0.5) return
    const value = samples.current
    const sortedFrameTimes = [...value.frameTimes].sort((a, b) => a - b)
    const frameTimeMaxMs = sortedFrameTimes[sortedFrameTimes.length - 1] ?? 0
    const frameTimeP95Ms = sortedFrameTimes[Math.max(0, Math.ceil(sortedFrameTimes.length * 0.95) - 1)] ?? 0
    const world = spatialStats.current
    const geometry = readGeometryBuildMetrics()
    const frameTasks = consumeFrameTaskMetrics()
    let rigidBodies = 0, enabledRigidBodies = 0, colliders = 0, enabledColliders = 0
    physicsWorld.forEachRigidBody((body) => { rigidBodies++; if (body.isEnabled()) enabledRigidBodies++ })
    physicsWorld.forEachCollider((collider) => { colliders++; if (collider.isEnabled()) enabledColliders++ })
    let shadowCasters = 0, shadowReceivers = 0
    scene.traverse((object) => {
      if ((object as THREE.Mesh).isMesh || (object as THREE.InstancedMesh).isInstancedMesh) {
        if ((object as THREE.Mesh).castShadow) shadowCasters++
        if ((object as THREE.Mesh).receiveShadow) shadowReceivers++
      }
    })
    const gpuAverage = gpuSamples.current.length ? gpuSamples.current.reduce((sum, ms) => sum + ms, 0) / gpuSamples.current.length : null
    const cpuSubmitAverage = cpuSubmitSamples.current.length ? cpuSubmitSamples.current.reduce((sum, ms) => sum + ms, 0) / cpuSubmitSamples.current.length : 0
    const longTaskWindow = longTasks.current
    onUpdate({
      hlod: { ...runtime.hlod.stats, lods: [...runtime.hlod.stats.lods] },
      fpsAverage: value.frames / Math.max(value.seconds, 1e-6), fpsMinimum: frameTimeMaxMs > 0 ? 1000 / frameTimeMaxMs : 0,
      frameTimeMs: value.frames ? value.seconds / value.frames * 1000 : 0, frameTimeP95Ms, frameTimeMaxMs,
      drawCalls: gl.info.render.calls, triangles: gl.info.render.triangles, points: gl.info.render.points,
      drawCallsPerFrame: gl.info.render.calls / Math.max(1, value.frames),
      trianglesPerFrame: gl.info.render.triangles / Math.max(1, value.frames),
      pointsPerFrame: gl.info.render.points / Math.max(1, value.frames),
      geometries: gl.info.memory.geometries, textures: gl.info.memory.textures,
      cellsTotal: world?.totalCells ?? 0, cellsInsideFrustum: world?.cellsInsideFrustum ?? 0, cellsPartialFrustum: world?.cellsPartialFrustum ?? 0,
      cellsOutsideFrustum: world?.cellsOutsideFrustum ?? 0, cellsCulledByFrustum: world?.cellsCulledByFrustum ?? 0,
      cellsDistanceCulled: world?.cellsDistanceCulled ?? 0,
      cellsNear: world?.cellsNear ?? 0, cellsMid: world?.cellsMid ?? 0, cellsFar: world?.cellsFar ?? 0, cellsCulled: world?.cellsCulled ?? 0,
      buildingsVisible: world?.buildingsVisible ?? 0, buildingsCulled: world?.buildingsCulled ?? 0,
      buildingsFrustumCulled: world?.buildingsFrustumCulled ?? 0, buildingsDistanceCulled: world?.buildingsDistanceCulled ?? 0,
      collisionCells: world?.collisionCells ?? 0, visibilityUpdateMs: world?.visibilityUpdateMs ?? 0, lodUpdateMs: world?.lodUpdateMs ?? 0,
      frustumCullingEnabled: world?.frustumCullingEnabled ?? true,
      configuredDistance: profile.maxDistance, maxCameraDistance: camera.far, cellSizeMeters: world?.cellSizeMeters ?? WORLD_CELL_SIZE_METERS,
      vegetationGenerationMs: world?.vegetationGenerationMs ?? 0, partitionMs: world?.partitionMs ?? 0, responseMs: loadMetrics.current?.responseMs ?? 0, bodyReadMs: loadMetrics.current?.bodyReadMs ?? 0,
      jsonParseMs: loadMetrics.current?.jsonParseMs ?? 0, jsonBytes: loadMetrics.current?.jsonBytes ?? 0,
      buildingGeometryMs: geometry.buildingBuildMs, roadGeometryMs: geometry.roadBuildMs,
      buildingGeometryBuilds: geometry.buildingBuilds, roadGeometryBuilds: geometry.roadBuilds,
      cpuRenderSubmitMs: cpuSubmitAverage, gpuRenderMs: gpuAverage, gpuTimerSupported: Boolean(extension),
      longTaskCount: longTaskWindow.count, longTaskTotalMs: longTaskWindow.totalMs, longTaskMaxMs: longTaskWindow.maxMs,
      longTaskSupported: longTaskSupported.current, reactVisibilityUpdates: world?.reactVisibilityUpdates ?? 0,
      rigidBodies, enabledRigidBodies, colliders, enabledColliders, shadowCasters, shadowReceivers, pixelRatio: gl.getPixelRatio(),
      playerUpdateMs: frameTasks['player-controller']?.calls ? frameTasks['player-controller'].totalMs / frameTasks['player-controller'].calls : 0,
      cameraUpdateMs: frameTasks['follow-camera']?.calls ? frameTasks['follow-camera'].totalMs / frameTasks['follow-camera'].calls : 0,
      frameHistory: history.current.snapshot(), instantFrameMs: frameTime, instantFps: frameTime > 0 ? 1000 / frameTime : 0,
      playerSpeedKmh: runtime.vehicle.driving ? runtime.vehicle.speed * 3.6 : runtime.input.forward * (runtime.input.sprint ? 18 : 9),
      playerAltitude: runtime.player.position.y,
      heapMiB: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ? (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory!.usedJSHeapSize / 1048576 : null,
      workers: worldWorkerStats(),
    })
    gl.info.reset()
    gpuSamples.current = []; cpuSubmitSamples.current = []; longTasks.current = { count: 0, totalMs: 0, maxMs: 0 }
    samples.current = { frames: 0, seconds: 0, frameTimes: [] }
  })
  return null
}

function CameraRenderDistance({ far, near }: { far: number; near: number }) {
  const { camera } = useThree()
  useEffect(() => { camera.near = near; camera.far = far; camera.updateProjectionMatrix() }, [camera, near, far])
  return null
}

function GraphicsLifecycle({ onStage, onFailure }: { onStage?: WorldStageListener; onFailure?: (error: Error) => void }) {
  const { gl } = useThree()
  useEffect(() => {
    onStage?.('physics')
    const canvas = gl.domElement
    const lost = (event: Event) => {
      event.preventDefault()
      onFailure?.(new Error('O navegador perdeu o contexto WebGL. Tente novamente; se persistir, restaure a qualidade gráfica padrão.'))
    }
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl, onStage, onFailure])
  return null
}

function PhysicsReady({ geographic, onStage }: { geographic: boolean; onStage?: WorldStageListener }) {
  useEffect(() => { onStage?.(geographic ? 'data' : 'scene') }, [geographic, onStage])
  return null
}

function FirstWorldFrame({ onStage, runtime, geographic }: { onStage?: WorldStageListener; runtime: GameRuntime; geographic: boolean }) {
  const frames = useRef(0)
  useFrame(() => {
    if (frames.current >= 2) return
    if (geographic) {
      const p = runtime.player.position
      const cell = `${Math.floor(p.x / 800)}:${Math.floor(p.z / 800)}:800`
      if (!runtime.streaming.roadReady.has(cell) || !runtime.terrainAvailable?.(p) || !runtime.vehicleCollidersReady?.(p) || !runtime.streaming.canEnter?.(p, false)) return
    }
    if (++frames.current === 2) onStage?.('ready')
  })
  return null
}
function TerritoryCommitProbe({ sector, startedAt, runtime }: { sector: MapSector; startedAt: number; runtime: GameRuntime }) {
  useLayoutEffect(() => {
    const p = runtime.streaming.publication
    if (!p || !p.lastAt) return
    const duration = performance.now() - startedAt
    p.commits++; p.commitMs += duration; p.maxCommitMs = Math.max(p.maxCommitMs, duration); p.recentCommitMs = duration
    recordStreamingStage(runtime.streaming, 'renderToLayoutWall', duration)
    if (duration > 8) runtime.streaming.lastEvent = { name: 'render até layout territorial', cell: runtime.streaming.cell, durationMs: duration, at: performance.now() }
  }, [sector, startedAt, runtime])
  return null
}

export const GameWorld = memo(function GameWorld({ runtime, mode, quality, paused, worldMap = 'demo', onSectorChange, diagnosticsEnabled = false, onDiagnostics, onBenchmarkFrame, frustumCullingEnabled = true, diagnosticLayers = DEFAULT_DIAGNOSTIC_LAYERS, diagnosticPhysics = DEFAULT_DIAGNOSTIC_PHYSICS, diagnosticDpr = null, diagnosticShadowSize = null, onStage, onFailure }: { runtime: GameRuntime; mode: CameraMode; quality: GraphicsQuality; paused: boolean; worldMap?: WorldMapId; onSectorChange?: (sector: MapSector | null) => void; diagnosticsEnabled?: boolean; onDiagnostics?: (stats: RenderDiagnostics) => void; onBenchmarkFrame?: (timestamp: number) => void; frustumCullingEnabled?: boolean; diagnosticLayers?: DiagnosticLayers; diagnosticPhysics?: DiagnosticPhysics; diagnosticDpr?: number | null; diagnosticShadowSize?: 1024 | 2048 | null; onStage?: WorldStageListener; onFailure?: (error: Error) => void }) {
  const [sector, setSector] = useState<MapSector | null>(null)
  const sectorRenderStartedAt = useMemo(() => performance.now(), [sector])
  const spatialStats = useRef<SpatialVisibilityStats | null>(null)
  const loadMetrics = useRef<MapSectorLoadMetrics | null>(null)
  const profile = useMemo(() => createRenderProfile(quality, runtime.settings.visibilityDistanceMeters), [quality, runtime.settings.visibilityDistanceMeters])
  const cameraDistance = worldMap === 'litoral-conectado' ? PANORAMA_RANGE[quality] : profile.maxDistance + 250
  const onSpatialStats = useCallback((stats: SpatialVisibilityStats) => { spatialStats.current = stats }, [])
  const onLoadMetrics = useCallback((metrics: MapSectorLoadMetrics) => { loadMetrics.current = metrics }, [])
  const acceptSector = useCallback((map: MapSector | null) => setSector(map), [])
  const onTerritoryRender = useCallback((_id: string, _phase: string, actualDuration: number, _baseDuration: number, startTime: number, commitTime: number) => {
    if (!runtime.streaming.active) return
    recordStreamingStage(runtime.streaming, 'loadedMapReactRenderActive', actualDuration)
    recordStreamingStage(runtime.streaming, 'loadedMapRenderToCommitWall', commitTime - startTime)
  }, [runtime])
  const publishSector = useCallback((map: MapSector | null) => { acceptSector(map); onSectorChange?.(map); if (map) onStage?.('scene') }, [acceptSector, onSectorChange, onStage])
  useEffect(() => { onStage?.('graphics') }, [onStage])
  useEffect(() => {
    spatialStats.current = null
    loadMetrics.current = null
    resetGeometryBuildMetrics()
    resetFrameTaskMetrics()
    setSector(null)
    if (worldMap === 'demo') onSectorChange?.(null)
  }, [worldMap, onSectorChange])
  const dpr: [number, number] = quality === 'low' ? [0.7, 1] : quality === 'ultra' ? [1, 2] : quality === 'high' ? [1, 1.75] : [0.8, 1.35]
  const demoVisualsVisible = diagnosticLayers.buildings || diagnosticLayers.roads || diagnosticLayers.vegetation || diagnosticLayers.terrain || diagnosticLayers.water || diagnosticLayers.greenAreas || diagnosticLayers.pois
  return <Canvas fallback={<p>Visualização 3D do mundo.</p>} shadows={diagnosticLayers.shadows && (quality !== 'low' || diagnosticShadowSize !== null)} dpr={diagnosticDpr ?? dpr} camera={{ position: [0, 4, 8], fov: 58, near: worldMap === 'litoral-conectado' ? .5 : .1, far: cameraDistance }} gl={{ antialias: quality !== 'low', powerPreference: 'high-performance' }}>
    <BenchmarkFrameProbe onFrame={onBenchmarkFrame} />
    <GraphicsLifecycle onStage={onStage} onFailure={onFailure} />
    <CameraRenderDistance far={cameraDistance} near={worldMap === 'litoral-conectado' ? .5 : .1} />
    <WorldLighting quality={quality} geoCenter={worldMap !== 'demo' && sector?.bounds
      ? [((sector.bounds.minEast ?? 0) + (sector.bounds.maxEast ?? sector.bounds.width)) / 2,
        ((sector.bounds.minNorth ?? 0) + (sector.bounds.maxNorth ?? sector.bounds.height)) / 2]
      : undefined} shadowsEnabled={diagnosticLayers.shadows} shadowMapSizeOverride={diagnosticShadowSize} />
    {worldMap !== 'demo' && <StreamedGeoWorld runtime={runtime} sectorId={worldMap} onLoaded={publishSector} onLoadMetrics={onLoadMetrics} />}
    <Suspense fallback={null}><Physics paused={paused || diagnosticPhysics.simulationPaused} gravity={[0, -18, 0]} timeStep={1 / 60} interpolate>
      {(worldMap==='demo'||sector)&&<VehicleManager runtime={runtime} paused={paused||diagnosticPhysics.simulationPaused}/>}
      <PhysicsReady geographic={worldMap !== 'demo'} onStage={onStage} />
      <RendererDiagnostics runtime={runtime} enabled={diagnosticsEnabled} profile={profile} spatialStats={spatialStats} loadMetrics={loadMetrics} onUpdate={onDiagnostics} />
      {worldMap === 'demo' ? <><group visible={demoVisualsVisible}><DemoWorld /></group><Player runtime={runtime} mode={mode} profiling={diagnosticsEnabled} /><FollowCamera runtime={runtime} mode={mode} profiling={diagnosticsEnabled} /></> : <>
        <color attach="background" args={['#a8d3d1']} />
        {sector && <><CollisionDebug sector={sector} runtime={runtime} /><RegionalPanorama sectorId={sector.id} runtime={runtime} quality={quality} showTerrain={diagnosticLayers.terrain} showWater={diagnosticLayers.water} /><Profiler id="LoadedMap" onRender={onTerritoryRender}><LoadedMap sector={sector} runtime={runtime} quality={quality} visibilityDistance={profile.maxDistance} frustumCullingEnabled={frustumCullingEnabled} onSpatialStats={onSpatialStats} layers={diagnosticLayers} physics={diagnosticPhysics} /></Profiler><TerritoryCommitProbe sector={sector} startedAt={sectorRenderStartedAt} runtime={runtime} /><Player runtime={runtime} mode={mode} profiling={diagnosticsEnabled} spawn={sector.spawn ?? [(sector.bounds?.width ?? 0) / 2, (sector.bounds?.height ?? 0) / 2]} baseElevation={sector.spawnElevation ?? sampleTerrainElevation(sector.terrain, ...(sector.spawn ?? [0, 0])) ?? 0} minimumTerrainElevation={sector.terrain?.minElevation} /><FollowCamera runtime={runtime} mode={mode} profiling={diagnosticsEnabled} /></>}
      </>}
      {(worldMap === 'demo' || sector) && <FirstWorldFrame onStage={onStage} runtime={runtime} geographic={worldMap !== 'demo'} />}
    </Physics></Suspense>
  </Canvas>
})
