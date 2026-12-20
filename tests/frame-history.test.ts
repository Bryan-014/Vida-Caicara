import { describe, expect, it } from 'vitest'
import { FrameHistory } from '../src/core/world/FrameHistory'

describe('visible-tab frame history', () => {
  it('keeps a real stall and associates a recent streaming event', () => {
    const history = new FrameHistory()
    for (let i = 0; i < 120; i++) history.add(16, i * 16)
    history.add(310, 2300, { name: 'streaming', cell: '1_2', durationMs: 180, at: 2200 })
    const result = history.snapshot()
    expect(result.over250Ms).toBe(1)
    expect(result.maxMs).toBe(310)
    expect(result.spike?.cell).toBe('1_2')
    history.clear()
    expect(history.snapshot().samples).toHaveLength(0)
  })
})
