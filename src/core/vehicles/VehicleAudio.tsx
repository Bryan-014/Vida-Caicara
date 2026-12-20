import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { GameRuntime } from '../input/runtime'

type Sound = {context:AudioContext;oscillator:OscillatorNode;gain:GainNode;panner:PannerNode}

function createSound(kind:'siren'|'rotor'):Sound {
  const context=new AudioContext(),oscillator=context.createOscillator(),gain=context.createGain(),panner=context.createPanner()
  oscillator.type=kind==='siren'?'sine':'sawtooth'
  gain.gain.value=0
  panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=5;panner.maxDistance=120;panner.rolloffFactor=1.5
  oscillator.connect(gain).connect(panner).connect(context.destination);oscillator.start()
  void context.resume()
  return {context,oscillator,gain,panner}
}
function dispose(sound:Sound|undefined){if(!sound)return;sound.oscillator.stop();sound.oscillator.disconnect();sound.gain.disconnect();sound.panner.disconnect();void sound.context.close()}

/** Firefox and older WebKit expose setPosition instead of AudioParam coordinates. */
export function setAudioPosition(node:AudioListener|PannerNode,x:number,y:number,z:number,time:number) {
  if(node.positionX&&node.positionY&&node.positionZ){
    node.positionX.setValueAtTime(x,time)
    node.positionY.setValueAtTime(y,time)
    node.positionZ.setValueAtTime(z,time)
  }else if(typeof node.setPosition==='function')node.setPosition(x,y,z)
}

export function VehicleAudio({runtime}:{runtime:GameRuntime}) {
  const siren=useRef<Sound|undefined>(undefined),rotor=useRef<Sound|undefined>(undefined)
  useEffect(()=>()=>{dispose(siren.current);dispose(rotor.current)},[])
  useFrame((state)=>{
    if(!state?.camera)return
    const camera=state.camera
    const s=runtime.vehicle,volume=runtime.settings.masterVolume
    const needSiren=s.active&&s.modelId==='police-suv'&&s.siren&&volume>0
    const needRotor=s.active&&s.modelId==='fire-helicopter'&&s.rotor>.02&&volume>0
    if(needSiren&&!siren.current)siren.current=createSound('siren')
    if(!needSiren&&siren.current){dispose(siren.current);siren.current=undefined}
    if(needRotor&&!rotor.current)rotor.current=createSound('rotor')
    if(!needRotor&&rotor.current){dispose(rotor.current);rotor.current=undefined}
    for(const sound of [siren.current,rotor.current]){
      if(!sound)continue
      setAudioPosition(sound.panner,s.position.x,s.position.y,s.position.z,sound.context.currentTime)
      setAudioPosition(sound.context.listener,camera.position.x,camera.position.y,camera.position.z,sound.context.currentTime)
    }
    const now=performance.now()/1000
    if(siren.current){siren.current.oscillator.frequency.value=660+220*Math.sin(now*6);siren.current.gain.gain.value=.12*volume}
    if(rotor.current){rotor.current.oscillator.frequency.value=52+75*s.rotor;rotor.current.gain.gain.value=.035*s.rotor*volume}
  })
  return null
}
