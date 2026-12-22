import type { DemPage } from './DemStreaming'
import type { MapSector } from './MapData'
import { TerritoryDeltaRegistry } from './TerritoryDeltas'

export const STREAM_CATEGORIES = ['buildings', 'roads', 'vegetation', 'pointsOfInterest'] as const
export type StreamCategory = typeof STREAM_CATEGORIES[number]
export interface StreamResource {
  id: string; cell: string; category: StreamCategory; path: string; bytes: number; count: number; sha256?: string
  bounds: [number, number, number, number]
}
export interface StreamingManifest {
  sourceSha256?: string
  treePilot?: { version: 1; seed: 'fnv1a-lcg-v1'; sourceSha256: string }
  terrainPages?: DemPage[]
  sectors?: Array<{id:string;regionId:string;bounds:[number,number,number,number];neighbors:string[]}>
  version: 1; sectorId: string; regionId: string; coordinateSystem: 'EPSG:31982'
  globalOrigin: [number, number]; cellMeters: 800
  base: { path: string; bytes: number }; resources: StreamResource[]
}
export type ResourceState = 'unloaded' | 'requested' | 'loading' | 'preparing' | 'available' | 'failed'
export interface StreamBudget { resources: number; estimatedBytes: number; concurrent: number; preparationsPerTick: number; preparationMs?: number }
export const LOW_STREAM_BUDGET: StreamBudget = { resources: 72, estimatedBytes: 24 * 1024 * 1024, concurrent: 2, preparationsPerTick: 4, preparationMs: 3 }
export type ResourcePayload = { category: StreamCategory; features: MapSector[StreamCategory]; treePilot?: { version: 1; positions: [number, number][] } }
export interface StreamEntry { resource: StreamResource; state: ResourceState; payload?: ResourcePayload; controller?: AbortController; error?: string; attempts?: number; retryAt?: number }
export function validateStreamingManifest(value: unknown, expectedId: string): asserts value is StreamingManifest {
  const m = value as StreamingManifest
  const path = (s: unknown) => typeof s === 'string' && /^[a-zA-Z0-9_-]+\.json$/.test(s)
  if (!m || m.version !== 1 || m.sectorId !== expectedId || m.coordinateSystem !== 'EPSG:31982' || m.cellMeters !== 800 ||
      !Array.isArray(m.globalOrigin) || m.globalOrigin.length !== 2 || !m.globalOrigin.every(Number.isFinite) ||
      !m.base || !path(m.base.path) || !Number.isFinite(m.base.bytes) || m.base.bytes <= 0 || !Array.isArray(m.resources)) throw Error('Manifesto territorial inválido')
  const ids = new Set<string>()
  for (const r of m.resources) {
    if (!r || typeof r.id !== 'string' || ids.has(r.id) || typeof r.cell !== 'string' || !STREAM_CATEGORIES.includes(r.category) || !path(r.path) ||
        !Number.isInteger(r.bytes) || r.bytes <= 0 || !Number.isInteger(r.count) || r.count < 0 ||
        (r.sha256 !== undefined && !/^[a-f0-9]{64}$/.test(r.sha256)) ||
        !Array.isArray(r.bounds) || r.bounds.length !== 4 || !r.bounds.every(Number.isFinite) || r.bounds[0] > r.bounds[2] || r.bounds[1] > r.bounds[3]) throw Error('Recurso territorial inválido')
    ids.add(r.id)
  }
  if (m.treePilot && (m.treePilot.version !== 1 || m.treePilot.seed !== 'fnv1a-lcg-v1' || m.treePilot.sourceSha256 !== m.sourceSha256)) throw Error('Piloto de vegetação incompatível')
}
export function distanceToResource(r: StreamResource, p: { x: number; z: number }) {
  const [x0, n0, x1, n1] = r.bounds
  return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(n0 + p.z, 0, -p.z - n1))
}
/** Physics selection depends on the player/target, never on camera frustum. */
export function selectStreamResources(manifest: StreamingManifest, player: { x: number; z: number }, velocity: { x: number; z: number }, radius: number, target?: { x: number; z: number }, resident = new Set<string>(), options: { altitude?: number; preparationSeconds?: number } = {}) {
  const speed = Math.hypot(velocity.x, velocity.z)
  const lookahead = Math.min(8, Math.max(1.5, options.preparationSeconds ?? 3) + speed / 35)
  const predicted = { x: player.x + Math.max(-2400, Math.min(2400, velocity.x * lookahead)), z: player.z + Math.max(-2400, Math.min(2400, velocity.z * lookahead)) }
  // Residency must not depend on camera orientation: under a bounded budget,
  // rotating in place otherwise evicts and rebuilds pages on every turn.
  const visibleRadius = Math.min(radius * 1.5, radius + Math.max(0, options.altitude ?? 0) * .3)
  return manifest.resources.map(resource => {
    const d = distanceToResource(resource, player), t = target ? distanceToResource(resource, target) : Infinity
    const essential = resource.category === 'buildings' && Math.min(d, t) < 240
    const ahead = distanceToResource(resource, predicted)
    return { resource, essential, score: target && resource.category==='buildings' && t<240 ? -2e6+t : essential ? -1e6+d : Math.min(d, t, ahead + 100) }
  }).filter(r => r.essential || r.score < visibleRadius + (resident.has(r.resource.id) ? 160 : 0)).sort((a, b) => a.score - b.score || a.resource.id.localeCompare(b.resource.id)).map(r => r.resource.id)
}
/** Bounded resident CPU working set. GPU ownership remains with mounted renderers.
 * Budgets reserve bytes before requesting (4× JSON is an explicitly approximate heap allowance).
 * Late callbacks are discarded by controller identity, including loaders ignoring abort.
 */
export class WorldStreamCache {
  readonly entries: Map<string, StreamEntry>
  revision = 0
  private desired = new Set<string>()
  private pending = 0
  private disposed = false
  readonly deltas: TerritoryDeltaRegistry
  private treePilotActive: boolean
  constructor(manifest: StreamingManifest, readonly budget: StreamBudget, private load: (r: StreamResource, signal: AbortSignal) => Promise<ResourcePayload>) {
    for (const n of Object.values(budget)) if (!Number.isFinite(n) || n <= 0) throw Error('Orçamento territorial inválido')
    this.treePilotActive = manifest.treePilot?.version === 1
    this.deltas = new TerritoryDeltaRegistry(manifest.resources, manifest.sourceSha256 ?? String(manifest.version), manifest.treePilot?.sourceSha256)
    this.entries = new Map(manifest.resources.map(resource => [resource.id, { resource, state: 'unloaded' }]))
  }
  reconcile(priority: string[]) {
    if (this.disposed) return
    let bytes = 0
    const selected: string[] = []
    for (const id of priority) {
      const e = this.entries.get(id)
      if (!e || selected.includes(id)) continue
      const cost = e.resource.bytes * 4
      if (selected.length >= this.budget.resources || bytes + cost > this.budget.estimatedBytes) continue
      selected.push(id); bytes += cost
    }
    this.desired = new Set(selected)
    for (const [id, e] of this.entries) if (!this.desired.has(id) && e.state !== 'unloaded') this.release(e)
    for (const id of selected) {
      const e = this.entries.get(id)!
      if (e.state === 'unloaded') e.state = 'requested'
      if (e.state === 'failed' && (e.attempts ?? 0) < 3 && performance.now() >= (e.retryAt ?? 0)) e.state = 'requested'
    }
    for (const id of selected) {
      if (this.pending >= this.budget.concurrent) break
      const e = this.entries.get(id)!
      if (e.state !== 'requested') continue
      const controller = new AbortController()
      e.controller = controller; e.state = 'loading'; e.attempts = (e.attempts ?? 0) + 1; this.pending++
      Promise.resolve().then(() => this.load(e.resource, controller.signal)).then(payload => {
        if (this.disposed || controller.signal.aborted || e.controller !== controller) return
        if (payload.category !== e.resource.category || !Array.isArray(payload.features) || payload.features.length !== e.resource.count) throw Error('Conteúdo territorial incompatível')
        if (this.treePilotActive && e.resource.category === 'vegetation' && (payload.treePilot?.version !== 1 || !Array.isArray(payload.treePilot.positions) || !payload.treePilot.positions.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)))) throw Error('Página de árvores incompatível')
        e.payload = payload; e.state = 'preparing'; e.error = undefined; e.retryAt = undefined
      }).catch(error => {
        if (!controller.signal.aborted && e.controller === controller && !this.disposed) { e.state = 'failed'; e.error = String(error); e.retryAt = performance.now() + Math.min(8000, 1000 * 2 ** ((e.attempts ?? 1) - 1)); this.revision++ }
      }).finally(() => { this.pending-- })
    }
  }
  prepare() {
    let count = 0
    const started = performance.now()
    for (const id of this.desired) {
      if (count >= this.budget.preparationsPerTick || count > 0 && performance.now() - started >= (this.budget.preparationMs ?? Infinity)) break
      const e = this.entries.get(id)!
      if (e.state === 'preparing') { e.state = 'available'; this.deltas.add(e.resource, e.payload!); this.revision++; count++ }
    }
  }
  private release(e: StreamEntry) {
    if (e.state === 'available') this.deltas.remove(e.resource.id)
    e.controller?.abort(); e.controller = undefined; e.payload = undefined; e.error = undefined; e.attempts = undefined; e.retryAt = undefined; e.state = 'unloaded'; this.revision++
  }
  collisionDataReady(position: { x: number; z: number }) {
    return [...this.entries.values()].every(e => e.resource.category !== 'buildings' || distanceToResource(e.resource, position) >= 240 || e.state === 'available')
  }
  compose(base: MapSector): MapSector {
    const result = { ...base }
    for (const category of STREAM_CATEGORIES) {
      const value = this.deltas.category(category)
      Object.assign(result, { [category]: value.features })
      if (category === 'vegetation' && this.treePilotActive) result.preparedTrees = value.trees
    }
    return result
  }
  stats() {
    const entries = [...this.entries.values()]
    return {
      loaded: entries.filter(e => e.state === 'available').length,
      preparing: entries.filter(e => ['requested', 'loading', 'preparing'].includes(e.state)).length,
      unloaded: entries.filter(e => e.state === 'unloaded').length,
      failed: entries.filter(e => e.state === 'failed').length,
      estimatedBytes: entries.filter(e => e.state !== 'unloaded').reduce((n, e) => n + e.resource.bytes * 4, 0),
      requests: this.pending,
    }
  }
  dispose() { this.disposed = true; this.desired.clear(); for (const e of this.entries.values()) this.release(e); this.deltas.clear() }
}

export interface StreamingRuntime {
  active: boolean; loaded: number; preparing: number; unloaded: number; failed: number; estimatedBytes: number; requests: number
  region: string; cell: string; preparationMs: number; gateReason:string
  lastEvent?: { name: string; cell: string; durationMs: number; at: number }
  roadReady: Set<string>
  pilot?: { source: string; readMs: number; inflateMs: number; decodeMs: number; totalMs: number; bytes: number; transferBytes: number; fallback?: string }
  pilotTotals?: { pages: number; meshGroups: number; readMs: number; inflateMs: number; decodeMs: number; totalMs: number; bytes: number; transferBytes: number; fallbacks: number }
  pilotMeshIntegrations?: number
  publicationIntervalSeconds?: number
  publication?: { count: number; composeMs: number; lastAt: number; commits: number; commitMs: number; maxCommitMs: number; recentCommitMs: number }
  stages?: Record<string, { count: number; totalMs: number; maxMs: number; lastMs: number }>
  deltaStats?: { added: number; removed: number; lastBatch: number; lastCells: number }
  canEnter?: (p: { x: number; z: number }, fly: boolean) => boolean
}
export const emptyStreamingRuntime = (): StreamingRuntime => ({ active: false, loaded: 0, preparing: 0, unloaded: 0, failed: 0, estimatedBytes: 0, requests: 0, region: '', cell: '', preparationMs: 0, gateReason:'', roadReady:new Set() })
export function recordStreamingStage(streaming: StreamingRuntime, name: string, durationMs: number) {
  if (!Number.isFinite(durationMs) || durationMs < 0) return
  const stages = streaming.stages ??= {}
  const stage = stages[name] ??= { count: 0, totalMs: 0, maxMs: 0, lastMs: 0 }
  stage.count++; stage.totalMs += durationMs; stage.maxMs = Math.max(stage.maxMs, durationMs); stage.lastMs = durationMs
}

