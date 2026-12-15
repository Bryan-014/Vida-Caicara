// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { FullMap } from '../src/interface/map/MapOverlay'
import { createRuntime } from '../src/core/input/runtime'
import { DEFAULT_SETTINGS } from '../src/shared/types/game'
import type { MapSector } from '../src/core/world/MapData'

vi.mock('../src/interface/map/useMapAtlas', () => ({ useMapAtlas: () => null }))
const sector = { id:'test', regionId:'test', bounds:{minEast:0,maxEast:40000,minNorth:0,maxNorth:40000}, roads:[], buildings:[], vegetation:[], water:[], pointsOfInterest:[], destinations:[{id:'city',name:'Cidade',position:[20000,20000]}] } as unknown as MapSector
let host:HTMLDivElement, root:Root
const runtime=createRuntime('third-person',{...DEFAULT_SETTINGS,mapWidthMeters:1000})
const view=()=>{
  const [x,y,w,h]=(host.querySelector('svg.map-svg')?.getAttribute('viewBox')??'').split(' ').map(Number)
  return {center:[x+w/2,y+h/2],width:w}
}
const button=(label:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===label||b.getAttribute('aria-label')===label)!
const render=async(player:{x:number;y:number;z:number;yaw:number})=>act(async()=>{
  root.render(<FullMap sector={sector} player={player} runtime={runtime} onClose={()=>{}} onMapPreference={patch=>Object.assign(runtime.settings,patch)}/> )
})
beforeEach(()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true,ResizeObserver:class{observe(){}disconnect(){}}})
  runtime.settings.mapWidthMeters=1000
  runtime.player.position={x:1234,y:20,z:-5678}
  host=document.createElement('div');document.body.append(host);root=createRoot(host)
})
afterEach(async()=>{await act(()=>root.unmount());host.remove()})

it('opens at the exact player position, keeps manual zoom, and recenters without changing zoom',async()=>{
  await render({x:1234,y:20,z:-5678,yaw:0})
  expect(view()).toEqual({center:[1234,-5678],width:1000})
  await act(()=>button('Cidade').click())
  expect(view().center).toEqual([20000,-20000])
  await act(()=>button('Centralizar no jogador').click())
  expect(view().center).toEqual([1234,-5678])
  const temporaryWidth=view().width
  await act(()=>button('Aumentar zoom').click())
  expect(view().width).toBeLessThan(temporaryWidth)
  expect(runtime.settings.mapWidthMeters).toBe(view().width)
  const saved=runtime.settings.mapWidthMeters
  await act(()=>root.unmount());root=createRoot(host)
  runtime.player.position={x:8765,y:20,z:-4321}
  await render({x:8765,y:20,z:-4321,yaw:0})
  expect(view()).toEqual({center:[8765,-4321],width:saved})
})
