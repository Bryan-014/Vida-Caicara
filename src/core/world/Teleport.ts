import { distanceToCell, type WorldCell } from './SpatialRendering'
import { surfaceAt } from './Hydrography'
import { sampleTerrainSurfaceElevation } from './RoadGeometry'
import { sectorLocalBounds, type MapSector } from './MapData'
export type AltitudeMode = 'surface' | 'keep' | 'custom'
export interface TeleportDestination { x: number; y: number; z: number; fly: boolean; ground: number; water: boolean }
export interface TeleportState {
  status: 'idle' | 'preparing' | 'ready' | 'complete' | 'failed' | 'cancelled'
  openMap: boolean
  validated:boolean;originRegion:string;destinationRegion:string;sectorId:string;stage:string;lastProgress:number;progressCount:number
  pagesNeeded:number;pagesRequested:number;pagesReady:number;waitingPreparation:number;demNeeded:number;demReady:number;collidersNeeded:number;collidersReady:number;budgetLimited:boolean;failureReason:string
  collisionCells: Set<string>
  destination?: TeleportDestination; previous?: TeleportDestination; started: number; preparationMs: number; message: string; revision: number
}
export const createTeleportState = (): TeleportState => ({ openMap:false,collisionCells:new Set(),status:'idle',started:0,preparationMs:0,message:'',revision:0,originRegion:'',destinationRegion:'',sectorId:'',stage:'',lastProgress:0,progressCount:0,validated:false,pagesNeeded:0,pagesRequested:0,pagesReady:0,waitingPreparation:0,demNeeded:0,demReady:0,collidersNeeded:0,collidersReady:0,budgetLimited:false,failureReason:'' })
export function inRing(x: number, north: number, ring: [number, number][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if ((a[1] > north) !== (b[1] > north) && x < (b[0] - a[0]) * (north - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}
export function destinationFor(sector: MapSector, x: number, z: number, mode: AltitudeMode, altitude: number, player: {x:number;y:number;z:number}): TeleportDestination {
  const b = sectorLocalBounds(sector), north = -z
  if (![x,z,altitude].every(Number.isFinite) || x < b.minEast || x > b.maxEast || north < b.minNorth || north > b.maxNorth) throw new Error('Destino fora do setor carregado.')
  if (surfaceAt(sector,x,z).type==='unknown') throw new Error('Destino fora do corredor disponibilizado.')
  if (!sector.terrain) throw new Error('DEM indisponível no destino.')
  const ground = sampleTerrainSurfaceElevation(sector.terrain, x, north)
  if (ground === undefined) throw new Error('DEM indisponível no destino.')
  const water = surfaceAt(sector,x,z).type === 'water'
  const agl = mode === 'surface' ? 1.05 : mode === 'keep' ? player.y - (sampleTerrainSurfaceElevation(sector.terrain,player.x,-player.z) ?? ground) : altitude
  if (!Number.isFinite(agl) || agl < 1.05 || agl > 6500) throw new Error('Altitude AGL deve estar entre 1,05 e 6.500 m.')
  if (agl < 5 && Math.max(...[[.6,0],[-.6,0],[0,.6],[0,-.6]].map(([dx,dn])=>sampleTerrainSurfaceElevation(sector.terrain,x+dx,north+dn)-ground)) > .2) throw new Error('Terreno muito inclinado para pouso seguro. Escolha outro ponto ou voe acima de 5 m.')
  if (water && agl < 5) throw new Error('Destino aquático: selecione voo a pelo menos 5 m AGL.')
  // Conservative capsule clearance, including footprint edges and building roofs.
  for (const building of sector.buildings) {
    const ring = building.footprint
    const inside = inRing(x,north,ring) && !(building.holes ?? []).some(r => inRing(x,north,r))
    const nearEdge = [ring,...(building.holes ?? [])].some(r => r.some((a,i) => {
      const c=r[(i+1)%r.length], dx=c[0]-a[0], dy=c[1]-a[1]
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(north-a[1])*dy)/(dx*dx+dy*dy||1)))
      return Math.hypot(x-a[0]-t*dx,north-a[1]-t*dy)<0.6
    }))
    if ((inside || nearEdge) && ground+agl-0.8 < (building.elevation ?? ground)+building.height+1) throw new Error('Destino muito próximo de uma edificação. Escolha outro ponto ou uma altitude maior.')
  }
  return {x,y:ground+agl,z,ground,water,fly:mode!=='surface' && agl>1.1}
}
/** SVG inverse: accounts for meet letterboxing, pan, zoom and rotated map contents. */
export function mapPointer(clientX:number,clientY:number,rect:{left:number;top:number;width:number;height:number},center:[number,number],width:number,height:number,yaw=0):[number,number] {
  const scale=Math.min(rect.width/width,rect.height/height)
  const dx=(clientX-rect.left-rect.width/2)/scale, dz=(clientY-rect.top-rect.height/2)/scale
  return [center[0]+dx*Math.cos(yaw)-dz*Math.sin(yaw),center[1]+dx*Math.sin(yaw)+dz*Math.cos(yaw)]
}

export function destinationColliderStatus(cells:WorldCell[],target:{x:number;z:number},ready:Set<string>,radius=240){
 const essential=cells.filter(c=>c.buildings.length>0&&distanceToCell(target.x,target.z,c)<radius)
 return {needed:essential.length,ready:essential.filter(c=>ready.has(c.id)).length}
}
export function beginTeleport(state:TeleportState,target:TeleportDestination,now=performance.now(),route?:{origin:string;destination:string;sector:string}) {
 state.destination={...target};state.started=now;state.lastProgress=now;state.progressCount=0;state.preparationMs=0;state.status='preparing';state.stage='Solicitando recursos territoriais';state.message='Preparando terreno e colisões';state.failureReason=''
 state.originRegion=route?.origin??'';state.destinationRegion=route?.destination??'';state.sectorId=route?.sector??''
 state.validated=false;state.pagesNeeded=0;state.pagesRequested=0;state.pagesReady=0;state.waitingPreparation=0;state.demNeeded=0;state.demReady=0;state.collidersNeeded=0;state.collidersReady=0;state.budgetLimited=false
}
export function updateTeleportProgress(state:TeleportState,progress:{pagesNeeded:number;pagesRequested?:number;pagesReady:number;waitingPreparation?:number;demNeeded:number;demReady:number;collidersNeeded:number;collidersReady:number;budgetLimited:boolean},now=performance.now()) {
 if(!['preparing','ready'].includes(state.status))return
 state.preparationMs=now-state.started
 const count=progress.pagesReady+progress.demReady+progress.collidersReady
 if(count>state.progressCount){state.progressCount=count;state.lastProgress=now}
 Object.assign(state,progress)
 state.stage=progress.demReady<progress.demNeeded?'Carregando DEM do destino':progress.pagesReady<progress.pagesNeeded?'Carregando páginas essenciais':progress.collidersReady<progress.collidersNeeded?'Preparando colisores':'Confirmando prontidão física'
}
export function failTeleport(state:TeleportState,reason:string,now=performance.now()) {
 if(!['preparing','ready'].includes(state.status))return
 state.preparationMs=now-state.started;state.status='failed';state.stage='Falha';state.failureReason=reason;state.message=`${reason} Posição preservada.`
}
export function teleportTimeout(state:TeleportState,now=performance.now()) {
 if(!['preparing','ready'].includes(state.status))return false
 if(now-state.started>90000){failTeleport(state,'Limite total de 90 s excedido.',now);return true}
 if(now-state.lastProgress>20000){failTeleport(state,`Sem progresso por 20 s em: ${state.stage}.`,now);return true}
 return false
}
export function cancelTeleport(state:TeleportState) {
 if(state.status!=='preparing' && state.status!=='ready')return
 state.preparationMs=performance.now()-state.started;state.status='cancelled';state.stage='Cancelado';state.failureReason='';state.message='Teleporte cancelado; posição preservada.'
}
export function isWater(sector:MapSector,x:number,z:number) {
 return surfaceAt(sector,x,z).type === 'water'
}
