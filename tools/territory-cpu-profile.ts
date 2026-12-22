/** Isolated CPU reproduction of territory composition. Browser stacks remain authoritative for gameplay stalls. */
import fs from 'node:fs'
import { performance } from 'node:perf_hooks'
import { createVegetationTreePositions, type MapSector } from '../src/core/world/MapData'
import { updateSpatialSnapshot } from '../src/core/world/IncrementalSpatial'
import { updateUrbanSnapshot } from '../src/core/world/IncrementalHlod'

const source = JSON.parse(fs.readFileSync('public/maps/sectors/litoral-conectado.json', 'utf8')) as MapSector
const inside = ([east, north]: [number, number]) => east >= -400 && east <= 2000 && north >= -400 && north <= 2000
const sector: MapSector = { ...source,
  buildings: source.buildings.filter(b => b.footprint.some(inside)),
  roads: source.roads.filter(r => r.centerline.some(inside)),
  vegetation: source.vegetation?.filter(v => v.rings[0]?.some(inside)),
  water: source.water?.filter(v => v.rings[0]?.some(inside)),
  pointsOfInterest: source.pointsOfInterest?.filter(p => inside(p.position)),
}
const timed = <T>(name: string, fn: () => T): T => { const start = performance.now(); const result = fn(); process.stdout.write(`${name}: ${(performance.now() - start).toFixed(1)} ms\n`); return result }
process.stdout.write(`features: ${sector.buildings.length} buildings, ${sector.roads.length} roads, ${sector.vegetation?.length ?? 0} vegetation\n`)
const trees = timed('trees initial', () => createVegetationTreePositions(sector))
const spatial = timed('spatial initial', () => updateSpatialSnapshot(undefined, sector, trees))
timed('spatial same references', () => updateSpatialSnapshot(spatial, sector, trees))
timed('urban initial', () => updateUrbanSnapshot(undefined, sector.buildings))
timed('trees after one road added', () => createVegetationTreePositions({ ...sector, roads: [...sector.roads] }))
