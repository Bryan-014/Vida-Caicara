import { useEffect, useState } from 'react'
import type { RoadMeshInput, RoadMeshResult } from '../RoadMeshData'
import { acquireWorldWorkers } from './WorldWorkerPool'
export function useRoadWorker(input: RoadMeshInput, demSignature: string) {
  const { roads, neighborhood, terrain, lod, quality, options } = input
  const [state,setState] = useState<{ input: unknown[]; result?: RoadMeshResult; error?: Error }>()
  const deps = [roads, neighborhood, terrain, lod, quality, demSignature, options.roadsDetailed, options.roadTextures, options.roadSidewalks, options.roadCurbs, options.roadMarkings, options.roadJunctions]
  useEffect(() => {
    const { pool, release } = acquireWorldWorkers()
    let active = true
    const cancel = pool.submit({}, input, lod === 'near' ? 0 : lod === 'mid' ? 1 : 2,
      result => { if(active)setState({ input: deps, result }) }, error => { if(active)setState({ input: deps, error }) }, demSignature)
    return () => { active=false;cancel();release() }
  }, deps)
  if(!state || !state.input.every((value,index)=>value===deps[index]))return undefined
  if(state.error)throw state.error
  return state.result
}
