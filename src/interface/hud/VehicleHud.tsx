import { useEffect,useState } from 'react'
import type { GameRuntime } from '../../core/input/runtime'
import { vehicleDefinition } from '../../core/vehicles/VehicleConfig'
export function VehicleHud({runtime}:{runtime:GameRuntime}) {
 const [,refresh]=useState(0)
 useEffect(()=>{const id=window.setInterval(()=>refresh(v=>v+1),100);return()=>window.clearInterval(id)},[])
 const s=runtime.vehicle
 if(!s.active)return null
 return <div className="vehicle-hud" role="status">{s.driving?s.modelId==='fire-helicopter'?<><strong>{Math.round(s.speed*3.6)} km/h · {s.agl.toFixed(0)} m AGL</strong><span>Altitude {s.altitude.toFixed(0)} m · vertical {s.verticalSpeed.toFixed(1)} m/s · rotor {Math.round(s.rotor*100)}%</span><span>Motor {s.engine} · sustentação {Math.round(s.collective*100)}% · holofote {s.spotlight?'ligado':'desligado'}</span><span>Q/F girar · I motor · L holofote · E sair após pousar</span>{s.gate&&<span>Proteção territorial: {s.gate}</span>}</>:<><strong>{Math.round(s.speed*3.6)} km/h · {s.gear}</strong><span>{vehicleDefinition(s.modelId).name} {s.handbrake?'· FREIO DE MÃO':''}</span>{s.modelId==='police-suv'&&<span>Giroflex {s.lights?'ligado':'desligado'} · sirene {s.siren?'ligada':'desligada'} · faróis {s.headlights?'ligados':'desligados'}</span>}<span>E — Sair (pare primeiro) · V — Câmera</span>{s.gate&&<span>Proteção territorial: {s.gate}</span>}</>:s.near?<strong>E — Entrar no veículo</strong>:null}<small>{s.message}</small></div>
}
