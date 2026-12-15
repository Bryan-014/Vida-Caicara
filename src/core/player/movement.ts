export interface MoveInput { forward: number; right: number; sprint: boolean }
export interface HorizontalVelocity { x: number; z: number }

/** Convert camera-relative input into normalized world-space movement. */
export function getMovementVector(input: MoveInput, yaw: number, walkSpeed = 4.2, runSpeed = 7): HorizontalVelocity {
  let x = input.right
  let z = -input.forward
  const length = Math.hypot(x, z)
  if (length === 0) return { x: 0, z: 0 }
  if (length > 1) { x /= length; z /= length }
  const speed = input.sprint ? runSpeed : walkSpeed
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  return { x: (x * cos + z * sin) * speed, z: (-x * sin + z * cos) * speed }
}
