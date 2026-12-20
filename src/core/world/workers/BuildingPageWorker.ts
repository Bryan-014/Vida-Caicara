import { decodeVcbs1, type Vcbs1Metadata } from '../Vcbs1'
import { decodeVcbm1 } from '../Vcbm1'

type Request = { id: number; prefix: string; stem: string; mesh: boolean } | { id: number; cancel: true }
const active = new Map<number, AbortController>()
async function inflate(response: Response): Promise<{ buffer: ArrayBuffer; bytes: number }> {
  if (!response.ok) throw Error(`Página piloto: HTTP ${response.status}`)
  if (typeof DecompressionStream === 'undefined') throw Error('Descompressão zlib indisponível')
  const compressed = await response.arrayBuffer()
  const body = new Response(compressed).body
  if (!body) throw Error('Página piloto vazia')
  return { buffer: await new Response(body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(), bytes: compressed.byteLength }
}
self.onmessage = async (event: MessageEvent<Request>) => {
  if ('cancel' in event.data) { active.get(event.data.id)?.abort(); return }
  const { id, prefix, stem, mesh } = event.data
  const controller = new AbortController()
  active.set(id, controller)
  const started = performance.now()
  try {
    const [binaryResponse, metadataResponse] = await Promise.all([
      fetch(`${prefix}${stem}.vcbs1.z`, { signal: controller.signal }), fetch(`${prefix}${stem}.vcbs1.z.meta.z`, { signal: controller.signal }),
    ])
    const readMs = performance.now() - started
    const [binary, sidecar] = await Promise.all([inflate(binaryResponse), inflate(metadataResponse)])
    const inflatedAt = performance.now()
    const compressedBytes = binary.bytes + sidecar.bytes
    const metadata = JSON.parse(new TextDecoder().decode(sidecar.buffer)) as Vcbs1Metadata
    if (controller.signal.aborted) return
    const digest = await crypto.subtle.digest('SHA-256', binary.buffer)
    const sha256 = [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, '0')).join('')
    if (!metadata || metadata.sha256 !== sha256) throw Error('Integridade VCBS1 inválida')
    const features = decodeVcbs1(binary.buffer, metadata)
    const decodeMs = performance.now() - inflatedAt
    let meshes
    let meshBytes = 0
    if (mesh && stem === '1_1_buildings') {
      const response = await fetch(`${prefix}${stem}.vcbm1.z`, { signal: controller.signal })
      const meshFile = await inflate(response)
      meshBytes = meshFile.bytes
      meshes = decodeVcbm1(meshFile.buffer, metadata.sourceSha256)
    }
    const transfer = meshes?.flatMap(group => group.layers.flatMap(layer => [layer.positions.buffer, layer.normals.buffer, layer.indices.buffer])) ?? []
    if (controller.signal.aborted) return
    self.postMessage({ id, features, meshes, readMs, inflateMs: inflatedAt - started - readMs, decodeMs,
      totalMs: performance.now() - started, compressedBytes: compressedBytes + meshBytes, transferBytes: transfer.reduce((n, buffer) => n + buffer.byteLength, 0) }, { transfer })
  } catch (error) { if (!controller.signal.aborted) self.postMessage({ id, error: String(error) }) }
  finally { active.delete(id) }
}
