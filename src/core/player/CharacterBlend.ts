import { CHARACTER_ANIMATIONS, type CharacterAnimation } from './CharacterCatalog'
import type { AnimationState } from './animation'

export type BlendWeights = Record<CharacterAnimation, number>
export const emptyBlendWeights = (): BlendWeights => Object.fromEntries(CHARACTER_ANIMATIONS.map(name => [name, name === 'idle' ? 1 : 0])) as BlendWeights

type BlendInput = { state: AnimationState; speed: number; sprintRequested: boolean; preview: CharacterAnimation | null }
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** A physics-speed-driven 1D blend tree with separate aerial and impact branches. */
export function targetBlendWeights(input: BlendInput): BlendWeights {
  const weights = emptyBlendWeights()
  weights.idle = 0
  if (input.preview) { weights[input.preview] = 1; return weights }
  if (input.state === 'jumping' || input.state === 'falling' || input.state === 'landing') {
    weights[input.state] = 1
    return weights
  }
  const speed = Math.max(0, input.speed)
  if (speed < 0.15) weights.idle = 1
  else if (speed < 1.1) { weights.idle = 1 - clamp01((speed - 0.15) / 0.95); weights.walking = 1 - weights.idle }
  else if (speed < 3.5) weights.walking = 1
  else if (speed < 5.3) { weights.walking = 1 - clamp01((speed - 3.5) / 1.8); weights.running = 1 - weights.walking }
  else if (speed < 6.3 || !input.sprintRequested) weights.running = 1
  else { weights.running = 1 - clamp01((speed - 6.3) / 0.7); weights.sprinting = 1 - weights.running }
  return weights
}

/** Damp all weights together and renormalize; their sum never exposes the uncorrected bind pose. */
export function advanceBlendWeights(current: BlendWeights, target: BlendWeights, delta: number): BlendWeights {
  const response = 1 - Math.exp(-Math.max(0, delta) * (target.jumping || target.falling || target.landing ? 9 : 7))
  const next = { ...current }
  let sum = 0
  for (const name of CHARACTER_ANIMATIONS) { next[name] = lerp(current[name], target[name], response); sum += next[name] }
  if (sum <= 0) { next.idle = 1; return next }
  for (const name of CHARACTER_ANIMATIONS) next[name] /= sum
  return next
}

export function dominantAnimation(weights: BlendWeights): CharacterAnimation {
  return CHARACTER_ANIMATIONS.reduce((best, name) => weights[name] > weights[best] ? name : best, 'idle' as CharacterAnimation)
}
