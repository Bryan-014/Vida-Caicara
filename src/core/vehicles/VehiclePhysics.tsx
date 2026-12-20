import { naturalResistance } from './VehicleTuning'
import { vehicleCorridorReady } from './VehicleTerritory'
import { createVehicleController } from './VehicleController'
import { useEffect, useRef } from 'react'
import { RigidBody, CuboidCollider, useBeforePhysicsStep, useRapier } from '@react-three/rapier'
import type { RapierRigidBody } from '@react-three/rapier'
import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import type { MutableRefObject } from 'react'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import type { VehicleModelConfig } from './VehicleConfig'
import { vehicleControls } from './VehicleControls'
import { vehicleLookAhead } from './VehicleState'
import { VehicleVisual } from './VehicleVisual'
export function VehiclePhysics({runtime,body,spawn,yaw,config}:{runtime:GameRuntime;body:MutableRefObject<RapierRigidBody|null>;spawn:[number,number,number];yaw:number;config:VehicleModelConfig}) {
  const {world}=useRapier()
  const controller=useRef<DynamicRayCastVehicleController|null>(null)
  const gateElapsed=useRef(0)
  const serviceBrakeBlend=useRef(0)
  const rearGrip=useRef(runtime.vehicle.tuning.rearGrip)
  const gatePosition=useRef({x:Infinity,z:Infinity})
  const gateResult=useRef({ready:true,reason:"",queries:0})
  const forward=useRef(new THREE.Vector3()),right=useRef(new THREE.Vector3())
  useEffect(()=>()=>{if(controller.current){world.removeVehicleController(controller.current);controller.current=null}},[world])
  useBeforePhysicsStep(()=>{
    const rb=body.current;if(!rb?.isValid())return
    if(!controller.current){
      controller.current=createVehicleController(world,rb,config)
    }
    const c=controller.current,s=runtime.vehicle,p=rb.translation(),v=rb.linvel(),q=rb.rotation()
    forward.current.set(0,0,-1).applyQuaternion(q);right.current.set(1,0,0).applyQuaternion(q)
    s.position={...p};s.yaw=Math.atan2(-forward.current.x,-forward.current.z)
    s.signedSpeed=v.x*forward.current.x+v.z*forward.current.z;s.speed=Math.hypot(v.x,v.z)
    s.lateralSpeed=v.x*right.current.x+v.z*right.current.z
    s.slipAngle=Math.atan2(s.lateralSpeed,Math.abs(s.signedSpeed)+.1)
    s.lookAhead=s.gate?Math.max(s.lookAhead,vehicleLookAhead(s.speed)):vehicleLookAhead(s.speed)
    const sign=s.signedSpeed<-.5||runtime.input.forward<0&&Math.abs(s.signedSpeed)<.5?-1:1
    const dx=s.speed>.8?v.x/s.speed:forward.current.x*sign,dz=s.speed>.8?v.z/s.speed:forward.current.z*sign
    if(s.driving) {s.ahead={x:p.x+dx*s.lookAhead,y:p.y,z:p.z+dz*s.lookAhead};runtime.player.position={...p};runtime.player.facingYaw=s.yaw}
    gateElapsed.current+=1/60
    if(gateElapsed.current>=.12 || Math.hypot(p.x-gatePosition.current.x,p.z-gatePosition.current.z)>1 || !gateResult.current.ready){
      const started=performance.now()
      gateResult.current=vehicleCorridorReady(runtime,p,{x:dx,z:dz},right.current,s.driving?s.speed*.65+4:4)
      s.gateMs=performance.now()-started;s.gateQueries=gateResult.current.queries
      gateElapsed.current=0;gatePosition.current.x=p.x;gatePosition.current.z=p.z
    }
    const {ready,reason}=gateResult.current
    s.ready=ready;s.gate=reason;s.bodyStatus=rb.isSleeping()?'em repouso':'dinâmico · CCD · 60 Hz'
    if(!ready){
      rb.setLinvel({x:0,y:0,z:0},true);rb.setAngvel({x:0,y:0,z:0},true);rb.setGravityScale(0,true)
      // Keep the target despite zero speed so preparation can make progress.
      if(s.driving)runtime.debug.collisionReport=JSON.stringify({kind:'streaming-gate',reason,position:p,ahead:s.ahead,cell:runtime.streaming.cell},null,2)
      return
    }
    rb.setGravityScale(1,true)
    if(s.driving&&(runtime.input.forward||runtime.input.right||s.handbrake))rb.wakeUp()
    if(rb.isSleeping())return
    const controls=vehicleControls(s.driving?runtime.input.forward:0,s.driving?runtime.input.right:0,!s.driving||s.handbrake,s.signedSpeed,s.maxKmh,s.tuning)
    serviceBrakeBlend.current+=((controls.brake>0?1:0)-serviceBrakeBlend.current)*(1-Math.exp(-1/(60*s.tuning.brakeRise)))
    s.gear=controls.gear;s.driveForce=controls.force;s.brakeForce=controls.brake*serviceBrakeBlend.current+controls.rearBrake
    const targetGrip=s.handbrake&&s.driving?s.tuning.driftGrip:s.tuning.rearGrip
    rearGrip.current+= (targetGrip-rearGrip.current)*(1-Math.exp(-s.tuning.gripRecovery/60))
    s.rearGripApplied=rearGrip.current
    if(s.driving&&Math.abs(s.signedSpeed)>1e-4){
      const resistance=naturalResistance(s.signedSpeed,s.tuning,rb.mass(),1/60,s.wheels.filter(w=>w.contact).length)
      rb.applyImpulse({x:-forward.current.x*resistance/60,y:0,z:-forward.current.z*resistance/60},true)
    }
    for(let i=0;i<4;i++){
      c.setWheelEngineForce(i,i<2?-controls.force:0)
      c.setWheelSteering(i,i<2?controls.steering:0)
      c.setWheelBrake(i,controls.brake*serviceBrakeBlend.current*(i<2?.62:.38)+(i>=2?controls.rearBrake:0))
      c.setWheelSideFrictionStiffness(i,i<2?s.tuning.frontGrip:rearGrip.current)
    }
    const controllerStarted=performance.now()
    c.updateVehicle(1/60,undefined,undefined,col=>col.parent()?.handle!==rb.handle&&(col.parent()?.userData as {category?:string}|undefined)?.category!=='player')
    s.controllerMs=performance.now()-controllerStarted;s.controllers=world.vehicleControllers.size
    s.wheels=config.wheels.map((_,i)=>({contact:c.wheelIsInContact(i),length:c.wheelSuspensionLength(i)??0,force:c.wheelSuspensionForce(i)??0}))
  })
  return <RigidBody ref={body} position={spawn} rotation={[0,yaw,0]} colliders={false} ccd linearDamping={.12} angularDamping={1.5} userData={{category:'vehicle',owner:config.id,source:'debug-prototype'}} onCollisionEnter={({other})=>{
    const data=other.rigidBody?.userData
    runtime.vehicle.lastCollider=JSON.stringify({handle:other.collider.handle,data})
    runtime.debug.collisionReport=JSON.stringify({kind:'rapier-contact',collider:other.collider.handle,data,position:runtime.vehicle.position},null,2)
  }}>
    <CuboidCollider args={[config.halfWidth,.25,config.halfLength]} mass={config.mass} friction={.35}/>
    <CuboidCollider args={[.73,.3,1.04]} position={[0,.68,.15]} mass={0} friction={.3}/>
    <VehicleVisual runtime={runtime} controller={controller} config={config}/>
  </RigidBody>
}
