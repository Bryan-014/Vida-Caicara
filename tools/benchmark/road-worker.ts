import fs from 'node:fs'
import { prepareRoadMesh } from '../../src/core/world/RoadMeshData'
import { partitionWorldFeatures } from '../../src/core/world/SpatialRendering'
import { buildRoadNeighborhoods } from '../../src/core/world/RoadNeighborhood'
import { DEFAULT_DIAGNOSTIC_LAYERS } from '../../src/core/world/WorldDiagnostics'
import type { MapSector } from '../../src/core/world/MapData'
const sector=JSON.parse(fs.readFileSync('public/maps/sectors/litoral-conectado.json','utf8')) as MapSector
const roads=sector.roads.filter(r=>r.centerline.some(([x,n])=>x>=0&&x<1600&&n>=0&&n<1600)).slice(0,150)
const buildings=sector.buildings.filter(b=>b.footprint.some(([x,n])=>x>=-800&&x<2400&&n>=-800&&n<2400))
const results=[]
for(const size of [800,400,200]) {
 const cells=partitionWorldFeatures(buildings,roads,size,{water:sector.water});const contexts=buildRoadNeighborhoods(cells)
 const samples=[];let bytes=0,layers=0,maxJob=0
 for(let repeat=0;repeat<3;repeat++) {
 let total=0;bytes=0;layers=0
 for(const cell of cells.filter(c=>c.roads.length)) {
 const start=performance.now();const result=prepareRoadMesh({roads:cell.roads,neighborhood:contexts.get(cell.id)!,terrain:sector.terrain,lod:'near',quality:'balanced',options:DEFAULT_DIAGNOSTIC_LAYERS})
 const ms=performance.now()-start;total+=ms;maxJob=Math.max(maxJob,ms);layers+=result.length;bytes+=result.reduce((n,l)=>n+l.positions.byteLength+l.normals.byteLength,0)
 }
 samples.push(total)
 }
 results.push({size,samplesMs:samples,maxJobMs:maxJob,bufferBytes:bytes,materialBatches:layers,roadCells:cells.filter(c=>c.roads.length).length,gameplayFrametime:null,drawCalls:null})
}
console.log(JSON.stringify({kind:'isolated CPU, no browser/GPU',roads:roads.length,results},null,2))
