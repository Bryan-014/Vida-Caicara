import { describe, expect, it } from 'vitest'
import { advanceBlendWeights, dominantAnimation, emptyBlendWeights, targetBlendWeights } from './CharacterBlend'

describe('character blend tree', () => {
  const input = { state: 'walking' as const, speed: 0, sprintRequested: false, preview: null }
  it('interpolates idle, walk, run and sprint from physical speed', () => {
    expect(targetBlendWeights(input).idle).toBe(1)
    expect(targetBlendWeights({ ...input, speed: 2.5 }).walking).toBe(1)
    expect(targetBlendWeights({ ...input, speed: 5.5, sprintRequested: true }).running).toBe(1)
    expect(targetBlendWeights({ ...input, speed: 7, sprintRequested: true }).sprinting).toBe(1)
  })
  it('keeps normalized, progressive transitions through jumping and landing', () => {
    let weights = emptyBlendWeights()
    const jump = targetBlendWeights({ ...input, state: 'jumping', speed: 4 })
    weights = advanceBlendWeights(weights, jump, 1 / 60)
    expect(weights.idle).toBeGreaterThan(0)
    expect(weights.jumping).toBeGreaterThan(0)
    expect(Object.values(weights).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1)
    for (let i = 0; i < 60; i++) weights = advanceBlendWeights(weights, jump, 1 / 60)
    expect(dominantAnimation(weights)).toBe('jumping')
    const landing = targetBlendWeights({ ...input, state: 'landing', speed: 2 })
    weights = advanceBlendWeights(weights, landing, 1 / 60)
    expect(weights.landing).toBeGreaterThan(0)
    expect(Object.values(weights).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1)
  })
})
