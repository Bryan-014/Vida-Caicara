import { useEffect,useState } from 'react'
import type { MapSector } from '../../core/world/MapData'
export type AtlasLevel='far'|'mid'|'near'
interface Tile {id:string;path:string;bounds:[number,number,number,number];bytes:number}
interface Layer {level:AtlasLevel;path:string;bytes:number;tiles?:Tile[]}
interface AtlasManifest {version:number;sectorId:string;layers:Layer[]}
const bases=new Map<AtlasLevel,MapSector>()
const pages=new Map<string,Partial<MapSector>>()
let manifestPromise:Promise<AtlasManifest>|undefined
const root='/maps/atlas/litoral-conectado/'
/** Detail replaces a matching generalized feature; absent pages leave base intact. */
export function composeAtlasPage(base:MapSector,selected:Partial<MapSector>[]):MapSector {
 const merge=<T extends {id:string}>(general:T[],detail:T[])=>{const items=new Map(general.map(item=>[item.id,item]));for(const item of detail)items.set(item.id,item);return [...items.values()]}
 return {...base,roads:merge(base.roads,selected.flatMap(p=>p.roads??[])),water:merge(base.water??[],selected.flatMap(p=>p.water??[])),vegetation:merge(base.vegetation??[],selected.flatMap(p=>p.vegetation??[])),buildings:merge(base.buildings,selected.flatMap(p=>p.buildings??[])),pointsOfInterest:merge(base.pointsOfInterest??[],selected.flatMap(p=>p.pointsOfInterest??[]))}
}
function manifest(){return manifestPromise??=fetch(root+'manifest.json').then(r=>{if(!r.ok)throw Error('Atlas unavailable');return r.json() as Promise<AtlasManifest>}).catch(e=>{manifestPromise=undefined;throw e})}
function inside(tile:Tile,center:[number,number],width:number,height:number){
 const [x0,n0,x1,n1]=tile.bounds,rx=width*.75,rz=height*.75
 return x1>=center[0]-rx&&x0<=center[0]+rx&&n1>=-center[1]-rz&&n0<=-center[1]+rz
}
export function useMapAtlas(id:string,level:AtlasLevel,center:[number,number],width:number,height:number){
 const [value,setValue]=useState<MapSector|undefined>(undefined)
 const cell=`${Math.floor(center[0]/2000)}:${Math.floor(center[1]/2000)}:${Math.ceil(width/2000)}:${Math.ceil(height/2000)}`
 useEffect(()=>{
  if(id!=='litoral-conectado'){setValue(undefined);return}
  let active=true;const controller=new AbortController()
  ;(async()=>{
   const m=await manifest();if(m.version!==1||m.sectorId!==id)throw Error('Invalid map atlas')
   const layer=m.layers.find(l=>l.level===level);if(!layer)throw Error('Missing atlas level')
   let base=bases.get(level)
   if(!base){const r=await fetch(root+layer.path,{signal:controller.signal});if(!r.ok)throw Error('Atlas base unavailable');base=await r.json() as MapSector;if(base.id!==id)throw Error('Atlas ID mismatch');bases.set(level,base)}
   const needed=(layer.tiles??[]).filter(t=>inside(t,center,width,height)).slice(0,48)
   const pending=needed.filter(t=>!pages.has(`${level}:${t.id}`))
   // Publish background immediately. Loaded map pages are independent of player residency.
   const publish=()=>{
    if(!active)return
    const selected=needed.map(t=>pages.get(`${level}:${t.id}`)).filter((v):v is Partial<MapSector>=>Boolean(v))
    setValue(composeAtlasPage(base!,selected))
   }
   publish()
   for(let i=0;i<pending.length;i+=3){
    const batch=pending.slice(i,i+3)
    await Promise.all(batch.map(async t=>{
     const r=await fetch(root+t.path,{signal:controller.signal});if(!r.ok)throw Error(`Map tile ${t.id} unavailable`)
     const data=await r.json() as Partial<MapSector>;if(active){pages.delete(`${level}:${t.id}`);pages.set(`${level}:${t.id}`,data);while(pages.size>64)pages.delete(pages.keys().next().value!)}
    }))
    publish()
   }
  })().catch(()=>{if(active)setValue(bases.get(level))})
  return()=>{active=false;controller.abort()}
 },[id,level,cell])
 return value
}
