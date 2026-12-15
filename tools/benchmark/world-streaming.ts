import { readFileSync, writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { WorldStreamCache, LOW_STREAM_BUDGET, selectStreamResources, validateStreamingManifest, type ResourcePayload } from '../../src/core/world/WorldStreaming'
import { partitionWorldFeatures } from '../../src/core/world/SpatialRendering'
import type { MapSector } from '../../src/core/world/MapData'
const results=[]
for(const id of ['matinhos-praia-central','matinhos-urbano-expandido']){
 const prefix=`public/maps/streaming/${id}/`
 const manifest:unknown=JSON.parse(readFileSync(prefix+'manifest.json','utf8'));validateStreamingManifest(manifest,id)
 const base=JSON.parse(readFileSync(prefix+'base.json','utf8')) as MapSector
 const full=JSON.parse(readFileSync(`public/maps/sectors/${id}.json`,'utf8')) as MapSector
 const cache=new WorldStreamCache(manifest,LOW_STREAM_BUDGET,async r=>JSON.parse(readFileSync(prefix+r.path,'utf8')) as ResourcePayload)
 const player={x:base.spawn![0],z:-base.spawn![1]}
 const selection=selectStreamResources(manifest,player,{x:0,z:0},1400)
 for(let i=0;i<manifest.resources.length;i++){cache.reconcile(selection);await new Promise(r=>setTimeout(r,0));cache.prepare()}
 const subset=cache.compose(base)
 const rows=[]
 for(const [label,sector] of [['full',full],['streamed',subset]] as const){
  const samples=[]
  for(let i=0;i<6;i++){
   const start=performance.now()
   partitionWorldFeatures(sector.buildings,sector.roads,800,{water:sector.water,vegetation:sector.vegetation,pois:sector.pointsOfInterest})
   if(i)samples.push(performance.now()-start)
  }
  rows.push({label,buildings:sector.buildings.length,roads:sector.roads.length,partitionMs:samples})
 }
 results.push({id,position:player,rows,resources:cache.stats(),baseBytes:manifest.base.bytes})
 cache.dispose()
}
writeFileSync('docs/benchmarks/phase04-streaming-cpu.json',JSON.stringify({description:'CPU only; Low 1400m, fixed spawn, 800m cells, 1 warmup + 5 samples, no trees in either variant. Not FPS/GPU/real heap. Run without concurrent builds/tests.',results},null,2))
console.log(JSON.stringify(results,null,2))
