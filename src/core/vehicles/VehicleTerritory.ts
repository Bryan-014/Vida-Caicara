import type { GameRuntime } from '../input/runtime'
/** Check the near swept footprint. Distant preparation is handled by streaming's bounded target. */
export function vehicleCorridorReady(runtime:GameRuntime,p:{x:number;z:number},forward:{x:number;z:number},right:{x:number;z:number},distance:number) {
 if(!runtime.streaming.active)return {ready:true,reason:'',queries:0}
 let queries=0
 const length=Math.min(12,Math.max(4,distance))
 for(const d of [-2,0,2,4,8,12]){
  if(d>length)break
  for(const side of [-1,1]){
   const point={x:p.x+forward.x*d+right.x*side,z:p.z+forward.z*d+right.z*side};queries++
   if(!runtime.streaming.canEnter?.(point,false))return {ready:false,reason:runtime.streaming.gateReason||'Área física indisponível',queries}
   if(!runtime.vehicleCollidersReady?.(point))return {ready:false,reason:'Colisores essenciais em preparação',queries}
  }
 }
 return {ready:true,reason:'',queries}
}
