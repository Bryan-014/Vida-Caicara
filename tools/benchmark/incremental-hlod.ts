import { readFileSync, writeFileSync } from 'node:fs'
import { buildUrbanHierarchy } from '../../src/core/world/Hlod'
import { updateUrbanSnapshot } from '../../src/core/world/IncrementalHlod'
import type { MapSector } from '../../src/core/world/MapData'
const sector=JSON.parse(readFileSync('public/maps/sectors/matinhos-urbano-expandido.json','utf8')) as MapSector
const all=updateUrbanSnapshot(undefined,sector.buildings)
const remove=[...all.parents.keys()][0]
const subset=[...all.parents].filter(([key])=>key!==remove).flatMap(([,p])=>p.members.map(m=>m.building))
const before=updateUrbanSnapshot(undefined,subset)
const samples=[]
for(let i=0;i<6;i++){
 const t=performance.now();buildUrbanHierarchy(sector.buildings);const full=performance.now()-t
 const s=performance.now();const next=updateUrbanSnapshot(before,sector.buildings);const incremental=performance.now()-s
 const reused=[...next.parents].filter(([key,p])=>p===before.parents.get(key)).length
 if(i)samples.push({fullMs:full,incrementalMs:incremental,reused,parents:next.parents.size})
}
const result={description:'CPU only. Real expanded Matinhos; add one 800m parent. One warmup + five samples, fixed order full then incremental. No FPS/GPU claim.',buildings:sector.buildings.length,samples}
writeFileSync('docs/benchmarks/phase04-incremental-hlod.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2))
