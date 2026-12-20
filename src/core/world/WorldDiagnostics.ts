export interface DiagnosticLayers {
  buildings: boolean
  roads: boolean
  roadsDetailed: boolean
  roadTextures: boolean
  roadSidewalks: boolean
  roadCurbs: boolean
  roadMarkings: boolean
  roadJunctions: boolean
  vegetation: boolean
  terrain: boolean
  water: boolean
  greenAreas: boolean
  pois: boolean
  shadows: boolean
}

export interface DiagnosticPhysics {
  buildingColliders: boolean
  terrainCollider: boolean
  simulationPaused: boolean
}

export const BENCHMARK_TARGET_SAMPLE_COUNT = 20
export const BENCHMARK_MINIMUM_SAMPLE_COUNT = 15
export const BENCHMARK_TARGET_REPETITIONS = 3

export function hasSufficientBenchmarkSamples(sampleCounts: number[]): boolean {
  return sampleCounts.length === BENCHMARK_TARGET_REPETITIONS && sampleCounts.every((count) => count >= BENCHMARK_MINIMUM_SAMPLE_COUNT)
}

export const DEFAULT_DIAGNOSTIC_LAYERS: DiagnosticLayers = {
  buildings: true, roads: true, roadsDetailed: true, roadTextures: true, roadSidewalks: true, roadCurbs: true, roadMarkings: true, roadJunctions: true, vegetation: true, terrain: true,
  water: true, greenAreas: true, pois: true, shadows: true,
}

export const DEFAULT_DIAGNOSTIC_PHYSICS: DiagnosticPhysics = {
  buildingColliders: true, terrainCollider: true, simulationPaused: false,
}

export function allVisualLayers(enabled: boolean): DiagnosticLayers {
  return { buildings: enabled, roads: enabled, roadsDetailed: enabled, roadTextures: enabled, roadSidewalks: enabled, roadCurbs: enabled, roadMarkings: enabled, roadJunctions: enabled, vegetation: enabled, terrain: enabled,
    water: enabled, greenAreas: enabled, pois: enabled, shadows: enabled }
}

export function setDiagnosticLayer(layers: DiagnosticLayers, layer: keyof DiagnosticLayers, enabled: boolean): DiagnosticLayers {
  return { ...layers, [layer]: enabled }
}
