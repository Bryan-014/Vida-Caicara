import type { World, Collider, RigidBody } from '@dimforge/rapier3d-compat'
import type Rapier from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import type { VehicleModelConfig } from './VehicleConfig'
export type PlacementResult = {position:{x:number;y:number;z:number};reason:''}|{position:null;reason:string;preparing:boolean}
/** Physical support and full cabin clearance, with a specific rejection reason. */
export function inspectVehiclePlacement(world:World,rapier:typeof Rapier,runtime:GameRuntime,p:{x:number;y:number;z:number},yaw:number,own?:RigidBody,person=false,config?:VehicleModelConfig):PlacementResult {
 const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw)
 const samples=person?[[0,0]]:config?.category==='helicopter'?[[0,0],[-.8,-2],[.8,-2],[-.8,2],[.8,2]]:[[0,0],[-.79,-1.3],[.79,-1.3],[-.79,1.3],[.79,1.3]]
 const heights:number[]=[]
 for(const [x,z] of samples){
  const o=new THREE.Vector3(x,0,z).applyQuaternion(q).add(new THREE.Vector3(p.x,p.y+8,p.z))
  if(runtime.streaming.active&&!runtime.streaming.canEnter?.(o,false)){
   const reason=runtime.streaming.gateReason||'Cobertura territorial indisponível'
   return {position:null,reason,preparing:/DEM|colis|prepar|estabilidade|página/i.test(reason)}
  }
  if(runtime.streaming.active&&!runtime.vehicleCollidersReady?.(o))return {position:null,reason:'Colisor territorial em preparação',preparing:true}
  const hit=world.castRayAndGetNormal(new rapier.Ray(o,{x:0,y:-1,z:0}),20,true,undefined,undefined,undefined,own,(c:Collider)=>{
   const category=(c.parent()?.userData as {category?:string}|undefined)?.category
   return category!=='player'&&category!=='vehicle'&&category!=='building'
  })
  if(!hit)return {position:null,reason:'Raycast sem superfície física válida',preparing:false}
  if(hit.normal.y<.8)return {position:null,reason:'Inclinação incompatível',preparing:false}
  heights.push(o.y-hit.timeOfImpact)
 }
 if(Math.max(...heights)-Math.min(...heights)>(person?.35:1))return {position:null,reason:'Inclinação incompatível',preparing:false}
 const pos={x:p.x,y:Math.max(...heights)+(person?1.05:config?.category==='helicopter'?1.35:.85),z:p.z}
 const center={...pos,y:pos.y+(person?0:.35)}
 const shape=person?new rapier.Capsule(.48,.34):config?.category==='helicopter'?new rapier.Cuboid(3.3,.7,5.3):new rapier.Cuboid(.95,.65,2.15)
 const blocked=world.intersectionWithShape(center,q,shape,undefined,undefined,undefined,own,c=>(c.parent()?.userData as {category?:string}|undefined)?.category!=='player')
 return blocked?{position:null,reason:'Espaço ocupado por obstáculo',preparing:false}:{position:pos,reason:''}
}
export function findVehiclePlacement(world:World,rapier:typeof Rapier,runtime:GameRuntime,p:{x:number;y:number;z:number},yaw:number,own?:RigidBody,person=false){return inspectVehiclePlacement(world,rapier,runtime,p,yaw,own,person).position}
/** Bounded fan in front and to both sides; no global search. */
export function vehicleSpawnCandidates(anchor:{x:number;y:number;z:number},yaw:number,upright=false){
 if(upright)return [{...anchor}]
 const result:{x:number;y:number;z:number}[]=[]
 for(const d of [6,9,12])for(const lateral of [0,-3,3,-6,6])result.push({x:anchor.x-Math.sin(yaw)*d+Math.cos(yaw)*lateral,y:anchor.y,z:anchor.z-Math.cos(yaw)*d-Math.sin(yaw)*lateral})
 return result
}
