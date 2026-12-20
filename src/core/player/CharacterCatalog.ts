import type { AnimationState } from './animation'

export type CharacterId = 'human-3d' | 'procedural'
export type CharacterAnimation = AnimationState | 'sprinting' | 'walk-backward' | 'strafe-left' | 'strafe-right' | 'turn-left' | 'turn-right'

export interface CharacterDefinition {
  id: CharacterId
  label: string
  url?: string
  height: number
  forwardYaw: number
  animations: readonly CharacterAnimation[]
}

export const CHARACTER_ANIMATIONS: readonly CharacterAnimation[] = [
  'idle', 'walking', 'running', 'sprinting', 'jumping', 'falling', 'landing',
  'walk-backward', 'strafe-left', 'strafe-right', 'turn-left', 'turn-right',
]

export const CHARACTERS: Record<CharacterId, CharacterDefinition> = {
  'human-3d': {
    id: 'human-3d', label: 'Human 3D', url: '/models/characters/human-3d-model-original.glb',
    height: 1.75, forwardYaw: 0, animations: CHARACTER_ANIMATIONS,
  },
  procedural: {
    id: 'procedural', label: 'Caiçara procedural', height: 1.7, forwardYaw: 0,
    animations: ['idle', 'walking', 'running', 'jumping', 'falling', 'landing'],
  },
}
