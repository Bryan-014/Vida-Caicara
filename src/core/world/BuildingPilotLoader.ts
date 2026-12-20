import type { MapBuilding } from './MapData'
import { registerPilotMeshes, type PilotMeshGroup } from './Vcbm1'

let worker: Worker | undefined, nextId = 1
export interface PilotLoadResult { features: MapBuilding[]; readMs: number; inflateMs: number; decodeMs: number; totalMs: number; compressedBytes: number; transferBytes: number; meshes: number }
const pending = new Map<number, { resolve: (value: PilotLoadResult) => void; reject: (error: Error) => void }>()
export function loadPilotBuildingPage(prefix: string, stem: string, mesh: boolean, signal: AbortSignal): Promise<PilotLoadResult> {
  if (!worker) {
    worker = new Worker(new URL('./workers/BuildingPageWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<{ id: number; features?: MapBuilding[]; meshes?: PilotMeshGroup[]; readMs?: number; inflateMs?: number; decodeMs?: number; totalMs?: number; compressedBytes?: number; transferBytes?: number; error?: string }>) => {
      const item = pending.get(event.data.id)
      if (!item) return
      pending.delete(event.data.id)
      if (event.data.error || !event.data.features) item.reject(new Error(event.data.error ?? 'Resposta VCBS1 inválida'))
      else { if (event.data.meshes) registerPilotMeshes(event.data.meshes)
        item.resolve({ features: event.data.features, readMs: event.data.readMs ?? 0, inflateMs: event.data.inflateMs ?? 0,
          decodeMs: event.data.decodeMs ?? 0, totalMs: event.data.totalMs ?? 0, compressedBytes: event.data.compressedBytes ?? 0,
          transferBytes: event.data.transferBytes ?? 0, meshes: event.data.meshes?.length ?? 0 }) }
    }
    worker.onerror = event => { for (const item of pending.values()) item.reject(new Error(event.message)); pending.clear(); worker?.terminate(); worker = undefined }
  }
  const id = nextId++
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('VCBS1 cancelado', 'AbortError')); return }
    const abort = () => { pending.delete(id); worker?.postMessage({ id, cancel: true }); reject(new DOMException('VCBS1 cancelado', 'AbortError')) }
    signal.addEventListener('abort', abort, { once: true })
    pending.set(id, { resolve: value => { signal.removeEventListener('abort', abort); resolve(value) }, reject: error => { signal.removeEventListener('abort', abort); reject(error) } })
    worker!.postMessage({ id, prefix, stem, mesh })
  })
}
