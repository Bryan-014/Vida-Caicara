import { describe, expect, it } from 'vitest'
import { surfaceAt, waterProfile, waterSurfaceElevation } from '../src/core/world/Hydrography'
import { mapVisibleFeatures } from '../src/interface/map/MapSelection'
import type { MapSector } from '../src/core/world/MapData'
const sector:MapSector={id:'test',regionId:'test',origin:[0,0],bounds:{west:0,south:0,east:1,north:1,width:100,height:100},roads:[],buildings:[],water:[{id:'sea',kind:'ocean',rings:[[[0,0],[100,0],[100,100],[0,100]],[[40,40],[60,40],[60,60],[40,60]]]}]}
describe('hydrography and bounded map',()=>{
 it('preserves islands and distinguishes unknown coverage from water',()=>{
  expect(surfaceAt(sector,10,-10).type).toBe('water')
  expect(surfaceAt(sector,50,-50).type).toBe('land-or-unmapped-water')
  expect(surfaceAt(sector,110,-10).type).toBe('unknown')
 })
 it('does not flood low land from DEM elevation alone',()=>expect(surfaceAt({...sector,water:[]},10,-10).type).toBe('land-or-unmapped-water'))
 it('uses explicit water elevation and scales low-cost animation',()=>{
  expect(waterSurfaceElevation({...sector.water![0],elevation:12},undefined,10,10)).toBe(12)
  expect(waterProfile('low').glint).toBe(0)
  expect(waterProfile('ultra').waves).toBeGreaterThan(waterProfile('low').waves)
 })
 it('caps SVG building nodes and suppresses buildings at regional scale',()=>{
  const dense={...sector,buildings:Array.from({length:5000},(_,i)=>({id:String(i),height:5,footprint:[[10,10],[20,10],[10,20]] as [number,number][]}))}
  expect(mapVisibleFeatures(dense,[50,-50],500,500).buildings).toHaveLength(1000)
  expect(mapVisibleFeatures(dense,[50,-50],5000,5000).buildings).toHaveLength(0)
  expect(mapVisibleFeatures(dense,[2000,-2000],10,10).buildings).toHaveLength(0)
 })
})
