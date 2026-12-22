import { describe, expect, it } from 'vitest'
import { WorldWorkerPool } from '../src/core/world/workers/WorldWorkerPool'
import { prepareRoadMesh, type RoadMeshInput } from '../src/core/world/RoadMeshData'
import { DEFAULT_DIAGNOSTIC_LAYERS } from '../src/core/world/WorldDiagnostics'
import { roadDisplayStyle } from '../src/core/world/MapData'
import { createRoadSurfacePositions } from '../src/core/world/RoadGeometry'
const input: RoadMeshInput={roads:[{id:'r',kind:'street',width:6,centerline:[[0,0],[20,0]]}],neighborhood:{buildings:[],water:[],junctions:new Set(),patches:[]},lod:'near',quality:'balanced',options:{...DEFAULT_DIAGNOSTIC_LAYERS,roadsDetailed:false,roadJunctions:false}}
class FakeWorker { onmessage: ((e:{data:unknown})=>void)|null=null;onerror=null;sent:{id:number;terrainBase?:unknown;terrainTiles?:unknown;terrainTileKeys?:string[];neighborhood?:unknown}[]=[];terminations=0;postMessage(value:{id:number;terrainBase?:unknown;terrainTiles?:unknown;terrainTileKeys?:string[];neighborhood?:unknown}){this.sent.push(value)}terminate(){this.terminations++}finish(){this.onmessage?.({data:{id:this.sent.at(-1)!.id,result:[],cpuMs:1}})} }
describe('road worker lifecycle',()=>{
 it('bounds concurrency, deduplicates an owner and discards obsolete results',()=>{
 const workers:FakeWorker[]=[];const pool=new WorldWorkerPool(()=>{const w=new FakeWorker();workers.push(w);return w as unknown as Worker},1)
 let completed=0;const key={};const cancel=pool.submit(key,input,2,()=>completed++,()=>{})
 pool.submit(key,input,0,()=>completed++,()=>{});pool.submit({},input,0,()=>completed++,()=>{})
 expect(workers).toHaveLength(1);expect(pool.pending).toBe(2);cancel();expect(workers).toHaveLength(2);workers[0].finish();expect(completed).toBe(0)
 workers[1].finish();expect(completed).toBe(1);expect(pool.pending).toBe(0);pool.dispose()
 })
 it('keeps original road positions and transfers typed buffers without object ownership',()=>{
 const result=prepareRoadMesh(input)
 expect(Array.from(result[0].positions)).toEqual(Array.from(new Float32Array(createRoadSurfacePositions(input.roads[0].centerline,roadDisplayStyle(undefined,'street',6).width,undefined,2,.1))))
 const clone=structuredClone(result,{transfer:result.flatMap(l=>[l.positions.buffer,l.normals.buffer])})
 expect(result[0].positions.byteLength).toBe(0);expect(clone[0].positions.length).toBeGreaterThan(0);expect([...clone[0].normals].every(Number.isFinite)).toBe(true)
 })
 it('rejects malformed transferred buffers',()=>{
  const workers:FakeWorker[]=[]
  const pool=new WorldWorkerPool(()=>{const w=new FakeWorker();workers.push(w);return w as unknown as Worker},1)
  let error=''
  pool.submit({},input,0,()=>{},e=>{error=e.message})
  workers[0].onmessage?.({data:{id:workers[0].sent[0].id,result:[{color:'#fff',finish:'road',positions:undefined,normals:undefined}],cpuMs:1}})
  expect(error).toContain('buffers inválidos')
  pool.dispose()
 })
 it('reuses an active worker after cancellation when no replacement waits',()=>{
  const workers: FakeWorker[]=[]
  const pool=new WorldWorkerPool(()=>{const worker=new FakeWorker();workers.push(worker);return worker as unknown as Worker},1)
  let delivered=0
  const cancel=pool.submit({},input,0,()=>delivered++,()=>{})
  cancel()
  expect(workers[0].terminations).toBe(0)
  workers[0].finish()
  pool.submit({},input,0,()=>delivered++,()=>{})
  expect(workers).toHaveLength(1)
  workers[0].finish()
  expect(delivered).toBe(1)
  expect(pool.discarded).toBe(1)
  pool.dispose()
 })
 it('does not restart a worker for an equally important replacement',()=>{
  const workers:FakeWorker[]=[];const pool=new WorldWorkerPool(()=>{const worker=new FakeWorker();workers.push(worker);return worker as unknown as Worker},1)
  const cancel=pool.submit({},input,0,()=>{},()=>{})
  pool.submit({},input,0,()=>{},()=>{})
  cancel()
  expect(workers).toHaveLength(1);expect(workers[0].terminations).toBe(0)
  workers[0].finish()
  expect(workers[0].sent).toHaveLength(2)
  pool.dispose()
 })
 it('sends reusable DEM base once and only changed local tiles',()=>{
  const worker=new FakeWorker();const pool=new WorldWorkerPool(()=>worker as unknown as Worker,1)
  const base={cols:2,rows:2,minEast:0,maxEast:1000,minNorth:-100,maxNorth:100,spacingX:1000,spacingY:200,resolutionMeters:1000,verticalDatum:'test',surfaceModel:'DTM' as const,source:'test',elevationMeters:[0,0,0,0],minElevation:0,maxElevation:0,detailTiles:new Map()}
  const localInput={...input,terrain:base}
  pool.submit({},localInput,0,()=>{},()=>{},'dem-a');worker.finish()
  pool.submit({},localInput,0,()=>{},()=>{},'dem-a');worker.finish()
  const tile={...base,minEast:0,maxEast:100,minNorth:-50,maxNorth:50,detailTiles:undefined}
  base.detailTiles.set('0:0',tile)
  base.detailTiles.set('99:99',{...tile,minEast:9900,maxEast:10000})
  pool.submit({},localInput,0,()=>{},()=>{},'dem-b');worker.finish()
  pool.submit({},localInput,0,()=>{},()=>{},'dem-b');worker.finish()
  expect(worker.sent[0]).toHaveProperty('neighborhood')
  expect(worker.sent[0]).toHaveProperty('terrainBase')
  expect(worker.sent[0].terrainBase).not.toHaveProperty('detailTiles')
  expect(worker.sent[1]).not.toHaveProperty('neighborhood')
  expect(worker.sent[1]).not.toHaveProperty('terrainBase')
  expect(worker.sent[2]).not.toHaveProperty('terrainBase')
  expect(worker.sent[2]).toHaveProperty('terrainTiles')
  expect(worker.sent[2].terrainTileKeys).toEqual(['0:0'])
  expect(worker.sent[2]).not.toHaveProperty('neighborhood')
  expect(worker.sent[3]).not.toHaveProperty('terrainTiles')
  const workerTerrain={...(worker.sent[0].terrainBase as typeof base),detailTiles:new Map(worker.sent[2].terrainTiles as [string,typeof tile][])}
  const full=prepareRoadMesh(localInput), local=prepareRoadMesh({...localInput,terrain:workerTerrain})
  expect(local.map(layer=>Array.from(layer.positions))).toEqual(full.map(layer=>Array.from(layer.positions)))
  expect(local.map(layer=>Array.from(layer.normals))).toEqual(full.map(layer=>Array.from(layer.normals)))
  pool.dispose()
 })
})
