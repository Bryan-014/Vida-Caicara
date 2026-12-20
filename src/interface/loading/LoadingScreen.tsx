import { useEffect, useRef, useState } from 'react'
import { chooseLoadingImage, parseLoadingManifest, preloadLoadingImage, type LoadingImage } from './LoadingImageManager'
import { WORLD_STAGES, type WorldStage } from '../../core/world/WorldStartup'
import './loading.css'
let lastImageId: string|undefined
export function LoadingScreen({stage,closing,onMenu}:{stage:WorldStage;closing:boolean;onMenu:()=>void}) {
 const [manifest,setManifest]=useState<ReturnType<typeof parseLoadingManifest>>()
 const [image,setImage]=useState<LoadingImage>()
 const [failed,setFailed]=useState(false)
 const current=useRef<string|undefined>(undefined)
 useEffect(()=>{
  const controller=new AbortController();let active=true
  fetch('/assets/loading/manifest.json',{signal:controller.signal}).then(response=>{if(!response.ok)throw Error('Arte indisponível');return response.json()}).then(value=>{
   if(!active)return
   const next=parseLoadingManifest(value);setManifest(next)
   const chosen=chooseLoadingImage(next.images,lastImageId)
   if(!chosen)return
   return preloadLoadingImage(chosen.src).then(ok=>{if(!active)return;if(ok){current.current=chosen.id;lastImageId=chosen.id;setImage(chosen)}else setFailed(true)})
  }).catch(()=>{if(active)setFailed(true)})
  return()=>{active=false;controller.abort()}
 },[])
 useEffect(()=>{
  if(!manifest||manifest.images.length<2||manifest.rotationSeconds<=0||closing)return
  let active=true
  const id=window.setInterval(()=>{
   const next=chooseLoadingImage(manifest.images,current.current)
   if(!next)return
   preloadLoadingImage(next.src).then(ok=>{if(!active||!ok)return;current.current=next.id;lastImageId=next.id;setFailed(false);setImage(next)})
  },manifest.rotationSeconds*1000)
  return()=>{active=false;window.clearInterval(id)}
 },[manifest,closing])
 return <div className={`loading-screen${closing?' loading-screen--closing':''}`} role="status" aria-live="polite" style={{'--loading-transition':`${manifest?.transitionMs??600}ms`} as React.CSSProperties}>
  {image&&!failed&&<div className="loading-screen__art" style={{backgroundImage:`url("${image.src}")`,backgroundPosition:image.position}}/>}
  <div className="loading-screen__shade"/>
  <div className="loading-screen__brand"><span className="brand-icon">V</span><span>VIDA <b>CAIÇARA</b></span></div>
  <div className="loading-screen__status"><span>{WORLD_STAGES[stage]}</span><span className="loading-screen__spinner" aria-hidden="true"/></div>
  <div className="loading-screen__track" aria-hidden="true"><div/></div>
  <button className="loading-screen__back" onClick={onMenu}>Voltar ao menu</button>
 </div>
}
