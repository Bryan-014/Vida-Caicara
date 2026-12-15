import { describe, expect, it } from 'vitest'
import { facadePlane, facadeUvBounds } from '../src/core/world/FacadeAtlas'

describe('facade atlas cells', () => {
  it('keeps each opening inside its own padded cell', () => {
    const cells = ['window', 'door', 'shop', 'alternateWindow'] as const
    const bounds = cells.map(facadeUvBounds)
    for (const [u0,v0,u1,v1] of bounds) {
      expect(u1-u0).toBeCloseTo(0.5-4/256)
      expect(v1-v0).toBeCloseTo(0.5-4/256)
      expect(u0).toBeGreaterThanOrEqual(2/256)
      expect(v0).toBeGreaterThanOrEqual(2/256)
      expect(u1).toBeLessThanOrEqual(1-2/256)
      expect(v1).toBeLessThanOrEqual(1-2/256)
    }
    expect(new Set(bounds.map(b=>b.join(','))).size).toBe(4)
    const geometry = facadePlane('door'), uv = geometry.getAttribute('uv')
    for (let i=0;i<uv.count;i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(bounds[1][0])
      expect(uv.getX(i)).toBeLessThanOrEqual(bounds[1][2])
    }
    geometry.dispose()
  })
})
