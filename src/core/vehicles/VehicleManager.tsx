import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import type { RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import { createVehicleState } from './VehicleState'
import { canEnterVehicle, canExitVehicle } from './VehicleControls'
import { findVehiclePlacement, inspectVehiclePlacement, vehicleSpawnCandidates } from './VehiclePlacement'
import { VehiclePhysics } from './VehiclePhysics'
import { VehicleCamera } from './VehicleCamera'
import { failTeleport } from '../world/Teleport'
export function VehicleManager({runtime,paused}:{runtime:GameRuntime;paused:boolean}) {
  const {world,rapier}=useRapier()
  const body=useRef<RapierRigidBody|null>(null)
  const [spawn,setSpawn]=useState<{position:[number,number,number];yaw:number}|null>(null)
  const releaseBudget=useRef<(()=>void)|undefined>(undefined)
  const pending=useRef<{command:'spawn'|'reposition'|'upright';started:number}|null>(null)
  useEffect(()=>()=>{releaseBudget.current?.();releaseBudget.current=undefined;Object.assign(runtime.vehicle,createVehicleState());runtime.vehicle.ahead=undefined;runtime.vehicle.command=undefined;runtime.vehicle.exitPosition=undefined},[runtime])
  useFrame(()=>{
    if(paused && !runtime.vehicle.command && !pending.current)return
    const s=runtime.vehicle,rb=body.current,p=runtime.player.position
    s.near=s.active&&canEnterVehicle(Math.hypot(p.x-s.position.x,p.y-s.position.y,p.z-s.position.z),s.speed,runtime.debug.fly)
    if(s.driving){runtime.debug.fly=false;runtime.debug.teleportPosition=undefined
      failTeleport(runtime.teleport,'Saia do veículo antes de teleportar.')
    }
    const command=s.command;s.command=undefined
    if(command==='interact'){
      if(s.driving&&rb?.isValid()){
        if(!canExitVehicle(s.speed)){s.message='Pare o veículo para sair (menos de 3 km/h).';return}
        const q=rb.rotation(),pos=rb.translation()
        for(const side of [-1,1]){
          const offset=new THREE.Vector3(side*2,0,0).applyQuaternion(q)
          const exit=findVehiclePlacement(world,rapier,runtime,{x:pos.x+offset.x,y:pos.y,z:pos.z+offset.z},0,undefined,true)
          if(exit){s.exitPosition=exit;s.driving=false;s.ahead=undefined;s.handbrake=false;runtime.input.jumpQueued=false;s.message='Você saiu do veículo.';return}
        }
        s.message='Saída bloqueada. Procure um local livre.'
      }else if(s.near&&!['preparing','ready'].includes(runtime.teleport.status)){
        s.driving=true;runtime.input.jumpQueued=false;runtime.camera.yaw=s.yaw;s.message='WASD · Espaço freio de mão · V câmera · E sair'
      }else s.message='Aproxime-se do carro a pé e aguarde ele parar.'
    }
    if(command==='remove'){
      if(s.driving){s.message='Saia do veículo antes de removê-lo.';return}
      pending.current=null;setSpawn(null);releaseBudget.current?.();releaseBudget.current=undefined;Object.assign(s,createVehicleState(),{color:s.color,maxKmh:s.maxKmh});s.ahead=undefined;s.message='Veículo removido.';return
    }
    if(command==='spawn'||command==='reposition'||command==='upright'){
      if(command==='spawn'&&s.active){s.message='Já existe um veículo ativo. Use Reposicionar ou Remover.';return}
      if(command!=='spawn'&&!s.active){s.message='Spawne um veículo primeiro.';return}
      if(s.driving&&command==='reposition'){s.message='Saia do veículo antes de reposicionar.';return}
      if(command==='upright'&&s.speed>2){s.message='Pare antes de desvirar.';return}
      if(runtime.debug.fly||['preparing','ready'].includes(runtime.teleport.status)){s.message='Pouse e conclua o teleporte antes de spawnar.';return}
      pending.current={command,started:performance.now()}
    }
    if(pending.current){
      const {command,started}=pending.current
      const yaw=command==='upright'?s.yaw:runtime.camera.yaw
      const anchor=command==='upright'?s.position:p
      let rejection='Nenhuma posição alternativa encontrada',preparing=false
      for(const candidate of vehicleSpawnCandidates(anchor,yaw,command==='upright')){
        s.ahead=candidate
        const result=inspectVehiclePlacement(world,rapier,runtime,candidate,yaw,rb?.isValid()?rb:undefined)
        const valid=result.position
        if(!valid){if(result.preparing)preparing=true;rejection=result.reason;continue}
        if(rb?.isValid()){
          rb.setTranslation(valid,true);rb.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw),true)
          rb.setLinvel({x:0,y:0,z:0},true);rb.setAngvel({x:0,y:0,z:0},true)
        }else {
          const release=runtime.resources.reserve({geometries:40,colliders:2})
          if(!release){s.message='Orçamento físico/visual indisponível para o veículo.';pending.current=null;s.ahead=undefined;return}
          releaseBudget.current=release;setSpawn({position:[valid.x,valid.y,valid.z],yaw})
        }
        s.active=true;s.position=valid;s.yaw=yaw;s.message='Compacto 01 pronto. Aproxime-se e pressione E.';pending.current=null;s.ahead=undefined;return
      }
      s.message=preparing?`Preparando posição: ${rejection}`:`Spawn recusado: ${rejection}`
      if(performance.now()-started>8000){pending.current=null;s.ahead=undefined;s.message=`Preparação territorial excedida ou nenhuma posição alternativa: ${rejection}`}
    }
  })
  return <>{spawn&&<VehiclePhysics runtime={runtime} body={body} spawn={spawn.position} yaw={spawn.yaw}/>}<VehicleCamera runtime={runtime}/></>
}
