import { percentile } from './FrameBenchmark'

export interface FrameSpike { ms: number; at: number; event?: string; cell?: string; eventMs?: number }
export interface FrameHistorySnapshot {
  samples: number[]; p50Ms: number; p95Ms: number; p99Ms: number
  low1Fps: number; low01Fps: number; maxMs: number
  over33Ms: number; over50Ms: number; over100Ms: number; over250Ms: number
  spike: FrameSpike | null
}

/** Rolling visible-tab window. Counts and lows use the same raw frame sample set. */
export class FrameHistory {
  private frames: { ms: number; at: number }[] = []
  private latestSpike: FrameSpike | null = null
  add(ms: number, at: number, event?: { name: string; cell: string; durationMs: number; at: number }) {
    if (!Number.isFinite(ms) || ms <= 0) return
    this.frames.push({ ms, at })
    while (this.frames.length && this.frames[0].at < at - 30_000) this.frames.shift()
    if (ms > 50) this.latestSpike = { ms, at, ...(event && at - event.at < 500 ? { event: event.name, cell: event.cell, eventMs: event.durationMs } : {}) }
  }
  clear() { this.frames = []; this.latestSpike = null }
  snapshot(): FrameHistorySnapshot {
    const values = this.frames.map(frame => frame.ms)
    const slow = [...values].sort((a, b) => b - a)
    const low = (fraction: number) => {
      const count = Math.max(1, Math.ceil(slow.length * fraction))
      const chosen = slow.slice(0, count)
      return chosen.length ? 1000 / (chosen.reduce((sum, ms) => sum + ms, 0) / chosen.length) : 0
    }
    return { samples: values.slice(-240), p50Ms: percentile(values, .5), p95Ms: percentile(values, .95), p99Ms: percentile(values, .99),
      low1Fps: low(.01), low01Fps: low(.001), maxMs: slow[0] ?? 0,
      over33Ms: values.filter(ms => ms > 33.3).length, over50Ms: values.filter(ms => ms > 50).length,
      over100Ms: values.filter(ms => ms > 100).length, over250Ms: values.filter(ms => ms > 250).length,
      spike: this.latestSpike }
  }
}
