import {describe,it,expect} from 'vitest'
// @ts-expect-error Vitest runs on Node; production code has no Node typings.
import {readFileSync} from 'node:fs'
import {selectStreamResources,type StreamingManifest} from '../src/core/world/WorldStreaming'
import {DemStreamCache} from '../src/core/world/DemStreaming'
import {beginTeleport,updateTeleportProgress,teleportTimeout,destinationColliderStatus,createTeleportState,cancelTeleport} from '../src/core/world/Teleport'
import {PreparationBudget} from '../src/core/world/PreparationBudget'
import type {WorldCell} from '../src/core/world/SpatialRendering'
const root=new URL('../public/maps/streaming/litoral-conectado/',import.meta.url)
const manifest=JSON.parse(readFileSync(new URL('manifest.json',root),'utf8')) as StreamingManifest & {destinations:{id:string;position:[number,number]}[]}
const location=(id:string)=>{const p=manifest.destinations.find(d=>d.id===id)!.position;return{x:p[0],z:-p[1]}}
describe('intermunicipal teleport preparation',()=>{
 it.each([['matinhos','paranagua'],['paranagua','matinhos'],['matinhos','guaratuba'],['matinhos','pontal-do-parana'],['matinhos','ilha-do-mel']])('prioritizes essential destination pages %s → %s',(_,to)=>{
  const p=location('matinhos'),target=location(to)
  const chosen=selectStreamResources(manifest,p,{x:0,z:0},1400,target)
  const essential=manifest.resources.filter(r=>r.category==='buildings'&&Math.hypot(Math.max(r.bounds[0]-target.x,0,target.x-r.bounds[2]),Math.max(r.bounds[1]+target.z,0,-target.z-r.bounds[3]))<240)
  expect(essential.length).toBeGreaterThan(0)
  expect(chosen.slice(0,essential.length)).toEqual(expect.arrayContaining(essential.map(r=>r.id)))
 })
 it('keeps source and target DEM in a bounded queue',()=>{
  const source=location('matinhos'),target=location('paranagua')
  const cache=new DemStreamCache(manifest.terrainPages!,async()=>{throw Error('deliberately unavailable')})
  cache.reconcile(source,target,1200)
  const first=manifest.terrainPages!.filter(p=>{const [x0,n0,x1,n1]=p.bounds;return Math.hypot(Math.max(x0-target.x,0,target.x-x1),Math.max(n0+target.z,0,-target.z-n1))<120})
  expect(first.length).toBeGreaterThan(0)
  cache.dispose()
 })
 it('waits only for destination colliders, retains origin independently',()=>{
  const cell=(id:string,x:number):WorldCell=>({id,minX:x,maxX:x+800,minZ:0,maxZ:800,buildings:[{id,height:5,footprint:[[x,0],[x+1,0],[x+1,1]]}],roads:[],vegetation:[],water:[],pois:[],trees:[]})
  const source=cell('source',0),target=cell('target',20000)
  expect(destinationColliderStatus([source,target],{x:20050,z:0},new Set(['target']))).toEqual({needed:1,ready:1})
 })
 it('reports progress, inactivity, total timeout and cancellation without moving the source',()=>{
  const state=createTeleportState(),dest={x:1,y:10,z:2,ground:9,water:false,fly:false}
  beginTeleport(state,dest,100,{origin:'Matinhos',destination:'Paranaguá',sector:'3:4'})
  updateTeleportProgress(state,{pagesNeeded:2,pagesReady:1,demNeeded:2,demReady:1,collidersNeeded:1,collidersReady:0,budgetLimited:false},1000)
  expect(state.preparationMs).toBe(900);expect(state.lastProgress).toBe(1000)
  expect(teleportTimeout(state,21999)).toBe(true)
  expect(state.status).toBe('failed');expect(state.preparationMs).toBe(21899)
  beginTeleport(state,dest,100);expect(teleportTimeout(state,90101)).toBe(true)
  beginTeleport(state,dest,100);cancelTeleport(state);expect(state.status).toBe('cancelled')
 })
 it('permits a limited temporary collider reserve and releases it',()=>{
  const budget=new PreparationBudget({geometries:10,textures:2,colliders:10})
  const source=budget.reserve({colliders:10})!
  expect(budget.reserve({colliders:1})).toBeUndefined()
  const target=budget.reserve({colliders:1},true)
  expect(target).toBeTypeOf('function');target!();source()
  expect(budget.used.colliders).toBe(0)
 })
})

describe('bounded destination admission',()=>{
 it('admits Paranaguá essentials before unrelated source detail under the low budget',async()=>{
  const {WorldStreamCache,LOW_STREAM_BUDGET,distanceToResource}=await import('../src/core/world/WorldStreaming')
  const origin=location('matinhos'),target=location('paranagua')
  const order=selectStreamResources(manifest,origin,{x:0,z:0},2200,target)
  const cache=new WorldStreamCache(manifest,LOW_STREAM_BUDGET,async r=>({category:r.category,features:[] as never}))
  cache.reconcile(order)
  const admitted=[...cache.entries.values()].filter(e=>e.state!=='unloaded')
  expect(admitted.length).toBeLessThanOrEqual(LOW_STREAM_BUDGET.resources)
  const destination=manifest.resources.filter(r=>r.category==='buildings'&&distanceToResource(r,target)<240)
  expect(destination.every(r=>admitted.some(e=>e.resource.id===r.id))).toBe(true)
  expect(admitted.some(e=>e.resource.category==='buildings'&&distanceToResource(e.resource,origin)<240)).toBe(true)
  cache.dispose()
 })
})
