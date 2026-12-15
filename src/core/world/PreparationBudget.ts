export interface ResourceCost { geometries:number; textures:number; colliders:number }
export const WORLD_RESOURCE_LIMITS:ResourceCost={geometries:768,textures:48,colliders:384}
const zero=():ResourceCost=>({geometries:0,textures:0,colliders:0})
/** A world-wide ledger and soft time budget; indivisible jobs may exceed 4 ms. */
export class PreparationBudget {
 readonly used=zero()
 private frame=-1
 private jobs=0
 private milliseconds=0
 constructor(readonly limits:ResourceCost=WORLD_RESOURCE_LIMITS){}
 reserve(cost:Partial<ResourceCost>,teleport=false):(()=>void)|undefined{
  const c={...zero(),...cost}
  for(const k of Object.keys(c) as (keyof ResourceCost)[])if(!Number.isInteger(c[k])||c[k]<0||this.used[k]+c[k]>this.limits[k]+(teleport?({geometries:48,textures:0,colliders:48} as ResourceCost)[k]:0))return undefined
  for(const k of Object.keys(c) as (keyof ResourceCost)[])this.used[k]+=c[k]
  let active=true
  return()=>{if(!active)return;active=false;for(const k of Object.keys(c) as (keyof ResourceCost)[])this.used[k]-=c[k]}
 }
 run<T>(frame:number,create:()=>T,teleport=false):{value:T}|undefined{
  if(frame!==this.frame){this.frame=frame;this.jobs=0;this.milliseconds=0}
  if(this.jobs>=(teleport?4:2)||this.milliseconds>=(teleport?8:4))return undefined
  const start=performance.now();this.jobs++
  try{return {value:create()}}finally{this.milliseconds+=performance.now()-start}
 }
}
