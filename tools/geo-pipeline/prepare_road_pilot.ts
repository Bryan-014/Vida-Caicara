import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { prepareRoadMesh, type RoadMeshInput } from '../../src/core/world/RoadMeshData'
import { encodeRoadPilot } from '../../src/core/world/RoadPilotFormat'
import { DEFAULT_DIAGNOSTIC_LAYERS } from '../../src/core/world/WorldDiagnostics'
import type { MapSector } from '../../src/core/world/MapData'

const root = 'public/maps/streaming/litoral-conectado/'
const resourceId = '1_1_roads'
const source = readFileSync(root + resourceId + '.json')
const page = JSON.parse(source.toString()) as { category: 'roads'; features: MapSector['roads'] }
const base = JSON.parse(readFileSync(root + 'base.json', 'utf8')) as MapSector
if (page.category !== 'roads' || !base.terrain) throw Error('Fonte do piloto viário inválida')
const options = { ...DEFAULT_DIAGNOSTIC_LAYERS, roadsDetailed: false, roadJunctions: false }
const input: RoadMeshInput = { roads: page.features, neighborhood: { buildings: [], water: [], junctions: new Set(), patches: [] }, terrain: base.terrain,
  lod: 'near', quality: 'balanced', options }
const layers = prepareRoadMesh(input)
const bytes = encodeRoadPilot({ sectorId: base.id, resourceId, sourceSha256: createHash('sha256').update(source).digest('hex'),
  lod: input.lod, quality: input.quality, optionsKey: 'near:balanced:structural-v1', terrainSource: base.terrain.source }, layers)
const destination = 'docs/benchmarks/phase03-12-4-part04-9/litoral-conectado-1_1.vcrd1'
mkdirSync(dirname(destination), { recursive: true })
writeFileSync(destination, bytes)
process.stdout.write(JSON.stringify({ destination, bytes: bytes.length, layers: layers.length, triangles: layers.reduce((total, layer) => total + layer.positions.length / 9, 0) }) + '\n')
