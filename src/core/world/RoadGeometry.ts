import { terrainAt } from './DemStreaming'
import type { MapTerrain } from './MapData'

export type MapPoint = [east: number, north: number]

/** Visual clearance above the same triangulated surface used by the terrain collider. */
export const ROAD_SURFACE_CLEARANCE_METERS = 0.1
export const ROAD_SURFACE_MAX_SPACING_METERS = 2

/** Sample the exact piecewise-planar surface represented by LoadedMap's terrain mesh. */
export function sampleTerrainSurfaceElevation(terrain: MapTerrain | undefined, east: number, north: number): number {
  if (!terrain || terrain.cols < 2 || terrain.rows < 2 || terrain.elevationMeters.length !== terrain.cols * terrain.rows) return 0
  terrain = terrainAt(terrain, east, north)
  const x = Math.max(0, Math.min(terrain.cols - 1, (east - terrain.minEast) / terrain.spacingX))
  const y = Math.max(0, Math.min(terrain.rows - 1, (terrain.maxNorth - north) / terrain.spacingY))
  const col = Math.min(terrain.cols - 2, Math.floor(x))
  const row = Math.min(terrain.rows - 2, Math.floor(y))
  const u = x - col, v = y - row
  const values = terrain.elevationMeters
  const at = (c: number, r: number) => values[r * terrain.cols + c]

  // LoadedMap triangulates each cell as A-B-D and B-C-D, with diagonal B-D.
  const a = at(col, row), b = at(col, row + 1), c = at(col + 1, row + 1), d = at(col + 1, row)
  return u + v <= 1
    ? a * (1 - u - v) + b * v + d * u
    : b * (1 - u) + c * (u + v - 1) + d * (1 - v)
}

function distance(a: MapPoint, b: MapPoint) {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

/** Subdivide source centerlines so long OSM chords do not bridge DEM slopes. */
export function subdivideCenterline(points: MapPoint[], maxSpacing = ROAD_SURFACE_MAX_SPACING_METERS): MapPoint[] {
  const clean = points.filter((point, index) => index === 0 || distance(points[index - 1], point) > 1e-4)
  if (clean.length < 2 || maxSpacing <= 0) return clean.map(([east, north]) => [east, north])
  const result: MapPoint[] = [[...clean[0]]]
  for (let index = 0; index < clean.length - 1; index++) {
    const start = clean[index], end = clean[index + 1]
    const length = distance(start, end)
    const divisions = Math.max(1, Math.ceil(length / maxSpacing))
    for (let step = 1; step <= divisions; step++) {
      const t = step / divisions
      result.push([start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t])
    }
  }
  return result
}

function unitDirection(a: MapPoint, b: MapPoint): MapPoint {
  const length = distance(a, b)
  return length > 1e-6 ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [0, 0]
}

function cross(a: MapPoint, b: MapPoint, point: MapPoint) {
  return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])
}

function lineIntersection(start: MapPoint, end: MapPoint, clipStart: MapPoint, clipEnd: MapPoint): MapPoint {
  const dx = end[0] - start[0], dy = end[1] - start[1]
  const cx = clipEnd[0] - clipStart[0], cy = clipEnd[1] - clipStart[1]
  const denominator = dx * cy - dy * cx
  if (Math.abs(denominator) < 1e-10) return [...end]
  const t = ((clipStart[0] - start[0]) * cy - (clipStart[1] - start[1]) * cx) / denominator
  return [start[0] + t * dx, start[1] + t * dy]
}

/** Clip one convex road cell against a convex terrain triangle (Sutherland–Hodgman). */
function clipToTriangle(subject: MapPoint[], triangle: MapPoint[]): MapPoint[] {
  let output = subject
  for (let edge = 0; edge < triangle.length && output.length; edge++) {
    const clipStart = triangle[edge], clipEnd = triangle[(edge + 1) % triangle.length]
    const input = output; output = []
    let previous = input[input.length - 1]
    let previousInside = cross(clipStart, clipEnd, previous) >= -1e-8
    for (const current of input) {
      const currentInside = cross(clipStart, clipEnd, current) >= -1e-8
      if (currentInside !== previousInside) output.push(lineIntersection(previous, current, clipStart, clipEnd))
      if (currentInside) output.push(current)
      previous = current; previousInside = currentInside
    }
  }
  const clean: MapPoint[] = []
  for (const point of output) if (!clean.length || distance(clean[clean.length - 1], point) > 1e-6) clean.push(point)
  if (clean.length > 2 && distance(clean[0], clean[clean.length - 1]) < 1e-6) clean.pop()
  return clean
}

function appendTerrainDrapedCell(vertices: number[], cell: MapPoint[], terrain: MapTerrain | undefined, clearance: number) {
  const add = (point: MapPoint) => vertices.push(point[0], sampleTerrainSurfaceElevation(terrain, point[0], point[1]) + clearance, -point[1])
  if (!terrain || terrain.cols < 2 || terrain.rows < 2) {
    add(cell[0]); add(cell[1]); add(cell[3]); add(cell[1]); add(cell[2]); add(cell[3])
    return
  }

  // Most 2 m road quads lie entirely on one planar DEM triangle. Its height is
  // affine, so clipping it against the DEM grid cannot change the surface.
  // Avoid the polygon clipping/allocation path for those common quads.
  const tile = terrainAt(terrain, cell[0][0], cell[0][1])
  const sameTile = cell.every(([east, north]) => terrainAt(terrain, east, north) === tile)
  if (sameTile) {
    const locations = cell.map(([east, north]) => {
      const gridX = (east - tile.minEast) / tile.spacingX
      const gridY = (tile.maxNorth - north) / tile.spacingY
      return { col: Math.floor(gridX), row: Math.floor(gridY), side: gridX % 1 + gridY % 1 <= 1 ? 0 : 1 }
    })
    const first = locations[0]
    if (first.col >= 0 && first.row >= 0 && first.col < tile.cols - 1 && first.row < tile.rows - 1
      && locations.every(p => p.col === first.col && p.row === first.row && p.side === first.side)) {
      add(cell[0]); add(cell[1]); add(cell[3]); add(cell[1]); add(cell[2]); add(cell[3])
      return
    }
  }

  // Height sampling above uses the resident detail DEM. Clip against that
  // same triangle grid; using the overview grid can leave terrain poking
  // through road triangles on steep or coastal detail tiles.
  const clipTerrain = sameTile ? tile : terrain

  const minEast = Math.min(...cell.map((point) => point[0])), maxEast = Math.max(...cell.map((point) => point[0]))
  const minNorth = Math.min(...cell.map((point) => point[1])), maxNorth = Math.max(...cell.map((point) => point[1]))
  if (maxEast < clipTerrain.minEast || minEast > clipTerrain.maxEast || maxNorth < clipTerrain.minNorth || minNorth > clipTerrain.maxNorth) return
  const colStart = Math.max(0, Math.min(clipTerrain.cols - 2, Math.floor((minEast - clipTerrain.minEast) / clipTerrain.spacingX)))
  const colEnd = Math.max(0, Math.min(clipTerrain.cols - 2, Math.floor((maxEast - clipTerrain.minEast) / clipTerrain.spacingX)))
  const rowStart = Math.max(0, Math.min(clipTerrain.rows - 2, Math.floor((clipTerrain.maxNorth - maxNorth) / clipTerrain.spacingY)))
  const rowEnd = Math.max(0, Math.min(clipTerrain.rows - 2, Math.floor((clipTerrain.maxNorth - minNorth) / clipTerrain.spacingY)))
  for (let row = rowStart; row <= rowEnd; row++) for (let col = colStart; col <= colEnd; col++) {
    const west = clipTerrain.minEast + col * clipTerrain.spacingX
    const east = west + clipTerrain.spacingX
    const north = clipTerrain.maxNorth - row * clipTerrain.spacingY
    const south = north - clipTerrain.spacingY
    const a: MapPoint = [west, north], b: MapPoint = [west, south]
    const c: MapPoint = [east, south], d: MapPoint = [east, north]
    for (const triangle of [[a, b, d], [b, c, d]]) {
      const clipped = clipToTriangle(cell, triangle)
      for (let index = 1; index < clipped.length - 1; index++) {
        add(clipped[0]); add(clipped[index]); add(clipped[index + 1])
      }
    }
  }
}

/** Build a connected, tessellated road ribbon draped over the terrain mesh. */
export function createRoadSurfacePositions(
  centerline: MapPoint[],
  width: number,
  terrain?: MapTerrain,
  maxSpacing = ROAD_SURFACE_MAX_SPACING_METERS,
  clearance = ROAD_SURFACE_CLEARANCE_METERS,
): number[] {
  const points = subdivideCenterline(centerline, maxSpacing)
  if (points.length < 2 || width <= 0) return []

  const halfWidth = width / 2
  const leftEdges: MapPoint[] = []
  const rightEdges: MapPoint[] = []
  for (let index = 0; index < points.length; index++) {
    const previous = index > 0 ? unitDirection(points[index - 1], points[index]) : undefined
    const next = index < points.length - 1 ? unitDirection(points[index], points[index + 1]) : undefined
    const previousNormal: MapPoint | undefined = previous ? [-previous[1], previous[0]] : undefined
    const nextNormal: MapPoint | undefined = next ? [-next[1], next[0]] : undefined
    let mx = (previousNormal?.[0] ?? 0) + (nextNormal?.[0] ?? 0)
    let my = (previousNormal?.[1] ?? 0) + (nextNormal?.[1] ?? 0)
    let normalLength = Math.hypot(mx, my)
    if (normalLength < 1e-6) {
      ;[mx, my] = nextNormal ?? previousNormal ?? [0, 1]
      normalLength = 1
    }
    mx /= normalLength; my /= normalLength
    const referenceNormal = nextNormal ?? previousNormal ?? [0, 1]
    const projection = mx * referenceNormal[0] + my * referenceNormal[1]
    const miterLength = Math.min(halfWidth * 3, halfWidth / Math.max(0.25, projection))
    const point = points[index]
    leftEdges.push([point[0] + mx * miterLength, point[1] + my * miterLength])
    rightEdges.push([point[0] - mx * miterLength, point[1] - my * miterLength])
  }

  const vertices: number[] = []
  for (let station = 0; station < points.length - 1; station++) {
    const sectionWidth = Math.max(distance(leftEdges[station], rightEdges[station]), distance(leftEdges[station + 1], rightEdges[station + 1]))
    const acrossSteps = Math.max(1, Math.ceil(sectionWidth / maxSpacing))
    const sections = [station, station + 1].map((index) => {
      const left = leftEdges[index], right = rightEdges[index]
      return Array.from({ length: acrossSteps + 1 }, (_, across) => {
        const t = across / acrossSteps
        const east = left[0] * (1 - t) + right[0] * t
        const north = left[1] * (1 - t) + right[1] * t
        return [east, 0, -north] as [number, number, number]
      })
    })
    for (let across = 0; across < acrossSteps; across++) {
      const a = sections[0][across]
      const b = sections[1][across]
      const c = sections[1][across + 1]
      const d = sections[0][across + 1]
      appendTerrainDrapedCell(vertices, [
        [a[0], -a[2]], [b[0], -b[2]], [c[0], -c[2]], [d[0], -d[2]],
      ], terrain, clearance)
    }
  }
  return vertices
}
