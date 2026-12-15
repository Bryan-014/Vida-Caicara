import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {useRapier} from '@react-three/rapier'
import * as THREE from 'three'
import type {MapSector} from './MapData'
import type {GameRuntime,CollisionCategory} from '../input/runtime'
const categories:CollisionCategory[]=['terrain','building','player','infrastructure','safety']
const colors:Record<CollisionCategory,string>={terrain:'#43d0ed',building:'#ffae4c',player:'#72f58b',infrastructure:'#e77cff',safety:'#ff4964'}
function categoryOf(collider:{parent:()=>{userData?:unknown}|null}):CollisionCategory{
 const data=collider.parent()?.userData as {category?:CollisionCategory}|undefined
 return data?.category&&categories.includes(data.category)?data.category:'infrastructure'
}
function boundsLines(items:Iterable<{minX:number;maxX:number;minZ:number;maxZ:number}>,p:{x:number;y:number;z:number},range:number){
 const values:number[]=[]
 for(const b of items){
  const x=Math.max(b.minX,Math.min(p.x,b.maxX)),z=Math.max(b.minZ,Math.min(p.z,b.maxZ))
  if(Math.hypot(x-p.x,z-p.z)>range)continue
  const y=p.y+0.08
  for(const [a,c] of [[[b.minX,b.minZ],[b.maxX,b.minZ]],[[b.maxX,b.minZ],[b.maxX,b.maxZ]],[[b.maxX,b.maxZ],[b.minX,b.maxZ]],[[b.minX,b.maxZ],[b.minX,b.minZ]]])values.push(a[0],y,a[1],c[0],y,c[1])
 }
 return values
}
/** Rapier outlines and optional technical bounds; entirely idle while disabled. */
export function CollisionDebug({runtime,sector}:{runtime:GameRuntime;sector:MapSector}){
 const {world,rapier}=useRapier()
 const group=useRef<THREE.Group>(null)
 const lines=useMemo(()=>Object.fromEntries([...categories,'blocks','cells','sectors'].map(k=>[k,new THREE.BufferGeometry()])) as Record<CollisionCategory|'blocks'|'cells'|'sectors',THREE.BufferGeometry>,[])
 const last=useRef(0),seen=useRef(0)
 useEffect(()=>()=>Object.values(lines).forEach(g=>g.dispose()),[lines])
 useFrame((_,dt)=>{
  if(group.current)group.current.visible=runtime.debug.open&&runtime.debug.collisionView
  if(runtime.debug.diagnoseRevision!==seen.current){
   seen.current=runtime.debug.diagnoseRevision
   const p=runtime.player.position,v=runtime.input
   const yaw=runtime.camera.yaw,forward=v.forward||1,right=v.right
   const dx=right*Math.cos(yaw)-forward*Math.sin(yaw),dz=-right*Math.sin(yaw)-forward*Math.cos(yaw),length=Math.hypot(dx,dz)||1
   const ray=new rapier.Ray({x:p.x,y:p.y+.35,z:p.z},{x:dx/length,y:0,z:dz/length})
   const hit=world.castRayAndGetNormal(ray,5,true,undefined,undefined,undefined,undefined,c=>categoryOf(c)!=='player')
   const b=[...runtime.debug.blockBounds].map(([id,b])=>({id,distance:Math.hypot(Math.max(b.minX-p.x,0,p.x-b.maxX),Math.max(b.minZ-p.z,0,p.z-b.maxZ),Math.min(Math.abs(p.x-b.minX),Math.abs(p.x-b.maxX),Math.abs(p.z-b.minZ),Math.abs(p.z-b.maxZ)))})).sort((a,b)=>a.distance-b.distance)[0]
   const data=hit?.collider.parent()?.userData as {category?:string;owner?:string;source?:string}|undefined
   runtime.debug.collisionReport=JSON.stringify({kind:hit?'rapier-ray':'no-rapier-hit',collider:hit?.collider.handle??null,category:hit?categoryOf(hit.collider):runtime.streaming.gateReason?'streaming-gate':'none',owner:data?.owner??null,source:data?.source??null,position:p,hitPosition:hit?ray.pointAt(hit.timeOfImpact):null,normal:hit?.normal??null,sector:sector.id,cell:runtime.streaming.cell,streamingGate:runtime.streaming.gateReason||null,nearestDemBlock:b??null,loaded:runtime.streaming.loaded,terrainReady:runtime.terrainReady.size,time:new Date().toISOString()},null,2)
  }
  if(!runtime.debug.open||!runtime.debug.collisionView)return
  last.current+=dt;if(last.current<.25)return;last.current=0
  const p=runtime.player.position,range=Math.max(20,Math.min(600,runtime.debug.collisionRange))
  for(const category of categories){
   const geometry=lines[category]
   const vertices=runtime.debug.collisionCategories[category]?world.debugRender(undefined,c=>categoryOf(c)===category&&Math.hypot(c.translation().x-p.x,c.translation().z-p.z)<=range).vertices:new Float32Array()
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeBoundingSphere()
  }
  for(const [key,show,items] of [['blocks',runtime.debug.showBlockBounds,runtime.debug.blockBounds.values()],['cells',runtime.debug.showCellBounds,runtime.debug.cellBounds.values()],['sectors',runtime.debug.showSectorBounds,[{minX:sector.bounds?.minEast??0,maxX:sector.bounds?.maxEast??0,minZ:-(sector.bounds?.maxNorth??0),maxZ:-(sector.bounds?.minNorth??0)}]]] as const){
   const vertices=show?boundsLines(items,p,range):[]
   lines[key].setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));lines[key].computeBoundingSphere()
  }
 })
 return <group ref={group} visible={false}>{categories.map(k=><lineSegments key={k} geometry={lines[k]} frustumCulled={false}><lineBasicMaterial color={colors[k]} depthTest={false} transparent opacity={.85}/></lineSegments>)}{(['blocks','cells','sectors'] as const).map((k,i)=><lineSegments key={k} geometry={lines[k]} frustumCulled={false}><lineBasicMaterial color={['#e8ed76','#fff7b0','#ffffff'][i]} depthTest={false} transparent opacity={.75}/></lineSegments>)}</group>
}
