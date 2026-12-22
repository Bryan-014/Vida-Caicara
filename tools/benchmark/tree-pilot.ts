/** Isolated CPU comparison; use the browser benchmark for gameplay conclusions. */
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { createVegetationTreePositions, type MapSector } from '../../src/core/world/MapData'
import type { StreamingManifest, ResourcePayload } from '../../src/core/world/WorldStreaming'

const sector = JSON.parse(readFileSync('public/maps/sectors/litoral-conectado.json', 'utf8')) as MapSector
const root = 'public/maps/streaming/litoral-conectado/'
const manifest = JSON.parse(readFileSync(root + 'manifest.json', 'utf8')) as StreamingManifest
const pages = manifest.resources.filter(resource => resource.category === 'vegetation')
  .map(resource => JSON.parse(readFileSync(root + resource.path, 'utf8')) as ResourcePayload)
const key = ([x, y]: [number, number]) => `${x},${y}`
const durations: number[] = []
let baseline: [number, number][] = []
for (let i = 0; i < 3; i++) {
  const started = performance.now()
  baseline = createVegetationTreePositions(sector)
  durations.push(performance.now() - started)
}
const pilotDurations: number[] = []
let prepared: [number, number][] = []
for (let i = 0; i < 3; i++) {
  const started = performance.now()
  prepared = pages.flatMap(page => page.treePilot?.positions ?? [])
  pilotDurations.push(performance.now() - started)
}
const oldSet = baseline.map(key).sort()
const newSet = prepared.map(key).sort()
if (JSON.stringify(oldSet) !== JSON.stringify(newSet)) throw Error('Prepared trees differ from the runtime sampler')
process.stdout.write(JSON.stringify({ trees: baseline.length, vegetationPages: pages.length, generationMs: durations, integrationMs: pilotDurations, exactPositionParity: true }) + '\n')
