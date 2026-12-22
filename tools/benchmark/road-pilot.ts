import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'
import { prepareRoadMesh, type RoadMeshInput } from '../../src/core/world/RoadMeshData'
import { decodeRoadPilot } from '../../src/core/world/RoadPilotFormat'
import { DEFAULT_DIAGNOSTIC_LAYERS } from '../../src/core/world/WorldDiagnostics'
import type { MapSector } from '../../src/core/world/MapData'

const root = 'public/maps/streaming/litoral-conectado/'
const source = readFileSync(root + '1_1_roads.json')
const page = JSON.parse(source.toString()) as { features: MapSector['roads'] }
const base = JSON.parse(readFileSync(root + 'base.json', 'utf8')) as MapSector
const input: RoadMeshInput = { roads: page.features, neighborhood: { buildings: [], water: [], junctions: new Set(), patches: [] }, terrain: base.terrain,
  lod: 'near', quality: 'balanced', options: { ...DEFAULT_DIAGNOSTIC_LAYERS, roadsDetailed: false, roadJunctions: false } }
const bytes = readFileSync('docs/benchmarks/phase03-12-4-part04-9/litoral-conectado-1_1.vcrd1')
const generationMs: number[] = [], decodeMs: number[] = []
let generated = prepareRoadMesh(input)
let decoded = decodeRoadPilot(bytes)
for (let run = 0; run < 3; run++) {
  let started = performance.now(); generated = prepareRoadMesh(input); generationMs.push(performance.now() - started)
  started = performance.now(); decoded = decodeRoadPilot(bytes); decodeMs.push(performance.now() - started)
}
if (decoded.header.sourceSha256 !== createHash('sha256').update(source).digest('hex') || decoded.header.resourceId !== '1_1_roads') throw Error('Fonte do piloto não coincide')
const parity = generated.length === decoded.layers.length && generated.every((layer, index) => {
  const other = decoded.layers[index]
  return layer.color === other.color && layer.finish === other.finish && layer.positions.length === other.positions.length &&
    layer.positions.every((value, i) => value === other.positions[i]) && layer.normals.every((value, i) => value === other.normals[i])
})
if (!parity) throw Error('Malha VCRD1 difere da geração atual')
const json = Buffer.from(JSON.stringify(generated.map(layer => ({ color: layer.color, finish: layer.finish,
  positions: Array.from(layer.positions), normals: Array.from(layer.normals) }))))
process.stdout.write(JSON.stringify({ resourceId: decoded.header.resourceId, roads: page.features.length, layers: generated.length,
  triangles: generated.reduce((total, layer) => total + layer.positions.length / 9, 0), generationMs, decodeMs,
  binaryBytes: bytes.length, binaryGzipBytes: gzipSync(bytes).length, jsonBytes: json.length, jsonGzipBytes: gzipSync(json).length,
  exactFloatParity: parity }) + '\n')
