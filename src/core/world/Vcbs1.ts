import { buildingVisualIdentity, type MapBuilding } from './MapData'

export interface Vcbs1Metadata { version: 1; format: 'VCBS1'; count: number; sha256: string; sourceSha256: string; buildings: Array<Pick<MapBuilding, 'id'> & Partial<MapBuilding>> }

/** Decode the experimental little-endian building page after zlib decompression. */
export function decodeVcbs1(buffer: ArrayBuffer, metadata: Vcbs1Metadata): MapBuilding[] {
  if (!metadata || metadata.version !== 1 || metadata.format !== 'VCBS1' || !Array.isArray(metadata.buildings)
    || metadata.buildings.length !== metadata.count || !Number.isInteger(metadata.count) || metadata.count < 0 || metadata.count > 10000) throw Error('Metadados VCBS1 inválidos')
  if (buffer.byteLength < 11 || buffer.byteLength > 16_000_000) throw Error('Tamanho VCBS1 inválido')
  const data = new DataView(buffer), bytes = new Uint8Array(buffer), text = new TextDecoder('utf-8', { fatal: true })
  if (text.decode(bytes.subarray(0, 5)) !== 'VCBS1') throw Error('Versão VCBS1 incompatível')
  let offset = 5
  const read = (size: number) => { if (offset + size > data.byteLength) throw Error('VCBS1 truncado'); const at = offset; offset += size; return at }
  const count = data.getUint32(read(4), true), paletteCount = data.getUint16(read(2), true)
  if (count !== metadata.count || paletteCount < 1 || paletteCount > 256) throw Error('Contagem VCBS1 incompatível')
  const palette = Array.from({ length: paletteCount }, () => {
    const at = read(3)
    return `#${[bytes[at], bytes[at + 1], bytes[at + 2]].map(v => v.toString(16).padStart(2, '0')).join('')}`
  })
  const buildings: MapBuilding[] = [], ids = new Set<string>()
  let vertices = 0
  for (let index = 0; index < count; index++) {
    const idLength = data.getUint16(read(2), true), idAt = read(idLength), id = text.decode(bytes.subarray(idAt, idAt + idLength))
    if (!id || ids.has(id) || metadata.buildings[index]?.id !== id) throw Error('Identificador VCBS1 incompatível')
    ids.add(id)
    const elevation = data.getFloat32(read(4), true), height = data.getFloat32(read(4), true)
    const colorIndex = data.getUint8(read(1))
    const groupX = data.getInt32(read(4), true), groupZ = data.getInt32(read(4), true)
    const roofLength = data.getUint8(read(1)), roofAt = read(roofLength), roofShape = text.decode(bytes.subarray(roofAt, roofAt + roofLength))
    const ringCount = data.getUint8(read(1))
    if (!Number.isFinite(elevation) || !Number.isFinite(height) || height <= 0 || colorIndex >= paletteCount || ringCount < 1 || ringCount > 64) throw Error('Geometria VCBS1 inválida')
    const rings: [number, number][][] = []
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex++) {
      const length = data.getUint16(read(2), true)
      if (length < 3 || (vertices += length) > 200000) throw Error('Anel VCBS1 inválido')
      const ring: [number, number][] = []
      for (let point = 0; point < length; point++) {
        const east = data.getFloat32(read(4), true), north = data.getFloat32(read(4), true)
        if (!Number.isFinite(east) || !Number.isFinite(north)) throw Error('Coordenada VCBS1 inválida')
        ring.push([east, north])
      }
      rings.push(ring)
    }
    const centerX = rings[0].reduce((s, p) => s + p[0], 0) / rings[0].length
    const centerNorth = rings[0].reduce((s, p) => s + p[1], 0) / rings[0].length
    if (Math.floor(centerX / 100) !== groupX || Math.floor(-centerNorth / 100) !== groupZ) throw Error('Índice espacial VCBS1 inválido')
    const extra = metadata.buildings[index]
    const identity = buildingVisualIdentity(extra.buildingType, id)
    if (identity.wallColor !== palette[colorIndex]) throw Error(`Paleta VCBS1 divergente: ${id}`)
    buildings.push({ ...extra, id, footprint: rings[0], holes: rings.length > 1 ? rings.slice(1) : undefined,
      height, elevation, roofShape: roofShape || undefined, color: identity.wallColor })
  }
  if (offset !== buffer.byteLength) throw Error('Dados extras VCBS1')
  return buildings
}
