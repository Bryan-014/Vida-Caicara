// Development-only, full GameWorld comparison. Does not modify persisted player settings.
import { StrictMode, useCallback, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { GameWorld, type RenderDiagnostics } from '../../src/core/GameWorld'
import { createRuntime } from '../../src/core/input/runtime'
import { DEFAULT_SETTINGS, type WorldMapId } from '../../src/shared/types/game'
import type { MapSector } from '../../src/core/world/MapData'
import { sampleTerrainElevation } from '../../src/core/world/MapData'
import { DEFAULT_HLOD_OPTIONS } from '../../src/core/world/Hlod'

const scenarios = ['A-solo', 'B-caminhada', 'C-100m', 'D-500m', 'E-1000m', 'E-3000m', 'F-vertical', 'G-horizonte', 'H-rapido']
function Benchmark() {
  const [map, setMap] = useState<WorldMapId>('matinhos-urbano-expandido')
  const [scenario, setScenario] = useState('A-solo')
  const [running, setRunning] = useState(false), [status, setStatus] = useState('Pronto')
  const [results, setResults] = useState<object[]>([])
  const runtime = useRef(createRuntime('third-person', { ...DEFAULT_SETTINGS, worldMap: map, visibilityDistanceMeters: 6500 })).current
  const sector = useRef<MapSector | null>(null)
  const capture = useRef<{ mode: number; rep: number; start: number; samples: RenderDiagnostics[]; rows: object[] } | null>(null)
  const onSectorChange = useCallback((s: MapSector | null) => { sector.current = s }, [])
  const started = useRef(performance.now()), loadTime = useRef<number | null>(null)
  function resetPose() {
    const s = sector.current
    if (!s) return
    runtime.input.forward = 0; runtime.input.right = 0; runtime.debug.vertical = 0
    runtime.debug.fly = scenario !== 'A-solo' && scenario !== 'B-caminhada'
    const [x, north] = s.spawn ?? [0, 0]
    const altitude = scenario === 'C-100m' ? 100 : scenario === 'D-500m' ? 500 : scenario === 'E-3000m' ? 3000 : scenario === 'A-solo' || scenario === 'B-caminhada' ? 2 : 1000
    runtime.debug.teleportPosition = [x, (sampleTerrainElevation(s.terrain, x, north) ?? 0) + altitude, -north]
    runtime.debug.teleportRequest++
    runtime.camera.yaw = 0; runtime.camera.pitch = scenario === 'F-vertical' ? -Math.PI / 2 + 0.01 : scenario === 'G-horizonte' ? 0 : -0.18
    runtime.debug.speed = scenario === 'H-rapido' ? 50 : 1
  }
  function start() {
    runtime.hlod.options = { ...DEFAULT_HLOD_OPTIONS, legacy: true }
    resetPose(); setResults([])
    capture.current = { mode: 0, rep: 1, start: performance.now(), samples: [], rows: [] }
    setRunning(true); setStatus('Anterior · repetição 1 · aquecimento 5 s')
  }
  function collect(stats: RenderDiagnostics) {
    if (loadTime.current === null) loadTime.current = performance.now() - started.current
    const c = capture.current
    if (!c) return
    const t = (performance.now() - c.start) / 1000
    if (scenario === 'H-rapido') { runtime.camera.yaw = t * 0.6; runtime.input.forward = 1 }
    if (scenario === 'B-caminhada') runtime.input.forward = 1
    if (t < 5) return
    c.samples.push(stats)
    setStatus(`${c.mode ? 'HLOD' : 'Anterior'} · repetição ${c.rep} · coleta ${Math.min(10, Math.floor(t - 5))}/10 s`)
    if (t < 15) return
    const avg = (f: (s: RenderDiagnostics) => number) => c.samples.reduce((v, s) => v + f(s), 0) / c.samples.length
    const row = { map, scenario, mode: c.mode ? 'hlod' : 'legacy', repetition: c.rep,
      sampleCount: c.samples.length, sufficient: c.samples.length >= 15, fps: avg(s => s.fpsAverage), minFps: Math.min(...c.samples.map(s => s.fpsMinimum)),
      frameMs: avg(s => s.frameTimeMs), p95WindowMeanMs: avg(s => s.frameTimeP95Ms), maxMs: Math.max(...c.samples.map(s => s.frameTimeMaxMs)),
      calls: avg(s => s.drawCallsPerFrame), triangles: avg(s => s.trianglesPerFrame), geometries: avg(s => s.geometries),
      lods: [0,1,2,3].map(i => avg(s => s.hlod?.lods[i] ?? 0)), proxies: avg(s => s.hlod?.proxies ?? 0), hlodMs: avg(s => s.hlod?.updateMs ?? 0),
      transitions: stats.hlod?.transitions, buildMs: stats.hlod?.buildMs, loadTimeMs: loadTime.current, cpuSubmitMs: avg(s => s.cpuRenderSubmitMs),
      pixelRatio: stats.pixelRatio, viewport: [1280,720], visibility: 6500, quality: 'balanced', shadows: 1024, f3: false,
      position: { ...runtime.player.position }, yaw: runtime.camera.yaw, pitch: runtime.camera.pitch,
      userAgent: navigator.userAgent, samples: c.samples }
    c.rows.push(row); setResults([...c.rows])
    if (c.rep < 3) c.rep++
    else if (c.mode === 0) { c.mode = 1; c.rep = 1; runtime.hlod.options.legacy = false }
    else { capture.current = null; runtime.input.forward = 0; setRunning(false); setStatus('Concluído · 6 capturas'); return }
    resetPose(); c.start = performance.now(); c.samples = []
  }
  return <><div id="controls">
    <label>Mapa <select disabled={running} value={map} onChange={e => { setMap(e.target.value as WorldMapId); started.current = performance.now(); loadTime.current = null }}><option value="matinhos-urbano-expandido">Faixa Expandida</option><option value="matinhos-praia-central">Praia Central</option><option value="demo">Demonstração</option></select></label>
    <label>Cenário <select disabled={running} value={scenario} onChange={e => setScenario(e.target.value)}>{scenarios.map(s => <option key={s}>{s}</option>)}</select></label>
    <button disabled={running} onClick={start}>Comparar anterior × HLOD · 3 repetições</button><span role="status">{status}</span>
  </div><div id="scene"><GameWorld key={map} runtime={runtime} mode="third-person" quality="balanced" paused={false} worldMap={map} diagnosticsEnabled onDiagnostics={collect} diagnosticDpr={1} onSectorChange={onSectorChange} /></div>
    <details><summary>Resultados JSON completos</summary><pre id="results">{JSON.stringify(results, null, 2)}</pre></details>
    <pre id="summary">{JSON.stringify(results.map(({ samples, ...row }: any) => row), null, 2)}</pre>
  </>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Benchmark /></StrictMode>)
