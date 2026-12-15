import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GraphicsQuality } from '../../shared/types/game'
import { waterProfile } from './Hydrography'
const shared=new Map<string,{material:THREE.ShaderMaterial;users:number}>()
/** Shared opaque single-pass water. The absolute clock prevents speed depending on tile count. */
export function WaterMaterial({color,quality,calm}:{color:string;quality:GraphicsQuality;calm:boolean}) {
 const key=`${color}:${quality}:${calm}`
 const entry=useMemo(()=>{
  const old=shared.get(key);if(old)return old
  const p=waterProfile(quality)
  const material=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{time:{value:0},baseColor:{value:new THREE.Color(color)},strength:{value:p.waves*(calm?.2:1)},bands:{value:p.bands},glint:{value:p.glint}},
   vertexShader:`varying vec2 waterPosition;void main(){vec4 p=modelMatrix*vec4(position,1.0);waterPosition=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:`uniform float time;uniform vec3 baseColor;uniform float strength;uniform float bands;uniform float glint;varying vec2 waterPosition;
   void main(){float w=sin(waterPosition.x*.12+time*.8)*cos(waterPosition.y*.09-time*.4);float detail=sin((waterPosition.x+waterPosition.y)*.25+time)*.15*bands;
   vec3 color=baseColor*(1.0+(w+detail)*strength*.18)+vec3(glint*pow(max(0.0,w),16.0));gl_FragColor=vec4(color,1.0);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   }`})
  const next={material,users:0};shared.set(key,next);return next
 },[key,color,quality,calm])
 useFrame(({clock})=>{entry.material.uniforms.time.value=clock.elapsedTime%3600})
 useEffect(()=>{entry.users++;return()=>{entry.users--;queueMicrotask(()=>{if(!entry.users&&shared.get(key)===entry){entry.material.dispose();shared.delete(key)}})}},[entry,key])
 return <primitive object={entry.material} attach="material" dispose={null}/>
}
