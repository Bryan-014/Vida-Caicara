import { describe, expect, it } from 'vitest'
// @ts-expect-error Vitest runs in Node; production TypeScript intentionally has no Node typings.
import { readFileSync } from 'node:fs'
// @ts-expect-error Vitest runs in Node; production TypeScript intentionally has no Node typings.
import { inflateSync } from 'node:zlib'
// @ts-expect-error Vitest runs in Node; production TypeScript intentionally has no Node typings.
import { resolve } from 'node:path'
import { buildingVisualIdentity, type MapBuilding } from '../src/core/world/MapData'
import { decodeVcbs1, type Vcbs1Metadata } from '../src/core/world/Vcbs1'
import { decodeVcbm1, pilotMeshForGroup, registerPilotMeshes } from '../src/core/world/Vcbm1'
import { buildUrbanHierarchy } from '../src/core/world/Hlod'
import { buildingGeometryLayers } from '../src/core/world/GeoWorld'

const root = resolve('public/maps/streaming/litoral-conectado')
const page = (name: string) => resolve(root, name)
const raw = (cell: string) => readFileSync(page(`${cell}_buildings.json`))
const pilot = (cell: string) => {
  const stem = `${cell}_buildings.vcbs1.z`
  const binary = inflateSync(readFileSync(page(stem)))
  const metadata = JSON.parse(inflateSync(readFileSync(page(`${stem}.meta.z`))).toString()) as Vcbs1Metadata
  return { binary, metadata, features: decodeVcbs1(binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength), metadata) }
}

describe('VCBS1 and VCBM1 offline pilots', () => {
  it.each(['1_1', '1_2', '1_3', '1_4', '6_41'])('reconstructs page %s with IDs, colors and metre coordinates', cell => {
    const source = JSON.parse(raw(cell).toString()).features as MapBuilding[]
    const { features } = pilot(cell)
    expect(features).toHaveLength(source.length)
    for (let index = 0; index < source.length; index++) {
      const actual = features[index], expected = source[index]
      expect(actual.id).toBe(expected.id)
      expect(actual.color).toBe(buildingVisualIdentity(expected.buildingType, expected.id).wallColor)
      expect(actual.buildingType).toBe(expected.buildingType)
      expect(actual.roofShape).toBe(expected.roofShape ?? undefined)
      expect(actual.height).toBeCloseTo(expected.height, 2)
      expect(actual.elevation ?? 0).toBeCloseTo(expected.elevation ?? 0, 2)
      expect(actual.footprint).toHaveLength(expected.footprint.length)
      for (let point = 0; point < actual.footprint.length; point++) {
        expect(Math.abs(actual.footprint[point][0] - expected.footprint[point][0])).toBeLessThan(.003)
        expect(Math.abs(actual.footprint[point][1] - expected.footprint[point][1])).toBeLessThan(.003)
      }
    }
  })
  it('rejects damaged headers and mismatched metadata', () => {
    const { binary, metadata } = pilot('1_1')
    const damaged = Uint8Array.from(binary)
    damaged[0] = 0
    expect(() => decodeVcbs1(damaged.buffer, metadata)).toThrow()
    expect(() => decodeVcbs1(binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength), { ...metadata, count: metadata.count + 1 })).toThrow()
  })
  it('loads the offline mesh only for the exact pilot groups and rejects another source', () => {
    const { metadata, features } = pilot('1_1')
    const data = inflateSync(readFileSync(page('1_1_buildings.vcbm1.z')))
    const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
    expect(() => decodeVcbm1(bytes, '0'.repeat(64))).toThrow()
    const groups = decodeVcbm1(bytes, metadata.sourceSha256)
    expect(groups).toHaveLength(4)
    registerPilotMeshes(groups)
    const hierarchy = buildUrbanHierarchy(features)
    const pilotGroups = [...hierarchy.values()].flat().filter(group => groups.some(offline => offline.id === group.id))
    expect(pilotGroups).toHaveLength(4)
    for (const group of pilotGroups) {
      const layers = pilotMeshForGroup(group)
      expect(layers).toBeDefined()
      expect(layers!.walls.length + layers!.roofs.length).toBeGreaterThan(0)
      for (const layer of [...layers!.walls, ...layers!.roofs]) {
        expect(layer.geometry.getAttribute('position').count).toBeGreaterThan(0)
        expect(layer.geometry.boundingSphere!.radius).toBeGreaterThan(0)
        layer.geometry.dispose()
      }
    }
  })
  it('merges real roof geometry without indexed geometry conflicts', () => {
    const source = JSON.parse(raw('1_1').toString()).features as MapBuilding[]
    const roofCandidate = { ...source[0], roofShape: 'gabled' as const, footprint: [[0, 0], [12, 0], [12, 9], [0, 9]] as [number, number][] }
    const layers = buildingGeometryLayers([roofCandidate, ...source.slice(1, 80)], 'near')
    expect(layers.roofs.length).toBeGreaterThan(0)
    for (const layer of [...layers.walls, ...layers.roofs]) layer.geometry.dispose()
  })
})
