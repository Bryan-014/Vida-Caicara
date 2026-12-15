import { expect,it } from 'vitest'
import { destinationFor,mapPointer,createTeleportState } from '../src/core/world/Teleport'
import sectorJson from '../public/maps/sectors/matinhos-praia-central.json'
import type { MapSector } from '../src/core/world/MapData'
const sector=sectorJson as unknown as MapSector
it('inverts map zoom, pan and meet letterboxing',()=>{
 expect(mapPointer(250,150,{left:0,top:0,width:500,height:300},[100,-200],1000,600)).toEqual([100,-200])
 expect(mapPointer(300,150,{left:0,top:0,width:500,height:300},[100,-200],1000,600)).toEqual([200,-200])
 expect(mapPointer(300,150,{left:0,top:0,width:500,height:300},[100,-200],500,300)).toEqual([150,-200])
})
it('rejects outside coordinates and unsafe building destinations',()=>{
 expect(()=>destinationFor(sector,1e9,0,'surface',1,{x:0,y:10,z:0})).toThrow()
 const b=sector.buildings[0],x=b.footprint.reduce((s,p)=>s+p[0],0)/b.footprint.length,z=-b.footprint.reduce((s,p)=>s+p[1],0)/b.footprint.length
 expect(()=>destinationFor(sector,x,z,'surface',1,{x,y:10,z})).toThrow()
 const d=destinationFor(sector,x,z,'custom',1000,{x,y:10,z});expect(d.fly).toBe(true);expect(d.y-d.ground).toBe(1000)
})
it('initializes isolated preparation state',()=>{const a=createTeleportState(),b=createTeleportState();a.collisionCells.add('x');expect(b.collisionCells.size).toBe(0)})
it('preserves relative AGL and rejects water, slopes and missing DEM',()=>{
 const t={...sector,buildings:[],water:[{id:'water',kind:'water',rings:[[[0,0],[100,0],[100,100],[0,100]] as [number,number][]]}]}
 const p={x:50,y:100,z:-50}
 expect(()=>destinationFor(t,50,-50,'surface',1,p)).toThrow(/aquático|inclinado/)
 const fly=destinationFor(t,50,-50,'custom',100,p)
 expect(fly.water).toBe(true);expect(fly.fly).toBe(true)
 const keep=destinationFor(t,60,-60,'keep',100,fly)
 expect(keep.y-keep.ground).toBeCloseTo(100)
 expect(()=>destinationFor({...t,terrain:undefined},50,-50,'surface',1,p)).toThrow(/DEM/)
})
it('inverts rotated views and cancels only pending requests',async()=>{
 const p=mapPointer(300,150,{left:0,top:0,width:500,height:300},[0,0],500,300,Math.PI/2)
 expect(p[0]).toBeCloseTo(0);expect(p[1]).toBeCloseTo(50)
 const {beginTeleport,cancelTeleport}=await import('../src/core/world/Teleport')
 const s=createTeleportState(),target={x:0,y:100,z:0,ground:0,water:false,fly:true}
 beginTeleport(s,target,10);expect(s.started).toBe(10);cancelTeleport(s);expect(s.status).toBe('cancelled')
 beginTeleport(s,target,20);s.status='complete';cancelTeleport(s);expect(s.status).toBe('complete')
})
