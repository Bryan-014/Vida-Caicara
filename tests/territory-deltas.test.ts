import { describe, expect, it } from 'vitest'
import { TerritoryDeltaRegistry } from '../src/core/world/TerritoryDeltas'
import type { StreamResource } from '../src/core/world/WorldStreaming'

const resources: StreamResource[] = [
  { id: 'b0', cell: '0_0', category: 'buildings', path: 'b0.json', bytes: 100, count: 1, bounds: [0, 0, 800, 800] },
  { id: 'v0', cell: '0_0', category: 'vegetation', path: 'v0.json', bytes: 80, count: 1, bounds: [0, 0, 800, 800] },
  { id: 'b1', cell: '1_0', category: 'buildings', path: 'b1.json', bytes: 120, count: 1, bounds: [800, 0, 1600, 800] },
]
const building = (id: string) => ({ id, height: 6, footprint: [[0, 0], [2, 0], [2, 2], [0, 2]] as [number, number][] })

describe('territorial delta registry', () => {
  it('publishes order-independent page additions while preserving untouched category and cell views', () => {
    const registry = new TerritoryDeltaRegistry(resources, 'source-1', 'tree-1')
    registry.add(resources[2], { category: 'buildings', features: [building('b1')] })
    registry.add(resources[0], { category: 'buildings', features: [building('b0')] })
    const buildings = registry.category('buildings')
    expect(buildings.features.map(feature => (feature as { id: string }).id)).toEqual(['b0', 'b1'])
    const farCell = registry.cell('1_0')
    registry.add(resources[1], { category: 'vegetation', features: [{ id: 'v0', kind: 'park', rings: [] }], treePilot: { version: 1, positions: [[12, 13]] } })
    expect(registry.category('buildings')).toBe(buildings)
    expect(registry.cell('1_0')).toBe(farCell)
    expect(registry.category('vegetation').trees).toEqual([[12, 13]])
    expect(registry.get('v0')?.dependencies).toEqual(['treePilot:tree-1'])
    expect(registry.drain().map(delta => `${delta.kind}:${delta.record.id}`)).toEqual(['add:b1', 'add:b0', 'add:v0'])
    expect(registry.drain()).toEqual([])
    registry.remove('b0')
    expect(registry.category('buildings').features.map(feature => (feature as { id: string }).id)).toEqual(['b1'])
    expect(registry.cell('1_0')).toBe(farCell)
    expect(registry.drain().map(delta => `${delta.kind}:${delta.record.id}`)).toEqual(['remove:b0'])
  })
})
