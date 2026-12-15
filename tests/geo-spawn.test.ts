import { describe, expect, it } from 'vitest'
import { isBelowGeographicWorld } from '../src/core/player/geo-spawn'

describe('geographic spawn recovery', () => {
  it('recovers only when the player falls below the DEM by more than the safety margin', () => {
    expect(isBelowGeographicWorld(-12, 0)).toBe(false)
    expect(isBelowGeographicWorld(-12.01, 0)).toBe(true)
    expect(isBelowGeographicWorld(4, 0)).toBe(false)
  })

  it('ignores non-finite positions and terrain metadata', () => {
    expect(isBelowGeographicWorld(Number.NaN, 0)).toBe(false)
    expect(isBelowGeographicWorld(-100, Number.NaN)).toBe(false)
  })
})
