import { describe, expect, it } from 'vitest'
import { getMovementVector } from '../src/core/player/movement'

describe('getMovementVector', () => {
  it('normalizes diagonal movement so it does not exceed the walk speed', () => {
    const vector = getMovementVector({ forward: 1, right: 1, sprint: false }, 0)
    expect(Math.hypot(vector.x, vector.z)).toBeCloseTo(4.2)
  })
  it('uses the camera heading to rotate movement into world space', () => {
    const vector = getMovementVector({ forward: 1, right: 0, sprint: false }, Math.PI / 2)
    expect(vector.x).toBeCloseTo(-4.2)
    expect(vector.z).toBeCloseTo(0)
  })
  it('applies the sprint speed', () => {
    const vector = getMovementVector({ forward: 1, right: 0, sprint: true }, 0)
    expect(Math.hypot(vector.x, vector.z)).toBeCloseTo(7)
  })
  it('returns zero movement without input', () => {
    expect(getMovementVector({ forward: 0, right: 0, sprint: true }, 2)).toEqual({ x: 0, z: 0 })
  })
})
