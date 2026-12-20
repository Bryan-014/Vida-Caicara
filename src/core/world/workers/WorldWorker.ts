import { prepareRoadMesh, type RoadMeshInput } from '../RoadMeshData'
type Message = { id: number; terrainKey: string; neighborhoodKey: string; input: Pick<RoadMeshInput, 'roads' | 'lod' | 'quality' | 'options'>; terrain?: RoadMeshInput['terrain']; neighborhood?: RoadMeshInput['neighborhood'] }
const neighborhoods = new Map<string, RoadMeshInput['neighborhood']>()
let terrainKey = ''
let terrain: RoadMeshInput['terrain']
self.onmessage = (event: MessageEvent<Message>) => {
  const message = event.data
  const { id } = message
  try {
    if ('terrain' in message) { terrain = message.terrain; terrainKey = message.terrainKey }
    if (terrainKey !== message.terrainKey) throw Error('Contexto DEM ausente no worker')
    if (message.neighborhood) {
      neighborhoods.set(message.neighborhoodKey, message.neighborhood)
      if (neighborhoods.size > 16) neighborhoods.delete(neighborhoods.keys().next().value!)
    }
    const neighborhood = neighborhoods.get(message.neighborhoodKey)
    if (!neighborhood) throw Error('Contexto viário ausente no worker')
    const input: RoadMeshInput = { ...message.input, neighborhood, terrain }
    const started = performance.now()
    const result = prepareRoadMesh(input)
    const transfer = result.flatMap(layer => [layer.positions.buffer, layer.normals.buffer]) as ArrayBuffer[]
    self.postMessage({ id, result, cpuMs: performance.now() - started }, { transfer })
  } catch (error) { self.postMessage({ id, error: String(error) }) }
}
