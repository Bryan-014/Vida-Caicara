import { beforeAll,describe,it,expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { createRuntime } from '../src/core/input/runtime'
import { DEFAULT_SETTINGS } from '../src/shared/types/game'
import { createVehicleState,vehicleLookAhead } from '../src/core/vehicles/VehicleState'
import { canEnterVehicle,canExitVehicle,vehicleControls } from '../src/core/vehicles/VehicleControls'
import { createVehicleController } from '../src/core/vehicles/VehicleController'
import { findVehiclePlacement } from '../src/core/vehicles/VehiclePlacement'
beforeAll(async()=>{await R.init()})
describe('vehicle control and interaction rules',()=>{
 it('brakes before reverse and caps forward/reverse drive',()=>{
  expect(vehicleControls(-1,0,false,10,120)).toMatchObject({force:0,brake:DEFAULT_VEHICLE_TUNING.serviceBrake})
  expect(vehicleControls(-1,0,false,0,120).force).toBeLessThan(0)
  expect(vehicleControls(-1,0,false,-6,120).force).toBe(0)
  expect(vehicleControls(1,0,false,34,120).force).toBe(0)
  expect(vehicleControls(1,0,true,10,120)).toMatchObject({force:0,brake:0,rearBrake:DEFAULT_VEHICLE_TUNING.handBrake})
 })
 it('reduces steering at speed and handles malformed speed limits',()=>{
  expect(Math.abs(vehicleControls(1,1,false,30,120).steering)).toBeLessThan(Math.abs(vehicleControls(1,1,false,0,120).steering))
  expect(Number.isFinite(vehicleControls(1,1,false,0,NaN).force)).toBe(true)
 })
 it('requires proximity, low speed and walking to enter, low speed to exit',()=>{
  expect(canEnterVehicle(2,0,false)).toBe(true);expect(canEnterVehicle(5,0,false)).toBe(false)
  expect(canEnterVehicle(2,2,false)).toBe(false);expect(canEnterVehicle(2,0,true)).toBe(false)
  expect(canExitVehicle(0)).toBe(true);expect(canExitVehicle(-2)).toBe(false)
 })
 it('keeps independent session state and bounded speed-based preparation',()=>{
  const a=createVehicleState(),b=createVehicleState();a.active=true;a.wheels.push({contact:true,length:1,force:0})
  expect(b.active).toBe(false);expect(b.wheels).toHaveLength(0)
  expect(vehicleLookAhead(0)).toBe(8);expect(vehicleLookAhead(33.3)).toBeCloseTo(87.25)
  expect(vehicleLookAhead(-33.3)).toBe(vehicleLookAhead(33.3));expect(vehicleLookAhead(500)).toBe(120)
 })
})
function fixture(){
 const world=new R.World({x:0,y:-18,z:0})
 const floor=world.createRigidBody(R.RigidBodyDesc.fixed());floor.userData={category:'terrain'}
 world.createCollider(R.ColliderDesc.cuboid(500,.1,500).setTranslation(0,-.1,0),floor)
 const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.85,0).setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(1.5))
 body.userData={category:'vehicle'};world.createCollider(R.ColliderDesc.cuboid(.85,.25,2).setMass(1100),body)
 const controller=createVehicleController(world,body)
 const tick=(forward=0,right=0,handbrake=false)=>{
  body.wakeUp();const controls=vehicleControls(forward,right,handbrake,-body.linvel().z,120)
  for(let i=0;i<4;i++){controller.setWheelEngineForce(i,i<2?-controls.force:0);controller.setWheelBrake(i,controls.brake);controller.setWheelSteering(i,i<2?controls.steering:0)}
  controller.updateVehicle(1/60);world.step()
 }
 return {world,body,controller,tick}
}
it('Rapier supports suspension, acceleration, braking, reverse and steering',()=>{
 const {world,body,controller,tick}=fixture()
 try{
  for(let i=0;i<120;i++)tick()
  expect(controller.wheelIsInContact(0)).toBe(true);expect(body.translation().y).toBeGreaterThan(.3)
  for(let i=0;i<180;i++)tick(1)
  expect(body.linvel().z).toBeLessThan(-8)
  for(let i=0;i<120;i++)tick(0,0,true)
  expect(Math.abs(body.linvel().z)).toBeGreaterThan(.5)
  for(let i=0;i<150;i++)tick(-1)
  for(let i=0;i<180;i++)tick(-1)
  expect(body.linvel().z).toBeGreaterThan(2);expect(body.linvel().z).toBeLessThan(5.5)
  for(let i=0;i<120;i++)tick(0,0,true)
  for(let i=0;i<120;i++)tick(1,1)
  expect(Math.abs(body.rotation().y)).toBeGreaterThan(.1)
 }finally{world.free()}
})
it('rejects occupied, water and unprepared spawn; accepts supported ground and slope',()=>{
 const {world,body,tick}=fixture(),runtime=createRuntime('third-person',DEFAULT_SETTINGS)
 try{
  tick()
  expect(findVehiclePlacement(world,R,runtime,{x:10,y:1,z:0},0)).not.toBeNull()
  const wall=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(10,1,0));wall.userData={category:'building'}
  world.createCollider(R.ColliderDesc.cuboid(2,1,3),wall);world.step()
  expect(findVehiclePlacement(world,R,runtime,{x:10,y:1,z:0},0)).toBeNull()
  runtime.streaming.active=true;runtime.streaming.canEnter=()=>false
  expect(findVehiclePlacement(world,R,runtime,{x:20,y:1,z:0},0)).toBeNull()
  runtime.streaming.canEnter=()=>true;runtime.vehicleCollidersReady=()=>false
  expect(findVehiclePlacement(world,R,runtime,{x:20,y:1,z:0},0)).toBeNull()
  runtime.vehicleCollidersReady=()=>true
  expect(findVehiclePlacement(world,R,runtime,{x:20,y:1,z:0},0)).not.toBeNull()
  const slope=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(30,1,0).setRotation({x:Math.sin(.08),y:0,z:0,w:Math.cos(.08)}));slope.userData={category:'terrain'}
  world.createCollider(R.ColliderDesc.cuboid(5,.1,5),slope);world.step()
  expect(findVehiclePlacement(world,R,runtime,{x:30,y:1,z:0},0,body)).not.toBeNull()
 }finally{world.free()}
})
it('CCD chassis collides with a thin building wall at driving speed',()=>{
 const {world,body,tick}=fixture()
 try{
  const wall=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,2,-35))
  world.createCollider(R.ColliderDesc.cuboid(10,2,.1),wall)
  for(let i=0;i<480;i++)tick(1)
  expect(body.translation().z).toBeGreaterThan(-35);expect(body.translation().z).toBeLessThan(-30)
 }finally{world.free()}
})

import { vehicleCorridorReady } from '../src/core/vehicles/VehicleTerritory'
it('blocks missing intermediate DEM/water and mounted colliders, then recovers',()=>{
 const runtime=createRuntime('third-person',DEFAULT_SETTINGS);runtime.streaming.active=true
 runtime.streaming.canEnter=p=>{const ready=p.z!==-4;runtime.streaming.gateReason=ready?'':'Superfície aquática';return ready}
 runtime.vehicleCollidersReady=()=>true
 const ready=()=>vehicleCorridorReady(runtime,{x:0,z:0},{x:0,z:-1},{x:1,z:0},10)
 expect(ready()).toMatchObject({ready:false,reason:'Superfície aquática'})
 runtime.streaming.canEnter=()=>true;runtime.vehicleCollidersReady=()=>false
 expect(ready()).toMatchObject({ready:false,reason:'Colisores essenciais em preparação'})
 runtime.vehicleCollidersReady=()=>true;expect(ready().ready).toBe(true)
})

import { inspectVehiclePlacement, vehicleSpawnCandidates } from '../src/core/vehicles/VehiclePlacement'
it('bounds corridor queries even at high speed and avoids a global scan',()=>{
 const runtime=createRuntime('third-person',DEFAULT_SETTINGS);runtime.streaming.active=true
 let calls=0;runtime.streaming.canEnter=()=>{calls++;return true};runtime.vehicleCollidersReady=()=>true
 const result=vehicleCorridorReady(runtime,{x:0,z:0},{x:0,z:-1},{x:1,z:0},120)
 expect(result.ready).toBe(true);expect(calls).toBeLessThanOrEqual(12)
})
it('searches a bounded fan and reports the actual placement failure',()=>{
 const points=vehicleSpawnCandidates({x:0,y:1,z:0},0)
 expect(points).toHaveLength(15);expect(points.some(p=>p.x<0)).toBe(true);expect(points.some(p=>p.x>0)).toBe(true)
 const {world}=fixture(),runtime=createRuntime('third-person',DEFAULT_SETTINGS)
 try{
  world.step()
  const result=inspectVehiclePlacement(world,R,runtime,{x:10,y:1,z:0},0)
  expect(result.position).not.toBeNull()
  runtime.streaming.active=true;runtime.streaming.canEnter=()=>{runtime.streaming.gateReason='DEM do próximo bloco ainda indisponível';return false}
  expect(inspectVehiclePlacement(world,R,runtime,{x:10,y:1,z:0},0)).toMatchObject({position:null,reason:'DEM do próximo bloco ainda indisponível',preparing:true})
 }finally{world.free()}
})

import { DEFAULT_VEHICLE_TUNING, clampVehicleTuning, naturalResistance } from '../src/core/vehicles/VehicleTuning'
it('coasts without automatic wheel brake and keeps handbrake on rear axle',()=>{
 expect(vehicleControls(0,0,false,12,120).brake).toBe(0)
 expect(vehicleControls(0,0,true,12,120)).toMatchObject({brake:0,rearBrake:DEFAULT_VEHICLE_TUNING.handBrake})
 expect(naturalResistance(20,DEFAULT_VEHICLE_TUNING)).toBeGreaterThan(naturalResistance(10,DEFAULT_VEHICLE_TUNING))
 expect(clampVehicleTuning('rearGrip',Infinity)).toBe(DEFAULT_VEHICLE_TUNING.rearGrip)
})
