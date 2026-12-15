import { writeFileSync, mkdirSync } from 'node:fs'
import praia from '../../public/maps/sectors/matinhos-praia-central.json'
import expanded from '../../public/maps/sectors/matinhos-urbano-expandido.json'
import { prepareBuilding, selectBuilding, hlodProfile, DEFAULT_HLOD_OPTIONS, buildUrbanHierarchy } from '../../src/core/world/Hlod'
import { partitionWorldFeatures, distanceToCell, createRenderProfile, resolveWorldLod } from '../../src/core/world/SpatialRendering'
import { type MapSector, sampleTerrainElevation } from '../../src/core/world/MapData'
const rows = []
for (const sector of [praia, expanded] as unknown as MapSector[]) {
  const prepared = sector.buildings.map(b => prepareBuilding(b))
  const cells = partitionWorldFeatures(sector.buildings, sector.roads)
  const [x, north] = sector.spawn ?? [0, 0]
  for (const altitude of [2, 100, 500, 1000, 3000, 5500]) {
    const camera = { x, z: -north, y: (sampleTerrainElevation(sector.terrain, x, north) ?? 0) + altitude }
    const samples = []
    let lods = [0, 0, 0, 0, 0], reasons: Record<string, number> = {}
    for (let repeat = 0; repeat < 4; repeat++) {
      lods = [0, 0, 0, 0, 0]; reasons = { distance: 0, relevance: 0, screen: 0 }
      const start = performance.now()
      for (const p of prepared) {
        const result = selectBuilding(p, camera, 58, 720, hlodProfile('balanced', 6500), DEFAULT_HLOD_OPTIONS)
        if (result.reason) reasons[result.reason]++
        else lods[result.lod]++
      }
      if (repeat) samples.push(performance.now() - start)
    }
    const legacy = cells.reduce((n, c) => n + (resolveWorldLod(distanceToCell(x, -north, c), undefined, createRenderProfile('balanced', 6500)) === 'culled' ? 0 : c.buildings.length), 0)
    const individual = lods.reduce((a, b) => a + b, 0)
    rows.push({ sector: sector.id, altitudeAGL: altitude, legacyCandidates: legacy, hlodIndividual: individual, reductionPercent: (1 - individual / legacy) * 100, lods, reasons, cpuMs: samples,
      groups: [...buildUrbanHierarchy(sector.buildings).values()].flat().length })
  }
}
mkdirSync('docs/benchmarks', { recursive: true })
writeFileSync('docs/benchmarks/hlod-selection.json', JSON.stringify({ description: 'CPU selection only; no frustum, no rendering, no FPS/GPU claims. Fixed spawn X/Z, 6500m view, balanced, 58deg, 720px. One warmup and three samples.', rows }, null, 2))
console.table(rows.map(({sector,altitudeAGL,legacyCandidates,hlodIndividual,reductionPercent,lods}) => ({sector,altitudeAGL,legacyCandidates,hlodIndividual,reductionPercent:reductionPercent.toFixed(1),lods:lods.join('/')})))
