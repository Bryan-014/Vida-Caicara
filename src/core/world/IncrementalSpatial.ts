import type { MapSector } from './MapData'
import { partitionWorldFeatures, type WorldCell } from './SpatialRendering'

const categories = ['buildings', 'roads', 'vegetation', 'water', 'pois', 'trees'] as const
type Category = typeof categories[number]
type CategoryInput = MapSector['buildings'] | MapSector['roads'] | NonNullable<MapSector['vegetation']> | NonNullable<MapSector['water']> | NonNullable<MapSector['pointsOfInterest']> | [number, number][]
type CategoryState = { source: CategoryInput; fragments: Map<object, WorldCell[]>; cells: Map<string, WorldCell> }

export interface SpatialSnapshot {
  byCategory: Record<Category, CategoryState>
  cells: WorldCell[]
}

const EMPTY_BUILDINGS: MapSector['buildings'] = []
const EMPTY_ROADS: MapSector['roads'] = []
const EMPTY_VEGETATION: NonNullable<MapSector['vegetation']> = []
const EMPTY_WATER: NonNullable<MapSector['water']> = []
const EMPTY_POIS: NonNullable<MapSector['pointsOfInterest']> = []

function sameFeatures(category: Category, a: unknown[], b: unknown[]) {
  return a.length === b.length && a.every((feature, index) => feature === b[index] ||
    (category === 'trees' && Array.isArray(feature) && Array.isArray(b[index]) && feature[0] === b[index][0] && feature[1] === b[index][1]))
}

function buildCategory(category: Category, source: CategoryInput, previous?: CategoryState): CategoryState {
  const fragments = new Map<object, WorldCell[]>()
  const piecesByCell = new Map<string, WorldCell[]>()
  for (const feature of source) {
    let pieces = previous?.fragments.get(feature)
    if (!pieces) {
      const single = { buildings: [], roads: [], vegetation: [], water: [], pois: [], trees: [], [category]: [feature] } as Pick<WorldCell, Category>
      pieces = partitionWorldFeatures(single.buildings, single.roads, 800, single)
    }
    fragments.set(feature, pieces)
    for (const piece of pieces) {
      const list = piecesByCell.get(piece.id) ?? []
      list.push(piece)
      piecesByCell.set(piece.id, list)
    }
  }
  const cells = new Map<string, WorldCell>()
  for (const [id, pieces] of piecesByCell) {
    const old = previous?.cells.get(id)
    const values = pieces.flatMap<unknown>(piece => piece[category])
    const prior = old?.[category] as unknown[] | undefined
    const cell = { id, minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity,
      buildings: [], roads: [], vegetation: [], water: [], pois: [], trees: [],
      [category]: prior && sameFeatures(category, values, prior) ? prior : values } as WorldCell
    for (const piece of pieces) {
      cell.minX = Math.min(cell.minX, piece.minX); cell.maxX = Math.max(cell.maxX, piece.maxX)
      cell.minZ = Math.min(cell.minZ, piece.minZ); cell.maxZ = Math.max(cell.maxZ, piece.maxZ)
    }
    const same = old && old[category] === cell[category] && old.minX === cell.minX && old.minZ === cell.minZ && old.maxX === cell.maxX && old.maxZ === cell.maxZ
    cells.set(id, same ? old : cell)
  }
  return { source, fragments, cells }
}

function mergeCell(id: string, byCategory: Record<Category, CategoryState>, old?: WorldCell): WorldCell | undefined {
  const pieces = categories.map(category => byCategory[category].cells.get(id)).filter((cell): cell is WorldCell => !!cell)
  if (!pieces.length) return undefined
  const next = { id, minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity } as WorldCell
  for (const piece of pieces) {
    next.minX = Math.min(next.minX, piece.minX); next.maxX = Math.max(next.maxX, piece.maxX)
    next.minZ = Math.min(next.minZ, piece.minZ); next.maxZ = Math.max(next.maxZ, piece.maxZ)
  }
  for (const category of categories) {
    const values = byCategory[category].cells.get(id)?.[category] ?? []
    const prior = old?.[category] as unknown[] | undefined
    Object.assign(next, { [category]: prior && sameFeatures(category, values, prior) ? prior : values })
  }
  return old && categories.every(category => old[category] === next[category]) &&
    old.minX === next.minX && old.minZ === next.minZ && old.maxX === next.maxX && old.maxZ === next.maxZ ? old : next
}

/** Rebuilds only changed feature categories and the cells touched by them. */
export function updateSpatialSnapshot(previous: SpatialSnapshot | undefined, sector: MapSector, trees: [number, number][]): SpatialSnapshot {
  const sources: Record<Category, CategoryInput> = {
    buildings: sector.buildings ?? EMPTY_BUILDINGS, roads: sector.roads ?? EMPTY_ROADS,
    vegetation: sector.vegetation ?? EMPTY_VEGETATION, water: sector.water ?? EMPTY_WATER,
    pois: sector.pointsOfInterest ?? EMPTY_POIS, trees,
  }
  const byCategory = {} as Record<Category, CategoryState>
  const changed = new Set<string>()
  for (const category of categories) {
    const old = previous?.byCategory[category]
    if (old?.source === sources[category]) { byCategory[category] = old; continue }
    const next = buildCategory(category, sources[category], old)
    byCategory[category] = next
    for (const id of old?.cells.keys() ?? []) if (old?.cells.get(id) !== next.cells.get(id)) changed.add(id)
    for (const id of next.cells.keys()) if (old?.cells.get(id) !== next.cells.get(id)) changed.add(id)
  }
  if (previous && !changed.size) return previous
  const cells = new Map(previous?.cells.map(cell => [cell.id, cell]))
  for (const id of changed) {
    const next = mergeCell(id, byCategory, cells.get(id))
    if (next) cells.set(id, next)
    else cells.delete(id)
  }
  return { byCategory, cells: [...cells.values()].sort((a, b) => a.id.localeCompare(b.id)) }
}
