import * as THREE from 'three'
import type { WorldCell } from './SpatialRendering'

export type CellFrustumRelation = 'inside' | 'partial' | 'outside'

/** Conservative world-space bounds include feature overhang and a small edge margin. */
export function classifyCellFrustum(
  cell: Pick<WorldCell, 'minX' | 'maxX' | 'minZ' | 'maxZ'>,
  frustum: THREE.Frustum,
  margin = 32,
  minY = -10,
  maxY = 120,
): CellFrustumRelation {
  const minX = cell.minX - margin, maxX = cell.maxX + margin
  const minZ = cell.minZ - margin, maxZ = cell.maxZ + margin
  let intersectsPlane = false

  for (const plane of frustum.planes) {
    const normal = plane.normal
    const px = normal.x >= 0 ? maxX : minX, py = normal.y >= 0 ? maxY : minY, pz = normal.z >= 0 ? maxZ : minZ
    if (normal.x * px + normal.y * py + normal.z * pz + plane.constant < 0) return 'outside'
    const nx = normal.x >= 0 ? minX : maxX, ny = normal.y >= 0 ? minY : maxY, nz = normal.z >= 0 ? minZ : maxZ
    if (normal.x * nx + normal.y * ny + normal.z * nz + plane.constant < 0) intersectsPlane = true
  }

  return intersectsPlane ? 'partial' : 'inside'
}

export function updateCameraFrustum(camera: THREE.Camera, target: THREE.Frustum, projectionView = new THREE.Matrix4()) {
  camera.updateMatrixWorld()
  projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  target.setFromProjectionMatrix(projectionView)
  return target
}
