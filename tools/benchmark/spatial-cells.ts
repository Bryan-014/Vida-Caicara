import { performance } from 'node:perf_hooks'
import praia from '../../public/maps/sectors/matinhos-praia-central.json'
import expandido from '../../public/maps/sectors/matinhos-urbano-expandido.json'
import { createVegetationTreePositions, type MapSector } from '../../src/core/world/MapData'
import { partitionWorldFeatures } from '../../src/core/world/SpatialRendering'

const maps = [
  ['Praia Central', praia as MapSector],
  ['Faixa Urbana Expandida', expandido as MapSector],
] as const
const sizes = [400, 800, 1200]
const warmups = 1
const samples = 5
const round = (value: number) => Math.round(value * 100) / 100

for (const [name, sector] of maps) {
  const trees = createVegetationTreePositions(sector)
  console.log(`\n${name}: ${sector.buildings.length} edifícios, ${sector.roads.length} vias, ${trees.length} posições de árvore`)
  for (const size of sizes) {
    const durations: number[] = []
    let cells = partitionWorldFeatures(sector.buildings, sector.roads, size, {
      vegetation: sector.vegetation, water: sector.water, pois: sector.pointsOfInterest, trees,
    })
    for (let run = 0; run < warmups + samples; run++) {
      const started = performance.now()
      cells = partitionWorldFeatures(sector.buildings, sector.roads, size, {
        vegetation: sector.vegetation, water: sector.water, pois: sector.pointsOfInterest, trees,
      })
      if (run >= warmups) durations.push(performance.now() - started)
    }
    const sorted = [...durations].sort((a, b) => a - b)
    const buildingCounts = cells.map((cell) => cell.buildings.length)
    const roadFragments = cells.reduce((total, cell) => total + cell.roads.length, 0)
    const mean = durations.reduce((sum, duration) => sum + duration, 0) / durations.length
    const variance = durations.reduce((sum, duration) => sum + (duration - mean) ** 2, 0) / durations.length
    console.log(JSON.stringify({
      cellSizeMeters: size,
      cells: cells.length,
      roadFragments,
      buildings: buildingCounts.reduce((sum, count) => sum + count, 0),
      averageBuildingsPerCell: round(buildingCounts.reduce((sum, count) => sum + count, 0) / cells.length),
      maxBuildingsPerCell: Math.max(...buildingCounts),
      partitionMs: { samples: durations.map(round), mean: round(mean), standardDeviation: round(Math.sqrt(variance)), median: round(sorted[Math.floor(sorted.length / 2)]) },
    }))
  }
}
