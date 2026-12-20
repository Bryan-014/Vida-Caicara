import type { MapArea, MapBuilding, MapRoad } from './MapData'
import { createRoadSurfacePositions, type MapPoint } from './RoadGeometry'
import { classifyRoad } from './RoadProfile'
import type { MapTerrain } from './MapData'
import { roadNodeKey } from './RoadTopology'

const ringBounds = new WeakMap<MapPoint[], [number, number, number, number]>()
const GRID_METERS = 40
type Edge = { a: MapPoint; b: MapPoint }
type PreparedRing = { byNorth: Map<number, Edge[]>; byCell: Map<string, Edge[]>; longNorth: Edge[]; large: Edge[] }
const preparedRings = new WeakMap<MapPoint[], PreparedRing>()
type SpatialIndex<T> = { bins: Map<string, T[]>; large: T[]; ring: (item: T) => MapPoint[] }
const buildingIndexes = new WeakMap<MapBuilding[], SpatialIndex<MapBuilding>>()
const waterIndexes = new WeakMap<MapArea[], SpatialIndex<MapArea>>()

function boundsOf(ring: MapPoint[]): [number, number, number, number] {
  let cached = ringBounds.get(ring)
  if (cached) return cached
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity
  for (const [x, y] of ring) { west = Math.min(west, x); east = Math.max(east, x); south = Math.min(south, y); north = Math.max(north, y) }
  cached = [west, south, east, north]
  ringBounds.set(ring, cached)
  return cached
}

function prepareRing(ring: MapPoint[]): PreparedRing {
  const cached = preparedRings.get(ring)
  if (cached) return cached
  const prepared: PreparedRing = { byNorth: new Map(), byCell: new Map(), longNorth: [], large: [] }
  for (let i = 0; i < ring.length; i++) {
    const edge = { a: ring[i], b: ring[(i + 1) % ring.length] }
    const x0 = Math.floor(Math.min(edge.a[0], edge.b[0]) / GRID_METERS), x1 = Math.floor(Math.max(edge.a[0], edge.b[0]) / GRID_METERS)
    const y0 = Math.floor(Math.min(edge.a[1], edge.b[1]) / GRID_METERS), y1 = Math.floor(Math.max(edge.a[1], edge.b[1]) / GRID_METERS)
    if (y1 - y0 > 500) prepared.longNorth.push(edge)
    else for (let y = y0; y <= y1; y++) { const list = prepared.byNorth.get(y) ?? []; list.push(edge); prepared.byNorth.set(y, list) }
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 64) prepared.large.push(edge)
    else for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = `${x}:${y}`, list = prepared.byCell.get(key) ?? []
      list.push(edge); prepared.byCell.set(key, list)
    }
  }
  preparedRings.set(ring, prepared)
  return prepared
}

function indexOf<T>(items: T[], ring: (item: T) => MapPoint[], cache: WeakMap<T[], SpatialIndex<T>>): SpatialIndex<T> {
  const existing = cache.get(items)
  if (existing) return existing
  const index: SpatialIndex<T> = { bins: new Map(), large: [], ring }
  for (const item of items) {
    const points = ring(item)
    if (!points.length) continue
    const [west, south, east, north] = boundsOf(points)
    const x0 = Math.floor(west / GRID_METERS), x1 = Math.floor(east / GRID_METERS)
    const y0 = Math.floor(south / GRID_METERS), y1 = Math.floor(north / GRID_METERS)
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 64) { index.large.push(item); continue }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = `${x}:${y}`, bin = index.bins.get(key) ?? []
      bin.push(item); index.bins.set(key, bin)
    }
  }
  cache.set(items, index)
  return index
}

function query<T>(index: SpatialIndex<T>, [west, south, east, north]: number[]): T[] {
  const candidates = new Set(index.large)
  for (let x = Math.floor(west / GRID_METERS); x <= Math.floor(east / GRID_METERS); x++)
    for (let y = Math.floor(south / GRID_METERS); y <= Math.floor(north / GRID_METERS); y++)
      for (const item of index.bins.get(`${x}:${y}`) ?? []) candidates.add(item)
  return [...candidates].filter(item => {
    const [x0, y0, x1, y1] = boundsOf(index.ring(item))
    return x0 <= east && x1 >= west && y0 <= north && y1 >= south
  })
}

function offset(points: MapPoint[], metres: number): MapPoint[] {
  return points.map((point, index) => {
    const a = points[Math.max(0, index - 1)], b = points[Math.min(points.length - 1, index + 1)]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [point[0] - (b[1] - a[1]) / length * metres, point[1] + (b[0] - a[0]) / length * metres]
  })
}

function inRing(point: MapPoint, ring: MapPoint[]): boolean {
  const [west, south, east, north] = boundsOf(ring)
  if (point[0] < west || point[0] > east || point[1] < south || point[1] > north) return false
  let inside = false
  const prepared = prepareRing(ring)
  for (const { a, b } of [...(prepared.byNorth.get(Math.floor(point[1] / GRID_METERS)) ?? []), ...prepared.longNorth]) {
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

function nearRing(point: MapPoint, ring: MapPoint[], margin: number): boolean {
  const [west, south, east, north] = boundsOf(ring)
  if (point[0] < west - margin || point[0] > east + margin || point[1] < south - margin || point[1] > north + margin) return false
  if (inRing(point, ring)) return true
  const prepared = prepareRing(ring)
  const candidates = new Set<Edge>(prepared.large)
  for (let x = Math.floor((point[0] - margin) / GRID_METERS); x <= Math.floor((point[0] + margin) / GRID_METERS); x++)
    for (let y = Math.floor((point[1] - margin) / GRID_METERS); y <= Math.floor((point[1] + margin) / GRID_METERS); y++)
      for (const edge of prepared.byCell.get(`${x}:${y}`) ?? []) candidates.add(edge)
  for (const { a, b } of candidates) {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy) < margin) return true
  }
  return false
}

export function sidewalkConflicts(point: MapPoint, buildings: MapBuilding[], water: MapArea[], margin = .25): boolean {
  if (buildings.some(building => nearRing(point, building.footprint, margin) && !(building.holes ?? []).some(ring => inRing(point, ring)))) return true
  return water.some(area => area.rings[0] && nearRing(point, area.rings[0], margin) && !area.rings.slice(1).some(ring => inRing(point, ring)))
}

function clearSegment(a: MapPoint, b: MapPoint, buildings: MapBuilding[], water: MapArea[], margin: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    if (sidewalkConflicts([a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t], buildings, water, margin)) return false
  }
  return true
}

/** Visual ribbons only: terrain colliders and vehicle parameters remain untouched. */
export function createRoadDetails(road: MapRoad, terrain: MapTerrain | undefined, spacing: number, buildings: MapBuilding[] = [], water: MapArea[] = [], junctions: Set<string> = new Set(), options: { sidewalks?: boolean; curbs?: boolean; markings?: boolean } = {}) {
  const profile = classifyRoad(road)
  // Pedestrian paths often meet a carriageway at the same OSM node. Keep their
  // ribbon below the carriageway so a path cannot flicker through its asphalt.
  const surface = createRoadSurfacePositions(road.centerline, profile.width, terrain, spacing,
    profile.category === 'pedestrian' || profile.category === 'trail' ? .07 : .1)
  const sidewalks: number[] = [], curbs: number[] = [], markings: number[] = [], whiteMarkings: number[] = []
  const allowed = road.centerline.length >= 2
    && !['yes', 'true', '1'].includes((road.bridge ?? '').toLowerCase())
    && !['yes', 'true', '1'].includes((road.tunnel ?? '').toLowerCase())
  if (allowed && options.sidewalks !== false && (profile.sidewalkLeft || profile.sidewalkRight)) {
    const buildingIndex = indexOf(buildings, building => building.footprint, buildingIndexes)
    const waterIndex = indexOf(water, area => area.rings[0] ?? [], waterIndexes)
    for (const side of [-1, 1]) {
    if (side < 0 ? !profile.sidewalkRight : !profile.sidewalkLeft) continue
    const center = offset(road.centerline, side * (profile.width / 2 + profile.sidewalkWidth / 2))
    const edge = offset(road.centerline, side * (profile.width / 2 + .055))
    for (let i = 1; i < center.length; i++) {
      const a = center[i - 1], b = center[i], reach = profile.sidewalkWidth / 2 + .3
      const segmentBounds = [Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach, Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach]
      const segmentBuildings = query(buildingIndex, segmentBounds)
      const segmentWater = query(waterIndex, segmentBounds)
      if (!clearSegment(a, b, segmentBuildings, segmentWater, profile.sidewalkWidth / 2 + .25)) continue
      const length = Math.hypot(center[i][0] - center[i - 1][0], center[i][1] - center[i - 1][1])
      const start = junctions.has(roadNodeKey(...road.centerline[i - 1], road)) ? Math.min(.4, 2 / (length || 1)) : 0
      const end = junctions.has(roadNodeKey(...road.centerline[i], road)) ? Math.max(.6, 1 - 2 / (length || 1)) : 1
      if (end <= start) continue
      const lerp = (a: MapPoint, b: MapPoint, t: number): MapPoint => [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t]
      sidewalks.push(...createRoadSurfacePositions([lerp(center[i - 1], center[i], start), lerp(center[i - 1], center[i], end)], profile.sidewalkWidth, terrain, spacing, .135))
      if (options.curbs !== false) curbs.push(...createRoadSurfacePositions([lerp(edge[i - 1], edge[i], start), lerp(edge[i - 1], edge[i], end)], .11, terrain, spacing, .145))
    }
  }
  }
  if (allowed && profile.markings !== 'none' && options.markings !== false) {
    const points = road.centerline
    let station = road.stationOffsetMeters ?? 0
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (length < .01) continue
      const clearStart = junctions.has(roadNodeKey(...a, road)) ? Math.min(length / 2, 3) : 0
      const clearEnd = junctions.has(roadNodeKey(...b, road)) ? Math.max(length / 2, length - 3) : length
      const pointAt = (distance: number): MapPoint => [a[0] + (b[0] - a[0]) * distance / length, a[1] + (b[1] - a[1]) * distance / length]
      const lineAt = (from: number, to: number, lateral: number): MapPoint[] => offset([pointAt(from), pointAt(to)], lateral)
      if (clearEnd > clearStart + .2) {
        const laneOffsets = profile.markings === 'center' ? [0] : Array.from({ length: profile.lanes - 1 }, (_, index) => -profile.width / 2 + profile.width * (index + 1) / profile.lanes)
        for (let dash = Math.floor((station + clearStart) / 9) - 1; dash <= Math.ceil((station + clearEnd) / 9); dash++) {
          const from = Math.max(clearStart, dash * 9 + 4 - station)
          const to = Math.min(clearEnd, dash * 9 + 8 - station)
          if (to - from < .2) continue
          for (const lateral of laneOffsets) {
            const target = profile.markings === 'center' ? markings : whiteMarkings
            target.push(...createRoadSurfacePositions(lineAt(from, to, lateral), .12, terrain, spacing, .155))
          }
        }
        if (profile.width >= 6) for (const side of [-1, 1]) {
          whiteMarkings.push(...createRoadSurfacePositions(lineAt(clearStart, clearEnd, side * (profile.width / 2 - .25)), .1, terrain, spacing, .152))
        }
      }
      station += length
    }
  }
  return { profile, surface, sidewalks, curbs, markings, whiteMarkings }
}
