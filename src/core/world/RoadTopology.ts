import type { MapRoad } from './MapData'
import { classifyRoad, type RoadSurface } from './RoadProfile'
import { sampleTerrainSurfaceElevation, type MapPoint } from './RoadGeometry'
import type { MapTerrain } from './MapData'

export interface RoadJunction {
  key: string
  center: MapPoint
  arms: { direction: MapPoint; width: number }[]
  roadIds: string[]
  surface: RoadSurface
}

export function roadNodeKey(east: number, north: number, road: MapRoad): string {
  return `${Math.round(east * 100) / 100}:${Math.round(north * 100) / 100}:${road.layer ?? 0}:${road.bridge ?? 'no'}:${road.tunnel ?? 'no'}`
}

/** Only coincident source vertices at the same grade can be a junction. */
export function connectedRoadNodes(roads: MapRoad[]): Set<string> {
  const owners = new Map<string, Set<string>>()
  for (const road of roads) {
    const owner = road.osmId ?? road.id.split('@')[0]
    for (const [east, north] of road.centerline) {
      const key = roadNodeKey(east, north, road)
      const set = owners.get(key) ?? new Set<string>()
      set.add(owner)
      owners.set(key, set)
    }
  }
  return new Set([...owners].filter(([, sources]) => sources.size > 1).map(([key]) => key))
}

/** Source vertices shared by different OSM ways; geometric crossings alone are ignored. */
export function buildRoadJunctions(roads: MapRoad[]): RoadJunction[] {
  const nodes = new Map<string, { center: MapPoint; owners: Set<string>; arms: RoadJunction['arms']; surface: RoadSurface; priority: number }>()
  for (const road of roads) {
    // Elevated/subterranean surfaces need their own physical infrastructure later.
    if (Number(road.layer ?? 0) !== 0 || ['yes', 'true', '1'].includes((road.bridge ?? '').toLowerCase()) || ['yes', 'true', '1'].includes((road.tunnel ?? '').toLowerCase())) continue
    const owner = road.osmId ?? road.id.split('@')[0]
    const profile = classifyRoad(road)
    const width = profile.width
    for (let i = 0; i < road.centerline.length; i++) {
      const center = road.centerline[i], key = roadNodeKey(center[0], center[1], road)
      const node = nodes.get(key) ?? { center, owners: new Set<string>(), arms: [], surface: profile.surface, priority: -1 }
      if (width > node.priority) { node.priority = width; node.surface = profile.surface }
      node.owners.add(owner)
      for (const neighbor of [road.centerline[i - 1], road.centerline[i + 1]]) {
        if (!neighbor) continue
        const dx = neighbor[0] - center[0], dy = neighbor[1] - center[1], distance = Math.hypot(dx, dy)
        if (distance > .01) node.arms.push({ direction: [dx / distance, dy / distance], width })
      }
      nodes.set(key, node)
    }
  }
  return [...nodes].filter(([, node]) => node.owners.size > 1 && node.arms.length >= 2)
    .map(([key, node]) => ({ key, center: node.center, arms: node.arms, roadIds: [...node.owners].sort(), surface: node.surface }))
}

function hull(points: MapPoint[]): MapPoint[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const turn = (a: MapPoint, b: MapPoint, c: MapPoint) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const lower: MapPoint[] = [], upper: MapPoint[] = []
  for (const point of sorted) { while (lower.length > 1 && turn(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop(); lower.push(point) }
  for (const point of sorted.reverse()) { while (upper.length > 1 && turn(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop(); upper.push(point) }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/** A small terrain-draped cap masks seams at same-grade OSM junctions. */
export function junctionSurfacePositions(junction: RoadJunction, terrain?: MapTerrain): number[] {
  const [x, north] = junction.center
  const corners: MapPoint[] = []
  for (const { direction: [dx, dy], width } of junction.arms) {
    const reach = Math.min(8, Math.max(2, width * .65))
    const half = width / 2 + .06
    corners.push([x + dx * reach - dy * half, north + dy * reach + dx * half])
    corners.push([x + dx * reach + dy * half, north + dy * reach - dx * half])
  }
  const outline = hull(corners)
  if (outline.length < 3) return []
  const vertices: number[] = []
  const add = ([east, y]: MapPoint) => vertices.push(east, sampleTerrainSurfaceElevation(terrain, east, y) + .108, -y)
  for (let i = 0; i < outline.length; i++) { add(junction.center); add(outline[i]); add(outline[(i + 1) % outline.length]) }
  return vertices
}
