import { describe, expect, it } from 'vitest'
import { resolveAnimationState } from '../src/core/player/animation'

describe('resolveAnimationState', () => {
  const grounded = { grounded: true, verticalSpeed: 0, horizontalSpeed: 0, sprintRequested: false, landingRemaining: 0 }

  it('keeps the character in idle when there is no actual movement', () => {
    expect(resolveAnimationState({ ...grounded, sprintRequested: true })).toBe('idle')
  })
  it('selects walking or running only while moving', () => {
    expect(resolveAnimationState({ ...grounded, horizontalSpeed: 2 })).toBe('walking')
    expect(resolveAnimationState({ ...grounded, horizontalSpeed: 2, sprintRequested: true })).toBe('running')
  })
  it('uses vertical physics velocity for jump and fall states', () => {
    expect(resolveAnimationState({ ...grounded, grounded: false, verticalSpeed: 3 })).toBe('jumping')
    expect(resolveAnimationState({ ...grounded, grounded: false, verticalSpeed: -1 })).toBe('falling')
  })
  it('plays landing briefly before returning to idle', () => {
    expect(resolveAnimationState({ ...grounded, landingRemaining: 0.12 })).toBe('landing')
    expect(resolveAnimationState({ ...grounded, landingRemaining: 0 })).toBe('idle')
  })
})
