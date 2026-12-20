import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { RigidBody, CuboidCollider, useBeforePhysicsStep, useRapier } from '@react-three/rapier'
import type { MutableRefObject } from 'react'
import type { RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import { FIRE_HELICOPTER } from './VehicleConfig'
import { advanceRotor, flightAngularVelocity, HELICOPTER_MAX_SPEED, helicopterAirborne, helicopterDrag, helicopterTravelReady, liftImpulse } from './HelicopterFlight'

const STEP=1/60
const MASS=FIRE_HELICOPTER.mass

export function HelicopterPhysics({runtime,body,spawn,yaw}:{runtime:GameRuntime;body:MutableRefObject<RapierRigidBody|null>;spawn:[number,number,number];yaw:number}) {
  const {world,rapier}=useRapier()
  const {scene}=useGLTF(FIRE_HELICOPTER.model!)
  const rotorAngle=useRef(0)
  const lodGroups=useRef<THREE.Group[]>([])
  const mount=useRef<THREE.Group>(null)
  const spotLight=useRef<THREE.SpotLight>(null)
  const prepared=useMemo(()=>{
    const clone=scene.clone(true)
    clone.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}})
    const box=new THREE.Box3().setFromObject(clone),center=box.getCenter(new THREE.Vector3())
    const main=clone.getObjectByName('MainRotor')
    if(!main?.parent)throw new Error('O GLB do helicóptero não contém o nó MainRotor')
    const originalAngle=main.rotation.y
    main.removeFromParent()
    return {clone,mainRotor:main,originalAngle,offset:[-center.x*FIRE_HELICOPTER.scale!,-box.min.y*FIRE_HELICOPTER.scale!-1.15,-center.z*FIRE_HELICOPTER.scale!] as [number,number,number]}
  },[scene])
  const target=useRef(new THREE.Vector3()),direction=useRef(new THREE.Vector3())
  useBeforePhysicsStep(()=>{
    const rb=body.current;if(!rb?.isValid())return
    const s=runtime.vehicle,p=rb.translation(),v=rb.linvel(),q=rb.rotation()
    s.position={...p};s.verticalSpeed=v.y;s.speed=Math.hypot(v.x,v.z);s.altitude=p.y
    const quat=new THREE.Quaternion(q.x,q.y,q.z,q.w),forward=new THREE.Vector3(0,0,-1).applyQuaternion(quat)
    s.yaw=Math.atan2(-forward.x,-forward.z)
    const ground=world.castRay(new rapier.Ray({x:p.x,y:p.y,z:p.z},{x:0,y:-1,z:0}),1000,true,undefined,undefined,undefined,rb,
      col=>!['vehicle','player','building'].includes((col.parent()?.userData as {category?:string}|undefined)?.category??''))
    s.agl=ground?Math.max(0,ground.timeOfImpact-1.15):Math.max(0,p.y)
    const rotorState=advanceRotor(s.engine,s.rotor,STEP);s.rotor=rotorState.rotor;s.engine=rotorState.engine
    if(s.driving){runtime.player.position={...p};runtime.player.facingYaw=s.yaw;runtime.debug.fly=false
      s.ahead={x:p.x+v.x*6+forward.x*60,y:p.y,z:p.z+v.z*6+forward.z*60}
    }else s.ahead=undefined
    const airborne=helicopterAirborne(s.rotor,s.agl,s.driving,s.climbInput)
    const destination=airborne?{x:p.x+v.x*.4,z:p.z+v.z*.4}:p
    const ready=!runtime.streaming.active || helicopterTravelReady(airborne,
      fly=>Boolean(runtime.streaming.canEnter?.(destination,fly)),
      ()=>Boolean(runtime.vehicleCollidersReady?.(destination)))
    s.ready=Boolean(ready);s.gate=ready?'':'Setor ou colisor em preparação'
    if(!ready){rb.setLinvel({x:0,y:Math.min(0,v.y),z:0},true);rb.setAngvel({x:0,y:0,z:0},true);rb.setGravityScale(0,true);return}
    rb.setGravityScale(1,true)
    const power=s.rotor*s.rotor
    const climb=s.driving?s.climbInput:0
    s.collective=power*(1+climb*.34)
    const up=new THREE.Vector3(0,1,0).applyQuaternion(quat)
    rb.applyImpulse(liftImpulse(rb.mass(),s.rotor,climb,STEP,up),true)
    const drag=helicopterDrag(s.driving,s.engine==='running',s.pitchInput,s.rollInput)
    rb.applyImpulse({x:-v.x*rb.mass()*drag*STEP,y:-v.y*rb.mass()*.85*STEP,z:-v.z*rb.mass()*drag*STEP},true)
    const cruiseVelocity=rb.linvel(),horizontalSpeed=Math.hypot(cruiseVelocity.x,cruiseVelocity.z)
    if(horizontalSpeed>HELICOPTER_MAX_SPEED){
      const factor=HELICOPTER_MAX_SPEED/horizontalSpeed
      rb.setLinvel({x:cruiseVelocity.x*factor,y:cruiseVelocity.y,z:cruiseVelocity.z*factor},true)
    }
    const euler=new THREE.Euler().setFromQuaternion(quat,'YXZ')
    if(s.rotor>.4){
      const angular=flightAngularVelocity(euler.x,euler.z,
        s.driving&&s.engine==='running'?s.pitchInput:0,
        s.driving&&s.engine==='running'?s.rollInput:0,
        s.driving&&s.engine==='running'?s.yawInput:0)
      const desired=new THREE.Vector3(angular.x,angular.y,angular.z).applyQuaternion(quat)
      const current=rb.angvel(),blend=1-Math.exp(-8*STEP)
      rb.setAngvel({x:THREE.MathUtils.lerp(current.x,desired.x,blend),y:THREE.MathUtils.lerp(current.y,desired.y,blend),z:THREE.MathUtils.lerp(current.z,desired.z,blend)},true)
    }
    s.bodyStatus=s.agl<.35?'em solo':'em voo'
  })
  useFrame((state,dt)=>{
    rotorAngle.current=(rotorAngle.current+Math.min(dt,.05)*runtime.vehicle.rotor*18)%(Math.PI*2)
    prepared.mainRotor.rotation.y=prepared.originalAngle+rotorAngle.current
    runtime.vehicle.rotorVisualAngle=rotorAngle.current*180/Math.PI
    if(mount.current){const d=state.camera.position.distanceTo(mount.current.getWorldPosition(new THREE.Vector3()));const detailed=d<180;lodGroups.current.forEach((g,i)=>{if(g)g.visible=(i===0)===detailed});runtime.vehicle.lod=detailed?0:3;runtime.vehicle.triangles=detailed?420223:284}
    if(spotLight.current)spotLight.current.intensity=runtime.vehicle.spotlight?45:0
    const s=runtime.vehicle
    if(!s.driving)return
    const camera=state.camera,p=s.position,yaw=runtime.camera.yaw
    target.current.set(p.x,p.y+1.5,p.z)
    direction.current.set(Math.sin(yaw),.3+runtime.camera.pitch,Math.cos(yaw)).normalize()
    const distance=11+Math.min(6,s.speed*.12)
    const hit=world.castRay(new rapier.Ray(target.current,direction.current),distance,true,undefined,undefined,undefined,body.current??undefined,
      col=>!['vehicle','player'].includes((col.parent()?.userData as {category?:string}|undefined)?.category??''))
    const d=hit?Math.max(1,hit.timeOfImpact-.4):distance
    camera.position.lerp(target.current.clone().addScaledVector(direction.current,d),1-Math.exp(-4*Math.min(dt,.1)))
    camera.lookAt(target.current)
  })
  return <RigidBody ref={body} position={spawn} rotation={[0,yaw,0]} colliders={false} ccd
    linearDamping={.06} angularDamping={.8} canSleep userData={{category:'vehicle',owner:FIRE_HELICOPTER.id}}>
    <CuboidCollider args={[1.1,.65,4.5]} position={[0,.1,0]} mass={MASS}/>
    {[-.8,.8].map(x=><CuboidCollider key={x} args={[.18,.16,3.2]} position={[x,-1,0]} friction={.8}/>)}
    <group ref={mount} rotation={[0,-Math.PI/2,0]}><group ref={node=>{if(node)lodGroups.current[0]=node}} position={prepared.offset} scale={FIRE_HELICOPTER.scale}><primitive object={prepared.clone}/><primitive object={prepared.mainRotor}/></group>
      <group ref={node=>{if(node)lodGroups.current[1]=node}} visible={false}>
        <mesh scale={[2.8,.9,.85]}><sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#c22e28"/></mesh>
        <mesh position={[3.2,.1,0]}><boxGeometry args={[3.6,.3,.3]}/><meshStandardMaterial color="#a82423"/></mesh>
        <mesh position={[0,1.25,0]}><cylinderGeometry args={[2.7,2.7,.04,20]}/><meshStandardMaterial color="#273036" transparent opacity={.4} depthWrite={false}/></mesh>
        {[-.7,.7].map(z=><mesh key={z} position={[0,-1.15,z]}><boxGeometry args={[4.2,.12,.12]}/><meshStandardMaterial color="#252c2d"/></mesh>)}
      </group>
    </group>
    {runtime.settings.graphicsQuality!=='low'&&<spotLight ref={spotLight} position={[0,.35,-3.7]} target-position={[0,-18,-12]} angle={.4} intensity={0} distance={70} penumbra={.4}/>}
    {runtime.settings.graphicsQuality!=='low'&&<>
      <pointLight position={[-1.55,1.1,-1.2]} color="#e52d32" intensity={1.5} distance={5} decay={2}/>
      <pointLight position={[1.55,1.1,-1.2]} color="#32d34b" intensity={1.5} distance={5} decay={2}/>
    </>}
  </RigidBody>
}
