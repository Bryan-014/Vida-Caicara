export interface FreeFlyInput { forward: number; right: number; vertical: number }

/** Camera-relative 3D movement, with explicit vertical climb/descent controls. */
export function getFreeFlyDirection(input: FreeFlyInput, yaw: number, pitch: number): [number, number, number] {
  let x = -Math.sin(yaw) * Math.cos(pitch) * input.forward + Math.cos(yaw) * input.right
  let y = Math.sin(pitch) * input.forward + input.vertical
  let z = -Math.cos(yaw) * Math.cos(pitch) * input.forward - Math.sin(yaw) * input.right
  const length = Math.hypot(x, y, z)
  if (length > 1) { x /= length; y /= length; z /= length }
  if (Math.abs(x) < 1e-12) x = 0
  if (Math.abs(y) < 1e-12) y = 0
  if (Math.abs(z) < 1e-12) z = 0
  return [x, y, z]
}

export function getFreeFlySpeed(multiplier: number, sprint: boolean): number {
  return 5 * multiplier * (sprint ? 2 : 1)
}
