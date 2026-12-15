import { describe, expect, it } from 'vitest'
import { updateSpatialSnapshot } from '../src/core/world/IncrementalSpatial'
import { partitionWorldFeatures } from '../src/core/world/SpatialRendering'
import type { MapSector } from '../src/core/world/MapData'
const building = (id:string,x:number) => ({id,height:6,footprint:[[x,0],[x+10,0],[x+10,10],[x,10]] as [number,number][]})
const base:MapSector={id:'test',regionId:'test',origin:[0,0],buildings:[building('a',50),building('b',1700)],roads:[]}
describe('incremental spatial partition',()=>{
 it('matches full partition including roads crossing cell boundaries',()=>{
  const sector={...base,roads:[{id:'cross',kind:'street' as const,width:6,centerline:[[-50,20],[2500,20]] as [number,number][]}]}
  const result=updateSpatialSnapshot(undefined,sector,[])
  expect(result.cells).toEqual(partitionWorldFeatures(sector.buildings,sector.roads,800).sort((a,b)=>a.id.localeCompare(b.id)))
 })
 it('preserves untouched cells and category arrays through add, evict and return',()=>{
  const first=updateSpatialSnapshot(undefined,base,[])
  const next=updateSpatialSnapshot(first,{...base,roads:[{id:'local',kind:'street',width:6,centerline:[[20,20],[30,30]]}]},[])
  const get=(s:typeof first,id:string)=>s.cells.find(c=>c.id===id)!
  expect(get(next,'2:-1:800')).toBe(get(first,'2:-1:800'))
  expect(get(next,'0:-1:800').buildings).toBe(get(first,'0:-1:800').buildings)
  expect(first.cells[0].roads).toHaveLength(0)
  const evicted=updateSpatialSnapshot(next,{...base,buildings:base.buildings.slice(1)},[])
  expect(evicted.cells).toHaveLength(1)
  expect(evicted.cells[0]).toBe(get(first,'2:-1:800'))
  expect(updateSpatialSnapshot(evicted,base,[]).cells).toEqual(first.cells)
 })
})
