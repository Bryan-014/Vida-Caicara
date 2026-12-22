import { describe, expect, it } from 'vitest'
import { LOW_STREAM_BUDGET, selectStreamResources, validateStreamingManifest, WorldStreamCache, type StreamingManifest, type ResourcePayload } from '../src/core/world/WorldStreaming'
import manifest from '../public/maps/streaming/matinhos-urbano-expandido/manifest.json'
import base from '../public/maps/streaming/matinhos-urbano-expandido/base.json'
import type { MapSector } from '../src/core/world/MapData'
const m = manifest as unknown as StreamingManifest
const flush = async () => { for (let i=0;i<8;i++) await Promise.resolve() }
const small = (): StreamingManifest => ({ ...m, resources: [0,1,2].map(i=>({id:String(i),cell:String(i),category:'buildings',path:`${i}.json`,bytes:100,count:0,bounds:[i*800,0,(i+1)*800,800]})) })
const payload: ResourcePayload = {category:'buildings',features:[]}

describe('territorial resource streaming', () => {
  it('validates published manifest and rejects wrong origins, duplicate IDs and remote paths', () => {
    expect(()=>validateStreamingManifest(m,m.sectorId)).not.toThrow()
    for (const value of [{...m,globalOrigin:[Infinity,0]},{...m,resources:[m.resources[0],m.resources[0]]},{...m,base:{path:'../secret.json',bytes:1}}]) expect(()=>validateStreamingManifest(value,m.sectorId)).toThrow()
  })
  it('prioritizes player and unloaded teleport destination physics independently of camera',()=>{
    const ids=selectStreamResources(small(),{x:1,z:-1},{x:500,z:0},100,{x:1700,z:-1})
    expect(ids).toContain('0');expect(ids).toContain('2')
  })
  it('prefers the projected travel corridor while retaining nearby collision pages', () => {
    const ids = selectStreamResources(small(), { x: 1, z: -1 }, { x: 120, z: 0 }, 101, undefined, new Set(), { preparationSeconds: 5 })
    expect(ids).toContain('0')
    expect(ids).toContain('1')
  })
  it('limits concurrent fetches, admissions and memory before requesting',async()=>{
    const cache=new WorldStreamCache(small(),{resources:2,estimatedBytes:800,concurrent:1,preparationsPerTick:1},async()=>payload)
    cache.reconcile(['0','1','2']);expect(cache.stats().requests).toBe(1)
    await flush();cache.prepare();cache.reconcile(['0','1','2']);await flush();cache.prepare()
    expect(cache.stats().loaded).toBe(2);expect(cache.stats().estimatedBytes).toBe(800)
    expect(cache.entries.get('2')!.state).toBe('unloaded');cache.dispose()
  })
  it('ignores obsolete completion and permits reloading evicted pages',async()=>{
    const callbacks: Array<(p:ResourcePayload)=>void>=[]
    const cache=new WorldStreamCache(small(),LOW_STREAM_BUDGET,()=>new Promise(resolve=>callbacks.push(resolve)))
    cache.reconcile(['0']);await flush();cache.reconcile(['1']);await flush()
    callbacks[0](payload);await flush();cache.prepare();expect(cache.entries.get('0')!.payload).toBeUndefined()
    expect(cache.deltas.drain()).toEqual([])
    callbacks[1](payload);await flush();cache.prepare();expect(cache.entries.get('1')!.state).toBe('available')
    cache.reconcile(['0']);await flush();callbacks[2](payload);await flush();cache.prepare()
    expect(cache.entries.get('0')!.state).toBe('available');expect(cache.entries.get('1')!.payload).toBeUndefined();cache.dispose()
  })
  it('fails closed for missing collision pages and failed fetches',async()=>{
    const cache=new WorldStreamCache(small(),LOW_STREAM_BUDGET,async()=>{throw Error('HTTP 503')})
    expect(cache.collisionDataReady({x:50,z:-50})).toBe(false)
    cache.reconcile(['0']);await flush();expect(cache.stats().failed).toBe(1)
    expect(cache.collisionDataReady({x:50,z:-50})).toBe(false);cache.dispose()
  })
  it('retries a transient missing collision page without requiring player movement',async()=>{
    let attempts=0
    const cache=new WorldStreamCache(small(),LOW_STREAM_BUDGET,async()=>{if(++attempts===1)throw Error('temporary');return payload})
    cache.reconcile(['0']);await flush();expect(cache.entries.get('0')?.state).toBe('failed')
    cache.entries.get('0')!.retryAt=0
    cache.reconcile(['0']);await flush();cache.prepare()
    expect(cache.collisionDataReady({x:50,z:-50})).toBe(true)
    expect(attempts).toBe(2)
    cache.dispose()
  })
  it('disposes all references and ignores completion after StrictMode cleanup',async()=>{
    let resolve!: (p:ResourcePayload)=>void
    const cache=new WorldStreamCache(small(),LOW_STREAM_BUDGET,()=>new Promise(r=>resolve=r))
    cache.reconcile(['0']);await flush();cache.dispose();resolve(payload);await flush();cache.prepare()
    expect(cache.stats().loaded).toBe(0);expect(cache.stats().estimatedBytes).toBe(0)
    const fresh=new WorldStreamCache(small(),LOW_STREAM_BUDGET,async()=>payload)
    fresh.reconcile(['0']);await flush();fresh.prepare();expect(fresh.stats().loaded).toBe(1);fresh.dispose()
  })
  it('keeps the exact common DEM, coordinates and water while composing a bounded working set',()=>{
    const cache=new WorldStreamCache(m,LOW_STREAM_BUDGET,async()=>payload)
    const composed=cache.compose(base as unknown as MapSector)
    expect(composed.terrain).toBe(base.terrain);expect(composed.origin).toBe(base.origin)
    expect(composed.water).toBe(base.water);expect(composed.buildings).toHaveLength(0)
  })
})

it('keeps resident references bounded across 100 unload/reload cycles',async()=>{
 const cache=new WorldStreamCache(small(),{resources:1,estimatedBytes:400,concurrent:1,preparationsPerTick:1},async()=>payload)
 for(let i=0;i<100;i++){
  cache.reconcile([String(i%3)]);await flush();cache.prepare()
  expect(cache.stats().loaded).toBe(1)
  expect(cache.stats().estimatedBytes).toBe(400)
  expect([...cache.entries.values()].filter(e=>e.payload)).toHaveLength(1)
 }
 cache.dispose();expect([...cache.entries.values()].some(e=>e.payload)).toBe(false)
})

it('preserves category identity when unrelated pages arrive',async()=>{
 const manifest=small()
 manifest.resources[1]={...manifest.resources[1],category:'roads'}
 const cache=new WorldStreamCache(manifest,LOW_STREAM_BUDGET,async r=>({category:r.category,features:[]}))
 cache.reconcile(['0']);await flush();cache.prepare()
 const first=cache.compose(base as unknown as MapSector)
 cache.reconcile(['0','1']);await flush();cache.prepare()
 const second=cache.compose(base as unknown as MapSector)
 expect(second.buildings).toBe(first.buildings)
 expect(second.roads).not.toBe(first.roads)
 cache.dispose()
 expect(cache.compose(base as unknown as MapSector).buildings).toHaveLength(0)
})

it('publishes prepared trees by vegetation page, independent of arrival order and unrelated roads', async () => {
 const manifest: StreamingManifest = { ...small(), sourceSha256:'source', treePilot:{version:1,seed:'fnv1a-lcg-v1',sourceSha256:'source'},
  resources:[
   {id:'a',cell:'0_0',category:'vegetation',path:'a.json',bytes:100,count:1,bounds:[0,0,800,800]},
   {id:'b',cell:'1_0',category:'vegetation',path:'b.json',bytes:100,count:1,bounds:[800,0,1600,800]},
   {id:'road',cell:'9_9',category:'roads',path:'road.json',bytes:100,count:0,bounds:[7200,7200,8000,8000]},
  ] }
 const callbacks = new Map<string,(payload:ResourcePayload)=>void>()
 const cache = new WorldStreamCache(manifest,LOW_STREAM_BUDGET,resource=>new Promise(resolve=>callbacks.set(resource.id,resolve)))
 const area = (id:string) => ({id,kind:'grass',rings:[[[0,0],[1,0],[1,1]]] as [number,number][][]})
 cache.reconcile(['a','b']);await flush()
 callbacks.get('b')!({category:'vegetation',features:[area('b')],treePilot:{version:1,positions:[[900,100]]}})
 callbacks.get('a')!({category:'vegetation',features:[area('a')],treePilot:{version:1,positions:[[100,100]]}})
 await flush();cache.prepare()
 const first=cache.compose(base as unknown as MapSector)
 expect(first.preparedTrees).toEqual([[100,100],[900,100]])
 expect(cache.deltas.drain().map(delta=>`${delta.kind}:${delta.record.id}`)).toEqual(['add:a','add:b'])
 cache.reconcile(['a','b','road']);await flush()
 callbacks.get('road')!({category:'roads',features:[]});await flush();cache.prepare()
 const afterRoad=cache.compose(base as unknown as MapSector)
 expect(afterRoad.preparedTrees).toBe(first.preparedTrees)
 expect(cache.deltas.drain().map(delta=>`${delta.kind}:${delta.record.id}`)).toEqual(['add:road'])
 cache.reconcile(['b','road']);cache.prepare()
 expect(cache.compose(base as unknown as MapSector).preparedTrees).toEqual([[900,100]])
 expect(cache.deltas.drain().map(delta=>`${delta.kind}:${delta.record.id}`)).toEqual(['remove:a'])
 cache.dispose()
})
