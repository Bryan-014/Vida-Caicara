import { useEffect, useRef, useState, type DependencyList } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ResourceCost } from './PreparationBudget'
import type { GameRuntime } from '../input/runtime'
/** Build after commit, share the per-frame allowance, release on eviction/StrictMode cleanup. */
export function usePreparedResource<T>(runtime:GameRuntime,create:()=>T,dispose:(v:T)=>void,cost:Partial<ResourceCost>,deps:DependencyList,teleport=false):T|undefined{
 const pending=useRef<{create:()=>T;dispose:(v:T)=>void;cost:Partial<ResourceCost>;deps:DependencyList;teleport:boolean;value?:T;release?:()=>void} | undefined>(undefined)
 const [,render]=useState(0)
 useEffect(()=>{
  const job={create,dispose,cost,deps,teleport} as NonNullable<typeof pending.current>;pending.current=job
  return()=>{if(job.value!==undefined)job.dispose(job.value);job.release?.();if(pending.current===job)pending.current=undefined}
 },deps)
 useFrame(({clock})=>{
  const job=pending.current;if(!job||job.value!==undefined)return
  const release=runtime.resources.reserve(job.cost,job.teleport && ['preparing','ready'].includes(runtime.teleport.status));if(!release)return
  let result:{value:T}|undefined
  try{result=runtime.resources.run(clock.elapsedTime,job.create,job.teleport && ['preparing','ready'].includes(runtime.teleport.status))}catch(e){release();throw e}
  if(!result){release();return}
  job.value=result.value;job.release=release;render(n=>n+1)
 })
 return pending.current && pending.current.deps.length===deps.length && deps.every((v,i)=>v===pending.current!.deps[i]) ? pending.current.value : undefined
}
