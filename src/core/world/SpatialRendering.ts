import type { MapArea, MapBuilding, MapPointOfInterest, MapRoad } from './MapData'
import type { GraphicsQuality } from '../../shared/types/game'

export const WORLD_CELL_SIZE_METERS = 800
export type WorldLod = 'near' | 'mid' | 'far' | 'culled'
/** Near/mid visuals double as colliders; far visuals need the existing mid-detail collider. */
export function buildingCollisionLod(lod: Exclude<WorldLod, 'culled'>, collidable: boolean): Exclude<WorldLod, 'culled'> | null {
  if (!collidable) return null
  return lod === 'far' ? 'mid' : lod
}
export interface WorldCell {
  id: string
  minX: number; maxX: number; minZ: number; maxZ: number
  buildings: MapBuilding[]
  roads: MapRoad[]
  vegetation: MapArea[]; water: MapArea[]; pois: MapPointOfInterest[]; trees: Point[]
}
export interface RenderProfile {
  maxDistance: number
  nearDistance: number
  midDistance: number
  collisionDistance: number
  terrainNearDistance: number
  terrainMidDistance: number
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, { distance: number; near: number; mid: number }> = {
  low: { distance: 1400, near: 160, mid: 620 },
  balanced: { distance: 2800, near: 260, mid: 1000 },
  high: { distance: 4600, near: 360, mid: 1500 },
  ultra: { distance: 6500, near: 460, mid: 1900 },
}

export function createRenderProfile(quality: GraphicsQuality, configuredDistance: number): RenderProfile {
  const preset = GRAPHICS_PRESETS[quality]
  const maxDistance = Math.max(700, Math.min(6500, configuredDistance || preset.distance))
  return {
    maxDistance,
    nearDistance: Math.min(preset.near, maxDistance * 0.22),
    midDistance: Math.min(preset.mid, maxDistance * 0.58),
    collisionDistance: 950,
    terrainNearDistance: Math.min(900, maxDistance * 0.45),
    terrainMidDistance: Math.min(2600, maxDistance * 0.76),
  }
}

function cellKey(x: number, z: number, size: number) { return `${x}:${z}:${size}` }
export function worldCellId(east: number, north: number, size = WORLD_CELL_SIZE_METERS) {
  return cellKey(Math.floor(east / size), Math.floor(-north / size), size)
}
function makeCell(x: number, z: number, size: number): WorldCell {
  return { id: cellKey(x, z, size), minX: x * size, maxX: (x + 1) * size, minZ: z * size, maxZ: (z + 1) * size, buildings: [], roads: [], vegetation: [], water: [], pois: [], trees: [] }
}
function includePoint(cell: WorldCell, east: number, north: number) {
  cell.minX = Math.min(cell.minX, east); cell.maxX = Math.max(cell.maxX, east)
  cell.minZ = Math.min(cell.minZ, -north); cell.maxZ = Math.max(cell.maxZ, -north)
}
function getCell(cells: Map<string, WorldCell>, x: number, z: number, size: number) {
  const key = cellKey(x, z, size)
  let cell = cells.get(key)
  if (!cell) { cell = makeCell(x, z, size); cells.set(key, cell) }
  return cell
}
type Point = [number, number]
function segmentCellCuts(a: Point, b: Point, size: number) {
  const cuts = [0, 1]
  for (const axis of [0, 1] as const) {
    const start = axis === 0 ? a[0] : -a[1], end = axis === 0 ? b[0] : -b[1]
    if (Math.abs(end - start) < 1e-9) continue
    const first = Math.floor(Math.min(start, end) / size) + 1
    const last = Math.floor(Math.max(start, end) / size)
    for (let boundary = first; boundary <= last; boundary++) {
      const t = (boundary * size - start) / (end - start)
      if (t > 1e-9 && t < 1 - 1e-9) cuts.push(t)
    }
  }
  return cuts.sort((x, y) => x - y)
}

export function splitRoadsIntoCells(roads: MapRoad[], size = WORLD_CELL_SIZE_METERS): Array<{ road: MapRoad; x: number; z: number }> {
  const result: Array<{ road: MapRoad; x: number; z: number }> = []
  for (const road of roads) {
    const fragments = new Map<string, { x: number; z: number; lines: Array<{ points: Point[]; station: number }> }>()
    let sourceStation = road.stationOffsetMeters ?? 0
    for (let i = 1; i < road.centerline.length; i++) {
      const a = road.centerline[i - 1], b = road.centerline[i]
      const segmentLength = Math.hypot(b[0] - a[0], b[1] - a[1])
      const cuts = segmentCellCuts(a, b, size)
      for (let cut = 1; cut < cuts.length; cut++) {
        const t0 = cuts[cut - 1], t1 = cuts[cut]
        const start: Point = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]
        const end: Point = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]
        const midX = (start[0] + end[0]) / 2, midNorth = (start[1] + end[1]) / 2
        const x = Math.floor(midX / size), z = Math.floor(-midNorth / size), key = `${x}:${z}`
        let fragment = fragments.get(key)
        if (!fragment) { fragment = { x, z, lines: [] }; fragments.set(key, fragment) }
        let line = fragment.lines[fragment.lines.length - 1]
        const tail = line?.points[line.points.length - 1]
        if (!tail || Math.hypot(tail[0] - start[0], tail[1] - start[1]) > 1e-6) {
          line = { points: [start, end], station: sourceStation + segmentLength * t0 }; fragment.lines.push(line)
        } else line.points.push(end)
      }
      sourceStation += segmentLength
    }
    for (const fragment of fragments.values()) fragment.lines.forEach((line, index) => result.push({
      road: { ...road, id: `${road.id}@${fragment.x}:${fragment.z}:${index}`, centerline: line.points, stationOffsetMeters: line.station }, x: fragment.x, z: fragment.z,
    }))
  }
  return result
}

function ringCenter(area: MapArea): Point {
  const ring = area.rings[0] ?? []
  if (!ring.length) return [0, 0]
  return [ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length]
}
export function partitionWorldFeatures(buildings: MapBuilding[], roads: MapRoad[], size = WORLD_CELL_SIZE_METERS, layers?: {
  vegetation?: MapArea[]; water?: MapArea[]; pois?: MapPointOfInterest[]; trees?: Point[]
}): WorldCell[] {
  if (!Number.isFinite(size) || size <= 0) throw new RangeError('World cell size must be positive')
  const cells = new Map<string, WorldCell>()
  for (const building of buildings) {
    if (!building.footprint.length) continue
    const east = building.footprint.reduce((sum, point) => sum + point[0], 0) / building.footprint.length
    const north = building.footprint.reduce((sum, point) => sum + point[1], 0) / building.footprint.length
    const cell = getCell(cells, Math.floor(east / size), Math.floor(-north / size), size)
    cell.buildings.push(building)
    building.footprint.forEach(([x, y]) => includePoint(cell, x, y))
  }
  for (const { road, x, z } of splitRoadsIntoCells(roads, size)) {
    const cell = getCell(cells, x, z, size)
    cell.roads.push(road)
    road.centerline.forEach(([east, north]) => includePoint(cell, east, north))
  }
  for (const area of layers?.vegetation ?? []) {
    const [east, north] = ringCenter(area)
    const cell = getCell(cells, Math.floor(east / size), Math.floor(-north / size), size)
    cell.vegetation.push(area); area.rings.flat().forEach(([x, y]) => includePoint(cell, x, y))
  }
  for (const area of layers?.water ?? []) {
    const [east, north] = ringCenter(area)
    const cell = getCell(cells, Math.floor(east / size), Math.floor(-north / size), size)
    cell.water.push(area); area.rings.flat().forEach(([x, y]) => includePoint(cell, x, y))
  }
  for (const poi of layers?.pois ?? []) {
    const cell = getCell(cells, Math.floor(poi.position[0] / size), Math.floor(-poi.position[1] / size), size)
    cell.pois.push(poi); includePoint(cell, ...poi.position)
  }
  for (const [east, north] of layers?.trees ?? []) {
    const cell = getCell(cells, Math.floor(east / size), Math.floor(-north / size), size)
    cell.trees.push([east, north]); includePoint(cell, east, north)
  }
  return [...cells.values()].sort((a, b) => a.id.localeCompare(b.id))
}

export function distanceToCell(x: number, z: number, cell: Pick<WorldCell, 'minX' | 'maxX' | 'minZ' | 'maxZ'>): number {
  const dx = Math.max(cell.minX - x, 0, x - cell.maxX)
  const dz = Math.max(cell.minZ - z, 0, z - cell.maxZ)
  return Math.hypot(dx, dz)
}

/** 24–80 m hysteresis prevents LOD and visibility flicker at cell boundaries. */
export function resolveWorldLod(distance: number, current: WorldLod | undefined, profile: RenderProfile): WorldLod {
  const margin = Math.max(24, Math.min(80, profile.maxDistance * 0.03))
  const max = profile.maxDistance
  if (current === 'culled') {
    if (distance > max - margin) return 'culled'
  } else if (distance > max + margin) return 'culled'
  if (current === 'near') {
    if (distance <= profile.nearDistance + margin) return 'near'
    if (distance <= profile.midDistance + margin) return 'mid'
    return 'far'
  }
  if (current === 'mid') {
    if (distance < profile.nearDistance - margin) return 'near'
    if (distance <= profile.midDistance + margin) return 'mid'
    return 'far'
  }
  if (current === 'far') {
    if (distance < profile.nearDistance - margin) return 'near'
    if (distance < profile.midDistance - margin) return 'mid'
    return 'far'
  }
  if (distance <= profile.nearDistance) return 'near'
  if (distance <= profile.midDistance) return 'mid'
  return distance <= max ? 'far' : 'culled'
}

export function resolveTerrainStride(distance: number, profile: RenderProfile): 1 | 2 | 4 {
  if (distance <= profile.terrainNearDistance) return 1
  if (distance <= profile.terrainMidDistance) return 2
  return 4
}

/** Player-centered activation deliberately has no camera, frustum or visual LOD input. */
export function shouldCellCollide(player: { x: number; z: number }, cell: WorldCell, wasActive = false, radius = 950): boolean {
  return distanceToCell(player.x, player.z, cell) <= radius + (wasActive ? 80 : 0)
}
