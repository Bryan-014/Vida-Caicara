import { expect, it } from 'vitest'
import { decodeRoadPilot, encodeRoadPilot } from '../src/core/world/RoadPilotFormat'

it('round trips versioned road buffers and rejects truncation', () => {
  const layers = [{ color: '#555f5c', finish: 'road' as const,
    positions: new Float32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]), normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]) }]
  const bytes = encodeRoadPilot({ sectorId: 'test', resourceId: '1_1_roads', sourceSha256: 'a'.repeat(64), lod: 'near', quality: 'balanced', optionsKey: 'structure', terrainSource: 'test' }, layers)
  const decoded = decodeRoadPilot(bytes)
  expect(decoded.header.version).toBe(1)
  expect(decoded.layers[0].positions).toEqual(layers[0].positions)
  expect(decoded.layers[0].normals).toEqual(layers[0].normals)
  expect(() => decodeRoadPilot(bytes.subarray(0, bytes.length - 1))).toThrow('truncados')
})
