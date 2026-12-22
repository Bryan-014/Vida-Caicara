import { useLayoutEffect, useRef, useState, type DependencyList } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ResourceCost } from './PreparationBudget'
import type { GameRuntime } from '../input/runtime'
import { recordStreamingStage } from './WorldStreaming'
/** Build after commit, share the per-frame allowance, release on eviction/StrictMode cleanup. */
export function usePreparedResource<T>(runtime:GameRuntime,create:()=>T,dispose:(v:T)=>void,cost:Partial<ResourceCost>,deps:DependencyList,teleport=false,enabled=true):T|undefined{
 const pending=useRef<{create:()=>T;dispose:(v:T)=>void;cost:Partial<ResourceCost>;deps:DependencyList;teleport:boolean;enabled:boolean;value?:T;release?:()=>void} | undefined>(undefined)
 const [,render]=useState(0)
 useLayoutEffect(()=>{
  const job={create,dispose,cost,deps,teleport,enabled} as NonNullable<typeof pending.current>;pending.current=job
  return()=>{if(job.value!==undefined)job.dispose(job.value);job.release?.();if(pending.current===job)pending.current=undefined}
 },[...deps,enabled])
 useFrame(({clock})=>{
  const job=pending.current;if(!job?.enabled||job.value!==undefined)return
  const release=runtime.resources.reserve(job.cost,job.teleport && ['preparing','ready'].includes(runtime.teleport.status));if(!release)return
  let result:{value:T}|undefined
  const started=performance.now()
  try{result=runtime.resources.run(clock.elapsedTime,job.create,job.teleport && ['preparing','ready'].includes(runtime.teleport.status),job.cost.colliders?'collider':'geometry')}catch(e){release();throw e}
  if(!result){release();return}
  const durationMs=performance.now()-started
  if(runtime.streaming.active) recordStreamingStage(runtime.streaming, job.cost.colliders ? 'colliderPrepare' : 'geometryPrepare', durationMs)
  if(durationMs>8)runtime.streaming.lastEvent={name:job.cost.colliders?'construção de geometria/colisor':'construção de geometria/recurso',cell:runtime.streaming.cell,durationMs,at:performance.now()}
  job.value=result.value;job.release=release;render(n=>n+1)
 })
 return pending.current && pending.current.deps.length===deps.length && deps.every((v,i)=>v===pending.current!.deps[i]) ? pending.current.value : undefined
}
