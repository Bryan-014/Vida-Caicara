import { expect,it,vi } from 'vitest'
import * as THREE from 'three'
import { loadRasterTexture,selectRasterTiles,rasterBudget,rasterResolution,textureBytes,type RasterTile } from '../src/core/world/RasterResources'
import { rasterGeometry,rasterTerrainChunks } from '../src/core/world/RasterGeometry'
import { createRenderProfile } from '../src/core/world/SpatialRendering'
import type { MapTerrain } from '../src/core/world/MapData'
it('bounds residency, admissions and hysteresis independently of frame order',()=>{
 const tiles:RasterTile[]=Array.from({length:80},(_,i)=>({id:String(i).padStart(2,'0'),bounds:[i,0,i+1,1],images:{}}))
 let active:RasterTile[]=[]
 for(let i=0;i<30;i++)active=selectRasterTiles(tiles,active,()=>4000,6500,16)
 expect(active).toHaveLength(16);expect(active.map(t=>t.id)).toEqual(tiles.slice(0,16).map(t=>t.id))
 expect(selectRasterTiles(tiles,active,()=>3000,6500,16)).toHaveLength(16)
 expect(selectRasterTiles(tiles,active,()=>2800,6500,16)).toHaveLength(0)
 expect(selectRasterTiles(tiles,[],()=>4000,6500,16)).toHaveLength(2)
 expect(rasterBudget('ultra')*textureBytes(1024)).toBeLessThan(180*1048576)
 expect(['low','balanced','high','ultra'].map(rasterResolution)).toEqual([256,512,512,1024])
})
it('disposes loaded and late textures and prevents late callbacks after cleanup',()=>{
 let complete!:(t:THREE.Texture)=>void
 const loader={load:(_url:string,onLoad:typeof complete)=>{complete=onLoad}} as unknown as THREE.TextureLoader
 const callback=vi.fn(),texture=new THREE.Texture(),dispose=vi.spyOn(texture,'dispose')
 const cancel=loadRasterTexture('local.png',callback,vi.fn(),loader);cancel();complete(texture)
 expect(dispose).toHaveBeenCalledOnce();expect(callback).not.toHaveBeenCalled()
 const t2=new THREE.Texture(),d2=vi.spyOn(t2,'dispose'),stop=loadRasterTexture('local.png',callback,vi.fn(),loader)
 complete(t2);expect(callback).toHaveBeenCalledWith(t2);stop();stop();expect(d2).toHaveBeenCalledOnce()
})
it('clips raster UVs to tile bounds on the exact DEM triangle planes',()=>{
 const t={cols:3,rows:3,minEast:0,maxEast:20,minNorth:0,maxNorth:20,spacingX:10,spacingY:10,elevationMeters:[0,10,20,10,20,30,20,30,40]} as MapTerrain
 const bounds:[number,number,number,number]=[3,4,17,16],profile=createRenderProfile('balanced',6500)
 const g=rasterGeometry(t,bounds,rasterTerrainChunks(t,bounds,{x:0,z:0},profile)),v=g.getAttribute('position'),uv=g.getAttribute('uv')
 expect(v.count).toBeGreaterThan(0)
 for(let i=0;i<v.count;i++){expect(v.getY(i)).toBeCloseTo(v.getX(i)+v.getZ(i)+20,4);expect(uv.getX(i)).toBeGreaterThanOrEqual(0);expect(uv.getX(i)).toBeLessThanOrEqual(1);expect(uv.getY(i)).toBeGreaterThanOrEqual(0);expect(uv.getY(i)).toBeLessThanOrEqual(1)}
 g.dispose()
})
