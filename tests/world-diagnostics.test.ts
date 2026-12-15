import { describe, expect, it } from 'vitest'
import { allVisualLayers, DEFAULT_DIAGNOSTIC_LAYERS, DEFAULT_DIAGNOSTIC_PHYSICS, hasSufficientBenchmarkSamples, setDiagnosticLayer } from '../src/core/world/WorldDiagnostics'

describe('temporary world diagnostics settings', () => {
  it('starts with the full visual world and physics enabled', () => {
    expect(Object.values(DEFAULT_DIAGNOSTIC_LAYERS).every(Boolean)).toBe(true)
    expect(DEFAULT_DIAGNOSTIC_PHYSICS).toEqual({ buildingColliders: true, terrainCollider: true, simulationPaused: false })
  })

  it('turns visual layers off without changing independent physics defaults', () => {
    const hidden = allVisualLayers(false)
    expect(Object.values(hidden).every((enabled) => !enabled)).toBe(true)
    expect(DEFAULT_DIAGNOSTIC_PHYSICS.buildingColliders).toBe(true)
    expect(DEFAULT_DIAGNOSTIC_PHYSICS.terrainCollider).toBe(true)
    expect(DEFAULT_DIAGNOSTIC_PHYSICS.simulationPaused).toBe(false)
  })

  it('changes one visual layer without toggling the others or Rapier settings', () => {
    const buildingsHidden = setDiagnosticLayer(DEFAULT_DIAGNOSTIC_LAYERS, 'buildings', false)
    expect(buildingsHidden.buildings).toBe(false)
    expect(Object.entries(buildingsHidden).filter(([key]) => key !== 'buildings').every(([, enabled]) => enabled)).toBe(true)
    expect(DEFAULT_DIAGNOSTIC_PHYSICS).toEqual({ buildingColliders: true, terrainCollider: true, simulationPaused: false })
    expect(allVisualLayers(true)).toEqual(DEFAULT_DIAGNOSTIC_LAYERS)
  })

  it('rejects benchmark runs with too few half-second samples', () => {
    expect(hasSufficientBenchmarkSamples([20, 18, 15])).toBe(true)
    expect(hasSufficientBenchmarkSamples([3, 20, 20])).toBe(false)
    expect(hasSufficientBenchmarkSamples([20, 20])).toBe(false)
  })
})
