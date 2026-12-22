export interface ResourceCost { geometries:number; textures:number; colliders:number }
export const WORLD_RESOURCE_LIMITS:ResourceCost={geometries:768,textures:48,colliders:384}
export const VEHICLE_GEOMETRY_HEADROOM = 40
const zero=():ResourceCost=>({geometries:0,textures:0,colliders:0})
/** A world-wide ledger and soft time budget; indivisible jobs may exceed 4 ms. */
export class PreparationBudget {
 readonly used=zero()
 private frame=-1
 private jobs=0
 private colliderJobs=0
 private publicationJobs=0
 private milliseconds=0
 constructor(readonly limits:ResourceCost=WORLD_RESOURCE_LIMITS){}
 reserve(cost:Partial<ResourceCost>,teleport=false,vehicle=false):(()=>void)|undefined{
  const c={...zero(),...cost}
  for(const k of Object.keys(c) as (keyof ResourceCost)[])if(!Number.isInteger(c[k])||c[k]<0||this.used[k]+c[k]>this.limits[k]+(teleport?({geometries:48,textures:0,colliders:48} as ResourceCost)[k]:0)-(k==='geometries'&&this.limits.geometries===WORLD_RESOURCE_LIMITS.geometries&&!teleport&&!vehicle?VEHICLE_GEOMETRY_HEADROOM:0))return undefined
  for(const k of Object.keys(c) as (keyof ResourceCost)[])this.used[k]+=c[k]
  let active=true
  return()=>{if(!active)return;active=false;for(const k of Object.keys(c) as (keyof ResourceCost)[])this.used[k]-=c[k]}
 }
 run<T>(frame:number,create:()=>T,teleport=false,stage: 'geometry'|'collider'|'detail'|'publication'|'streaming'='geometry'):{value:T}|undefined{
  if(frame!==this.frame){this.frame=frame;this.jobs=0;this.colliderJobs=0;this.publicationJobs=0;this.milliseconds=0}
  if(stage==='publication' && (this.jobs>0 || this.publicationJobs>0))return undefined
  if(stage==='streaming' && !teleport && (this.jobs>0 || this.publicationJobs>0))return undefined
  if(stage==='detail' && (this.publicationJobs>0 || this.jobs>=1))return undefined
  if(stage==='geometry' && this.publicationJobs>0)return undefined
  if(stage==='collider' && this.colliderJobs>=1)return undefined
  if(this.jobs>=(teleport?4:2)||this.milliseconds>=(teleport?8:4))return undefined
  const start=performance.now();this.jobs++;if(stage==='collider')this.colliderJobs++;if(stage==='publication')this.publicationJobs++
  try{return {value:create()}}finally{this.milliseconds+=performance.now()-start}
 }
}
