import { describe, expect, it } from 'vitest'
import { movementDistance, movementProgressError } from '../src/core/world/MovementBenchmark'

describe('movement benchmark validity', () => {
  it('rejects a blocked walking route despite a complete timed capture', () => {
    const distance = movementDistance([{ position: { x: 0, z: 0 } }, { position: { x: 0, z: -14 } }])
    expect(distance).toBe(14)
    expect(movementProgressError('walk', distance)).toContain('insuficiente')
    expect(movementProgressError('walk', 120)).toBeNull()
  })
  it('requires movement during the short helicopter capture', () => {
    expect(movementProgressError('lowFlightShort', 20)).toContain('50 m')
    expect(movementProgressError('lowFlightShort', 100)).toBeNull()
  })
})
