export interface FrameRun {
  targetSeconds?: number
  startedAt: number
  endedAt: number
  timestamps: number[]
  frameTimes: number[]
  frames: number
  drawCalls: number | null
  triangles: number | null
  geometryBuildMs: number | null
}

export interface FrameSummary {
  frames: number
  seconds: number
  fps: number
  meanMs: number
  p95Ms: number
  p99Ms: number
  maxMs: number
  valid: boolean
  reason: string
  drawCalls: number | null
  triangles: number | null
  geometryBuildMs: number | null
  p50Ms: number; low1Fps: number; low01Fps: number
  over33Ms: number; over50Ms: number; over100Ms: number; over250Ms: number
}

export const BENCHMARK_WARMUP_MS = 5_000
export const BENCHMARK_COLLECT_MS = 30_000
export const BENCHMARK_REPETITIONS = 3

/** Sparse telemetry limits statistical comparison, never invalidates raw frames. */
export function captureValidity(runs: FrameSummary[], progressError: string | null, samples: number, recommendedSamples: number) {
  const valid = runs.every(run => run.valid) && !progressError
  return { valid, comparable: valid && samples >= recommendedSamples,
    invalidReason: valid ? '' : progressError || runs.map(run => run.reason).filter(Boolean).join('; ') || 'Captura inválida',
    comparisonNote: valid && samples < recommendedSamples ? `Telemetria por segundo esparsa: ${samples} amostras; frames brutos e percurso preservados` : '' }
}

export function percentile(values: number[], fraction: number): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1))]
}

/** Raw frame timestamps, rather than 0.5 s aggregate samples, define FPS and percentiles. */
export function summarizeFrameRun(run: FrameRun): FrameSummary {
  const seconds = (run.endedAt - run.startedAt) / 1000
  const times = run.frameTimes.filter(value => Number.isFinite(value) && value > 0)
  const frames = run.frames
  const gap = times.length ? Math.max(...times) : Infinity
  const targetSeconds = run.targetSeconds ?? 30
  const valid = seconds >= targetSeconds - .5 && frames >= 30 && times.length >= frames - 1
  const reason = valid ? '' : seconds < targetSeconds - .5 ? `Duração inferior a ${targetSeconds} s` : frames < 30 ? 'Menos de 30 frames' : 'Timestamps insuficientes'
  const slow = [...times].sort((a, b) => b - a)
  const lowFps = (fraction: number) => {
    const subset = slow.slice(0, Math.max(1, Math.ceil(slow.length * fraction)))
    return subset.length ? 1000 / (subset.reduce((sum, ms) => sum + ms, 0) / subset.length) : 0
  }
  return {
    frames, seconds, fps: seconds > 0 ? frames / seconds : 0,
    meanMs: times.length ? times.reduce((sum, value) => sum + value, 0) / times.length : 0,
    p50Ms: percentile(times, .5), p95Ms: percentile(times, .95), p99Ms: percentile(times, .99), maxMs: gap,
    low1Fps: lowFps(.01), low01Fps: lowFps(.001),
    over33Ms: times.filter(ms => ms > 33.3).length, over50Ms: times.filter(ms => ms > 50).length,
    over100Ms: times.filter(ms => ms > 100).length, over250Ms: times.filter(ms => ms > 250).length,
    valid, reason, drawCalls: run.drawCalls, triangles: run.triangles, geometryBuildMs: run.geometryBuildMs,
  }
}
