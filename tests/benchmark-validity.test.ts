import { expect, it } from 'vitest'
import { captureValidity, summarizeFrameRun } from '../src/core/world/FrameBenchmark'

it('preserves a slow but complete flight when periodic telemetry has only 20 samples', () => {
  const timestamps = Array.from({ length: 235 }, (_, index) => index * (30026.8 / 234))
  const run = summarizeFrameRun({ targetSeconds: 30, startedAt: 0, endedAt: 30026.8, timestamps,
    frameTimes: timestamps.slice(1).map((time, index) => time - timestamps[index]), frames: 235,
    drawCalls: null, triangles: null, geometryBuildMs: null })
  expect(captureValidity([run], null, 20, 21)).toMatchObject({ valid: true, comparable: false, invalidReason: '' })
  expect(captureValidity([run], 'Deslocamento insuficiente', 20, 21)).toMatchObject({ valid: false, comparable: false })
})
