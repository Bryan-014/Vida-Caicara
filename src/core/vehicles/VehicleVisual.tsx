import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { MutableRefObject } from 'react'
import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import { COMPACT, type VehicleModelConfig } from './VehicleConfig'
import { PoliceModel } from './PoliceModel'
import type { GameRuntime } from '../input/runtime'

export function VehicleVisual({runtime,controller,config=COMPACT}:{runtime:GameRuntime;controller:MutableRefObject<DynamicRayCastVehicleController|null>;config?:VehicleModelConfig}) {
  const paint=useMemo(()=>new THREE.MeshStandardMaterial({color:runtime.vehicle.color,roughness:.65}),[runtime])
  const materials=useMemo(()=>({trim:new THREE.MeshStandardMaterial({color:'#242d30'}), glass:new THREE.MeshStandardMaterial({color:'#719da5',roughness:.23}), light:new THREE.MeshStandardMaterial({color:'#fff2c2'}), rear:new THREE.MeshStandardMaterial({color:'#b92e32'}), hub:new THREE.MeshStandardMaterial({color:'#afbab8',metalness:.4})}),[])
  const wheels=useMemo(()=>COMPACT.wheels.map(()=>new THREE.Group()),[])
  useEffect(()=>()=>{paint.dispose();Object.values(materials).forEach(m=>m.dispose())},[paint,materials])
  useFrame(()=>{if(config.id!=='compact-01')return;paint.color.set(runtime.vehicle.color);const c=controller.current;if(!c)return
    wheels.forEach((w,i)=>{w.position.set(COMPACT.wheels[i][0],-(c.wheelSuspensionLength(i)??.32),COMPACT.wheels[i][2]);w.rotation.y=c.wheelSteering(i)??0;w.children[0].rotation.x=c.wheelRotation(i)??0})
  })
  const box=(key:string,p:[number,number,number],s:[number,number,number],material:THREE.Material)=> <mesh key={key} position={p} material={material} castShadow receiveShadow><boxGeometry args={s}/></mesh>
  if(config.id==='police-suv')return <PoliceModel runtime={runtime} controller={controller}/>
  return <group name="debug-vehicle-visual">
    {box('body',[0,.15,0],[1.7,.5,4],paint)}
    {box('cabin',[0,.68,.15],[1.5,.62,2.1],paint)}
    {box('windshield',[0,.7,-.915],[1.35,.46,.025],materials.glass)}
    {box('backglass',[0,.7,1.215],[1.35,.42,.025],materials.glass)}
    {[-1,1].flatMap(s=>[
      box(`window-front${s}`,[s*.756,.72,-.35],[.025,.42,.83],materials.glass),
      box(`window-rear${s}`,[s*.756,.72,.63],[.025,.42,.78],materials.glass),
      box(`door${s}`,[s*.857,.18,.1],[.012,.39,.025],materials.trim),
      box(`handle${s}`,[s*.86,.34,-.03],[.025,.045,.2],materials.hub),
      box(`head${s}`,[s*.57,.2,-2.01],[.4,.2,.035],materials.light),
      box(`tail${s}`,[s*.61,.2,2.01],[.26,.23,.035],materials.rear),
    ])}
    {[-1,1].map(s=>box(`bumper${s}`,[0,-.02,s*2.025],[1.72,.16,.08],materials.trim))}
    {wheels.map((wheel,i)=><primitive key={i} object={wheel}><group>
      <mesh rotation={[0,0,Math.PI/2]} material={materials.trim} castShadow><cylinderGeometry args={[.31,.31,.22,12]}/></mesh>
      <mesh rotation={[0,0,Math.PI/2]} material={materials.hub}><cylinderGeometry args={[.17,.17,.235,8]}/></mesh>
    </group></primitive>)}
  </group>
}
