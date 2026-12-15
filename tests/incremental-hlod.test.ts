import { expect, it } from 'vitest'
import { updateUrbanSnapshot } from '../src/core/world/IncrementalHlod'
import { buildUrbanHierarchy } from '../src/core/world/Hlod'
import type { MapBuilding } from '../src/core/world/MapData'
const building = (id:string,x:number,height=6):MapBuilding => ({id,height,footprint:[[x,0],[x+10,0],[x+10,10],[x,10]]})
it('retains unchanged parents while adding and removing distant cells',()=>{
 const a=building('a',10),b=building('b',1610)
 const first=updateUrbanSnapshot(undefined,[a])
 const second=updateUrbanSnapshot(first,[a,b])
 const key=[...first.parents.keys()][0]
 expect(second.parents.get(key)).toBe(first.parents.get(key))
 expect(second.buildings.get(a)).toBe(first.buildings.get(a))
 const third=updateUrbanSnapshot(second,[a])
 expect(third.parents.size).toBe(1);expect(third.buildings.has(b)).toBe(false)
 expect(third.parents.get(key)).toBe(first.parents.get(key))
})
it('rebuilds geometry metadata for a changed version with the same source ID',()=>{
 const a=building('a',10),b=building('b',1610)
 const first=updateUrbanSnapshot(undefined,[a,b])
 const changed=building('a',10,80)
 const second=updateUrbanSnapshot(first,[changed,b])
 expect(second.buildings.get(changed)!.building.height).toBe(80)
 expect(second.buildings.has(a)).toBe(false)
 const key=[...first.parents.keys()][0]
 expect(second.parents.get(key)).not.toBe(first.parents.get(key))
})
it('matches the full hierarchy including negative coordinates and regrouping',()=>{
 const data=[building('a',-1610),building('b',10),building('c',30),building('d',810)]
 let snapshot=updateUrbanSnapshot(undefined,data.slice(0,2))
 snapshot=updateUrbanSnapshot(snapshot,data)
 const normalize=(groups:ReturnType<typeof buildUrbanHierarchy>)=>[...groups.entries()].sort(([a],[b])=>a.localeCompare(b))
 expect(normalize(new Map([...snapshot.parents].map(([key,p])=>[key,p.groups])))).toEqual(normalize(buildUrbanHierarchy(data)))
})
it('supports discarded renders without mutating the committed snapshot',()=>{
 const a=building('a',10),first=updateUrbanSnapshot(undefined,[a])
 updateUrbanSnapshot(first,[building('unused',2410)])
 const replay=updateUrbanSnapshot(first,[a])
 expect(first.buildings.size).toBe(1)
 expect([...replay.parents.values()][0]).toBe([...first.parents.values()][0])
})
