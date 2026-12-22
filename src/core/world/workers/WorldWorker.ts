import { prepareRoadMesh, type RoadMeshInput } from '../RoadMeshData'
import type { MapTerrain } from '../MapData'
type Message = { id: number; terrainBaseKey: string; terrainTileKeys: string[]; terrainTiles?: [string, MapTerrain][]; neighborhoodKey: string; input: Pick<RoadMeshInput, 'roads' | 'lod' | 'quality' | 'options'>; terrainBase?: RoadMeshInput['terrain']; neighborhood?: RoadMeshInput['neighborhood'] }
const neighborhoods = new Map<string, RoadMeshInput['neighborhood']>()
let terrainBaseKey = ''
let terrainBase: RoadMeshInput['terrain']
const terrainTiles = new Map<string, MapTerrain>()
self.onmessage = (event: MessageEvent<Message>) => {
  const message = event.data
  const { id } = message
  try {
    if ('terrainBase' in message) { terrainBase = message.terrainBase; terrainBaseKey = message.terrainBaseKey; terrainTiles.clear() }
    if (terrainBaseKey !== message.terrainBaseKey) throw Error('Contexto DEM ausente no worker')
    for (const [key, tile] of message.terrainTiles ?? []) {
      terrainTiles.delete(key); terrainTiles.set(key, tile)
      if (terrainTiles.size > 64) terrainTiles.delete(terrainTiles.keys().next().value!)
    }
    const localTiles = new Map<string, MapTerrain>()
    for (const key of message.terrainTileKeys) {
      const tile = terrainTiles.get(key)
      if (!tile) throw Error(`Bloco DEM ${key} ausente no worker`)
      localTiles.set(key, tile)
    }
    if (message.neighborhood) {
      neighborhoods.set(message.neighborhoodKey, message.neighborhood)
      if (neighborhoods.size > 16) neighborhoods.delete(neighborhoods.keys().next().value!)
    }
    const neighborhood = neighborhoods.get(message.neighborhoodKey)
    if (!neighborhood) throw Error('Contexto viário ausente no worker')
    const input: RoadMeshInput = { ...message.input, neighborhood, terrain: terrainBase ? { ...terrainBase, detailTiles: localTiles } : undefined }
    const started = performance.now()
    const result = prepareRoadMesh(input)
    const transfer = result.flatMap(layer => [layer.positions.buffer, layer.normals.buffer]) as ArrayBuffer[]
    self.postMessage({ id, result, cpuMs: performance.now() - started }, { transfer })
  } catch (error) { self.postMessage({ id, error: String(error) }) }
}
