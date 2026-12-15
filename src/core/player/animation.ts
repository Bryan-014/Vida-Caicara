export type AnimationState = 'idle' | 'walking' | 'running' | 'jumping' | 'falling' | 'landing'

export interface AnimationInput {
  grounded: boolean
  verticalSpeed: number
  horizontalSpeed: number
  sprintRequested: boolean
  landingRemaining: number
}

/** Resolves animation from physics and controls; visuals never infer locomotion from keys alone. */
export function resolveAnimationState(input: AnimationInput): AnimationState {
  if (!input.grounded) return input.verticalSpeed > 0.35 ? 'jumping' : 'falling'
  if (input.landingRemaining > 0) return 'landing'
  if (input.horizontalSpeed < 0.12) return 'idle'
  return input.sprintRequested ? 'running' : 'walking'
}
