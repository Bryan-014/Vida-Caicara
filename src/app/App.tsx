import { VehicleHud } from '../interface/hud/VehicleHud'
import { DEFAULT_HLOD_OPTIONS, type HlodStats } from '../core/world/Hlod'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { adjustCameraPitch, createRuntime } from '../core/input/runtime'
import type { GameRuntime } from '../core/input/runtime'
import { MobileControls } from '../interface/mobile-controls/MobileControls'
import { DebugPanel } from '../interface/debug/DebugPanel'
import { FullMap, MiniMap, type MapPlayer } from '../interface/map/MapOverlay'
import type { MapSector } from '../core/world/MapData'
import { DEFAULT_SETTINGS, type CameraMode, type GameSettings, type GameScreen, type WorldMapId } from '../shared/types/game'
import { readSettings, saveSettings } from '../shared/settings'
import { WorldSession } from './WorldSession'
import { GRAPHICS_PRESETS } from '../core/world/SpatialRendering'
import type { RenderDiagnostics } from '../core/GameWorld'
import { allVisualLayers, DEFAULT_DIAGNOSTIC_LAYERS, DEFAULT_DIAGNOSTIC_PHYSICS, setDiagnosticLayer, type DiagnosticLayers, type DiagnosticPhysics } from '../core/world/WorldDiagnostics'
import { BENCHMARK_COLLECT_MS, BENCHMARK_REPETITIONS, BENCHMARK_WARMUP_MS, captureValidity, summarizeFrameRun, type FrameRun, type FrameSummary } from '../core/world/FrameBenchmark'
import { applyMovementScenario, MOVEMENT_SCENARIOS, movementDistance, movementProgressError, movementScenarioError, type MovementScenario } from '../core/world/MovementBenchmark'

type BenchmarkSample = { at: number; position: { x: number; y: number; z: number }; speedKmh: number; altitude: number; cells: number; colliders: number; geometries: number; textures: number; heapMiB: number | null; workers: RenderDiagnostics['workers']; roadGeometryBuilds: number; buildingGeometryBuilds: number; roadGeometryMs: number; buildingGeometryMs: number; hlod: HlodStats; streaming: { loaded: number; preparing: number; unloaded: number; failed: number; pilot?: NonNullable<GameRuntime['streaming']['pilot']>; pilotTotals?: NonNullable<GameRuntime['streaming']['pilotTotals']>; pilotMeshIntegrations: number; publication?: NonNullable<GameRuntime['streaming']['publication']>; stages?: NonNullable<GameRuntime['streaming']['stages']>; deltaStats?: NonNullable<GameRuntime['streaming']['deltaStats']> } }
type BenchmarkEvent = { at: number; frameMs: number; name: string; cell: string; durationMs: number }
type BenchmarkCapture = { phase: 'warmup' | 'collect'; phaseEndsAt: number; repetition: number; runs: FrameRun[]; current: FrameRun | null; lastFrame: number | null; latestStats: RenderDiagnostics | null; invalidReason: string; streamingObserved: boolean; scenario?: MovementScenario; samples: BenchmarkSample[]; events: BenchmarkEvent[]; lastEventAt: number; lastSampleAt: number }
type BenchmarkExport = { context: Record<string, unknown>; runs: FrameSummary[]; raw: FrameRun[]; valid: boolean; invalidReason: string; comparable: boolean; comparisonNote: string; samples?: BenchmarkSample[]; events?: BenchmarkEvent[] }
function SettingsPanel({ settings, onChange, onClose }: { settings: GameSettings; onChange: (settings: GameSettings) => void; onClose: () => void }) {
  return <div className="modal-backdrop" onClick={onClose}><section className="panel settings-panel" onClick={(event) => event.stopPropagation()}>
    <div className="panel-top"><div><span className="eyebrow">PREFERÊNCIAS</span><h2>Configurações</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar">×</button></div>
    <label className="setting-row"><span>Sensibilidade da câmera <b>{settings.cameraSensitivity.toFixed(3)}</b></span><input aria-label="Sensibilidade da câmera" type="range" min="0.001" max="0.008" step="0.0005" value={settings.cameraSensitivity} onChange={(e) => onChange({ ...settings, cameraSensitivity: Number(e.target.value) })} /></label>
    <label className="setting-row"><span>Volume geral <b>{Math.round(settings.masterVolume * 100)}%</b></span><input aria-label="Volume geral" type="range" min="0" max="1" step="0.05" value={settings.masterVolume} onChange={(e) => onChange({ ...settings, masterVolume: Number(e.target.value) })} /></label>
    <label className="setting-row"><span>Qualidade gráfica</span><select value={settings.graphicsQuality} onChange={(e) => { const graphicsQuality = e.target.value as GameSettings['graphicsQuality']; onChange({ ...settings, graphicsQuality, visibilityDistanceMeters: GRAPHICS_PRESETS[graphicsQuality].distance }) }}><option value="low">Baixa</option><option value="balanced">Média</option><option value="high">Alta</option><option value="ultra">Ultra</option></select></label>
    <label className="setting-row"><span>Densidade de edifícios distantes <b>{settings.distantBuildingDensity.toFixed(2)}×</b></span><input aria-label="Densidade de edifícios distantes" type="range" min="0.25" max="2" step="0.25" value={settings.distantBuildingDensity} onChange={(e) => onChange({ ...settings, distantBuildingDensity: Number(e.target.value) })} /></label>
    <label className="setting-row"><span>Distância de visibilidade <b>{(settings.visibilityDistanceMeters / 1000).toFixed(1)} km</b></span><input aria-label="Distância de visibilidade" type="range" min="700" max="6500" step="100" value={settings.visibilityDistanceMeters} onChange={(e) => onChange({ ...settings, visibilityDistanceMeters: Number(e.target.value) })} /></label>
    <label className="setting-row"><span>Câmera inicial</span><select value={settings.preferredCamera} onChange={(e) => onChange({ ...settings, preferredCamera: e.target.value as CameraMode })}><option value="third-person">Terceira pessoa</option><option value="first-person">Primeira pessoa</option></select></label>
    <label className="setting-row"><span>Ambiente</span><select value={settings.worldMap} onChange={(e) => onChange({ ...settings, worldMap: e.target.value as WorldMapId })}><option value="demo">Demonstração costeira</option><option value="matinhos-praia-central">Matinhos · Praia Central (OSM)</option><option value="matinhos-urbano-expandido">Matinhos · Faixa urbana expandida</option><option value="litoral-conectado">Litoral conectado · 5 regiões</option></select></label>
    <label className="setting-row"><span>Esquema de controles <b>Em breve</b></span><select disabled aria-label="Esquema de controles ainda não disponível"><option>Automático por dispositivo</option></select></label>
    <p className="settings-note">Áudio e esquemas alternativos serão configuráveis quando houver som e mais opções de controle.</p>
  </section></div>
}

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('menu')
  const [initialSettings] = useState(() => readSettings({ getItem: (key) => localStorage.getItem(key) }))
  const [cameraMode, setCameraMode] = useState<CameraMode>(initialSettings.settings.preferredCamera)
  const [settings, setSettings] = useState<GameSettings>(initialSettings.settings)
  const [settingsNotice, setSettingsNotice] = useState(initialSettings.notice)
  const [worldReady, setWorldReady] = useState(false)
  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next)
    setSettingsNotice(saveSettings({ getItem: (key) => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) }, next))
  }, [])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const [debugOpen, setDebugOpen] = useState(false)
  const [mapSector, setMapSector] = useState<MapSector | null>(null)
  const [mapPlayer, setMapPlayer] = useState<MapPlayer>({ x: 0, y: 1.05, z: 2, yaw: 0 })
  const [debugPosition, setDebugPosition] = useState<MapPlayer>({ x: 0, y: 1.05, z: 2, yaw: 0 })
  const [debugVisualIntervalMs, setDebugVisualIntervalMs] = useState(500)
  const [renderDiagnostics, setRenderDiagnostics] = useState<RenderDiagnostics | null>(null)
  const [frustumCullingEnabled, setFrustumCullingEnabled] = useState(true)
  const [diagnosticLayers, setDiagnosticLayers] = useState<DiagnosticLayers>(DEFAULT_DIAGNOSTIC_LAYERS)
  const [diagnosticPhysics, setDiagnosticPhysics] = useState<DiagnosticPhysics>(DEFAULT_DIAGNOSTIC_PHYSICS)
  const [diagnosticDpr, setDiagnosticDpr] = useState<number | null>(null)
  const [diagnosticShadowSize, setDiagnosticShadowSize] = useState<1024 | 2048 | null>(null)
  const [benchmarkStatus, setBenchmarkStatus] = useState('')
  const [movementScenario, setMovementScenario] = useState<MovementScenario>('idle')
  const [benchmarkActive, setBenchmarkActive] = useState(false)
  const [benchmarkSummary, setBenchmarkSummary] = useState<BenchmarkExport | null>(null)
  const benchmarkRef = useRef<BenchmarkCapture | null>(null)
  const [, setRuntimeRevision] = useState(0)
  const runtimeRef = useRef<GameRuntime | null>(null)
  if (!runtimeRef.current) runtimeRef.current = createRuntime(cameraMode, settings)
  const runtime = runtimeRef.current
  runtime.mode = cameraMode
  runtime.settings = settings
  runtime.camera.sensitivity = settings.cameraSensitivity
  runtime.debug.open = debugOpen

  const returnToMenu = useCallback(() => setScreen('menu'), [])
  const restoreGraphics = useCallback(() => {
    updateSettings({ ...settings, graphicsQuality: DEFAULT_SETTINGS.graphicsQuality, visibilityDistanceMeters: DEFAULT_SETTINGS.visibilityDistanceMeters })
    setDiagnosticLayers(DEFAULT_DIAGNOSTIC_LAYERS); setDiagnosticPhysics(DEFAULT_DIAGNOSTIC_PHYSICS)
    setDiagnosticDpr(null); setDiagnosticShadowSize(null); setFrustumCullingEnabled(true)
  }, [settings, updateSettings])
  useEffect(() => {
    if (!worldReady) { runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false; runtime.input.jumpQueued = false; runtime.debug.fly = false }
  }, [worldReady, runtime])
  useEffect(() => {
    if (screen !== 'playing') {
      runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false; runtime.input.jumpQueued = false; runtime.debug.vertical = 0
      document.exitPointerLock?.()
    }
    if (screen === 'menu') { runtime.hlod.options = { ...DEFAULT_HLOD_OPTIONS }; runtime.debug.fly = false; runtime.debug.streamingFrozen = false; runtime.debug.open = false; setDebugOpen(false) }
  }, [screen, runtime])
  useEffect(() => {
    if (screen !== 'playing') {
      setDiagnosticLayers(DEFAULT_DIAGNOSTIC_LAYERS)
      setDiagnosticPhysics(DEFAULT_DIAGNOSTIC_PHYSICS)
      setDiagnosticDpr(null)
      setDiagnosticShadowSize(null)
      benchmarkRef.current = null
      setBenchmarkStatus('')
      setBenchmarkActive(false)
      setBenchmarkSummary(null)
    }
  }, [screen])
  useEffect(() => {
    benchmarkRef.current = null
    setBenchmarkActive(false)
    setBenchmarkStatus('')
    setBenchmarkSummary(null)
  }, [settings.worldMap])
  useEffect(() => {
    let dataMode = DEFAULT_HLOD_OPTIONS.dataMode
    try { const stored = sessionStorage.getItem('buildingDataMode'); if (stored === 'binary' || stored === 'mesh') dataMode = stored } catch { /* Session storage is optional. */ }
    runtime.hlod.options = { ...DEFAULT_HLOD_OPTIONS, dataMode }; runtime.debug.fly = false; runtime.debug.vertical = 0
  }, [settings.worldMap, runtime])
  useEffect(() => {
    if (screen === 'menu') return
    let lastDebugUpdate = -Infinity
    const update = () => {
      const position = { ...runtime.player.position, yaw: runtime.vehicle.driving ? runtime.vehicle.yaw : runtime.camera.yaw }
      setMapPlayer(position)
      const now = performance.now()
      if (debugOpen && now - lastDebugUpdate >= debugVisualIntervalMs) { setDebugPosition(position); lastDebugUpdate = now }
    }
    update()
    const interval = window.setInterval(update, 100)
    return () => window.clearInterval(interval)
  }, [screen, runtime, debugOpen, debugVisualIntervalMs])
  const onSectorChange = useCallback((sector: MapSector | null) => setMapSector(sector), [])
  const lastDebugDiagnosticsAt = useRef(-Infinity)
  const onRenderDiagnostics = useCallback((stats: RenderDiagnostics) => {
    const capture = benchmarkRef.current
    if (capture) capture.latestStats = stats
    const now = performance.now()
    if (debugOpen && now - lastDebugDiagnosticsAt.current >= debugVisualIntervalMs) {
      setRenderDiagnostics(stats)
      lastDebugDiagnosticsAt.current = now
    }
  }, [debugOpen, debugVisualIntervalMs])
  const onBenchmarkFrame = useCallback((now: number) => {
    const capture = benchmarkRef.current
    if (!capture) return
    if (document.visibilityState !== 'visible') capture.invalidReason = 'A aba perdeu visibilidade'
    if (runtime.streaming.preparing > 0 || runtime.streaming.requests > 0 || runtime.teleport.status === 'preparing') capture.streamingObserved = true
    if (capture.invalidReason) {
      runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false
      benchmarkRef.current = null; setBenchmarkActive(false); setBenchmarkStatus(`Captura inválida: ${capture.invalidReason}`)
      return
    }
    if (capture.scenario && movementScenarioError(runtime, capture.scenario)) capture.invalidReason = movementScenarioError(runtime, capture.scenario)!
    if (capture.scenario) applyMovementScenario(runtime, capture.scenario, Math.max(0, (now - (capture.current?.startedAt ?? now)) / 1000), capture.lastFrame === null ? 0 : (now - capture.lastFrame) / 1000)
    if (capture.phase === 'warmup') {
      if (now < capture.phaseEndsAt) return
      capture.phase = 'collect'; capture.phaseEndsAt = now + (capture.scenario ? MOVEMENT_SCENARIOS[capture.scenario].seconds * 1000 : BENCHMARK_COLLECT_MS)
      capture.current = { targetSeconds: capture.scenario ? MOVEMENT_SCENARIOS[capture.scenario].seconds : 30, startedAt: now, endedAt: now, frames: 0, timestamps: [], frameTimes: [], drawCalls: null, triangles: null, geometryBuildMs: null }
      capture.lastFrame = null
      setBenchmarkStatus(`Coletando ${capture.scenario ? MOVEMENT_SCENARIOS[capture.scenario].seconds : 30} s · repetição ${capture.repetition}/${capture.scenario ? 1 : BENCHMARK_REPETITIONS}`)
    }
    const run = capture.current!
    if (capture.lastFrame !== null) run.frameTimes.push(now - capture.lastFrame)
    capture.lastFrame = now; run.timestamps.push(now); run.frames++; run.endedAt = now
    if (capture.scenario && now - capture.lastSampleAt >= 1000 && capture.latestStats) {
      const stats = capture.latestStats
      capture.samples.push({ at: now, position: { ...runtime.player.position }, speedKmh: stats.playerSpeedKmh, altitude: stats.playerAltitude,
        cells: stats.cellsTotal, colliders: stats.colliders, geometries: stats.geometries, textures: stats.textures, heapMiB: stats.heapMiB,
        workers: { ...stats.workers }, roadGeometryBuilds: stats.roadGeometryBuilds, buildingGeometryBuilds: stats.buildingGeometryBuilds,
        roadGeometryMs: stats.roadGeometryMs, buildingGeometryMs: stats.buildingGeometryMs,
        hlod: { ...runtime.hlod.stats, lods: [...runtime.hlod.stats.lods] },
        streaming: { loaded: runtime.streaming.loaded, preparing: runtime.streaming.preparing, unloaded: runtime.streaming.unloaded, failed: runtime.streaming.failed, pilot: runtime.streaming.pilot, pilotTotals: runtime.streaming.pilotTotals ? { ...runtime.streaming.pilotTotals } : undefined, pilotMeshIntegrations: runtime.streaming.pilotMeshIntegrations ?? 0, publication: runtime.streaming.publication ? { ...runtime.streaming.publication } : undefined,
          stages: runtime.streaming.stages ? Object.fromEntries(Object.entries(runtime.streaming.stages).map(([name, stage]) => [name, { ...stage }])) : undefined,
          deltaStats: runtime.streaming.deltaStats ? { ...runtime.streaming.deltaStats } : undefined } })
      capture.lastSampleAt = now
    }
    const spike = capture.latestStats?.frameHistory.spike
    if (capture.scenario && spike?.event && spike.at > capture.lastEventAt) {
      capture.events.push({ at: spike.at, frameMs: spike.ms, name: spike.event, cell: spike.cell ?? '', durationMs: spike.eventMs ?? 0 })
      capture.lastEventAt = spike.at
    }
    if (now < capture.phaseEndsAt) return
    run.drawCalls = capture.latestStats?.drawCallsPerFrame ?? null
    run.triangles = capture.latestStats?.trianglesPerFrame ?? null
    run.geometryBuildMs = capture.latestStats?.roadGeometryMs ?? null
    capture.runs.push(run)
    if (!capture.scenario && capture.repetition < BENCHMARK_REPETITIONS) {
      capture.repetition++; capture.phase = 'warmup'; capture.phaseEndsAt = now + BENCHMARK_WARMUP_MS
      capture.current = null; capture.lastFrame = null
      setBenchmarkStatus(`Aquecimento 5 s · repetição ${capture.repetition}/${BENCHMARK_REPETITIONS}`)
      return
    }
    const runs = capture.runs.map(summarizeFrameRun)
    const distanceMeters = movementDistance(capture.samples)
    const progressError = capture.scenario ? movementProgressError(capture.scenario, distanceMeters) : null
    const { valid, comparable, comparisonNote, invalidReason } = captureValidity(runs, progressError, capture.samples.length, capture.scenario ? MOVEMENT_SCENARIOS[capture.scenario].seconds * .7 : 0)
    const canvas = document.querySelector('canvas')
    const context3d = canvas?.getContext('webgl2')
    const rendererInfo = context3d?.getExtension('WEBGL_debug_renderer_info')
    const context = { timestamp: new Date().toISOString(), map: settings.worldMap, region: runtime.streaming.region,
      position: { ...runtime.player.position }, yaw: runtime.camera.yaw, quality: settings.graphicsQuality,
      detailedRoads: diagnosticLayers.roadsDetailed, buildingMode: runtime.hlod.options.mode, buildingDataMode: runtime.hlod.options.dataMode, publicationIntervalSeconds: runtime.debug.publicationIntervalSeconds, resolution: [window.innerWidth, window.innerHeight],
      dpr: capture.latestStats?.pixelRatio ?? window.devicePixelRatio, userAgent: navigator.userAgent,
      hardware: { cpuThreads: navigator.hardwareConcurrency, deviceMemoryGiB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
        gpu: context3d && rendererInfo ? String(context3d.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)) : 'indisponível' },
      streaming: { ...runtime.streaming }, loadingState: capture.streamingObserved ? 'streaming durante captura' : 'cenário estabilizado',
      teleportState: runtime.teleport.status, environment: 'browser gameplay', scenario: capture.scenario ?? 'A/B parado',
      scenarioSeconds: capture.scenario ? MOVEMENT_SCENARIOS[capture.scenario].seconds : 30, distanceMeters }
    setBenchmarkSummary({ context, runs, raw: capture.runs, samples: capture.scenario ? capture.samples : undefined, events: capture.scenario ? capture.events : undefined, valid, invalidReason, comparable, comparisonNote })
    setBenchmarkStatus(valid ? 'Captura concluída' : 'Captura inválida · consulte o motivo')
    runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false
    setBenchmarkActive(false); benchmarkRef.current = null
  }, [settings.worldMap, settings.graphicsQuality, diagnosticLayers.roadsDetailed, runtime])
  const startBenchmark = useCallback(() => {
    benchmarkRef.current = { phase: 'warmup', phaseEndsAt: performance.now() + BENCHMARK_WARMUP_MS, repetition: 1, runs: [], current: null, lastFrame: null, latestStats: null, invalidReason: '', streamingObserved: false, samples: [], events: [], lastEventAt: 0, lastSampleAt: 0 }
    setBenchmarkSummary(null)
    setBenchmarkActive(true)
    setBenchmarkStatus(`Aquecimento 5 s · repetição 1/${BENCHMARK_REPETITIONS}`)
  }, [])
  const startMovementBenchmark = useCallback(() => {
    const error = movementScenarioError(runtime, movementScenario)
    if (error) { setBenchmarkStatus(error); return }
    benchmarkRef.current = { phase: 'warmup', phaseEndsAt: performance.now() + BENCHMARK_WARMUP_MS, repetition: 1, runs: [], current: null, lastFrame: null, latestStats: null, invalidReason: '', streamingObserved: false, scenario: movementScenario, samples: [], events: [], lastEventAt: 0, lastSampleAt: 0 }
    setBenchmarkSummary(null); setBenchmarkActive(true); setBenchmarkStatus(`Aquecimento 5 s · ${MOVEMENT_SCENARIOS[movementScenario].label}`)
  }, [runtime, movementScenario])
  const startSilentMovementBenchmark = useCallback(() => {
    if (movementScenarioError(runtime, movementScenario)) { startMovementBenchmark(); return }
    startMovementBenchmark()
    setDebugOpen(false)
  }, [runtime, movementScenario, startMovementBenchmark])
  const stopBenchmark = useCallback(() => {
    benchmarkRef.current = null; setBenchmarkActive(false); setBenchmarkStatus('Captura interrompida')
    runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false
  }, [runtime])
  useEffect(() => {
    const hidden = () => { if (document.visibilityState !== 'visible' && benchmarkRef.current) benchmarkRef.current.invalidReason = 'A aba perdeu visibilidade' }
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [])
  const exportBenchmark = useCallback(() => {
    if (!benchmarkSummary) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(benchmarkSummary, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = `vida-caicara-benchmark-${Date.now()}.json`; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [benchmarkSummary])
  useEffect(() => {
    const keys = new Set<string>()
    const press = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (event.code === 'F3' && screen !== 'menu' && !event.repeat) {
        event.preventDefault()
        const next = !runtime.debug.open
        runtime.debug.open = next
        setDebugOpen(next)
        return
      }
      if (screen === 'map') {
        if ((event.code === 'Escape' || event.code === 'KeyM') && !event.repeat) setScreen('playing')
        return
      }
      if (screen !== 'playing' || !worldReady) return
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight'].includes(event.code)) event.preventDefault()
      keys.add(event.code)
      if (event.code === 'Space' && !event.repeat) {
        if (!runtime.debug.fly && !runtime.vehicle.driving) runtime.input.jumpQueued = true
      }
      if (event.code === 'KeyE' && !event.repeat) runtime.vehicle.command='interact'
      if (event.code === 'KeyR' && !event.repeat && debugOpen && runtime.vehicle.modelId!=='fire-helicopter') runtime.vehicle.command='upright'
      if (runtime.vehicle.driving && !event.repeat) {
        const v=runtime.vehicle
        if(event.code==='KeyI'&&v.modelId==='fire-helicopter')v.engine=v.engine==='off'||v.engine==='stopping'?'starting':'stopping'
        if(event.code==='KeyL')v.modelId==='fire-helicopter'?v.spotlight=!v.spotlight:v.headlights=!v.headlights
        if(event.code==='KeyG'&&v.modelId==='police-suv')v.lights=!v.lights
        if(event.code==='KeyH'&&v.modelId==='police-suv')v.siren=!v.siren
      }
      if (event.code === 'KeyV' && !event.repeat) setCameraMode((mode) => mode === 'third-person' ? 'first-person' : 'third-person')
      if (event.code === 'KeyM' && !event.repeat && mapSector) setScreen('map')
      if (event.code === 'KeyF' && !event.repeat && debugOpen && !runtime.vehicle.driving) {
        runtime.debug.fly = !runtime.debug.fly
        runtime.debug.vertical = 0
        setRuntimeRevision((revision) => revision + 1)
      }
      if (event.code === 'Escape' && !event.repeat) setScreen('paused')
    }
    const release = (event: KeyboardEvent) => {
      keys.delete(event.code)
    }
    const update = () => {
      if (screen !== 'playing' || !worldReady) return
      runtime.input.forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
      runtime.input.right = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
      const helicopter=runtime.vehicle.driving&&runtime.vehicle.modelId==='fire-helicopter'
      runtime.vehicle.handbrake = !helicopter&&keys.has('Space')
      runtime.vehicle.pitchInput=helicopter?runtime.input.forward:0
      runtime.vehicle.rollInput=helicopter?runtime.input.right:0
      runtime.vehicle.yawInput=helicopter?Number(keys.has('KeyQ'))-Number(keys.has('KeyF')):0
      runtime.vehicle.climbInput=helicopter?Number(keys.has('Space'))-Number(keys.has('ControlLeft')||keys.has('ControlRight')):0
      runtime.input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
      if (runtime.debug.fly) runtime.debug.vertical = Number(keys.has('Space')) - Number(keys.has('ControlLeft') || keys.has('ControlRight'))
    }
    const keydown = (event: KeyboardEvent) => { press(event); update() }
    const keyup = (event: KeyboardEvent) => { release(event); update() }
    const pointer = (event: MouseEvent) => {
      if (document.pointerLockElement) {
        runtime.camera.yaw -= event.movementX * runtime.camera.sensitivity
        runtime.camera.pitch = adjustCameraPitch(runtime.camera.pitch, event.movementY, runtime.camera.sensitivity, runtime.mode, 1, runtime.debug.fly)
      }
    }
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('mousemove', pointer)
    const clear = () => { keys.clear(); runtime.vehicle.handbrake=false;runtime.vehicle.pitchInput=0;runtime.vehicle.rollInput=0;runtime.vehicle.yawInput=0;runtime.vehicle.climbInput=0; runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false; runtime.debug.vertical = 0 }
    window.addEventListener('blur', clear)
    return () => { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('mousemove', pointer); window.removeEventListener('blur', clear); clear() }
  }, [screen, runtime, mapSector, debugOpen, worldReady])

  const startGame = () => { setSettingsOpen(false); setScreen('playing') }
  const resume = () => { setScreen('playing') }
  const pause = () => setScreen('paused')
  const toggleCamera = useCallback(() => setCameraMode((mode) => mode === 'third-person' ? 'first-person' : 'third-person'), [])
  const changeDiagnosticLayer = useCallback((layer: keyof DiagnosticLayers, enabled: boolean) => setDiagnosticLayers(current => setDiagnosticLayer(current, layer, enabled)), [])
  const changeAllVisualLayers = useCallback((enabled: boolean) => setDiagnosticLayers(allVisualLayers(enabled)), [])
  const changeDiagnosticPhysics = useCallback((setting: keyof DiagnosticPhysics, enabled: boolean) => setDiagnosticPhysics(current => ({ ...current, [setting]: enabled })), [])
  const toggleFly = useCallback(() => { runtime.debug.fly = !runtime.debug.fly; runtime.debug.vertical = 0; setRuntimeRevision(revision => revision + 1) }, [runtime])
  const changeSpeed = useCallback((speed: number) => { runtime.debug.speed = speed; setRuntimeRevision(revision => revision + 1) }, [runtime])
  const changeMinimap = useCallback((visible: boolean) => { runtime.debug.minimapVisible = visible; setRuntimeRevision(revision => revision + 1) }, [runtime])
  const requestTeleport = useCallback(() => { runtime.debug.teleportRequest++; setRuntimeRevision(revision => revision + 1) }, [runtime])
  const requestMouse = (event: PointerEvent<HTMLDivElement>) => {
    if (screen !== 'playing' || !worldReady || !(event.target instanceof HTMLCanvasElement)) return
    if (event.pointerType === 'mouse' && screen === 'playing' && !document.pointerLockElement) {
      const canvas = event.currentTarget.querySelector('canvas')
      try { void canvas?.requestPointerLock?.()?.catch(() => { /* Browser may reject focus or pointer lock. Keep the world running. */ }) }
      catch { /* Some browser hosts reject synchronously. */ }
    }
  }
  return <main className="app-shell">
    {screen === 'menu' && <div className="title-screen"><div className="title-art"><div className="sun" /><div className="ridge ridge-back" /><div className="ridge ridge-front" /><div className="shore" /><div className="title-silhouette">✦</div></div><div className="menu-content">
      <div className="brand-mark"><span className="brand-icon">V</span><span>VIDA <b>CAIÇARA</b></span></div>
      <div className="title-copy"><span className="eyebrow">LITORAL DO PARANÁ · 01</span><h1>Uma vida<br /><em>à beira-mar.</em></h1><p>Encontre seu caminho entre a serra, a cidade e o mar.</p></div>
      <div className="menu-buttons"><button className="primary-button" onClick={startGame}><span>Iniciar jornada</span><span>↗</span></button><button className="text-button" onClick={() => setSettingsOpen(true)}>Configurações <span>⌘</span></button><button className="text-button" onClick={() => setCreditsOpen(true)}>Créditos <span>＋</span></button></div>
      <div className="menu-footer"><span>PROTÓTIPO JOGÁVEL · V0.1</span><span>MATINHOS, PR</span></div>
    </div></div>}
    {screen !== 'menu' && <div className="game-stage" onPointerDown={requestMouse}>
      <WorldSession onMenu={returnToMenu} onRestoreGraphics={restoreGraphics} onReadyChange={setWorldReady} runtime={runtime} mode={cameraMode} quality={settings.graphicsQuality} paused={screen !== 'playing'} worldMap={settings.worldMap} onSectorChange={onSectorChange} diagnosticsEnabled={screen === 'playing' && (debugOpen || benchmarkActive)} onDiagnostics={onRenderDiagnostics} onBenchmarkFrame={benchmarkActive ? onBenchmarkFrame : undefined} frustumCullingEnabled={frustumCullingEnabled} diagnosticLayers={diagnosticLayers} diagnosticPhysics={diagnosticPhysics} diagnosticDpr={diagnosticDpr} diagnosticShadowSize={diagnosticShadowSize} />
      <div className="game-topbar"><div className="mini-brand"><span className="brand-icon">V</span> VIDA <b>CAIÇARA</b></div><div className="location-tag"><span className="live-dot" /> {settings.worldMap === 'litoral-conectado' ? 'LITORAL DO PARANÁ' : 'MATINHOS'} <i>•</i> {settings.worldMap === 'demo' ? 'CENÁRIO DEMONSTRATIVO' : settings.worldMap === 'litoral-conectado' ? 'GUARATUBA · MATINHOS · PONTAL · PARANAGUÁ · ILHA DO MEL · © OSM' : settings.worldMap === 'matinhos-urbano-expandido' ? <>FAIXA URBANA EXPANDIDA <i>•</i> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>© OSM</a> + Microsoft footprints</> : <>PRAIA CENTRAL · OSM <i>•</i> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>© OpenStreetMap contributors</a></>}</div><button className="pause-button" onClick={pause} aria-label="Pausar jogo">Ⅱ <span>PAUSAR</span></button></div>
      <div className="game-bottom"><div className="movement-hint">{runtime.vehicle.driving?runtime.vehicle.modelId==='fire-helicopter'?<><span>W A S D</span> inclinar <i>·</i> <span>Q/F</span> girar <i>·</i> <span>ESPAÇO/CTRL</span> subir/descer <i>·</i> <span>I</span> motor <i>·</i> <span>E</span> sair</>:<><span>W A S D</span> dirigir <i>·</i> <span>ESPAÇO</span> freio de mão <i>·</i> <span>E</span> sair</>:<><span>W A S D</span> mover <i>·</i> <span>SHIFT</span> correr <i>·</i> <span>ESPAÇO</span> pular</>}</div><div className="camera-status"><span className="camera-dot" /> {cameraMode === 'third-person' ? 'TERCEIRA PESSOA' : 'PRIMEIRA PESSOA'} <kbd>V</kbd>{mapSector && <> <kbd>M</kbd> mapa</>}</div></div>
      <div className="mobile-camera-status"><span className="camera-dot" /> {cameraMode === 'third-person' ? 'TERCEIRA PESSOA' : 'PRIMEIRA PESSOA'}</div>
      {!runtime.vehicle.driving&&<MobileControls runtime={runtime} onPause={pause} onCamera={toggleCamera} />}
      {mapSector && screen !== 'map' && <MiniMap sector={mapSector} player={mapPlayer} onOpen={() => setScreen('map')} visible={runtime.debug.minimapVisible} />}
      {screen === 'map' && mapSector && <FullMap runtime={runtime} sector={mapSector} player={{...runtime.player.position,yaw:runtime.vehicle.driving?runtime.vehicle.yaw:runtime.camera.yaw}} onClose={() => setScreen('playing')} onMapPreference={(patch)=>updateSettings({...settings,...patch})} />}
      {screen === 'playing' && <VehicleHud runtime={runtime}/>}
      {screen === 'playing' && debugOpen && <DebugPanel runtime={runtime} position={debugPosition} sector={mapSector} mode={cameraMode} renderDiagnostics={renderDiagnostics}
        frustumCullingEnabled={frustumCullingEnabled} onFrustumCulling={setFrustumCullingEnabled}
        diagnosticLayers={diagnosticLayers} onDiagnosticLayer={changeDiagnosticLayer}
        onAllVisualLayers={changeAllVisualLayers}
        diagnosticPhysics={diagnosticPhysics} onDiagnosticPhysics={changeDiagnosticPhysics}
        diagnosticDpr={diagnosticDpr} onDiagnosticDpr={setDiagnosticDpr}
        diagnosticShadowSize={diagnosticShadowSize} onDiagnosticShadowSize={setDiagnosticShadowSize}
        benchmarkStatus={benchmarkStatus} benchmarkActive={benchmarkActive} benchmarkSummary={benchmarkSummary} onStartBenchmark={startBenchmark} onStartMovementBenchmark={startMovementBenchmark} onStartSilentBenchmark={startSilentMovementBenchmark} onStopBenchmark={stopBenchmark} movementScenario={movementScenario} onMovementScenario={setMovementScenario} onExportBenchmark={exportBenchmark} visualIntervalMs={debugVisualIntervalMs} onVisualIntervalMs={setDebugVisualIntervalMs}
        onFly={toggleFly} onSpeed={changeSpeed} onMinimap={changeMinimap} onTeleport={requestTeleport} onCamera={toggleCamera} />}
      {screen === 'paused' && <div className="modal-backdrop pause-backdrop"><section className="panel pause-panel"><span className="eyebrow">MATINHOS · SUA JORNADA</span><h2>Em pausa</h2><p>Respire fundo. O mar fica por aqui.</p><button className="primary-button" onClick={resume}><span>Continuar</span><span>→</span></button><button className="text-button" onClick={() => { setScreen('menu'); document.exitPointerLock?.() }}>Voltar ao menu principal <span>↗</span></button><button className="text-button" onClick={() => setSettingsOpen(true)}>Configurações <span>＋</span></button></section></div>}
    </div>}
    {settingsNotice && screen === 'menu' && <div className="settings-notice" role="status">{settingsNotice}<button className="icon-button" aria-label="Fechar aviso" onClick={() => setSettingsNotice('')}>×</button></div>}
    {settingsOpen && <SettingsPanel settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} />}
    {creditsOpen && <div className="modal-backdrop" onClick={() => setCreditsOpen(false)}><section className="panel credits-panel" onClick={(event) => event.stopPropagation()}><button className="icon-button close-credit" onClick={() => setCreditsOpen(false)}>×</button><span className="eyebrow">UM PROJETO INDEPENDENTE</span><h2>Vida Caiçara</h2><p>Um mundo inspirado no litoral do Paraná, criado para explorar histórias, lugares e novas possibilidades.</p><p className="credits-small">Protótipo de fundação técnica · 2026<br />Feito com React, Three.js e Rapier.</p></section></div>}
  </main>
}
