import { useCover, coverGlsl, coverUniforms, bindCover } from './SurfaceMaterials'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GraphicsQuality } from '../../shared/types/game'
import type { GameRuntime } from '../input/runtime'

interface PanoramaManifest {
  version:number;sectorId:string;source:string;coastSource:string
  lods:Record<'low'|'high',{path:string;vertices:number;triangles:number;bytes:number;gridMeters:number}>
  ocean:number[][][][]
}
export const PANORAMA_RANGE:Record<GraphicsQuality,number>={low:35000,balanced:52000,high:68000,ultra:76000}
export const panoramaLod=(quality:GraphicsQuality):'low'|'high'=>quality==='low'||quality==='balanced'?'low':'high'

export function parsePanoramaMesh(buffer:ArrayBuffer,expected:{vertices:number;triangles:number;bytes:number}){
  if(buffer.byteLength!==expected.bytes||buffer.byteLength<12)throw Error('Panorama regional incompleto')
  const header=new DataView(buffer)
  if(header.getUint32(0,true)!==0x4f4e4150)throw Error('Assinatura de panorama inválida')
  const vertices=header.getUint32(4,true),indices=header.getUint32(8,true)
  if(vertices!==expected.vertices||indices!==expected.triangles*3||12+vertices*12+indices*4!==buffer.byteLength)throw Error('Grade de panorama incompatível')
  const positions=new Float32Array(buffer,12,vertices*3)
  const faces=new Uint32Array(buffer,12+vertices*12,indices)
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3))
  const colors=new Float32Array(vertices*3)
  const stops=[[0,'#d4c3a6'],[12,'#b4b397'],[55,'#8b9b80'],[180,'#708778'],[550,'#778978']] as const
  const stopColors=stops.map(([,hex])=>new THREE.Color(hex))
  for(let i=0;i<vertices;i++){
    const elevation=positions[i*3+1],last=stops.length-1
    let k=0;while(k<last-1&&elevation>stops[k+1][0])k++
    const a=stops[k],b=stops[k+1],fraction=THREE.MathUtils.clamp((elevation-a[0])/(b[0]-a[0]),0,1)
    const from=stopColors[k],to=stopColors[k+1]
    colors[i*3]=from.r+(to.r-from.r)*fraction
    colors[i*3+1]=from.g+(to.g-from.g)*fraction
    colors[i*3+2]=from.b+(to.b-from.b)*fraction
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  geometry.setIndex(new THREE.BufferAttribute(faces,1))
  geometry.computeBoundingSphere()
  return geometry
}

function oceanGeometry(rings:number[][][][]){
  const shapes:THREE.Shape[]=[]
  for(const polygon of rings){
    if(!polygon[0]||polygon[0].length<3)continue
    const shape=new THREE.Shape()
    polygon[0].forEach(([x,n],i)=>i?shape.lineTo(x,n):shape.moveTo(x,n));shape.closePath()
    for(const ring of polygon.slice(1)){
      const hole=new THREE.Path()
      ring.forEach(([x,n],i)=>i?hole.lineTo(x,n):hole.moveTo(x,n));hole.closePath();shape.holes.push(hole)
    }
    shapes.push(shape)
  }
  const geometry=new THREE.ShapeGeometry(shapes,1)
  geometry.rotateX(-Math.PI/2);geometry.translate(0,-.2,0)
  geometry.computeBoundingSphere()
  return geometry
}

function panoramaMaterial(water:boolean,range:number){
  return new THREE.ShaderMaterial({side:THREE.DoubleSide,depthWrite:true,polygonOffset:water,polygonOffsetFactor:water?2:0,polygonOffsetUnits:water?4:0,uniforms:{...coverUniforms(),player:{value:new THREE.Vector2()},range:{value:range},time:{value:0},seaColor:{value:new THREE.Color('#438e96')},skyColor:{value:new THREE.Color('#a8d3d1')}},
    vertexShader:`${water?'':'attribute vec3 color;'}varying vec3 vColor;varying vec2 vWorld;varying vec3 vLandPosition;
      void main(){vec4 p=modelMatrix*vec4(position,1.0);vWorld=p.xz;vLandPosition=p.xyz;vColor=${water?'vec3(0.0)':'color'};gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:water?`uniform vec2 player;uniform float range;uniform float time;uniform vec3 seaColor;uniform vec3 skyColor;varying vec3 vColor;varying vec2 vWorld;
      void main(){float distanceMeters=distance(vWorld,player);float waves=1.0-smoothstep(2500.0,14000.0,distanceMeters);
      float wave=sin(vWorld.x*.003+time*.3)*sin(vWorld.y*.002-time*.2)*.018*waves;
      vec3 sea=seaColor*(1.0+wave);float haze=smoothstep(range*.52,range*.94,distanceMeters);
      gl_FragColor=vec4(mix(sea,skyColor,haze),1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`:`${coverGlsl}
varying vec3 vLandPosition;uniform vec2 player;uniform float range;uniform vec3 skyColor;varying vec3 vColor;varying vec2 vWorld;
      void main(){float distanceMeters=distance(vWorld,player);float blend=smoothstep(1400.0,2400.0,distanceMeters);float dither=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);if(dither>blend)discard;float haze=smoothstep(range*.58,range*.98,distanceMeters);
      gl_FragColor=vec4(mix(landColor(vLandPosition,vColor),skyColor,haze),1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`})
}

/** Static regional visuals have no Rapier bodies and do not request detailed pages. */
export function RegionalPanorama({sectorId,runtime,quality,showTerrain,showWater}:{sectorId:string;runtime:GameRuntime;quality:GraphicsQuality;showTerrain:boolean;showWater:boolean}){
  const cover=useCover(sectorId,quality)
  const [raw,setRaw]=useState<{manifest:PanoramaManifest;buffer:ArrayBuffer}|null>(null)
  const [data,setData]=useState<{terrain:THREE.BufferGeometry;ocean:THREE.BufferGeometry;release:()=>void}|null>(null)
  const preparing=useRef(false)
  const range=PANORAMA_RANGE[quality],lod=panoramaLod(quality)
  useEffect(()=>{
    preparing.current=false;setRaw(null);setData(null)
    if(sectorId!=='litoral-conectado')return
    const controller=new AbortController()
    const root='/maps/panorama/litoral-conectado/'
    ;(async()=>{
      const response=await fetch(root+'manifest.json',{signal:controller.signal})
      if(!response.ok)throw Error(`Panorama: HTTP ${response.status}`)
      const manifest=await response.json() as PanoramaManifest
      if(manifest.version!==1||manifest.sectorId!==sectorId||!manifest.lods?.[lod]||!Array.isArray(manifest.ocean))throw Error('Manifesto de panorama inválido')
      const mesh=await fetch(root+manifest.lods[lod].path,{signal:controller.signal})
      if(!mesh.ok)throw Error(`Panorama DEM: HTTP ${mesh.status}`)
      const buffer=await mesh.arrayBuffer()
      if(controller.signal.aborted)return
      setRaw({manifest,buffer})
    })().catch(error=>{if(!controller.signal.aborted)console.warn('[Vida Caiçara] Panorama regional indisponível:',error)})
    return()=>{controller.abort()}
  },[sectorId,lod])
  const landMaterial=useMemo(()=>panoramaMaterial(false,range),[range])
  const seaMaterial=useMemo(()=>panoramaMaterial(true,range),[range])
  useEffect(()=>()=>{data?.terrain.dispose();data?.ocean.dispose();data?.release()},[data])
  useEffect(()=>()=>{landMaterial.dispose();seaMaterial.dispose()},[landMaterial,seaMaterial])
  useFrame(({clock})=>{
    bindCover(landMaterial.uniforms as ReturnType<typeof coverUniforms>,cover,runtime)
    if(raw&&!data&&!preparing.current){
      const release=runtime.resources.reserve({geometries:2})
      if(release){
        try{
          const prepared=runtime.resources.run(clock.elapsedTime,()=>{
            const terrain=parsePanoramaMesh(raw.buffer,raw.manifest.lods[lod])
            try{return {terrain,ocean:oceanGeometry(raw.manifest.ocean)}}catch(error){terrain.dispose();throw error}
          })
          if(prepared){preparing.current=true;setData({...prepared.value,release})}else release()
        }catch(error){release();preparing.current=true;setRaw(null);console.warn('[Vida Caiçara] Preparação do panorama indisponível:',error)}
      }
    }
    for(const material of [landMaterial,seaMaterial]){
      material.uniforms.player.value.set(runtime.player.position.x,runtime.player.position.z)
      material.uniforms.time.value=clock.elapsedTime
    }
  })
  if(!data)return null
  return <group>{showTerrain&&<mesh geometry={data.terrain} material={landMaterial} frustumCulled={false} raycast={()=>{}} />}{showWater&&<mesh geometry={data.ocean} material={seaMaterial} frustumCulled={false} raycast={()=>{}} />}</group>
}
