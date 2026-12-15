import {describe,it,expect} from 'vitest'
// @ts-expect-error Vitest runs on Node; production TypeScript intentionally has no Node typings.
import {readFileSync} from 'node:fs'
import type {MapSector} from '../src/core/world/MapData'
import {mapVisibleFeatures} from '../src/interface/map/MapSelection'
import {layoutMapPois} from '../src/interface/map/MapPoiLayout'
const read=(level:string)=>JSON.parse(readFileSync(new URL(`../public/maps/atlas/litoral-conectado/${level}.json`,import.meta.url),'utf8')) as MapSector
describe('persistent atlas coverage',()=>{
 it('retains every generalized green and water feature across all zoom levels',()=>{
  const far=read('far')
  for(const level of ['mid','near']){
   const data=read(level)
   expect(data.vegetation?.map(x=>x.id)).toEqual(far.vegetation?.map(x=>x.id))
   expect(data.water?.map(x=>x.id)).toEqual(far.water?.map(x=>x.id))
   expect(data.cartographicOcean?.length).toBeGreaterThan(0)
   expect(data.cartographicLand?.length).toBeGreaterThan(0)
   expect(data.cartographicBounds).toEqual(far.cartographicBounds)
  }
 })
 it('keeps visible vegetation even when more than 300 polygons intersect',()=>{
  const data=read('far'),bounds=data.cartographicBounds!
  const center:[number,number]=[(bounds[0]+bounds[2])/2,-(bounds[1]+bounds[3])/2]
  const selected=mapVisibleFeatures(data,center,200000,200000)
  expect(selected.vegetation!.length).toBe(data.vegetation!.length)
  expect(selected.water!.length).toBe(data.water!.length)
 })
 it('spaces POIs by screen scale and prioritizes named places',()=>{
  const points=[{id:'b',position:[10,10] as [number,number],kind:'shop'},{id:'a',position:[11,11] as [number,number],kind:'school',name:'Escola'},{id:'c',position:[500,500] as [number,number],kind:'port'}]
  expect(layoutMapPois(points,1000,false).map(p=>p.id)).toEqual(['a','c'])
  expect(layoutMapPois(points,30000,false)).toEqual([])
 })
})

describe('atlas fallback composition',()=>{
 it('keeps generalized features without detail, then replaces only matching IDs',async()=>{
  const {composeAtlasPage}=await import('../src/interface/map/useMapAtlas')
  const base=read('far')
  const forest=base.vegetation![0],river=base.water![0]
  const empty=composeAtlasPage(base,[])
  expect(empty.vegetation).toContain(forest)
  expect(empty.water).toContain(river)
  const detailed={...forest,name:'Detailed forest'}
  const result=composeAtlasPage(base,[{vegetation:[detailed]}])
  expect(result.vegetation!.find(v=>v.id===forest.id)).toBe(detailed)
  expect(result.vegetation).toHaveLength(base.vegetation!.length)
  expect(result.water).toContain(river)
 })
})
