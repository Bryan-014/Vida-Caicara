import { describe, expect, it } from 'vitest'
import { classifyRoad } from '../src/core/world/RoadProfile'
import { createRoadDetails, sidewalkConflicts } from '../src/core/world/RoadDetails'
import type { MapRoad } from '../src/core/world/MapData'
import { connectedRoadNodes, roadNodeKey } from '../src/core/world/RoadTopology'

const road = (patch: Partial<MapRoad> = {}): MapRoad => ({
  id: 'road-1', centerline: [[0, 0], [30, 0]], width: 6, kind: 'street', highway: 'residential', ...patch,
})

describe('procedural road infrastructure', () => {
  it('prefers explicit OSM surface and sidewalk tags', () => {
    const profile = classifyRoad(road({ surface: 'paving_stones', sidewalk: 'right' }))
    expect(profile.surface).toBe('pavers')
    expect(profile.surfaceOrigin).toBe('osm')
    expect(profile.sidewalkLeft).toBe(false)
    expect(profile.sidewalkRight).toBe(true)
    expect(profile.sidewalkOrigin).toBe('osm')
  })
  it('keeps inferred sidewalks off trails, unpaved roads and bridges', () => {
    for (const patch of [{ highway: 'path', kind: 'trail' as const }, { surface: 'sand' }, { bridge: 'yes' }]) {
      const profile = classifyRoad(road(patch))
      expect(profile.sidewalkLeft).toBe(false)
      expect(profile.sidewalkRight).toBe(false)
    }
  })
  it('limits markings to classified larger roads and keeps generation deterministic', () => {
    expect(classifyRoad(road()).markings).toBe('none')
    const arterial = road({ highway: 'primary', lanes: '2' })
    expect(classifyRoad(arterial).markings).toBe('center')
    const first = createRoadDetails(arterial, undefined, 2)
    expect(first.markings.length).toBeGreaterThan(0)
    expect(first).toEqual(createRoadDetails(arterial, undefined, 2))
    expect(first.surface.every(Number.isFinite)).toBe(true)
  })
  it('removes sidewalk strips where building or water footprints conflict', () => {
    const building = { id: 'b', footprint: [[5, 3], [15, 3], [15, 6], [5, 6]] as [number, number][], height: 3 }
    const water = { id: 'w', kind: 'water', rings: [[[20, -5], [28, -5], [28, -3], [20, -3]]] as [number, number][][] }
    expect(sidewalkConflicts([10, 4], [building], [])).toBe(true)
    expect(sidewalkConflicts([24, -4], [], [water])).toBe(true)
    const base = createRoadDetails(road(), undefined, 2)
    const clipped = createRoadDetails(road({ centerline: [[0, 0], [10, 0], [20, 0], [30, 0]] }), undefined, 2, [building], [water])
    expect(clipped.sidewalks.length).toBeLessThan(base.sidewalks.length)
    expect(clipped.sidewalks.every(Number.isFinite)).toBe(true)
  })
  it('uses a stable regional inference only for a minority near the Matinhos pilot', () => {
    const selected = Array.from({ length: 90 }, (_, index) => classifyRoad(road({
      osmId: String(index), centerline: [[700, 870], [730, 870]],
    })).surface).filter(surface => surface === 'hexagonal').length
    expect(selected).toBeGreaterThan(0)
    expect(selected).toBeLessThan(25)
    expect(classifyRoad(road({ osmId: '1', centerline: [[10000, 10000], [10030, 10000]] })).surface).toBe('asphalt')
  })
  it('recognizes shared OSM vertices but not geometric crossings or different grades', () => {
    const main = road({ id: 'a', osmId: 'a', centerline: [[0, 0], [10, 0], [20, 0]] })
    const connected = road({ id: 'b', osmId: 'b', centerline: [[10, 0], [10, 10]] })
    const crossing = road({ id: 'c', osmId: 'c', centerline: [[5, -5], [5, 5]] })
    const bridge = road({ id: 'd', osmId: 'd', bridge: 'yes', layer: 1, centerline: [[10, 0], [10, -10]] })
    const nodes = connectedRoadNodes([main, connected, crossing, bridge])
    expect(nodes.has(roadNodeKey(10, 0, main))).toBe(true)
    expect(nodes.has(roadNodeKey(5, 0, main))).toBe(false)
    expect(nodes.has(roadNodeKey(10, 0, bridge))).toBe(false)
  })
})
