import { describe, expect, it } from 'vitest'
import generatedSector from '../public/maps/sectors/matinhos-praia-central.json'
import type { MapTerrain } from '../src/core/world/MapData'
import { roadDisplayStyle } from '../src/core/world/MapData'
import {
  createRoadSurfacePositions,
  ROAD_SURFACE_CLEARANCE_METERS,
  sampleTerrainSurfaceElevation,
  subdivideCenterline,
} from '../src/core/world/RoadGeometry'

const saddleTerrain: MapTerrain = {
  cols: 2, rows: 2, minEast: 0, maxEast: 1, minNorth: 0, maxNorth: 1,
  spacingX: 1, spacingY: 1, resolutionMeters: 30, verticalDatum: 'EGM2008', surfaceModel: 'DSM',
  source: 'fixture', elevationMeters: [0, 0, 0, 20], minElevation: 0, maxElevation: 20,
}

function triangleCentroidHeight(vertices: number[], offset: number) {
  return (vertices[offset + 1] + vertices[offset + 4] + vertices[offset + 7]) / 3
}

describe('terrain-draped road mesh', () => {
  it('samples the exact triangle interpolation used by the terrain collider mesh', () => {
    expect(sampleTerrainSurfaceElevation(saddleTerrain, 0.25, 0.75)).toBe(0)
    expect(sampleTerrainSurfaceElevation(saddleTerrain, 0.75, 0.25)).toBe(10)
    expect(sampleTerrainSurfaceElevation(saddleTerrain, -10, 10)).toBe(0)
  })

  it('subdivides long source segments without changing their endpoints', () => {
    const points = subdivideCenterline([[0, 0], [0, 0], [10, 0]], 2)
    expect(points).toEqual([[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0]])
  })

  it('drapes vertices across the road width and keeps a small clearance above terrain', () => {
    const vertices = createRoadSurfacePositions([[0.1, 0.5], [0.9, 0.5]], 0.4, saddleTerrain, 0.1)
    expect(vertices.length).toBeGreaterThan(6 * 3)
    for (let i = 0; i < vertices.length; i += 3) {
      const ground = sampleTerrainSurfaceElevation(saddleTerrain, vertices[i], -vertices[i + 2])
      expect(vertices[i + 1] - ground).toBeCloseTo(ROAD_SURFACE_CLEARANCE_METERS, 5)
    }
    for (let i = 0; i < vertices.length; i += 9) {
      const x = (vertices[i] + vertices[i + 3] + vertices[i + 6]) / 3
      const north = -(vertices[i + 2] + vertices[i + 5] + vertices[i + 8]) / 3
      const ground = sampleTerrainSurfaceElevation(saddleTerrain, x, north)
      expect(triangleCentroidHeight(vertices, i) - ground).toBeGreaterThanOrEqual(ROAD_SURFACE_CLEARANCE_METERS - 1e-6)
    }
  })

  it('keeps a shared cross-section at a connected bend', () => {
    const vertices = createRoadSurfacePositions([[2, 2], [10, 2], [10, 10]], 4, undefined, 2)
    const leftJoint = [] as number[], rightJoint = [] as number[]
    for (let i = 0; i < vertices.length; i += 3) {
      if (Math.abs(vertices[i] - 8) < 1e-6 && Math.abs(vertices[i + 2] + 4) < 1e-6) leftJoint.push(vertices[i + 1])
      if (Math.abs(vertices[i] - 12) < 1e-6 && Math.abs(vertices[i + 2]) < 1e-6) rightJoint.push(vertices[i + 1])
    }
    expect(leftJoint.length).toBeGreaterThan(1)
    expect(rightJoint.length).toBeGreaterThan(1)
    expect(new Set(leftJoint.map((height) => height.toFixed(6))).size).toBe(1)
    expect(new Set(rightJoint.map((height) => height.toFixed(6))).size).toBe(1)
  })

  it('keeps real Matinhos road triangles above the terrain collider surface', () => {
    const sector = generatedSector as unknown as { roads: { id: string; centerline: [number, number][]; width: number; kind: 'street' | 'trail'; highway?: string; surface?: string }[]; terrain: MapTerrain }
    let minimumClearance = Number.POSITIVE_INFINITY
    for (const road of sector.roads) {
      const style = roadDisplayStyle(road.highway, road.kind, road.width, road.surface)
      const vertices = createRoadSurfacePositions(road.centerline, style.width, sector.terrain)
      for (let index = 0; index < vertices.length; index += 9) {
        const east = (vertices[index] + vertices[index + 3] + vertices[index + 6]) / 3
        const north = -(vertices[index + 2] + vertices[index + 5] + vertices[index + 8]) / 3
        const roadHeight = triangleCentroidHeight(vertices, index)
        minimumClearance = Math.min(minimumClearance, roadHeight - sampleTerrainSurfaceElevation(sector.terrain, east, north))
      }
    }
    expect(minimumClearance).toBeGreaterThanOrEqual(0.04)
  })
})
