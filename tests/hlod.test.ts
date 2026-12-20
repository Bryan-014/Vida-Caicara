import { describe, it, expect } from 'vitest'
import expandedSector from '../public/maps/sectors/matinhos-urbano-expandido.json'
import packageInfo from '../package.json'
import { buildUrbanHierarchy, buildingBaseColor, buildingStructureKey, dominantBuildingColor, prepareBuilding, hlodProfile, projectedPixels, resolveBuildingLod, selectBuilding, DEFAULT_HLOD_OPTIONS } from '../src/core/world/Hlod'
import { partitionWorldFeatures, shouldCellCollide, createRenderProfile } from '../src/core/world/SpatialRendering'
import { adjustCameraPitch } from '../src/core/input/runtime'
import { HlodResourceCache } from '../src/core/world/HlodResources'
import type { MapBuilding, MapSector } from '../src/core/world/MapData'
import { normalizeSettings, readSettings } from '../src/shared/settings'
const building: MapBuilding = { id: 'test', footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], height: 6, heightSource: 'visual-default' }
const profile = hlodProfile('balanced', 6500)
const options = { ...DEFAULT_HLOD_OPTIONS }
describe('HLOD relevance and camera selection', () => {
  it('distinguishes estimated, measured and levels heights without promoting fallback towers', () => {
    expect(prepareBuilding({ ...building, height: 80 }).relevance).toBe(0)
    expect(prepareBuilding({ ...building, height: 80, heightSource: 'osm:height' }).relevance).toBe(3)
    expect(prepareBuilding({ ...building, height: 32, heightSource: 'osm:building:levels' }).relevance).toBe(2)
    expect(prepareBuilding({ ...building, height: 32, heightSource: 'osm:building:levels' }).heightReliability).toBe('levels')
  })
  it('accounts for holes, dimensions, volume, source confidence, type and explicit importance', () => {
    const p = prepareBuilding({ ...building, holes: [[[1, 1], [9, 1], [9, 9], [1, 9]]] })
    expect(p.area).toBe(36); expect(p.volume).toBe(216); expect(p.width).toBe(10)
    expect(prepareBuilding({ ...building, buildingType: 'church' }).relevance).toBe(2)
    expect(prepareBuilding({ ...building, height: 80, heightSource: 'osm:height', confidence: 0.4 }).relevance).toBe(1)
    expect(prepareBuilding(building, { buildingId: 'test', relevance: 3 }).relevance).toBe(3)
  })
  it('uses five distinct distance bands and stable hysteresis in both directions', () => {
    expect([100, 500, 1000, 3000, 6000].map(d => resolveBuildingLod(d, profile))).toEqual([0, 1, 2, 3, 4])
    expect(resolveBuildingLod(270, profile, 0)).toBe(0)
    expect(resolveBuildingLod(270, profile, 1)).toBe(1)
    expect(resolveBuildingLod(215, profile, 1)).toBe(0)
    expect(resolveBuildingLod(290, profile, 0)).toBe(1)
  })
  it('respects authored distance ranges', () => {
    expect(resolveBuildingLod(300, profile, undefined, [400, 900, 2200, 5500])).toBe(0)
  })
  it('responds to FOV and rendering resolution', () => {
    expect(projectedPixels(10, 1000, 60, 1080)).toBeCloseTo(9.353, 2)
    expect(projectedPixels(10, 1000, 60, 2160)).toBeCloseTo(18.706, 2)
    expect(projectedPixels(10, 1000, 90, 1080)).toBeLessThan(projectedPixels(10, 1000, 60, 1080))
  })
  it('discards small structures directly beneath high cameras and retains nearby detail', () => {
    const p = prepareBuilding(building)
    expect(selectBuilding(p, { x: 5, y: 3, z: -5 }, 58, 720, profile, options).lod).toBe(0)
    expect(selectBuilding(p, { x: 5, y: 503, z: -5 }, 58, 720, profile, options).reason).toBe('screen')
    expect(selectBuilding(p, { x: 5, y: 1503, z: -5 }, 58, 720, profile, options).reason).toBe('relevance')
  })
  it('preserves landmarks within reach and respects the view limit', () => {
    const p = prepareBuilding(building, { buildingId: 'test', relevance: 3 })
    expect(selectBuilding(p, { x: 5, y: 4003, z: -5 }, 58, 720, profile, options).reason).toBeNull()
    expect(selectBuilding(p, { x: 5, y: 7003, z: -5 }, 58, 720, profile, options).reason).toBe('distance')
  })
  it('supports independent diagnostics and deterministic preset density', () => {
    const p = prepareBuilding(building)
    expect(selectBuilding(p, { x: 5, y: 1003, z: -5 }, 58, 720, profile, { ...options, relevance: false, screenSize: false }).reason).toBeNull()
    expect(hlodProfile('low', 6500).pixels).toBeGreaterThan(hlodProfile('ultra', 6500).pixels)
  })
  it('assigns each real footprint exactly once to a bounded hierarchy without mutating data', () => {
    const sector: MapSector = expandedSector as unknown as MapSector
    const before = JSON.stringify(sector.buildings)
    const groups = [...buildUrbanHierarchy(sector.buildings).values()].flat()
    const ids = groups.flatMap(g => g.buildings.map(p => p.building.id))
    expect(ids).toHaveLength(15027); expect(new Set(ids).size).toBe(15027)
    for (const g of groups) for (const p of g.buildings) {
      expect(p.x).toBeGreaterThanOrEqual(g.minX); expect(p.x).toBeLessThanOrEqual(g.maxX)
      expect(p.y).toBeGreaterThanOrEqual(g.minY); expect(p.y).toBeLessThanOrEqual(g.maxY)
    }
    expect(JSON.stringify(sector.buildings)).toBe(before)
  })
})
describe('HLOD resource ownership', () => {
  it('keeps deterministic structure keys and colors across page reloads and detail changes', () => {
    const first = buildUrbanHierarchy([building])
    const reloaded = buildUrbanHierarchy([{ ...building, footprint: building.footprint.map(p => [...p] as [number, number]) }])
    const a = [...first.values()][0][0], b = [...reloaded.values()][0][0]
    expect(buildingStructureKey(a)).toBe(buildingStructureKey(b))
    expect(buildingBaseColor(a.buildings[0].building)).toBe(buildingBaseColor(b.buildings[0].building))
    expect(dominantBuildingColor(a.buildings)).toBe(buildingBaseColor(building))
    const taller = [...buildUrbanHierarchy([{ ...building, height: 9 }]).values()][0][0]
    expect(buildingStructureKey(taller)).not.toBe(buildingStructureKey(a))
    const structural = new HlodResourceCache(1, () => {})
    const details = new HlodResourceCache(1, () => {})
    structural.request(new Map([[buildingStructureKey(a), () => 'walls-and-roof']]))
    details.request(new Map([['facade', () => 'windows']]))
    structural.process(); details.process(); details.clear()
    expect(structural.get(buildingStructureKey(b))).toBe('walls-and-roof')
    expect(structural.builds).toBe(1); expect(details.disposals).toBe(1)
  })
  it('limits builds, reuses resources, cancels obsolete requests and disposes once', () => {
    const disposed: string[] = [], cache = new HlodResourceCache(2, (v: string) => disposed.push(v))
    cache.request(new Map([['a', () => 'A'], ['b', () => 'B'], ['c', () => 'C']]))
    expect(cache.process(1, Infinity)).toBe(1); expect(cache.get('a')).toBe('A'); expect(cache.size).toBe(1)
    cache.request(new Map([['a', () => 'wrong'], ['b', () => 'B']]))
    expect(cache.process(2, Infinity)).toBe(1); expect(cache.queued).toBe(0)
    cache.request(new Map([['c', () => 'C']]))
    cache.process(2, Infinity); expect(cache.size).toBe(2); expect(disposed).toHaveLength(1)
    cache.clear(); cache.clear(); expect(disposed.sort()).toEqual(['A', 'B', 'C'])
  })
  it('never evicts resources currently requested and can restart after StrictMode cleanup', () => {
    const cache = new HlodResourceCache(1, () => {})
    const requests = new Map([['a', () => 1], ['b', () => 2]])
    cache.request(requests); cache.process(2, Infinity)
    expect(cache.size).toBe(1); expect(cache.queued).toBe(1)
    cache.clear(); cache.request(new Map([['b', () => 2]])); cache.process()
    expect(cache.get('b')).toBe(2)
  })
  it('evicts old unrequested buffers when the byte budget is exceeded', () => {
    const evicted: string[] = []
    const cache = new HlodResourceCache(4, (value: string) => evicted.push(value), 5, value => value.length)
    cache.request(new Map([['a', () => 'AAA'], ['b', () => 'BBB']]))
    cache.process(2, Infinity)
    expect(cache.bytes).toBe(6) // Both are still requested.
    cache.request(new Map([['b', () => 'BBB'], ['c', () => 'CC']]))
    cache.process(2, Infinity)
    expect(cache.bytes).toBe(5)
    expect(cache.get('b')).toBe('BBB')
    expect(evicted).toEqual(['AAA'])
  })
})
describe('identity and preferences compatibility', () => {
  it('retains the historical key and reads old preferences without writes', () => {
    let key = ''
    const result = readSettings({ getItem(k) { key = k; return JSON.stringify({ graphicsQuality: 'medium', masterVolume: 0.4 }) } })
    expect(key).toBe('caicara-settings'); expect(result.settings.masterVolume).toBe(0.4)
    expect(result.settings.distantBuildingDensity).toBe(1)
    expect(normalizeSettings({ distantBuildingDensity: Infinity }).distantBuildingDensity).toBe(1)
    expect(packageInfo.name).toBe('vida-caicara')
  })
})

describe('physics and flight independence', () => {
  it('keeps nearby cells collidable even when visuals are out of range or behind the camera', () => {
    const cell = partitionWorldFeatures([building], [])[0]
    expect(shouldCellCollide({ x: 5, z: -5 }, cell)).toBe(true)
    expect(createRenderProfile('low', 700).collisionDistance).toBe(950)
    expect(shouldCellCollide({ x: cell.maxX + 980, z: cell.minZ }, cell, true)).toBe(true)
    expect(shouldCellCollide({ x: cell.maxX + 980, z: cell.minZ }, cell, false)).toBe(false)
  })
  it('allows vertical flight inspection while keeping walking camera limits', () => {
    expect(adjustCameraPitch(0, 1000, .01, 'first-person', 1, true)).toBeCloseTo(-Math.PI / 2 + .01)
    expect(adjustCameraPitch(0, 1000, .01, 'first-person')).toBe(-.58)
  })
})
