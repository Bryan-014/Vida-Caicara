import type { MapSector } from './MapData'
import { partitionWorldFeatures, type WorldCell } from './SpatialRendering'
const categories = ['buildings','roads','vegetation','water','pois','trees'] as const
type Category = typeof categories[number]
export interface SpatialSnapshot {
  fragments: Map<object, WorldCell[]>
  cells: WorldCell[]
}
/** Immutable source features retain their cell fragments. Only changed cells get
 * new arrays; unaffected road buffers and collision geometry keep their owners. */
export function updateSpatialSnapshot(previous: SpatialSnapshot | undefined, sector: MapSector, trees: [number,number][]): SpatialSnapshot {
  const fragments = new Map<object, WorldCell[]>()
  const contributions = new Map<string, WorldCell[]>()
  const inputs = { buildings:sector.buildings, roads:sector.roads, vegetation:sector.vegetation??[],water:sector.water??[],pois:sector.pointsOfInterest??[],trees }
  for (const category of categories) for (const feature of inputs[category]) {
    let pieces = previous?.fragments.get(feature)
    if (!pieces) {
      const single = { buildings:[], roads:[], vegetation:[], water:[], pois:[], trees:[], [category]:[feature] } as Pick<WorldCell,Category>
      pieces = partitionWorldFeatures(single.buildings,single.roads,800,single)
    }
    fragments.set(feature,pieces)
    for (const piece of pieces) { const list=contributions.get(piece.id)??[];list.push(piece);contributions.set(piece.id,list) }
  }
  const oldCells = new Map(previous?.cells.map(c=>[c.id,c]))
  const cells:WorldCell[]=[]
  for (const [id,pieces] of contributions) {
    const old=oldCells.get(id)
    const next={id,minX:Infinity,minZ:Infinity,maxX:-Infinity,maxZ:-Infinity} as WorldCell
    for (const p of pieces) {
      next.minX=Math.min(next.minX,p.minX);next.maxX=Math.max(next.maxX,p.maxX)
      next.minZ=Math.min(next.minZ,p.minZ);next.maxZ=Math.max(next.maxZ,p.maxZ)
    }
    for (const category of categories) {
      const values=pieces.flatMap<unknown>(p=>p[category])
      const prior=old?.[category]
      const same=prior?.length===values.length && values.every((v,i)=>v===prior[i] || (category==='trees' && JSON.stringify(v)===JSON.stringify(prior[i])))
      Object.assign(next,{[category]:same?prior:values})
    }
    cells.push(old && categories.every(k=>old[k]===next[k]) && ['minX','minZ','maxX','maxZ'].every(k=>old[k as 'minX']===next[k as 'minX']) ? old:next)
  }
  cells.sort((a,b)=>a.id.localeCompare(b.id))
  return {fragments,cells}
}
