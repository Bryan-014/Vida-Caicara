import { describe, expect, it } from 'vitest'
import { buildRoadNeighborhoods } from '../src/core/world/RoadNeighborhood'
import { junctionSurfacePositions } from '../src/core/world/RoadTopology'
import { partitionWorldFeatures, splitRoadsIntoCells } from '../src/core/world/SpatialRendering'
import { createRoadDetails, sidewalkConflicts } from '../src/core/world/RoadDetails'
import { summarizeFrameRun } from '../src/core/world/FrameBenchmark'
import type { MapRoad } from '../src/core/world/MapData'

const road = (id: string, centerline: [number, number][], width = 6): MapRoad => ({ id, osmId: id, centerline, width, kind: 'street', highway: 'primary', lanes: '2' })

describe('road consolidation', () => {
  it('shares adjacent-cell footprints and owns a boundary junction once', () => {
    const roads = [road('main', [[790, 50], [800, 50], [810, 50]], 8), road('branch', [[800, 40], [800, 50]], 5)]
    const building = { id: 'near-edge', footprint: [[801, 52], [805, 52], [805, 57], [801, 57]] as [number, number][], height: 3 }
    const water = { id: 'water', kind: 'water', rings: [[[801, 30], [810, 30], [810, 40], [801, 40]]] as [number, number][][] }
    const cells = partitionWorldFeatures([building], roads, 800, { water: [water] })
    const neighborhoods = buildRoadNeighborhoods(cells)
    const western = neighborhoods.get('0:-1:800')!
    expect(western.buildings).toContain(building)
    expect(western.water).toContain(water)
    expect([...neighborhoods.values()].reduce((sum, neighborhood) => sum + neighborhood.patches.length, 0)).toBe(1)
    const patch = [...neighborhoods.values()].flatMap(neighborhood => neighborhood.patches)[0]
    const positions = junctionSurfacePositions(patch)
    expect(positions.length).toBeGreaterThan(0)
    expect(positions.every(Number.isFinite)).toBe(true)
    expect(new Set(positions.filter((_, index) => index % 3 === 1))).toEqual(new Set([.108]))
    expect(buildRoadNeighborhoods(cells, neighborhoods).get('0:-1:800')).toBe(western)
    const vegetationOnly = cells.map(cell => ({ ...cell, vegetation: [{ id: 'grass', kind: 'grass', rings: [[[0, 0], [1, 0], [1, 1]] as [number, number][]] }] }))
    expect(buildRoadNeighborhoods(vegetationOnly, neighborhoods)).toBe(neighborhoods)
  })

  it('preserves dash phase and trims markings at a split junction', () => {
    const source = road('long', [[790, 50], [810, 50]])
    const fragments = splitRoadsIntoCells([source])
    expect(fragments).toHaveLength(2)
    const west = fragments.find(item => item.x === 0)!.road
    const east = fragments.find(item => item.x === 1)!.road
    expect(west.stationOffsetMeters).toBe(0)
    expect(east.stationOffsetMeters).toBeCloseTo(10)
    const adjacent = road('side', [[800, 50], [800, 60]])
    const cells = partitionWorldFeatures([], [source, adjacent])
    const context = buildRoadNeighborhoods(cells)
    const westJunctions = context.get('0:-1:800')!.junctions
    const a = createRoadDetails(west, undefined, 2, [], [], westJunctions)
    const b = createRoadDetails(east, undefined, 2, [], [], westJunctions)
    expect(a.markings.every(Number.isFinite) && b.markings.every(Number.isFinite)).toBe(true)
    expect(a.markings.length + b.markings.length).toBeGreaterThan(0)
  })

  it('derives percentiles from raw frames and rejects stalled captures', () => {
    const run = { startedAt: 0, endedAt: 30_000, frames: 1801, timestamps: Array.from({ length: 1801 }, (_, index) => index * 1000 / 60), frameTimes: Array(1800).fill(1000 / 60), drawCalls: 170, triangles: 200000, geometryBuildMs: 100 }
    const result = summarizeFrameRun(run)
    expect(result.valid).toBe(true)
    expect(result.fps).toBeCloseTo(60, 0)
    expect(result.p95Ms).toBeCloseTo(1000 / 60)
    const stalled = summarizeFrameRun({ ...run, frameTimes: [1500, ...run.frameTimes.slice(1)] })
    expect(stalled.valid).toBe(true)
    expect(stalled.over250Ms).toBe(1)
    expect(summarizeFrameRun({ ...run, frames: 25 }).valid).toBe(false)
  })

  it('keeps large water polygon classification after indexing its edges', () => {
    const ring = Array.from({ length: 2048 }, (_, index) => {
      const angle = 2 * Math.PI * index / 2048
      return [1000 * Math.cos(angle), 1000 * Math.sin(angle)] as [number, number]
    })
    const water = [{ id: 'coast', kind: 'water', rings: [ring] }]
    for (const x of [-1200, -700, 0, 700, 1200]) for (const north of [-1200, -700, 0, 700, 1200]) {
      expect(sidewalkConflicts([x, north], [], water)).toBe(Math.hypot(x, north) < 1000)
    }
  })

  it('keeps a crossing footway below the carriageway surface', () => {
    const street = createRoadDetails(road('street', [[0, 0], [10, 0]]), undefined, 2, [], [])
    const footway: MapRoad = { ...road('footway', [[5, -5], [5, 5]], 2), kind: 'trail', highway: 'footway' }
    const path = createRoadDetails(footway, undefined, 2, [], [])
    expect(Math.max(...path.surface.filter((_, index) => index % 3 === 1))).toBeLessThan(
      Math.min(...street.surface.filter((_, index) => index % 3 === 1)))
  })
})
