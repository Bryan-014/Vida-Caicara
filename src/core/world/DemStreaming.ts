import type { MapTerrain } from './MapData'
export interface DemPage { id:string; path:string; bytes:number; bounds:[number,number,number,number] }
export interface ResidentDem { page:DemPage; terrain:MapTerrain }
export const demKey=(east:number,north:number)=>`${Math.floor(east/960)}:${Math.floor(north/960)}`
export function terrainAt(terrain:MapTerrain,east:number,north:number):MapTerrain {
 if(!terrain.detailTiles)return terrain
 for(const [x,n] of [[east,north],[east-.001,north],[east,north-.001],[east-.001,north-.001]]){
  const tile=terrain.detailTiles.get(demKey(x,n))
  if(tile && east>=tile.minEast && east<=tile.maxEast && north>=tile.minNorth && north<=tile.maxNorth)return tile
 }
 return terrain
}
export function demDistance(page:DemPage,p:{x:number;z:number}){
 const [x0,n0,x1,n1]=page.bounds
 return Math.hypot(Math.max(x0-p.x,0,p.x-x1),Math.max(n0+p.z,0,-p.z-n1))
}
export function validateDemPage(value:unknown,page:DemPage):asserts value is MapTerrain {
 const t=value as MapTerrain
 if(!t||t.cols!==33||t.rows!==33||t.spacingX!==30||t.spacingY!==30||!Array.isArray(t.elevationMeters)||t.elevationMeters.length!==1089||!t.elevationMeters.every(Number.isFinite)||[t.minEast,t.minNorth,t.maxEast,t.maxNorth].some((v,i)=>v!==page.bounds[i]))throw Error(`Bloco DEM inválido: ${page.id}`)
 if(t.surfacePositions && (!Array.isArray(t.surfacePositions)||t.surfacePositions.length%9||!t.surfacePositions.every(Number.isFinite)))throw Error('Recorte costeiro inválido')
}
/** Abortable, bounded detail DEM cache. Overview samples are never used as physical readiness. */
export class DemStreamCache {
 readonly resident=new Map<string,ResidentDem>()
 private pending=new Map<string,AbortController>()
 private wanted=new Set<string>()
 readonly failed=new Map<string,string>()
 private retries=new Map<string,{attempts:number;at:number}>()
 revision=0
 disposed=false
 constructor(readonly pages:DemPage[],private load:(p:DemPage,signal:AbortSignal)=>Promise<MapTerrain>){ }
 reconcile(player:{x:number;z:number},target?:{x:number;z:number},radius=2800){
  if(this.disposed)return
  const rank=(p:DemPage)=>{const d=demDistance(p,player),t=target?demDistance(p,target):Infinity;return target&&t<180?-2e6+t:d<180?-1e6+d:d}
  let bytes=0
  const wanted=this.pages.filter(p=>demDistance(p,player)<radius || (target&&demDistance(p,target)<180)).sort((a,b)=>rank(a)-rank(b)).filter(p=>{if(bytes+p.bytes*4>16*1024*1024)return false;bytes+=p.bytes*4;return true}).slice(0,64)
  this.wanted=new Set(wanted.map(p=>p.id))
  for(const [id,c]of this.pending)if(!this.wanted.has(id)){c.abort();this.pending.delete(id)}
  for(const id of this.resident.keys())if(!this.wanted.has(id)){this.resident.delete(id);this.revision++}
  for(const p of wanted){
   if(this.pending.size>=2)break
   const retry=this.retries.get(p.id)
   if(this.resident.has(p.id)||this.pending.has(p.id)||(retry&&retry.at>performance.now())||(retry&&retry.at===Infinity))continue
   const controller=new AbortController();this.pending.set(p.id,controller)
   this.retries.set(p.id,{attempts:(retry?.attempts??0)+1,at:Infinity})
   this.load(p,controller.signal).then(terrain=>{
    if(this.disposed||controller.signal.aborted||this.pending.get(p.id)!==controller)return
    validateDemPage(terrain,p);this.resident.set(p.id,{page:p,terrain});this.failed.delete(p.id);this.retries.delete(p.id);this.revision++
   }).catch(error=>{if(!controller.signal.aborted){this.failed.set(p.id,String(error));const attempts=this.retries.get(p.id)?.attempts??1;this.retries.set(p.id,{attempts,at:attempts>=3?Infinity:performance.now()+Math.min(8000,1000*2**(attempts-1))});this.revision++}}).finally(()=>{if(this.pending.get(p.id)===controller)this.pending.delete(p.id)})
  }
  for(const id of this.failed.keys())if(!this.wanted.has(id)){this.failed.delete(id);this.retries.delete(id)}
  for(const id of this.retries.keys())if(!this.wanted.has(id))this.retries.delete(id)
 }
 ready(p:{x:number;z:number}){const required=this.pages.filter(t=>demDistance(t,p)<120);return required.length>0&&required.every(t=>this.resident.has(t.id))}
 dispose(){this.disposed=true;for(const c of this.pending.values())c.abort();this.pending.clear();this.resident.clear()}
}
