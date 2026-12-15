import * as THREE from 'three'

/** Atlas cells are 128px squares in a 256px image, with a 2px sampling inset. */
export type FacadeCell = 'window' | 'door' | 'shop' | 'alternateWindow'
const cells: Record<FacadeCell, [number, number]> = {
  window: [0, 1], door: [1, 1], shop: [0, 0], alternateWindow: [1, 0],
}
export function facadeUvBounds(cell: FacadeCell): [number, number, number, number] {
  const [x, y] = cells[cell], inset = 2 / 256
  return [x / 2 + inset, y / 2 + inset, (x + 1) / 2 - inset, (y + 1) / 2 - inset]
}
export function facadePlane(cell: FacadeCell): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1)
  const [u0, v0, u1, v1] = facadeUvBounds(cell)
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0)
  uv.needsUpdate = true
  return geometry
}
