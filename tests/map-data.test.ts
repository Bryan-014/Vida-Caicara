import { describe, expect, it } from 'vitest'
import generatedSector from '../public/maps/sectors/matinhos-praia-central.json'
import expandedSector from '../public/maps/sectors/matinhos-urbano-expandido.json'
import sectorManifest from '../public/maps/manifest.json'
import { areaDisplayColor, buildingDisplayColor, classifyBuilding, createVegetationTreePositions, mapCoordinateToSvg, mapCoordinateToWorld, mapFeatureKey, mapMarkerRotation, roadDisplayStyle, sampleTerrainElevation, sectorLocalBounds, sectorWorldOffset, sectorsShareEdge, worldCoordinateToMap, worldCoordinateToSvg, type MapSector, type MapSectorManifest, type MapTerrain } from '../src/core/world/MapData'

describe('map coordinate conversion', () => {
  it('keeps metres at 1:1 scale and maps northing to negative Three.js z', () => {
    expect(mapCoordinateToWorld([125.5, 840.25])).toEqual([125.5, 0, -840.25])
    expect(mapCoordinateToWorld([125.5, 840.25], 1.05)).toEqual([125.5, 1.05, -840.25])
    expect(worldCoordinateToMap({ x: 125.5, z: -840.25 })).toEqual([125.5, 840.25])
    expect(mapCoordinateToSvg([125.5, 840.25])).toEqual([125.5, -840.25])
    expect(worldCoordinateToSvg({ x: 125.5, z: -840.25 })).toEqual([125.5, -840.25])
  })

  it('keeps local negative northing bounds and camera heading consistent on the map', () => {
    const sector = { bounds: { west: 0, south: 0, east: 1, north: 1, width: 100, height: 120, minEast: 0, maxEast: 100, minNorth: -8, maxNorth: 112 } } as MapSector
    expect(sectorLocalBounds(sector)).toEqual({ minEast: 0, maxEast: 100, minNorth: -8, maxNorth: 112, width: 100, height: 120 })
    expect(mapMarkerRotation(0)).toBe(0)
    expect(mapMarkerRotation(Math.PI / 2)).toBe(-Math.PI / 2)
  })

  it('bilinearly samples terrain in local east/north coordinates and supports old sectors', () => {
    const terrain: MapTerrain = {
      cols: 2, rows: 2, minEast: 0, maxEast: 10, minNorth: 0, maxNorth: 10,
      spacingX: 10, spacingY: 10, resolutionMeters: 30, verticalDatum: 'EGM2008', surfaceModel: 'DSM',
      source: 'fixture', elevationMeters: [0, 10, 20, 30], minElevation: 0, maxElevation: 30,
    }
    expect(sampleTerrainElevation(terrain, 5, 5)).toBe(15)
    expect(sampleTerrainElevation(terrain, 0, 10)).toBe(0)
    expect(sampleTerrainElevation(undefined, 5, 5)).toBeUndefined()
  })

  it('styles road classes and mapped surface types distinctly', () => {
    expect(roadDisplayStyle('primary', 'street', 8).width).toBeGreaterThan(roadDisplayStyle('residential', 'street', 6).width)
    expect(roadDisplayStyle('footway', 'trail', 2).color).not.toBe(roadDisplayStyle('primary', 'street', 8).color)
    expect(areaDisplayColor('beach')).toBe('#d9bd86')
    expect(areaDisplayColor('waterway', true)).toBe('#4c9ca5')
    expect(roadDisplayStyle('residential', 'street', 6, 'paving_stones').color).toBe('#a29b87')
  })

  it('classifies only known OSM building types and uses stable category palettes', () => {
    expect(classifyBuilding('house')).toBe('residential')
    expect(classifyBuilding('pharmacy')).toBe('commercial')
    expect(classifyBuilding('school')).toBe('public')
    expect(classifyBuilding('yes')).toBe('generic')
    expect(buildingDisplayColor('school', 'way/1')).toBe(buildingDisplayColor('school', 'way/1'))
    expect(buildingDisplayColor('school', 'way/1')).not.toBe(buildingDisplayColor('warehouse', 'way/1'))
  })

  it('places sparse deterministic trees only inside mapped green polygons', () => {
    const sector: MapSector = {
      id: 'test', regionId: 'test', origin: [0, 0], roads: [], buildings: [],
      vegetation: [{ id: 'park/1', kind: 'park', rings: [[[0, 0], [40, 0], [40, 40], [0, 40]]] }],
      water: [],
    }
    const trees = createVegetationTreePositions(sector)
    expect(trees.length).toBeGreaterThan(0)
    expect(trees.length).toBeLessThan(10)
    expect(trees).toEqual(createVegetationTreePositions(sector))
    for (const [east, north] of trees) expect(east >= 0 && east <= 40 && north >= 0 && north <= 40).toBe(true)
  })

  it('creates a sparse decoration set from the real Matinhos green polygons', () => {
    const trees = createVegetationTreePositions(generatedSector as unknown as MapSector)
    expect(trees.length).toBeGreaterThan(0)
    expect(trees.length).toBeLessThan(100)
  })

  it('indexes expansion obstacles spatially and produces deterministic bounded tree instances', () => {
    const expanded = expandedSector as unknown as MapSector
    const trees = createVegetationTreePositions(expanded)
    expect(trees.length).toBeGreaterThan(0)
    expect(trees.length).toBeLessThan(4000)
    expect(trees).toEqual(createVegetationTreePositions(expanded))
    expect(createVegetationTreePositions({ ...expanded, roads: [...expanded.roads] })).toEqual(trees)
  })

  it('namespaces equal OSM identifiers across feature categories deterministically', () => {
    const roadKey = mapFeatureKey('road', 'way/1180486762:0')
    const buildingKey = mapFeatureKey('building', 'way/1180486762:0')
    const vegetationKey = mapFeatureKey('vegetation', 'way/1180486762:0')
    expect(new Set([roadKey, buildingKey, vegetationKey]).size).toBe(3)
    expect(mapFeatureKey('building', 'way/1180486762:0')).toBe(buildingKey)
  })
})

describe('sector manifest coordinate contract', () => {
  const manifest = sectorManifest as unknown as MapSectorManifest
  it('keeps the existing Praia Central sector fixed at the shared world origin', () => {
    expect(manifest.coordinateSystem).toBe('EPSG:31982')
    expect(manifest.unit).toBe('meters')
    expect(manifest.globalOrigin).toEqual([746096.464, 7141176.729])
    expect(sectorWorldOffset(manifest.sectors[0].projectedOrigin, manifest.globalOrigin)).toEqual([0, 0])
  })

  it('places a neighboring sector at a continuous global X/Z offset', () => {
    const eastNeighbor = sectorWorldOffset([747934.883, 7141176.729], manifest.globalOrigin)
    const northNeighbor = sectorWorldOffset([746096.464, 7142983.439], manifest.globalOrigin)
    expect(eastNeighbor[0]).toBeCloseTo(1838.419, 6)
    expect(eastNeighbor[1]).toBe(0)
    expect(northNeighbor[0]).toBe(0)
    expect(northNeighbor[1]).toBeCloseTo(-1806.71, 6)
  })

  it('recognizes edge neighbors but rejects gaps, corner-only touches, and area overlap', () => {
    const current = manifest.sectors[0].projectedBounds
    expect(sectorsShareEdge(current, { minEast: current.maxEast, maxEast: current.maxEast + 500, minNorth: current.minNorth, maxNorth: current.maxNorth })).toBe(true)
    expect(sectorsShareEdge(current, { minEast: current.maxEast + 2, maxEast: current.maxEast + 502, minNorth: current.minNorth, maxNorth: current.maxNorth })).toBe(false)
    expect(sectorsShareEdge(current, { minEast: current.maxEast, maxEast: current.maxEast + 500, minNorth: current.maxNorth, maxNorth: current.maxNorth + 500 })).toBe(false)
    expect(sectorsShareEdge(current, { minEast: current.maxEast - 5, maxEast: current.maxEast + 500, minNorth: current.minNorth, maxNorth: current.maxNorth })).toBe(false)
  })

  it('keeps the enlarged Matinhos dataset on the existing global origin and records real source audits', () => {
    const expanded = expandedSector as unknown as MapSector
    expect(expanded.id).toBe('matinhos-urbano-expandido')
    expect(expanded.origin).toEqual(manifest.globalOrigin)
    expect(expanded.coordinateSystem).toBe('EPSG:31982')
    expect(expanded.unit).toBe('meters')
    expect(expanded.bounds?.west).toBe(-48.575)
    expect(expanded.bounds?.east).toBe(-48.505)
    expect(expanded.roads).toHaveLength(2914)
    expect(expanded.buildings).toHaveLength(15027)
    expect(expanded.vegetation).toHaveLength(128)
    expect(expanded.water).toHaveLength(92)
    expect(expanded.pointsOfInterest).toHaveLength(172)
    expect(expanded.metadata?.osmSnapshots?.[0].timestamp).toBe('2026-12-10T21:21:06Z')
    expect(expanded.buildings.filter((building) => building.source === 'OpenStreetMap')).toHaveLength(344)
    expect(expanded.buildings.filter((building) => building.source === 'Microsoft Global ML Building Footprints')).toHaveLength(14683)
  })
})
