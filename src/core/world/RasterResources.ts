import * as THREE from 'three'
import type { GraphicsQuality } from '../../shared/types/game'
export interface RasterTile { id:string; bounds:[number,number,number,number]; images:Record<string,string> }
export function rasterResolution(quality: string) { return quality==='low'?256:quality==='ultra'?1024:512 }
export function rasterBudget(quality:GraphicsQuality) { return quality==='low'?16:quality==='high'?48:32 }
export function textureBytes(resolution:number) { return Math.ceil(resolution*resolution*4*4/3) }
/** Resident working set, not world streaming. Stable distance ties and hysteresis; two admissions per tick. */
export function selectRasterTiles(tiles:RasterTile[],active:RasterTile[],distance:(tile:RasterTile)=>number,maxDistance:number,budget:number,nearDistance=3200) {
 const ids=new Set(active.map(t=>t.id));let admissions=0
 return tiles.map(t=>({tile:t,d:distance(t)})).filter(({tile,d})=>d>(ids.has(tile.id)?nearDistance-300:nearDistance)&&d<maxDistance+(ids.has(tile.id)?150:0))
 .sort((a,b)=>a.d-b.d||a.tile.id.localeCompare(b.tile.id)).slice(0,budget).filter(({tile})=>ids.has(tile.id)||++admissions<=2).map(({tile})=>tile)
}
/** Owns one texture, including callbacks arriving after unmount/StrictMode cleanup. */
export function loadRasterTexture(url:string,ready:(texture:THREE.Texture)=>void,failed:()=>void,loader=new THREE.TextureLoader()) {
 let cancelled=false,texture:THREE.Texture|undefined
 loader.load(url,t=>{if(cancelled){t.dispose();return}texture=t;t.colorSpace=THREE.SRGBColorSpace;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;ready(t)},undefined,()=>{if(!cancelled)failed()})
 return ()=>{cancelled=true;texture?.dispose();texture=undefined}
}
