// Offline helper for prepare_vehicle_glb.py. Keeps original vertex attributes.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'

const [positionsPath, attributesPath, indicesPath, outputPath, targetText, errorText] = process.argv.slice(2)
if (!outputPath) throw new Error('usage: meshopt_simplify.mjs positions attributes indices output target error')
const floats = path => {
  const b = readFileSync(path)
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const integers = path => {
  const b = readFileSync(path)
  return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
await MeshoptSimplifier.ready
MeshoptSimplifier.useExperimentalFeatures = true
const positions = floats(positionsPath), attributes = floats(attributesPath), indices = integers(indicesPath)
const target = Math.max(3, Math.floor(Number(targetText) / 3) * 3)
const [result, error] = process.env.MESHOPT_PLAIN
  ? MeshoptSimplifier.simplify(indices, positions, 3, target, Number(errorText))
  : MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, attributes, 5,
    [4, 4, .1, .1, .1], null, target, Number(errorText))
writeFileSync(outputPath, Buffer.from(result.buffer, result.byteOffset, result.byteLength))
process.stdout.write(`${result.length / 3} ${error}\n`)
