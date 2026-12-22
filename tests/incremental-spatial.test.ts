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
 it('reuses unrelated category work and resident cells when a local page changes',()=>{
  const first=updateSpatialSnapshot(undefined,base,[])
  const vegetation=[{id:'green',kind:'park' as const,rings:[[[30,30],[40,30],[40,40],[30,40]] as [number,number][]]}]
  const second=updateSpatialSnapshot(first,{...base,vegetation},[])
  expect(second.byCategory.buildings).toBe(first.byCategory.buildings)
  expect(second.byCategory.roads).toBe(first.byCategory.roads)
  expect(second.cells.find(cell=>cell.id==='2:-1:800')).toBe(first.cells.find(cell=>cell.id==='2:-1:800'))
  const third=updateSpatialSnapshot(second,{...base,vegetation},[])
  expect(third.byCategory.vegetation).toBe(second.byCategory.vegetation)
  expect(third.cells[0]).toBe(second.cells[0])
 })
 it('matches a full partition when vegetation, water, POIs and trees share cells',()=>{
  const vegetation=[{id:'green',kind:'park' as const,rings:[[[30,30],[40,30],[40,40],[30,40]] as [number,number][]]}]
  const water=[{id:'pond',kind:'lake' as const,rings:[[[50,50],[60,50],[60,60],[50,60]] as [number,number][]]}]
  const pointsOfInterest=[{id:'poi',kind:'landmark' as const,position:[70,70] as [number,number],name:'Marco'}]
  const sector={...base,vegetation,water,pointsOfInterest}
  const trees:[[number,number],[number,number]]=[[80,80],[1700,0]]
  const snapshot=updateSpatialSnapshot(undefined,sector,trees)
  expect(snapshot.cells).toEqual(partitionWorldFeatures(sector.buildings,sector.roads,800,{vegetation,water,pois:pointsOfInterest,trees}))
  const next=updateSpatialSnapshot(snapshot,sector,[[80,80],[1700,0]])
  expect(next.cells[0]).toBe(snapshot.cells[0])
  expect(next.byCategory.buildings).toBe(snapshot.byCategory.buildings)
 })
})
