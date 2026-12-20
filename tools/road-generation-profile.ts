/** CPU-only profiling sample; gameplay FPS must be measured with the F3 frame capture.
 * Run: ./node_modules/.bin/vite-node tools/road-generation-profile.ts */
import fs from 'node:fs'
import { performance } from 'node:perf_hooks'
import { createRoadDetails } from '../src/core/world/RoadDetails'
import type { MapSector } from '../src/core/world/MapData'
const sector=JSON.parse(fs.readFileSync('public/maps/sectors/litoral-conectado.json','utf8')) as MapSector
const near=sector.roads.filter(r=>r.centerline.some(([x,n])=>x>=0&&x<1600&&n>=0&&n<1600)).slice(0,150)
const buildings=sector.buildings.filter(b=>b.footprint.some(([x,n])=>x>=-100&&x<1700&&n>=-100&&n<1700))
const water=(sector.water??[]).filter(a=>a.rings[0]?.some(([x,n])=>x>=-100&&x<1700&&n>=-100&&n<1700))
console.log('Sample:',near.length,'roads,',buildings.length,'building footprints,',water.length,'water areas')
for(const options of [{sidewalks:false,markings:false},{sidewalks:false},{markings:false},{}]){
 let ms=0,verts=0
 for(const road of near){let t=performance.now();const d=createRoadDetails(road,sector.terrain,4,buildings,water,new Set(),options);ms+=performance.now()-t;verts+=d.surface.length+d.sidewalks.length+d.curbs.length+d.markings.length+d.whiteMarkings.length}
 console.log(options,ms.toFixed(0),verts)
}
