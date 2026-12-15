import { describe, expect, it } from 'vitest'
import { adjustCameraPitch } from '../src/core/input/runtime'

describe('adjustCameraPitch', () => {
  it('looks up when vertical input moves upward in first person', () => {
    expect(adjustCameraPitch(0, -10, 0.003, 'first-person')).toBeCloseTo(0.03)
  })

  it('looks down when vertical input moves downward in first person', () => {
    expect(adjustCameraPitch(0, 10, 0.003, 'first-person')).toBeCloseTo(-0.03)
  })

  it('preserves the existing third-person pitch direction', () => {
    expect(adjustCameraPitch(0, -10, 0.003, 'third-person')).toBeCloseTo(-0.03)
  })

  it('keeps the existing pitch limits', () => {
    expect(adjustCameraPitch(0.5, -100, 0.01, 'first-person')).toBe(0.58)
    expect(adjustCameraPitch(-0.5, 100, 0.01, 'first-person')).toBe(-0.58)
  })
})
