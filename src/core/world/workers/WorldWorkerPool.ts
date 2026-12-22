import type { RoadMeshInput, RoadMeshResult } from '../RoadMeshData'
import type { MapTerrain } from '../MapData'
const MAX_WORKER_DEM_TILES = 64
function roadTerrainBase(terrain: MapTerrain): MapTerrain {
  const { detailTiles: _detailTiles, surfacePositions: _surfacePositions, oceanMask: _oceanMask, ...base } = terrain
  return base
}
function roadTerrainTiles(terrain: MapTerrain | undefined, roads: RoadMeshInput['roads']) {
  const result: [string, MapTerrain][] = []
  if (!terrain?.detailTiles || !roads.length) return result
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const road of roads) for (const [x, y] of road.centerline) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  // Road surfaces, sidewalks and junction patches stay within this halo.
  for (const [key, tile] of terrain.detailTiles) if (tile.maxEast >= minX - 100 && tile.minEast <= maxX + 100 &&
    tile.maxNorth >= minY - 100 && tile.minNorth <= maxY + 100) result.push([key, tile])
  return result
}
export function validRoadMeshResult(value: unknown): value is RoadMeshResult {
  return Array.isArray(value) && value.every(layer => layer && typeof layer.color === 'string' &&
    ['road','roadHex','roadPavers','roadConcrete','roadEarth','detail'].includes(layer.finish) &&
    layer.positions instanceof Float32Array && layer.normals instanceof Float32Array &&
    layer.positions.length > 0 && layer.positions.length % 9 === 0 && layer.normals.length === layer.positions.length &&
    layer.positions.every(Number.isFinite) && layer.normals.every(Number.isFinite))
}
interface Job { id: number; key: object; input: RoadMeshInput; priority: number; demSignature: string; queuedAt: number; startedAt?: number; resolve: (value: RoadMeshResult) => void; reject: (error: Error) => void; cancelled: boolean }
export class WorldWorkerPool {
  private nextId = 1
  private queue: Job[] = []
  private jobs = new Map<object, Job>()
  private slots: { worker: Worker; job?: Job; firstResponse: boolean; terrainBaseKey?: string; terrainTiles: Map<string, number>; neighborhoods: Set<string> }[] = []
  private identities = new WeakMap<object, number>()
  private nextIdentity = 1
  completed = 0; cpuMs = 0; transferredBytes = 0
  created = 0; terminated = 0; cancelled = 0; discarded = 0; queueWaitMs = 0; queueStarts = 0; postMessageMs = 0; firstResponseOverheadMs = 0
  terrainBaseSends = 0; terrainTileSends = 0; terrainBytesEstimated = 0
  responseDeliveryMs = 0; responseDeliveryMaxMs = 0; responseDeliveries = 0
  private meanJobMs = 0
  constructor(private factory: () => Worker, private concurrency = 2, private maxQueued = 64) {}
  private identity(value: object | undefined): number {
    if (!value) return 0
    let id = this.identities.get(value)
    if (!id) { id = this.nextIdentity++; this.identities.set(value, id) }
    return id
  }
  submit(key: object, input: RoadMeshInput, priority: number, resolve: Job['resolve'], reject: Job['reject'], demSignature = '') {
    if (this.jobs.has(key)) return () => this.cancel(key)
    const job: Job = { id: this.nextId++, key, input, priority, demSignature, queuedAt: performance.now(), resolve, reject, cancelled: false }
    if (this.queue.length >= this.maxQueued) { reject(Error('Fila viária cheia')); return () => {} }
    this.jobs.set(key, job); this.queue.push(job); this.pump()
    return () => this.cancel(key)
  }
  private cancel(key: object) {
    const job = this.jobs.get(key)
    if (!job) return
    job.cancelled = true; this.cancelled++; this.jobs.delete(key)
    this.queue = this.queue.filter(item => item !== job)
    const slot = this.slots.find(item => item.job === job)
    if (slot) {
      const elapsed = performance.now() - (job.startedAt ?? performance.now())
      // Let an almost finished job run, or keep the worker warm when no replacement is queued.
      const nearCompletion = this.meanJobMs > 0 && elapsed >= this.meanJobMs * .7
      if (this.queue.some(item => item.priority < job.priority) && !nearCompletion) {
        slot.worker.terminate(); this.terminated++; this.discarded++
        this.slots = this.slots.filter(item => item !== slot); this.pump()
      }
    }
  }
  private pump() {
    this.queue.sort((a,b) => a.priority-b.priority || a.id-b.id)
    while (this.queue.length) {
      let slot = this.slots.find(item => !item.job)
      if (!slot && this.slots.length < this.concurrency) {
        const worker = this.factory(); this.created++; slot = { worker, firstResponse: true, terrainTiles: new Map(), neighborhoods: new Set() }; this.slots.push(slot)
        const own = slot
        worker.onmessage = event => {
          const job = own.job
          if (!job || event.data.id !== job.id) return
          own.job = undefined; if (this.jobs.get(job.key) === job) this.jobs.delete(job.key)
          if (job.cancelled) this.discarded++
          if (Number.isFinite(event.data.cpuMs) && event.data.cpuMs >= 0) this.meanJobMs = this.meanJobMs ? this.meanJobMs * .8 + event.data.cpuMs * .2 : event.data.cpuMs
          if (own.firstResponse) {
            // Includes module start, dispatch and transfer, so it is an upper bound on startup.
            this.firstResponseOverheadMs += Math.max(0, performance.now() - (job.startedAt ?? performance.now()) - (event.data.cpuMs ?? 0))
            own.firstResponse = false
          }
          if (!job.cancelled) {
            if (event.data.error) job.reject(Error(event.data.error))
            else if (!validRoadMeshResult(event.data.result)) job.reject(Error(`Worker viário ${job.id}: buffers inválidos`))
            else { this.completed++; this.cpuMs += event.data.cpuMs; this.transferredBytes += event.data.result.reduce((sum: number,l: RoadMeshResult[number])=>sum+l.positions.byteLength+l.normals.byteLength,0)
              const deliveredAt = performance.now(); job.resolve(event.data.result)
              const duration = performance.now() - deliveredAt; this.responseDeliveries++; this.responseDeliveryMs += duration; this.responseDeliveryMaxMs = Math.max(this.responseDeliveryMaxMs, duration) }
          }
          this.pump()
        }
        worker.onerror = event => {
          const job = own.job; own.job = undefined
          if(job) { this.jobs.delete(job.key); if(!job.cancelled) job.reject(Error(event.message)) }
          worker.terminate(); this.terminated++; this.slots = this.slots.filter(s=>s!==own); this.pump()
        }
      }
      if (!slot) return
      slot.job = this.queue.shift()!
      slot.job.startedAt = performance.now(); this.queueWaitMs += slot.job.startedAt - slot.job.queuedAt; this.queueStarts++
      try {
        const job = slot.job
        const terrainBaseKey = String(this.identity(job.input.terrain))
        const needsDetails = job.input.lod === 'near' && job.input.options.roadsDetailed
        const needsPatches = job.input.lod === 'near' && job.input.options.roadJunctions
        const neighborhoodKey = `${this.identity(job.input.neighborhood)}:${Number(needsDetails)}:${Number(needsPatches)}`
        const sendTerrainBase = slot.terrainBaseKey !== terrainBaseKey
        const sendNeighborhood = !slot.neighborhoods.has(neighborhoodKey)
        const { roads, lod, quality, options, terrain, neighborhood } = job.input
        if (sendTerrainBase) slot.terrainTiles.clear()
        const activeTiles = roadTerrainTiles(terrain, roads)
        const changedTiles = activeTiles.filter(([key, tile]) => slot.terrainTiles.get(key) !== this.identity(tile))
        const payload = { id: job.id, terrainBaseKey, neighborhoodKey, input: { roads, lod, quality, options },
          ...(sendTerrainBase ? { terrainBase: terrain ? roadTerrainBase(terrain) : undefined } : {}),
          terrainTileKeys: activeTiles.map(([key]) => key),
          ...(changedTiles.length ? { terrainTiles: changedTiles } : {}),
          ...(sendNeighborhood ? { neighborhood: { buildings: needsDetails ? neighborhood.buildings : [], water: needsDetails ? neighborhood.water : [], junctions: needsDetails ? neighborhood.junctions : new Set<string>(), patches: needsPatches ? neighborhood.patches : [] } } : {}) }
        const before = performance.now(); slot.worker.postMessage(payload); this.postMessageMs += performance.now() - before
        if (sendTerrainBase && terrain) { this.terrainBaseSends++; this.terrainBytesEstimated += terrain.elevationMeters.length * 8 }
        this.terrainTileSends += changedTiles.length
        this.terrainBytesEstimated += changedTiles.reduce((bytes, [, tile]) => bytes + tile.elevationMeters.length * 8, 0)
        slot.terrainBaseKey = terrainBaseKey
        for (const [key, tile] of changedTiles) {
          slot.terrainTiles.delete(key); slot.terrainTiles.set(key, this.identity(tile))
          if (slot.terrainTiles.size > MAX_WORKER_DEM_TILES) slot.terrainTiles.delete(slot.terrainTiles.keys().next().value!)
        }
        if (sendNeighborhood) { slot.neighborhoods.add(neighborhoodKey); if (slot.neighborhoods.size > 16) slot.neighborhoods.delete(slot.neighborhoods.values().next().value!) }
      }
      catch(error) { const job=slot.job;slot.job=undefined;this.jobs.delete(job.key);job.reject(error as Error) }
    }
  }
  get pending() { return this.jobs.size }
  dispose() { for(const slot of this.slots) { slot.worker.terminate(); this.terminated++ } this.slots=[];this.queue=[];this.jobs.clear() }
}
let pool: WorldWorkerPool | undefined
let users = 0
export function worldWorkerStats() { return { pending: pool?.pending ?? 0, completed: pool?.completed ?? 0, cpuMs: pool?.cpuMs ?? 0, transferredBytes: pool?.transferredBytes ?? 0,
  created: pool?.created ?? 0, terminated: pool?.terminated ?? 0, cancelled: pool?.cancelled ?? 0, discarded: pool?.discarded ?? 0,
  queueWaitMs: pool?.queueWaitMs ?? 0, queueStarts: pool?.queueStarts ?? 0, postMessageMs: pool?.postMessageMs ?? 0, firstResponseOverheadMs: pool?.firstResponseOverheadMs ?? 0,
  terrainBaseSends: pool?.terrainBaseSends ?? 0, terrainTileSends: pool?.terrainTileSends ?? 0, terrainBytesEstimated: pool?.terrainBytesEstimated ?? 0,
  responseDeliveries: pool?.responseDeliveries ?? 0, responseDeliveryMs: pool?.responseDeliveryMs ?? 0, responseDeliveryMaxMs: pool?.responseDeliveryMaxMs ?? 0 } }
export function acquireWorldWorkers() {
  pool ??= new WorldWorkerPool(() => new Worker(new URL('./WorldWorker.ts', import.meta.url), { type: 'module' }))
  users++
  return { pool, release: () => { users--;queueMicrotask(()=>{if(!users){pool?.dispose();pool=undefined}}) } }
}
