import { beforeAll, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { terrainBlocks, terrainBlockPositions, requiredTerrainBlocks } from '../src/core/world/TerrainBlocks'
import type { MapTerrain } from '../src/core/world/MapData'
const terrain:MapTerrain={cols:68,rows:37,minEast:100,maxEast:2110,minNorth:920,maxNorth:2000,spacingX:30,spacingY:30,resolutionMeters:30,verticalDatum:'test',surfaceModel:'DSM',source:'fixture',minElevation:0,maxElevation:100,elevationMeters:Array.from({length:68*37},(_,i)=>Math.floor(i/68)*.3+(i%68)*.2)}
beforeAll(async()=>{await RAPIER.init()})
describe('DEM block continuity and residency',()=>{
 it('covers every source triangle once including partial edge blocks',()=>{
  const blocks=terrainBlocks(terrain),coverage=new Map<string,number>()
  for(const b of blocks)for(let r=b.rowStart;r<b.rowEnd;r++)for(let c=b.colStart;c<b.colEnd;c++){const k=`${r}:${c}`;coverage.set(k,(coverage.get(k)??0)+1)}
  expect(coverage.size).toBe(67*36)
  expect([...coverage.values()].every(n=>n===1)).toBe(true)
  const a=terrainBlockPositions(terrain,blocks[0]),b=terrainBlockPositions(terrain,blocks[1])
  for(let r=0;r<=32;r++)expect(a.slice((r*33+32)*3,(r*33+33)*3)).toEqual(b.slice(r*33*3,(r*33+1)*3))
 })
 it('retains a halo at seams and excludes distant blocks',()=>{
  const blocks=terrainBlocks(terrain)
  expect(requiredTerrainBlocks(blocks,{x:1060,z:-1520}).map(b=>b.id)).toEqual(['0:0','0:32'])
  expect(requiredTerrainBlocks(blocks,{x:-10000,z:0})).toEqual([])
 })
 it('Rapier rays hit the original plane on either side of block seams',()=>{
  const world=new RAPIER.World({x:0,y:-9.81,z:0})
  try{
   for(const b of terrainBlocks(terrain)){
    const cols=b.colEnd-b.colStart+1,rows=b.rowEnd-b.rowStart+1,indices:number[]=[]
    for(let r=0;r<rows-1;r++)for(let c=0;c<cols-1;c++){const i=r*cols+c;indices.push(i,i+cols,i+1,i+cols,i+cols+1,i+1)}
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(terrainBlockPositions(terrain,b)),new Uint32Array(indices)))
   }
   world.step()
   for(const x of [1059.99,1060,1060.01,2019.99,2020,2020.01]){
    const z=-1510,expected=(x-100)/30*.2+(z+2000)/30*.3
    const hit=world.castRay(new RAPIER.Ray({x,y:100,z},{x:0,y:-1,z:0}),200,true)
    expect(hit).not.toBeNull();expect(100-hit!.timeOfImpact).toBeCloseTo(expected,4)
   }
  }finally{world.free()}
 })
})
