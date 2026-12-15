import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { MapSector } from './MapData'
import { sampleTerrainSurfaceElevation } from './RoadGeometry'
import { rasterGeometry, rasterTerrainChunks } from './RasterGeometry'
import { createRenderProfile } from './SpatialRendering'
import type { GameRuntime } from '../input/runtime'
import { type RasterTile, rasterResolution, rasterBudget, textureBytes, selectRasterTiles, loadRasterTexture } from './RasterResources'

function Tile({tile,sector,resolution,onReady,runtime}:{tile:RasterTile;sector:MapSector;resolution:number;onReady:(id:string,ready:boolean)=>void;runtime:GameRuntime}) {
  const [texture,setTexture]=useState<THREE.Texture|null>(null)
  useEffect(()=>{
    const release=runtime.resources.reserve({textures:1,geometries:1});if(!release)return
    const started=performance.now()
    const dispose=loadRasterTexture(`/maps/raster/${sector.id}/${tile.images[String(resolution)]}`,t=>{
      setTexture(t);onReady(tile.id,true);runtime.raster.loadMs+=performance.now()-started
    },()=>{onReady(tile.id,false);runtime.raster.status='Tile indisponível; proxy preservado'})
    return()=>{dispose();release();onReady(tile.id,false)}
  },[sector.id,tile,resolution,onReady,runtime])
  const profile=createRenderProfile(runtime.settings.graphicsQuality,runtime.settings.visibilityDistanceMeters)
  const [chunks,setChunks]=useState(()=>sector.terrain?rasterTerrainChunks(sector.terrain,tile.bounds,runtime.player.position,profile):[])
  const timer=useRef(0)
  useFrame((_,dt)=>{
    timer.current+=dt;if(timer.current<.35 || !sector.terrain)return;timer.current=0
    const next=rasterTerrainChunks(sector.terrain,tile.bounds,runtime.player.position,profile)
    if(next.some((c,i)=>c.stride!==chunks[i]?.stride))setChunks(next)
  })
  const geometry=useMemo(()=>sector.terrain?rasterGeometry(sector.terrain,tile.bounds,chunks):new THREE.BufferGeometry(),[tile,sector.terrain,chunks])
  useEffect(()=>()=>geometry.dispose(),[geometry])
  if(!texture)return null
  return <mesh geometry={geometry} renderOrder={1}><meshBasicMaterial map={texture} transparent alphaTest={0.05} depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} side={THREE.DoubleSide}/></mesh>
}
export function TerritorialRaster({sector,runtime}:{sector:MapSector;runtime:GameRuntime}) {
  const [tiles,setTiles]=useState<RasterTile[]>([]),[active,setActive]=useState<RasterTile[]>([])
  const {camera}=useThree();const elapsed=useRef(1)
  const ready=useMemo(()=>(id:string,value:boolean)=>{if(value)runtime.raster.ready.add(id);else runtime.raster.ready.delete(id)},[runtime])
  useEffect(()=>{
    const controller=new AbortController()
    runtime.raster.loadMs=0
    fetch(`/maps/raster/${sector.id}/manifest.json`,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Raster indisponível');return r.json()}).then(m=>{
      if(m.version!==1||m.sectorId!==sector.id||!Array.isArray(m.tiles))throw Error('Manifesto inválido')
      setTiles(m.tiles);runtime.raster.status='Manifesto local pronto'
    }).catch(e=>{if(e.name!=='AbortError')runtime.raster.status='Raster indisponível; proxies ativos'})
    return()=>{controller.abort();runtime.raster.ready.clear();runtime.raster.active=0;runtime.raster.estimatedBytes=0}
  },[sector.id,runtime])
  const resolution=rasterResolution(runtime.settings.graphicsQuality),budget=rasterBudget(runtime.settings.graphicsQuality)
  useFrame((_,delta)=>{
    elapsed.current+=delta;if(elapsed.current<.3)return;elapsed.current=0
    const next=runtime.raster.enabled && !runtime.hlod.options.legacy?selectRasterTiles(tiles,active,t=>{
      const [x0,n0,x1,n1]=t.bounds,x=(x0+x1)/2,n=(n0+n1)/2
      return Math.hypot(camera.position.x-x,camera.position.z+n,camera.position.y-sampleTerrainSurfaceElevation(sector.terrain,x,n))
    },runtime.settings.visibilityDistanceMeters,budget,runtime.streaming.active?2000:3200):[]
    if(next.map(t=>t.id).join()!==active.map(t=>t.id).join())setActive(next)
    runtime.raster.active=next.length;runtime.raster.resolution=resolution;runtime.raster.estimatedBytes=next.length*textureBytes(resolution)
  })
  return <group visible={runtime.raster.enabled && !runtime.hlod.options.legacy}>{active.map(tile=><Tile key={`${tile.id}:${resolution}`} tile={tile} sector={sector} resolution={resolution} onReady={ready} runtime={runtime}/>)}</group>
}
