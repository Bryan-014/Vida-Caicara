import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { MutableRefObject } from 'react'
import type { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat'
import type { GameRuntime } from '../input/runtime'
import { POLICE } from './VehicleConfig'

const wheelNames=['WheelFrontLeft','WheelFrontRight','WheelRearLeft','WheelRearRight']

export function PoliceModel({runtime,controller}:{runtime:GameRuntime;controller:MutableRefObject<DynamicRayCastVehicleController|null>}) {
  const {scene}=useGLTF(POLICE.model!)
  const lodGroups=useRef<THREE.Group[]>([])
  const mount=useRef<THREE.Group>(null)
  const lightNodes=useRef<THREE.PointLight[]>([])
  const headLightNodes=useRef<THREE.PointLight[]>([])
  const rearLightNodes=useRef<THREE.PointLight[]>([])
  const prepared=useMemo(()=>{
    const root=scene.clone(true)
    root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}})
    root.updateMatrixWorld(true)
    const box=new THREE.Box3().setFromObject(root),center=box.getCenter(new THREE.Vector3())
    const steer:THREE.Group[]=[],roll:THREE.Group[]=[]
    for(const name of wheelNames){
      const mesh=root.getObjectByName(name)
      if(!mesh?.parent)continue
      const parent=mesh.parent,point=new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())
      parent.worldToLocal(point)
      const steering=new THREE.Group(),rolling=new THREE.Group()
      steering.position.copy(point);parent.add(steering);steering.add(rolling);rolling.attach(mesh)
      steer.push(steering);roll.push(rolling)
    }
    return {root,offset:[-center.x*POLICE.scale!,-box.min.y*POLICE.scale!-.3,-center.z*POLICE.scale!] as [number,number,number],steer,roll}
  },[scene])
  useFrame(({camera})=>{
    const c=controller.current;if(!c)return
    prepared.steer.forEach((pivot,i)=>{pivot.rotation.y=i<2?(c.wheelSteering(i)??0):0})
    prepared.roll.forEach((pivot,i)=>{pivot.rotation.x=-(c.wheelRotation(i)??0)})
    if(mount.current){const distance=camera.position.distanceTo(mount.current.getWorldPosition(new THREE.Vector3()));const detailed=distance<120;lodGroups.current.forEach((g,i)=>{if(g)g.visible=(i===0)===detailed});runtime.vehicle.lod=detailed?0:3;runtime.vehicle.triangles=detailed?115087:164}
    const phase=Math.floor(performance.now()/230)%2
    lightNodes.current.forEach((light,i)=>{if(light)light.intensity=runtime.vehicle.lights&&phase===i?12:0})
    headLightNodes.current.forEach(light=>{if(light)light.intensity=runtime.vehicle.headlights?7:0})
    const braking=runtime.vehicle.driving&&runtime.input.forward<0&&runtime.vehicle.signedSpeed>=-.5
    rearLightNodes.current.forEach(light=>{if(light)light.intensity=braking?4:.6})
  })
  const low=runtime.settings.graphicsQuality==='low'
  return <group ref={mount}>
    <group rotation={[0,Math.PI,0]}><group ref={node=>{if(node)lodGroups.current[0]=node}} position={prepared.offset} scale={POLICE.scale}><primitive object={prepared.root}/></group></group>
    <group ref={node=>{if(node)lodGroups.current[1]=node}} visible={false}>
      <mesh position={[0,.35,0]}><boxGeometry args={[1.9,.75,4.1]}/><meshStandardMaterial color="#252c31"/></mesh>
      <mesh position={[0,.9,-.1]}><boxGeometry args={[1.6,.65,2.3]}/><meshStandardMaterial color="#e9e8df"/></mesh>
      {POLICE.wheels.map(([x,,z],i)=><mesh key={i} position={[x,-.05,z]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.35,.35,.2,8]}/><meshStandardMaterial color="#16191b"/></mesh>)}
      <mesh position={[0,1.3,0]}><boxGeometry args={[.7,.1,.2]}/><meshBasicMaterial color="#3b57dc"/></mesh>
    </group>
    {!low&&[-1,1].map((side,index)=><group key={side}>
      <pointLight ref={node=>{if(node)lightNodes.current[index]=node}} position={[side*.34,1.59,-.2]} color={index?'#285bff':'#f32329'} intensity={0} distance={7} decay={2}/>
      <pointLight ref={node=>{if(node)headLightNodes.current[index]=node}} position={[side*.68,.57,-1.92]} color="#fff2d7" intensity={0} distance={11} decay={2}/>
      <pointLight ref={node=>{if(node)rearLightNodes.current[index]=node}} position={[side*.69,.6,1.86]} color="#e3232b" intensity={.6} distance={5} decay={2}/>
    </group>)}
  </group>
}
