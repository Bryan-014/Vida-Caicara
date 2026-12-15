import { describe, expect, it } from 'vitest'
import { getFreeFlyDirection, getFreeFlySpeed } from '../src/core/player/fly'

describe('free-fly movement', () => {
  it('moves forward along the camera heading and strafes to its right', () => {
    expect(getFreeFlyDirection({ forward: 1, right: 0, vertical: 0 }, 0, 0)).toEqual([0, 0, -1])
    const turned = getFreeFlyDirection({ forward: 1, right: 0, vertical: 0 }, Math.PI / 2, 0)
    expect(turned[0]).toBeCloseTo(-1)
    expect(turned[2]).toBeCloseTo(0)
    expect(getFreeFlyDirection({ forward: 0, right: 1, vertical: 0 }, 0, 0)).toEqual([1, 0, 0])
  })

  it('supports climbing and descending, and normalizes combined input', () => {
    expect(getFreeFlyDirection({ forward: 0, right: 0, vertical: 1 }, 0, 0)).toEqual([0, 1, 0])
    expect(getFreeFlyDirection({ forward: 0, right: 0, vertical: -1 }, 0, 0)).toEqual([0, -1, 0])
    const diagonal = getFreeFlyDirection({ forward: 1, right: 1, vertical: 1 }, 0, 0)
    expect(Math.hypot(...diagonal)).toBeCloseTo(1)
  })

  it('keeps debug speed separate and applies Shift as a temporary 2x boost', () => {
    expect(getFreeFlySpeed(1, false)).toBe(5)
    expect(getFreeFlySpeed(10, false)).toBe(50)
    expect(getFreeFlySpeed(10, true)).toBe(100)
  })
})
