import * as THREE from 'three'
import type { UrbanGroup } from './Hlod'
import type { buildingGeometryLayers } from './GeoWorld'
type BuildingLayers = ReturnType<typeof buildingGeometryLayers>

export interface PilotMeshLayer { kind: 0 | 1; color: string; positions: Float32Array; normals: Float32Array; indices: Uint32Array; bounds: number[]; sphere: number[] }
export interface PilotMeshGroup { id: string; ids: string[]; layers: PilotMeshLayer[] }

export function decodeVcbm1(buffer: ArrayBuffer, sourceSha256: string): PilotMeshGroup[] {
  const data = new DataView(buffer), bytes = new Uint8Array(buffer), text = new TextDecoder('utf-8', { fatal: true })
  if (buffer.byteLength < 39 || buffer.byteLength > 20_000_000 || text.decode(bytes.subarray(0, 5)) !== 'VCBM1') throw Error('Versão VCBM1 inválida')
  const digest = [...bytes.subarray(5, 37)].map(v => v.toString(16).padStart(2, '0')).join('')
  if (digest !== sourceSha256) throw Error('Fonte VCBM1 incompatível')
  let offset = 37
  const read = (size: number) => { if (offset + size > buffer.byteLength) throw Error('VCBM1 truncado'); const at = offset; offset += size; return at }
  const readText = (size: number) => { const at = read(size); return text.decode(bytes.subarray(at, at + size)) }
  const count = data.getUint16(read(2), true)
  if (!count || count > 128) throw Error('Contagem VCBM1 inválida')
  const result: PilotMeshGroup[] = [], seen = new Set<string>()
  for (let groupIndex = 0; groupIndex < count; groupIndex++) {
    const id = readText(data.getUint8(read(1)))
    if (!/^\d+:-?\d+$/.test(id) || seen.has(id)) throw Error('Grupo VCBM1 inválido')
    seen.add(id)
    const featureCount = data.getUint16(read(2), true)
    if (!featureCount || featureCount > 1000) throw Error('Feições VCBM1 inválidas')
    const ids = Array.from({ length: featureCount }, () => readText(data.getUint16(read(2), true)))
    if (new Set(ids).size !== ids.length) throw Error('IDs VCBM1 repetidos')
    const layerCount = data.getUint8(read(1))
    if (!layerCount || layerCount > 64) throw Error('Camadas VCBM1 inválidas')
    const layers: PilotMeshLayer[] = []
    for (let layerIndex = 0; layerIndex < layerCount; layerIndex++) {
      const kind = data.getUint8(read(1)) as 0 | 1
      if (kind !== 0 && kind !== 1) throw Error('Tipo VCBM1 inválido')
      const at = read(3), color = `#${[bytes[at], bytes[at + 1], bytes[at + 2]].map(v => v.toString(16).padStart(2, '0')).join('')}`
      const vertexCount = data.getUint32(read(4), true), indexCount = data.getUint32(read(4), true)
      if (!vertexCount || vertexCount > 200000 || !indexCount || indexCount > 600000) throw Error('Buffers VCBM1 inválidos')
      const bounds = Array.from({ length: 6 }, () => data.getFloat32(read(4), true))
      const sphere = Array.from({ length: 4 }, () => data.getFloat32(read(4), true))
      if (![...bounds, ...sphere].every(Number.isFinite) || sphere[3] < 0) throw Error('Limites VCBM1 inválidos')
      const positions = new Float32Array(vertexCount * 3), normals = new Float32Array(vertexCount * 3), indices = new Uint32Array(indexCount)
      for (let i = 0; i < positions.length; i++) positions[i] = data.getFloat32(read(4), true)
      for (let i = 0; i < normals.length; i++) normals[i] = data.getFloat32(read(4), true)
      for (let i = 0; i < indices.length; i++) { indices[i] = data.getUint32(read(4), true); if (indices[i] >= vertexCount) throw Error('Índice VCBM1 inválido') }
      layers.push({ kind, color, positions, normals, indices, bounds, sphere })
    }
    result.push({ id, ids, layers })
  }
  if (offset !== buffer.byteLength) throw Error('Dados extras VCBM1')
  return result
}

const resident = new Map<string, PilotMeshGroup>()
export function registerPilotMeshes(groups: PilotMeshGroup[]) { for (const group of groups) resident.set(group.id, group) }
export function pilotMeshForGroup(group: UrbanGroup): BuildingLayers | undefined {
  const stored = resident.get(group.id)
  if (!stored || stored.ids.length !== group.buildings.length || stored.ids.some((id, index) => id !== group.buildings[index].building.id)) return undefined
  const convert = (layer: PilotMeshLayer) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(layer.positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(layer.normals, 3))
    geometry.setIndex(new THREE.BufferAttribute(layer.indices, 1))
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(layer.bounds[0], layer.bounds[1], layer.bounds[2]), new THREE.Vector3(layer.bounds[3], layer.bounds[4], layer.bounds[5]))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(layer.sphere[0], layer.sphere[1], layer.sphere[2]), layer.sphere[3])
    return { color: layer.color, geometry }
  }
  return { walls: stored.layers.filter(layer => layer.kind === 0).map(convert), roofs: stored.layers.filter(layer => layer.kind === 1).map(convert) }
}
