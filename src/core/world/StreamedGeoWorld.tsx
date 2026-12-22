import { DemStreamCache, demKey } from './DemStreaming'
import { sampleTerrainSurfaceElevation } from './RoadGeometry'
import { surfaceAt } from './Hydrography'
import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { GameRuntime } from '../input/runtime'
import type { MapSector, MapSectorLoadMetrics } from './MapData'
import { sectorLocalBounds } from './MapData'
import { validateMapSector } from './validateMapSector'
import { distanceToResource, emptyStreamingRuntime, LOW_STREAM_BUDGET, recordStreamingStage, selectStreamResources, validateStreamingManifest, WorldStreamCache, type StreamingManifest, type ResourcePayload } from './WorldStreaming'
import { isWater, updateTeleportProgress, failTeleport, destinationFor } from './Teleport'
import { loadPilotBuildingPage } from './BuildingPilotLoader'

/** Pilot: common DEM/hydrography + bounded category pages, without monolithic detail JSON. */
export function StreamedGeoWorld({ sectorId, runtime, onLoaded, onLoadMetrics }: {
  sectorId: string; runtime: GameRuntime; onLoaded: (sector: MapSector | null) => void; onLoadMetrics?: (metrics: MapSectorLoadMetrics) => void
}) {
  const [error, setError] = useState('')
  const state = useRef<{ dem?: DemStreamCache; demRevision: number; base: MapSector; manifest: StreamingManifest; cache: WorldStreamCache; revision: number; published: boolean; frames: number; last: { x: number; z: number }; elapsed: number; publishElapsed: number; physicsKey: string; streamingSkipped: number } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    let cache: WorldStreamCache | undefined
    let dem: DemStreamCache | undefined
    const prefix = `/maps/streaming/${encodeURIComponent(sectorId)}/`
    const metrics: MapSectorLoadMetrics = { responseMs: 0, bodyReadMs: 0, jsonParseMs: 0, jsonBytes: 0 }
    runtime.streaming = { ...emptyStreamingRuntime(), active: true, stages: {}, deltaStats: { added: 0, removed: 0, lastBatch: 0, lastCells: 0 },
      publicationIntervalSeconds: runtime.debug.publicationIntervalSeconds ?? 1,
      publication: { count: 0, composeMs: 0, lastAt: 0, commits: 0, commitMs: 0, maxCommitMs: 0, recentCommitMs: 0 } }
    const read = async (path: string, signal: AbortSignal, maxBytes: number) => {
      const started = performance.now()
      const response = await fetch(prefix + path, { signal })
      metrics.responseMs += performance.now() - started
      if (!response.ok) throw Error(`Recurso ${path}: HTTP ${response.status}`)
      const bodyStarted = performance.now()
      const text = await response.text()
      const bytes = new TextEncoder().encode(text).length
      metrics.bodyReadMs += performance.now() - bodyStarted
      metrics.jsonBytes += bytes
      if (bytes > maxBytes) throw Error(`Recurso excede orçamento: ${path}`)
      const parseStarted = performance.now()
      const data: unknown = JSON.parse(text)
      const parseMs = performance.now() - parseStarted
      metrics.jsonParseMs += parseMs
      recordStreamingStage(runtime.streaming, 'jsonParse', parseMs)
      if (parseMs > 8) runtime.streaming.lastEvent = { name: `JSON.parse ${path}`, cell: runtime.streaming.cell, durationMs: parseMs, at: performance.now() }
      if (!controller.signal.aborted) onLoadMetrics?.({ ...metrics })
      return data
    }
    ;(async () => {
      const manifest: unknown = await read('manifest.json', controller.signal, 2 * 1024 * 1024)
      validateStreamingManifest(manifest, sectorId)
      const base: unknown = await read(manifest.base.path, controller.signal, manifest.base.bytes)
      validateMapSector(base, sectorId)
      if (base.origin.some((n, i) => n !== manifest.globalOrigin[i])) throw Error('Origem territorial incompatível')
      if (controller.signal.aborted) return
      cache = new WorldStreamCache(manifest, LOW_STREAM_BUDGET, async (resource, signal) => {
        if (/^(?:1_[1-4]|6_41)_buildings$/.test(resource.id) && runtime.hlod.options.dataMode !== 'json') {
          try {
            const pilot = await loadPilotBuildingPage(prefix, resource.id, runtime.hlod.options.dataMode === 'mesh', signal)
            const payload: ResourcePayload = { category: 'buildings', features: pilot.features }
            validateMapSector({ ...base, buildings: pilot.features }, sectorId)
            runtime.streaming.pilot = { source: pilot.meshes ? 'VCBS1 + VCBM1' : 'VCBS1', readMs: pilot.readMs,
              inflateMs: pilot.inflateMs, decodeMs: pilot.decodeMs, totalMs: pilot.totalMs, bytes: pilot.compressedBytes, transferBytes: pilot.transferBytes }
            const totals = runtime.streaming.pilotTotals ?? { pages: 0, meshGroups: 0, readMs: 0, inflateMs: 0, decodeMs: 0, totalMs: 0, bytes: 0, transferBytes: 0, fallbacks: 0 }
            totals.pages++; totals.meshGroups += pilot.meshes; totals.readMs += pilot.readMs; totals.inflateMs += pilot.inflateMs
            totals.decodeMs += pilot.decodeMs; totals.totalMs += pilot.totalMs; totals.bytes += pilot.compressedBytes; totals.transferBytes += pilot.transferBytes
            runtime.streaming.pilotTotals = totals
            return payload
          } catch (error) {
            if (signal.aborted) throw error
            runtime.streaming.pilot = { source: 'JSON fallback', readMs: 0, inflateMs: 0, decodeMs: 0, totalMs: 0, bytes: 0, transferBytes: 0, fallback: String(error) }
            runtime.streaming.pilotTotals ??= { pages: 0, meshGroups: 0, readMs: 0, inflateMs: 0, decodeMs: 0, totalMs: 0, bytes: 0, transferBytes: 0, fallbacks: 0 }
            runtime.streaming.pilotTotals.fallbacks++
          }
        }
        const payload = await read(resource.path, signal, resource.bytes) as ResourcePayload
        // Validate every downloaded feature before Three/Rapier sees it.
        validateMapSector({ ...base, [resource.category]: payload.features }, sectorId)
        return payload
      })
      if (manifest.terrainPages) {
        dem = new DemStreamCache(manifest.terrainPages, async (p,signal)=> await read(p.path,signal,p.bytes) as NonNullable<MapSector['terrain']>)
        base.terrain!.detailTiles = new Map()
        base.terrainTiles = []
      }
      const spawn = { x: base.spawn![0], z: -base.spawn![1] }
      state.current = { dem, demRevision:-1, base, manifest, cache, revision: -1, published: false, frames: 0, last: spawn, elapsed: 1, publishElapsed: 1, physicsKey: "", streamingSkipped: 0 }
      runtime.streaming.region = base.regionId
      const bounds = sectorLocalBounds(base)
      runtime.streaming.canEnter = (p, fly) => {
        const current = state.current
        if (!current || p.x < bounds.minEast || p.x > bounds.maxEast || -p.z < bounds.minNorth || -p.z > bounds.maxNorth){runtime.streaming.gateReason='Fora dos limites do DEM';return false}
        if(runtime.teleport.status==='preparing'&&runtime.teleport.destination&&Math.hypot(p.x-runtime.teleport.destination.x,p.z-runtime.teleport.destination.z)<1
          && (!runtime.teleport.validated || runtime.teleport.pagesReady<runtime.teleport.pagesNeeded || runtime.teleport.demReady<runtime.teleport.demNeeded)){
          runtime.streaming.gateReason='Recursos essenciais do teleporte ainda indisponíveis';return false
        }
        if(fly){runtime.streaming.gateReason='';return true}
        if(surfaceAt(base,p.x,p.z).type==='unknown'){runtime.streaming.gateReason='Sem cobertura jogável';return false}
        if(runtime.teleport.status==='preparing'&&runtime.teleport.destination&&Math.hypot(p.x-runtime.teleport.destination.x,p.z-runtime.teleport.destination.z)<1&&!runtime.teleport.validated)return false
        if(dem && !dem.ready(p)){runtime.streaming.gateReason='DEM do próximo bloco ainda indisponível';return false}
        if (!fly && isWater(base, p.x, p.z)){runtime.streaming.gateReason='Superfície aquática';return false}
        if(current.frames<3){runtime.streaming.gateReason='Aguardando estabilidade física';return false}
        if(!cache!.collisionDataReady(p)){runtime.streaming.gateReason='Página de colisão de edifícios ainda indisponível';return false}
        if(!runtime.terrainAvailable?.(p)){runtime.streaming.gateReason='Colisor do bloco DEM ainda indisponível';return false}
        runtime.streaming.gateReason='';return true
      }
    })().catch(e => { if (!controller.signal.aborted) setError(String(e)) })
    return () => { controller.abort(); cache?.dispose(); dem?.dispose(); state.current = null; runtime.streaming = emptyStreamingRuntime() }
  }, [sectorId, runtime, onLoadMetrics])
  useFrame(({ clock }, dt) => {
    const s = state.current
    if (!s) return
    s.frames++; s.elapsed += dt; s.publishElapsed += dt
    if (runtime.debug.streamingFrozen && s.published) { s.elapsed = 0; s.last = { ...runtime.player.position }; return }
    if (s.elapsed < .2) return
    const started = performance.now()
    const p = s.published ? runtime.player.position : s.last
    const velocity = { x: (p.x - s.last.x) / s.elapsed, z: (p.z - s.last.z) / s.elapsed }
    const target = ['preparing', 'ready'].includes(runtime.teleport.status) ? runtime.teleport.destination : undefined
    const preparationTarget=target??(runtime.vehicle.driving ? runtime.vehicle.ahead : undefined)
    s.dem?.reconcile(p,preparationTarget,Math.min(3600,Math.max(1800,runtime.settings.visibilityDistanceMeters)))
    const demChanged = Boolean(s.dem && s.demRevision !== s.dem.revision)
    if(s.dem && demChanged){
      s.demRevision=s.dem.revision
      s.base.terrain!.detailTiles!.clear()
      for(const {terrain} of s.dem.resident.values())s.base.terrain!.detailTiles!.set(demKey(terrain.minEast,terrain.minNorth),terrain)
      s.base={...s.base,terrainTiles:[...s.dem.resident.values()]}
      // Force publication without replacing existing category feature identities.
      s.revision=-1
    }
    if(target && s.dem?.ready(target)){
      const ground=sampleTerrainSurfaceElevation(s.base.terrain,target.x,-target.z)
      target.y=ground+(target.y-target.ground);target.ground=ground
    }
    const streamingRun = runtime.resources.run(clock.elapsedTime, () => {
      const selectionStarted = performance.now()
      const selected = selectStreamResources(s.manifest, p, velocity, Math.min(runtime.settings.visibilityDistanceMeters, 2200), preparationTarget, new Set([...s.cache.entries.values()].filter(e=>e.state === 'available').map(e=>e.resource.id)), {
        altitude: Math.max(0, runtime.player.position.y),
        preparationSeconds: runtime.vehicle.driving ? 4 : 2,
      })
      recordStreamingStage(runtime.streaming, 'pageSelection', performance.now() - selectionStarted)
      const reconcileStarted = performance.now()
      s.cache.reconcile(selected)
      recordStreamingStage(runtime.streaming, 'pageReconcile', performance.now() - reconcileStarted)
      const prepareStarted = performance.now()
      s.cache.prepare()
      recordStreamingStage(runtime.streaming, 'pagePrepare', performance.now() - prepareStarted)
    }, !s.published || runtime.teleport.status === 'preparing' || s.streamingSkipped >= 2, 'streaming')
    s.streamingSkipped = streamingRun ? 0 : s.streamingSkipped + 1
    if(target){
      const tp=runtime.teleport
      const inside=(bounds:[number,number,number,number])=>target.x>=bounds[0]&&target.x<=bounds[2]&&-target.z>=bounds[1]&&-target.z<=bounds[3]
      const destinationSector=s.manifest.sectors?.find(sector=>inside(sector.bounds));if(destinationSector){tp.sectorId=destinationSector.id;tp.destinationRegion=destinationSector.regionId}
      const neededPages=s.manifest.resources.filter(r=>r.category==='buildings'&&distanceToResource(r,target)<240)
      const demPages=s.manifest.terrainPages?.filter(p=>Math.hypot(Math.max(p.bounds[0]-target.x,0,target.x-p.bounds[2]),Math.max(p.bounds[1]+target.z,0,-target.z-p.bounds[3]))<120)??[]
      const pageError=neededPages.map(r=>s.cache.entries.get(r.id)).find(e=>e?.state==='failed')
      const demError=demPages.find(p=>s.dem?.failed.has(p.id))
      if(pageError)failTeleport(tp,`Página essencial ${pageError.resource.id}: ${pageError.error??'falha de carregamento'}.`)
      else if(demError)failTeleport(tp,`Bloco DEM ${demError.id}: ${s.dem?.failed.get(demError.id)}.`)
      else updateTeleportProgress(tp,{pagesNeeded:neededPages.length,pagesRequested:neededPages.filter(r=>['requested','loading','preparing','available'].includes(s.cache.entries.get(r.id)?.state??'')).length,waitingPreparation:neededPages.filter(r=>s.cache.entries.get(r.id)?.state==='preparing').length,pagesReady:neededPages.filter(r=>s.cache.entries.get(r.id)?.state==='available').length,demNeeded:demPages.length,demReady:demPages.filter(p=>s.dem?.resident.has(p.id)).length,collidersNeeded:tp.collidersNeeded,collidersReady:tp.collidersReady,budgetLimited:runtime.resources.used.colliders>=runtime.resources.limits.colliders||runtime.resources.used.geometries>=runtime.resources.limits.geometries})
      if(tp.status==='preparing'&&!tp.validated&&neededPages.every(r=>s.cache.entries.get(r.id)?.state==='available')&&demPages.every(p=>s.dem?.resident.has(p.id))){
        try{const exact=destinationFor(s.cache.compose(s.base),target.x,target.z,target.fly?'custom':'surface',Math.max(1.05,target.y-target.ground),runtime.player.position);target.y=exact.y;target.ground=exact.ground;target.water=exact.water;tp.validated=true;tp.lastProgress=performance.now()}
        catch(error){failTeleport(tp,`Destino inválido após DEM detalhado: ${String(error)}.`)}
      }
    }
    Object.assign(runtime.streaming, s.cache.stats(), { cell: `${Math.floor(p.x / 800)}_${Math.floor(-p.z / 800)}` })
    const physicsKey = [...s.cache.entries.values()].filter(e => e.resource.category === 'buildings' && e.state === 'available' && (distanceToResource(e.resource,p)<240 || (preparationTarget && distanceToResource(e.resource,preparationTarget)<240))).map(e=>e.resource.id).join('|')
    const physicsChanged = s.physicsKey !== physicsKey
    const publicationInterval = runtime.debug.publicationIntervalSeconds ?? 1
    runtime.streaming.publicationIntervalSeconds = publicationInterval
    if (s.revision !== s.cache.revision && (s.published || (s.cache.collisionDataReady(p) && (!s.dem || s.dem.ready(p)))) && (!s.published || physicsChanged || demChanged || s.publishElapsed >= publicationInterval)) {
      const publish = () => {
        s.revision = s.cache.revision
        if (physicsChanged || !s.published) s.frames = 0
        s.physicsKey = physicsKey; s.publishElapsed = 0; s.published = true
        const composeStarted = performance.now()
        const composed = s.cache.compose(s.base)
        const composedAt = performance.now()
        recordStreamingStage(runtime.streaming, 'categoryCompose', composedAt - composeStarted)
        const deltas = s.cache.deltas.drain()
        const deltaStats = runtime.streaming.deltaStats
        if (deltaStats) {
          deltaStats.added += deltas.filter(delta => delta.kind === 'add').length
          deltaStats.removed += deltas.filter(delta => delta.kind === 'remove').length
          deltaStats.lastBatch = deltas.length
          deltaStats.lastCells = new Set(deltas.map(delta => delta.record.cell)).size
        }
        onLoaded(composed)
        const finished = performance.now()
        recordStreamingStage(runtime.streaming, 'publicationSetState', finished - composedAt)
        if (runtime.streaming.publication) { runtime.streaming.publication.count++; runtime.streaming.publication.composeMs += finished - composeStarted; runtime.streaming.publication.lastAt = finished }
        runtime.streaming.lastEvent = { name: 'publicação territorial / React', cell: runtime.streaming.cell, durationMs: finished - composeStarted, at: finished }
      }
      // First paint and changes to nearby physics/DEM take priority. Other
      // publications wait for a frame without geometry or HLOD integration.
      if (!s.published || physicsChanged || demChanged) publish()
      else runtime.resources.run(clock.elapsedTime, publish, false, 'publication')
    }
    if (!s.published && s.cache.stats().failed) setError('Falha no carregamento inicial de recursos territoriais. Tente novamente.')
    runtime.streaming.preparationMs = performance.now() - started
    if (runtime.streaming.preparationMs > 8) runtime.streaming.lastEvent = { name: 'seleção e preparação de streaming', cell: runtime.streaming.cell, durationMs: runtime.streaming.preparationMs, at: performance.now() }
    s.elapsed = 0; s.last = { x: p.x, z: p.z }
  })
  if (error) throw Error(`Streaming indisponível: ${error}`)
  return null
}
