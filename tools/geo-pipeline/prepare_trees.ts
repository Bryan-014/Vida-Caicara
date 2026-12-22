/** Offline pilot: run the exact gameplay sampler once against the complete immutable source. */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createVegetationTreePositions, type MapSector } from '../../src/core/world/MapData'

const [sourcePath, destinationPath] = process.argv.slice(2)
if (!sourcePath || !destinationPath) throw Error('Usage: vite-node prepare_trees.ts SOURCE.json OUTPUT.json')
const raw = readFileSync(sourcePath)
const sector = JSON.parse(raw.toString('utf8')) as MapSector
const areas: Record<string, [number, number][]> = {}
const positions = createVegetationTreePositions(sector, (areaId, point) => (areas[areaId] ??= []).push(point))
writeFileSync(destinationPath, JSON.stringify({ version: 1, seed: 'fnv1a-lcg-v1', sourceSha256: createHash('sha256').update(raw).digest('hex'), areas }))
process.stdout.write(`${positions.length} trees in ${Object.keys(areas).length} areas\n`)
