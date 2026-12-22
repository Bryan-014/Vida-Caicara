import type { WorldCell } from './SpatialRendering'
import { buildRoadJunctions, roadNodeKey, type RoadJunction } from './RoadTopology'

export interface RoadNeighborhood {
  buildings: WorldCell['buildings']
  water: WorldCell['water']
  junctions: Set<string>
  patches: RoadJunction[]
  sourceArrays: object[]
  ownSources: [object, object, object]
  patchKeys: string
}

/** Bounded 3×3 cell lookup; a shared node patch belongs to one road cell only. */
export function buildRoadNeighborhoods(cells: WorldCell[], previous?: Map<string, RoadNeighborhood>): Map<string, RoadNeighborhood> {
  // Vegetation, POI and tree changes do not affect roads or their obstacles.
  if (previous?.size === cells.length && cells.every(cell => {
    const old = previous.get(cell.id)
    return old && old.ownSources[0] === cell.buildings && old.ownSources[1] === cell.water && old.ownSources[2] === cell.roads
  })) return previous
  const byGrid = new Map(cells.map(cell => [cell.id, cell]))
  const allJunctions = buildRoadJunctions(cells.flatMap(cell => cell.roads))
  const keySet = new Set(allJunctions.map(node => node.key))
  const owner = new Map<string, string>()
  for (const cell of cells) for (const road of cell.roads) for (const point of road.centerline) {
    const key = roadNodeKey(point[0], point[1], road)
    if (keySet.has(key) && (!owner.has(key) || cell.id < owner.get(key)!)) owner.set(key, cell.id)
  }
  const owned = new Map<string, RoadJunction[]>()
  for (const junction of allJunctions) {
    const id = owner.get(junction.key)
    if (!id) continue
    const list = owned.get(id) ?? []
    list.push(junction); owned.set(id, list)
  }
  const result = new Map<string, RoadNeighborhood>()
  for (const cell of cells) {
    const [col, row, size] = cell.id.split(':').map(Number)
    const nearby: WorldCell[] = []
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const neighbor = byGrid.get(`${col + dx}:${row + dz}:${size}`)
      if (neighbor) nearby.push(neighbor)
    }
    const sourceArrays = nearby.flatMap(neighbor => [neighbor.buildings, neighbor.water, neighbor.roads])
    const patches = owned.get(cell.id) ?? []
    const patchKeys = patches.map(patch => `${patch.key}:${patch.roadIds.join(',')}:${patch.arms.length}`).join('|')
    const old = previous?.get(cell.id)
    if (old && old.patchKeys === patchKeys && old.sourceArrays.length === sourceArrays.length && sourceArrays.every((array, i) => array === old.sourceArrays[i])) {
      result.set(cell.id, old)
      continue
    }
    const relevant = new Set<string>()
    for (const neighbor of nearby) for (const road of neighbor.roads) for (const point of road.centerline) {
      const key = roadNodeKey(point[0], point[1], road)
      if (keySet.has(key)) relevant.add(key)
    }
    result.set(cell.id, {
      buildings: nearby.flatMap(neighbor => neighbor.buildings),
      water: nearby.flatMap(neighbor => neighbor.water),
      junctions: relevant,
      patches, sourceArrays, ownSources: [cell.buildings, cell.water, cell.roads], patchKeys,
    })
  }
  return result
}
