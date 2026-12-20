import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import { vehicleDefinition } from './VehicleConfig'
export function VehicleCamera({runtime}:{runtime:GameRuntime}) {
  const {camera}=useThree(),{world,rapier}=useRapier()
  const previousYaw=useRef<number|null>(null)
  const [target,desired,direction]=useMemo(()=>[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],[])
  useFrame((_,dt)=>{
    const s=runtime.vehicle
    if(!s.driving||vehicleDefinition(s.modelId).category==='helicopter'){previousYaw.current=null;return}
    if(previousYaw.current!==null)runtime.camera.yaw+=Math.atan2(Math.sin(s.yaw-previousYaw.current),Math.cos(s.yaw-previousYaw.current))
    previousYaw.current=s.yaw
    const p=s.position,yaw=runtime.camera.yaw,pitch=runtime.camera.pitch
    target.set(p.x,p.y+.9,p.z)
    if(runtime.mode==='first-person'){
      desired.set(p.x-Math.sin(s.yaw)*1.7,p.y+.85,p.z-Math.cos(s.yaw)*1.7)
      target.copy(desired).add(new THREE.Vector3(-Math.sin(yaw),Math.sin(pitch),-Math.cos(yaw)))
    }else{
      const distance=6+Math.min(3,s.speed*.08)
      desired.set(p.x+Math.sin(yaw)*distance,p.y+2.8+pitch*3,p.z+Math.cos(yaw)*distance)
      direction.copy(desired).sub(target);const length=direction.length();direction.normalize()
      const hit=world.castRay(new rapier.Ray(target,direction),length,true,undefined,undefined,undefined,undefined,c=>!['vehicle','player'].includes((c.parent()?.userData as {category?:string}|undefined)?.category??''))
      if(hit)desired.copy(target).addScaledVector(direction,Math.max(.2,hit.timeOfImpact-.3))
    }
    camera.position.lerp(desired,1-Math.exp(-7*Math.min(dt,.1)));camera.lookAt(target)
  })
  return null
}
