import type { RoadMeshInput, RoadMeshResult } from '../RoadMeshData'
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
  private slots: { worker: Worker; job?: Job; firstResponse: boolean; terrainKey?: string; neighborhoods: Set<string> }[] = []
  private identities = new WeakMap<object, number>()
  private nextIdentity = 1
  completed = 0; cpuMs = 0; transferredBytes = 0
  created = 0; terminated = 0; cancelled = 0; discarded = 0; queueWaitMs = 0; queueStarts = 0; postMessageMs = 0; firstResponseOverheadMs = 0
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
        const worker = this.factory(); this.created++; slot = { worker, firstResponse: true, neighborhoods: new Set() }; this.slots.push(slot)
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
            else { this.completed++; this.cpuMs += event.data.cpuMs; this.transferredBytes += event.data.result.reduce((sum: number,l: RoadMeshResult[number])=>sum+l.positions.byteLength+l.normals.byteLength,0); job.resolve(event.data.result) }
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
        const terrainKey = `${this.identity(job.input.terrain)}:${job.demSignature}`
        const needsDetails = job.input.lod === 'near' && job.input.options.roadsDetailed
        const needsPatches = job.input.lod === 'near' && job.input.options.roadJunctions
        const neighborhoodKey = `${this.identity(job.input.neighborhood)}:${Number(needsDetails)}:${Number(needsPatches)}`
        const sendTerrain = slot.terrainKey !== terrainKey
        const sendNeighborhood = !slot.neighborhoods.has(neighborhoodKey)
        const { roads, lod, quality, options, terrain, neighborhood } = job.input
        const payload = { id: job.id, terrainKey, neighborhoodKey, input: { roads, lod, quality, options },
          ...(sendTerrain ? { terrain } : {}),
          ...(sendNeighborhood ? { neighborhood: { buildings: needsDetails ? neighborhood.buildings : [], water: needsDetails ? neighborhood.water : [], junctions: needsDetails ? neighborhood.junctions : new Set<string>(), patches: needsPatches ? neighborhood.patches : [] } } : {}) }
        const before = performance.now(); slot.worker.postMessage(payload); this.postMessageMs += performance.now() - before
        if (sendTerrain) slot.terrainKey = terrainKey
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
  queueWaitMs: pool?.queueWaitMs ?? 0, queueStarts: pool?.queueStarts ?? 0, postMessageMs: pool?.postMessageMs ?? 0, firstResponseOverheadMs: pool?.firstResponseOverheadMs ?? 0 } }
export function acquireWorldWorkers() {
  pool ??= new WorldWorkerPool(() => new Worker(new URL('./WorldWorker.ts', import.meta.url), { type: 'module' }))
  users++
  return { pool, release: () => { users--;queueMicrotask(()=>{if(!users){pool?.dispose();pool=undefined}}) } }
}
