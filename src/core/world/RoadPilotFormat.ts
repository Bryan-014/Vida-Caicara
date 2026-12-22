import type { RoadMeshResult } from './RoadMeshData'

export interface RoadPilotHeader {
  version: 1
  sectorId: string
  resourceId: string
  sourceSha256: string
  lod: 'near' | 'mid' | 'far'
  quality: string
  optionsKey: string
  terrainSource: string
  layers: Array<{ color: string; finish: RoadMeshResult[number]['finish']; positions: number; normals: number }>
}
const MAGIC = 'VCRD1'

/** Little-endian VCRD1: magic, JSON byte length, JSON metadata, contiguous float32 arrays. */
export function encodeRoadPilot(header: Omit<RoadPilotHeader, 'version' | 'layers'>, layers: RoadMeshResult): Uint8Array {
  const metadata: RoadPilotHeader = { ...header, version: 1, layers: layers.map(layer => ({ color: layer.color, finish: layer.finish, positions: layer.positions.length, normals: layer.normals.length })) }
  const json = new TextEncoder().encode(JSON.stringify(metadata))
  const bytes = new Uint8Array(9 + json.length + layers.reduce((total, layer) => total + (layer.positions.length + layer.normals.length) * 4, 0))
  bytes.set(new TextEncoder().encode(MAGIC), 0)
  const view = new DataView(bytes.buffer)
  view.setUint32(5, json.length, true)
  bytes.set(json, 9)
  let offset = 9 + json.length
  for (const layer of layers) for (const values of [layer.positions, layer.normals]) for (const value of values) { view.setFloat32(offset, value, true); offset += 4 }
  return bytes
}

export function decodeRoadPilot(bytes: Uint8Array): { header: RoadPilotHeader; layers: RoadMeshResult } {
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== MAGIC || bytes.length < 9) throw Error('VCRD1 inválido')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerBytes = view.getUint32(5, true)
  if (headerBytes > bytes.length - 9) throw Error('Cabeçalho VCRD1 truncado')
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(9, 9 + headerBytes))) as RoadPilotHeader
  if (header.version !== 1 || !Array.isArray(header.layers)) throw Error('Versão VCRD1 incompatível')
  let offset = 9 + headerBytes
  const layers: RoadMeshResult = []
  for (const layer of header.layers) {
    if (!Number.isSafeInteger(layer.positions) || !Number.isSafeInteger(layer.normals) || layer.positions <= 0 || layer.normals !== layer.positions || layer.positions % 9) throw Error('Camada VCRD1 inválida')
    const length = (layer.positions + layer.normals) * 4
    if (offset + length > bytes.length) throw Error('Dados VCRD1 truncados')
    const positions = new Float32Array(layer.positions), normals = new Float32Array(layer.normals)
    for (let i = 0; i < layer.positions; i++) { positions[i] = view.getFloat32(offset, true); offset += 4 }
    for (let i = 0; i < layer.normals; i++) { normals[i] = view.getFloat32(offset, true); offset += 4 }
    layers.push({ color: layer.color, finish: layer.finish, positions, normals })
  }
  if (offset !== bytes.length) throw Error('Dados VCRD1 excedentes')
  return { header, layers }
}
