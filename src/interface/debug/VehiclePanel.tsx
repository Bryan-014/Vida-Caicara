import { useState } from 'react'
import { DEFAULT_VEHICLE_TUNING, VEHICLE_TUNING_LIMITS, clampVehicleTuning, type VehicleTuning } from '../../core/vehicles/VehicleTuning'
import type { GameRuntime } from '../../core/input/runtime'
import type { VehicleCommand } from '../../core/vehicles/VehicleState'
import { VEHICLES, vehicleDefinition } from '../../core/vehicles/VehicleConfig'
export function VehiclePanel({runtime}:{runtime:GameRuntime}) {
 const s=runtime.vehicle
 const [,setRevision]=useState(0)
 return <section><h3>Veículos · experimental</h3>
  <label>Modelo <select aria-label="Modelo do veículo" value={s.selectedId} onChange={e=>{s.selectedId=e.target.value;setRevision(v=>v+1)}} disabled={s.active}>{VEHICLES.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
  <label>Cor <input aria-label="Cor do veículo" type="color" defaultValue={s.color} onChange={e=>{s.color=e.target.value}}/></label>
  <label>Máxima experimental (km/h) <input type="number" min="20" max="180" defaultValue={s.maxKmh} onChange={e=>{const n=Number(e.target.value);s.maxKmh=Number.isFinite(n)?Math.max(20,Math.min(180,n)):120}}/></label>
  <div className="debug-actions">{([['spawn','Spawnar veículo'],['remove','Remover veículo'],['reposition','Reposicionar veículo'],['upright','Desvirar veículo'],['interact','Entrar ou sair do veículo']] as [VehicleCommand,string][]).map(([command,label])=><button key={command} onClick={()=>{s.command=command}}>{label}</button>)}</div>
  <details><summary>Calibração física experimental</summary>{(Object.keys(VEHICLE_TUNING_LIMITS) as (keyof VehicleTuning)[]).map(key=><label key={key}>{key} <input type="number" step="0.05" min={VEHICLE_TUNING_LIMITS[key][0]} max={VEHICLE_TUNING_LIMITS[key][1]} defaultValue={s.tuning[key]} onChange={e=>{s.tuning[key]=clampVehicleTuning(key,Number(e.target.value))}}/></label>)}<button onClick={()=>{s.tuning={...DEFAULT_VEHICLE_TUNING}}}>Restaurar física padrão</button></details>
  <p role="status">{s.message}</p><p>Ativo: {s.active?vehicleDefinition(s.modelId).name:'nenhum'} · {s.driving?'dirigindo':'a pé'}<br/>
  {(s.speed*3.6).toFixed(1)} / {s.maxKmh} km/h · {s.gear} · freio de mão {s.handbrake?'ativo':'livre'}<br/>
  X/Y/Z {s.position.x.toFixed(1)} / {s.position.y.toFixed(1)} / {s.position.z.toFixed(1)}<br/>
  Controladores {s.controllers} · controlador {s.controllerMs.toFixed(2)} ms/passo · gate {s.gateMs.toFixed(2)} ms/{s.gateQueries} consultas<br/>
  Corpo: {s.bodyStatus} · antecipação {s.lookAhead.toFixed(1)} m · LOD {s.lod} · {s.triangles.toLocaleString('pt-BR')} triângulos<br/>
  Streaming à frente: {s.ready?'pronto':s.gate||'aguardando'}<br/>
  Célula: {runtime.streaming.cell} · setor/região: {runtime.streaming.region}</p>
  {s.wheels.map((w,i)=><p key={i}>Roda {i+1}: {w.contact?'contato':'no ar'} · suspensão {w.length.toFixed(2)} m · {w.force.toFixed(0)} N</p>)}
  <p>Longitudinal {s.signedSpeed.toFixed(1)} m/s · lateral {s.lateralSpeed.toFixed(1)} m/s · derrapagem {(s.slipAngle*180/Math.PI).toFixed(1)}°<br/>Propulsão {s.driveForce.toFixed(0)} N · freio {s.brakeForce.toFixed(0)} · aderência traseira {s.rearGripApplied.toFixed(2)}</p>
  <p>Último colisor real: {s.lastCollider}</p><p>R desvira somente com F3 aberto. Saia antes de teleportar. Água e pontes não implementadas continuam bloqueadas.</p>
  {s.active&&s.modelId==='fire-helicopter'&&<p>Motor: {s.engine} · rotor {(s.rotor*100).toFixed(0)}% · ângulo visual {s.rotorVisualAngle.toFixed(0)}° · sustentação {(s.collective*100).toFixed(0)}% · altitude {s.altitude.toFixed(1)} m · AGL {s.agl.toFixed(1)} m · vertical {s.verticalSpeed.toFixed(1)} m/s · holofote {s.spotlight?'ligado':'desligado'}</p>}
 </section>
}
