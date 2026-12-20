import { describe, expect, it } from 'vitest'
import { buildingCollisionLod, createRenderProfile, distanceToCell, GRAPHICS_PRESETS, partitionWorldFeatures, resolveTerrainStride, resolveWorldLod, shouldCellCollide, splitRoadsIntoCells, type WorldCell } from '../src/core/world/SpatialRendering'
import type { MapBuilding, MapRoad } from '../src/core/world/MapData'
import * as THREE from 'three'
import { classifyCellFrustum, updateCameraFrustum } from '../src/core/world/FrustumCulling'
import expandedSector from '../public/maps/sectors/matinhos-urbano-expandido.json'

const building = (id: string, footprint: [number, number][]): MapBuilding => ({ id, footprint, height: 5 })
const road = (id: string, centerline: [number, number][]): MapRoad => ({ id, centerline, width: 5, kind: 'street' })
const length = (points: [number, number][]) => points.slice(1).reduce((sum, point, i) => sum + Math.hypot(point[0] - points[i][0], point[1] - points[i][1]), 0)

describe('spatial rendering cells', () => {
  it('keeps immediate flight collision cells and restores the wider ground radius', () => {
    const cell = { minX: 500, maxX: 700, minZ: 0, maxZ: 200 } as WorldCell
    const player = { x: 0, z: 100 }
    expect(shouldCellCollide(player, cell, false, 450)).toBe(false)
    expect(shouldCellCollide(player, cell, false, 950)).toBe(true)
    expect(shouldCellCollide({ x: 75, z: 100 }, cell, false, 450)).toBe(true)
    expect(shouldCellCollide(player, cell, true, 450)).toBe(true)
  })
  it('keeps each building whole and preserves original coordinates while grouping map layers', () => {
    const house = building('crosses-boundary', [[395, 8], [405, 8], [405, -8], [395, -8]])
    const roadLayer = road('road', [[380, 0], [420, 0]])
    const area = { id: 'park', rings: [[[10, 10], [20, 10], [20, 20], [10, 10]]] as [number, number][][], kind: 'park' }
    const cells = partitionWorldFeatures([house], [roadLayer], 400, { vegetation: [area], pois: [{ id: 'poi', position: [12, 12], kind: 'cafe' }], trees: [[15, 15]] })
    expect(cells.reduce((sum, cell) => sum + cell.buildings.length, 0)).toBe(1)
    expect(cells.flatMap((cell) => cell.buildings)[0]).toBe(house)
    expect(cells.flatMap((cell) => cell.roads).every((fragment) => fragment.id.startsWith('road@'))).toBe(true)
    expect(cells.reduce((sum, cell) => sum + cell.vegetation.length + cell.pois.length + cell.trees.length, 0)).toBe(3)
    expect(cells.find((cell) => cell.buildings.length)?.minX).toBeLessThanOrEqual(395)
    expect(house.footprint[0]).toEqual([395, 8])
  })

  it('splits cross-cell roads without losing or duplicating their centerline length', () => {
    const source = road('long', [[-250, 20], [250, 20], [650, -180]])
    const fragments = splitRoadsIntoCells([source], 400)
    expect(fragments.length).toBeGreaterThan(2)
    expect(fragments.reduce((sum, part) => sum + length(part.road.centerline), 0)).toBeCloseTo(length(source.centerline), 6)
    expect(fragments.every(({ road: fragment }) => fragment.centerline.length >= 2)).toBe(true)
  })

  it('measures distance to a cell rectangle including cells across the world origin', () => {
    const cell = { minX: -400, maxX: 0, minZ: -400, maxZ: 0 } as WorldCell
    expect(distanceToCell(-200, -200, cell)).toBe(0)
    expect(distanceToCell(300, -200, cell)).toBe(300)
  })

  it('compares real-sector cell sizes while retaining every building', () => {
    const sector = expandedSector as unknown as { buildings: MapBuilding[]; roads: MapRoad[] }
    const fine = partitionWorldFeatures(sector.buildings, sector.roads, 400)
    const balanced = partitionWorldFeatures(sector.buildings, sector.roads, 800)
    const coarse = partitionWorldFeatures(sector.buildings, sector.roads, 1200)
    expect(fine.reduce((sum, cell) => sum + cell.buildings.length, 0)).toBe(15027)
    expect(balanced.reduce((sum, cell) => sum + cell.buildings.length, 0)).toBe(15027)
    expect(coarse.reduce((sum, cell) => sum + cell.buildings.length, 0)).toBe(15027)
    expect(balanced.length).toBeLessThan(fine.length)
    expect(coarse.length).toBeLessThan(balanced.length)
    expect(balanced.length).toBeLessThan(100)
  })
})

describe('LOD and visibility profiles', () => {
  it('reuses the visual building geometry as collision at near and mid LOD', () => {
    expect(buildingCollisionLod('near', true)).toBe('near')
    expect(buildingCollisionLod('mid', true)).toBe('mid')
    expect(buildingCollisionLod('far', true)).toBe('mid')
    expect(buildingCollisionLod('mid', false)).toBeNull()
  })

  it('provides progressively longer view distances without changing the medium default', () => {
    expect(GRAPHICS_PRESETS.low.distance).toBeLessThan(GRAPHICS_PRESETS.balanced.distance)
    expect(GRAPHICS_PRESETS.balanced.distance).toBe(2800)
    expect(GRAPHICS_PRESETS.high.distance).toBeLessThan(GRAPHICS_PRESETS.ultra.distance)
    expect(createRenderProfile('ultra', 7000).maxDistance).toBe(6500)
  })

  it('uses near, mid, far, and culled bands with hysteresis at transitions', () => {
    const profile = createRenderProfile('balanced', 2800)
    expect(resolveWorldLod(100, undefined, profile)).toBe('near')
    expect(resolveWorldLod(300, 'near', profile)).toBe('near')
    expect(resolveWorldLod(350, 'near', profile)).toBe('mid')
    expect(resolveWorldLod(1050, 'mid', profile)).toBe('mid')
    expect(resolveWorldLod(1200, 'mid', profile)).toBe('far')
    expect(resolveWorldLod(2850, 'far', profile)).toBe('far')
    expect(resolveWorldLod(3100, 'far', profile)).toBe('culled')
    expect(resolveWorldLod(2700, 'culled', profile)).toBe('far')
  })

  it('reduces terrain mesh stride progressively outside the near ring', () => {
    const profile = createRenderProfile('high', GRAPHICS_PRESETS.high.distance)
    expect(resolveTerrainStride(100, profile)).toBe(1)
    expect(resolveTerrainStride(1200, profile)).toBe(2)
    expect(resolveTerrainStride(3500, profile)).toBe(4)
  })
})

describe('camera frustum cell culling', () => {
  function cameraFrustum(lookAt: [number, number, number] = [0, 0, -1]) {
    const camera = new THREE.PerspectiveCamera(90, 1, 1, 100)
    camera.position.set(0, 0, 0)
    camera.lookAt(...lookAt)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    return updateCameraFrustum(camera, new THREE.Frustum())
  }

  const cell = (minX: number, maxX: number, minZ: number, maxZ: number) => ({ minX, maxX, minZ, maxZ })

  it('classifies fully inside, outside, and edge-intersecting cells conservatively', () => {
    const frustum = cameraFrustum()
    expect(classifyCellFrustum(cell(-1, 1, -11, -9), frustum, 0, -1, 1)).toBe('inside')
    expect(classifyCellFrustum(cell(25, 30, -12, -8), frustum, 0, -1, 1)).toBe('outside')
    expect(classifyCellFrustum(cell(9, 12, -11, -9), frustum, 0, -1, 1)).toBe('partial')
  })

  it('discards cells behind the camera but follows a real camera rotation', () => {
    const front = cell(-1, 1, -12, -8)
    const side = cell(8, 12, -1, 1)
    expect(classifyCellFrustum(front, cameraFrustum(), 0, -1, 1)).toBe('inside')
    expect(classifyCellFrustum(side, cameraFrustum(), 0, -1, 1)).toBe('outside')
    expect(classifyCellFrustum(side, cameraFrustum([1, 0, 0]), 0, -1, 1)).toBe('inside')
  })

  it('tracks upward and downward camera pitch instead of the player heading', () => {
    const ground = cell(-1, 1, -12, -8)
    const high = cell(-1, 1, -12, -8)
    expect(classifyCellFrustum(ground, cameraFrustum([0, 1, 0]), 0, -1, 1)).toBe('outside')
    expect(classifyCellFrustum(high, cameraFrustum([0, 1, -1]), 0, 11, 13)).not.toBe('outside')
    expect(classifyCellFrustum(ground, cameraFrustum([0, -1, 0]), 0, -1, 1)).toBe('outside')
  })

  it('keeps a safety margin around cell bounds to avoid edge popping', () => {
    const frustum = cameraFrustum()
    const barelyOutside = cell(12, 14, -12, -8)
    expect(classifyCellFrustum(barelyOutside, frustum, 0, -1, 1)).toBe('outside')
    expect(classifyCellFrustum(barelyOutside, frustum, 4, -1, 1)).toBe('partial')
  })
})
