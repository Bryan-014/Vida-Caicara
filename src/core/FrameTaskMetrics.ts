export interface FrameTaskMetric { calls: number; totalMs: number; maxMs: number }
const totals = new Map<string, FrameTaskMetric>()

export function measureFrameTask<T>(name: string, enabled: boolean, callback: () => T): T {
  if (!enabled) return callback()
  const started = performance.now()
  try { return callback() }
  finally {
    const duration = performance.now() - started
    const metric = totals.get(name) ?? { calls: 0, totalMs: 0, maxMs: 0 }
    metric.calls++; metric.totalMs += duration; metric.maxMs = Math.max(metric.maxMs, duration)
    totals.set(name, metric)
  }
}

export function consumeFrameTaskMetrics(): Record<string, FrameTaskMetric> {
  const snapshot = Object.fromEntries([...totals].map(([name, metric]) => [name, { ...metric }]))
  totals.clear()
  return snapshot
}

export function resetFrameTaskMetrics() { totals.clear() }
