import { useEffect,useState } from 'react'
import type { GameRuntime } from '../../core/input/runtime'
export function VehicleHud({runtime}:{runtime:GameRuntime}) {
 const [,refresh]=useState(0)
 useEffect(()=>{const id=window.setInterval(()=>refresh(v=>v+1),100);return()=>window.clearInterval(id)},[])
 const s=runtime.vehicle
 if(!s.active)return null
 return <div className="vehicle-hud" role="status">{s.driving?<><strong>{Math.round(s.speed*3.6)} km/h · {s.gear}</strong><span>Compacto 01 {s.handbrake?'· FREIO DE MÃO':''}</span><span>E — Sair (pare primeiro) · V — Câmera</span>{s.gate&&<span>Proteção territorial: {s.gate}</span>}</>:s.near?<strong>E — Entrar no veículo</strong>:null}<small>{s.message}</small></div>
}
