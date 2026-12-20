import * as THREE from 'three'
import { CHARACTER_ANIMATIONS, type CharacterAnimation } from './CharacterCatalog'

const JOINTS = ['Hip', 'Pelvis', 'Waist', 'Spine01', 'Spine02', 'NeckTwist01', 'Head', 'L_Clavicle', 'R_Clavicle', 'L_Upperarm', 'R_Upperarm', 'L_Forearm', 'R_Forearm', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'] as const
type Joint = typeof JOINTS[number]
type Angles = [number, number, number]
type Pose = Partial<Record<Joint, Angles>>
const add = (pose: Pose, joint: Joint, x = 0, y = 0, z = 0) => {
  const a = pose[joint] ?? [0, 0, 0]
  pose[joint] = [a[0] + x, a[1] + y, a[2] + z]
}

/** All clips share a corrected neutral stance; blending cannot reveal the source A-pose. */
export function characterPose(name: CharacterAnimation, t: number): Pose {
  const pose: Pose = {
    Hip: [0, 0, 0], Pelvis: [0, 0, 0], Waist: [0.018, 0, 0], Spine01: [-0.012, 0, 0], Spine02: [-0.01, 0, 0],
    NeckTwist01: [0, 0, 0], Head: [0, 0, 0], L_Clavicle: [0, 0, -0.035], R_Clavicle: [0, 0, 0.035],
    L_Upperarm: [0.035, 0, -1.39], R_Upperarm: [-0.025, 0, 1.38], L_Forearm: [-0.16, 0, 0], R_Forearm: [-0.13, 0, 0],
    L_Thigh: [0, 0, -0.23], R_Thigh: [0, 0, 0.23], L_Calf: [0.055, 0, 0], R_Calf: [0.045, 0, 0],
    L_Foot: [-0.04, 0, 0], R_Foot: [-0.035, 0, 0],
  }
  const cycle = t * Math.PI * 2
  const s = Math.sin(cycle), c = Math.cos(cycle), double = Math.sin(cycle * 2)
  if (name === 'idle') {
    add(pose, 'Hip', 0, 0.006 * s, 0.014 * Math.sin(cycle / 2))
    add(pose, 'Waist', 0.012 * s, 0, 0.006 * s)
    add(pose, 'Spine02', -0.018 * s, 0.004 * s)
    add(pose, 'L_Upperarm', 0.008 * s, 0, 0.007 * s)
    add(pose, 'R_Upperarm', -0.007 * s, 0, 0.006 * s)
    add(pose, 'Head', -0.008 * s, -0.007 * s)
    return pose
  }
  if (name === 'walking' || name === 'running' || name === 'sprinting' || name === 'walk-backward') {
    const level = name === 'sprinting' ? 1.42 : name === 'running' ? 1.14 : 1
    const reverse = name === 'walk-backward' ? -1 : 1
    const stride = (name === 'walking' || name === 'walk-backward' ? 0.36 : 0.48) * level
    const swingL = Math.max(0, s), swingR = Math.max(0, -s)
    const heelL = Math.max(0, -c), heelR = Math.max(0, c)
    add(pose, 'Hip', 0.012 * double, 0.065 * level * s, 0.036 * level * c)
    add(pose, 'Pelvis', 0, -0.012 * level * s)
    add(pose, 'Waist', (name === 'sprinting' ? 0.13 : name === 'running' ? 0.085 : 0.025) + 0.012 * double, -0.046 * level * s, -0.018 * level * c)
    add(pose, 'Spine01', -0.015 * level * double, -0.015 * level * s)
    add(pose, 'Spine02', -0.025 * level * double, -0.025 * level * s, 0.008 * level * c)
    add(pose, 'NeckTwist01', 0.006 * double, 0.012 * level * s)
    add(pose, 'Head', -0.012 * double, 0.022 * level * s, -0.012 * level * c)
    add(pose, 'L_Clavicle', 0, 0.01 * s, 0.014 * c)
    add(pose, 'R_Clavicle', 0, 0.01 * s, -0.014 * c)
    add(pose, 'L_Upperarm', -reverse * stride * 0.75 * s, 0, -0.035 * level)
    add(pose, 'R_Upperarm', reverse * stride * 0.75 * s, 0, 0.035 * level)
    add(pose, 'L_Forearm', -0.07 * level - 0.18 * level * swingR)
    add(pose, 'R_Forearm', -0.07 * level - 0.18 * level * swingL)
    add(pose, 'L_Thigh', reverse * stride * s, 0, 0.013 * c)
    add(pose, 'R_Thigh', -reverse * stride * s, 0, -0.013 * c)
    add(pose, 'L_Calf', 0.42 * level * swingL + 0.08 * level * heelL)
    add(pose, 'R_Calf', 0.42 * level * swingR + 0.08 * level * heelR)
    add(pose, 'L_Foot', -0.2 * level * swingL + 0.13 * level * heelL, 0, 0.01 * c)
    add(pose, 'R_Foot', -0.2 * level * swingR + 0.13 * level * heelR, 0, -0.01 * c)
    return pose
  }
  if (name === 'jumping') {
    add(pose, 'Hip', -0.04); add(pose, 'Waist', -0.11); add(pose, 'Spine02', -0.045)
    add(pose, 'L_Upperarm', -0.5, 0, 0.11); add(pose, 'R_Upperarm', -0.48, 0, -0.11)
    add(pose, 'L_Thigh', 0.27); add(pose, 'R_Thigh', 0.22)
    add(pose, 'L_Calf', 0.3); add(pose, 'R_Calf', 0.3)
    add(pose, 'L_Foot', -0.2); add(pose, 'R_Foot', -0.2)
    return pose
  }
  if (name === 'falling') {
    add(pose, 'Waist', 0.1); add(pose, 'Spine02', 0.04)
    add(pose, 'L_Upperarm', -0.24, 0, 0.12); add(pose, 'R_Upperarm', -0.23, 0, -0.12)
    add(pose, 'L_Thigh', 0.11); add(pose, 'R_Thigh', 0.15)
    add(pose, 'L_Calf', 0.14); add(pose, 'R_Calf', 0.18)
    return pose
  }
  if (name === 'landing') {
    const impact = Math.sin(Math.PI * t)
    add(pose, 'Hip', 0.08 * impact); add(pose, 'Waist', 0.1 * impact); add(pose, 'Spine02', -0.06 * impact)
    add(pose, 'L_Thigh', 0.2 * impact); add(pose, 'R_Thigh', 0.2 * impact)
    add(pose, 'L_Calf', 0.28 * impact); add(pose, 'R_Calf', 0.28 * impact)
    add(pose, 'L_Upperarm', 0.08 * impact); add(pose, 'R_Upperarm', 0.08 * impact)
    return pose
  }
  if (name === 'strafe-left' || name === 'strafe-right') {
    const side = name === 'strafe-left' ? 1 : -1
    add(pose, 'Hip', 0, 0, side * 0.05); add(pose, 'Waist', 0, 0, -side * 0.045)
    add(pose, 'L_Thigh', s * 0.19, 0, side * 0.06); add(pose, 'R_Thigh', -s * 0.19, 0, -side * 0.06)
    add(pose, 'L_Upperarm', -s * 0.16); add(pose, 'R_Upperarm', s * 0.16)
    return pose
  }
  if (name === 'turn-left' || name === 'turn-right') {
    const side = name === 'turn-left' ? 1 : -1
    add(pose, 'Hip', 0, side * 0.06); add(pose, 'Waist', 0, -side * 0.045); add(pose, 'Head', 0, -side * 0.025)
  }
  return pose
}

/** Bind-pose-relative clips. The Rapier body and character root have no animation tracks. */
export function createCharacterClips(root: THREE.Object3D): Map<CharacterAnimation, THREE.AnimationClip> {
  root.updateMatrixWorld(true)
  const joints = JOINTS.map(name => root.getObjectByName(name)).filter((node): node is THREE.Object3D => node !== undefined)
  if (joints.length < 16) throw new Error(`Esqueleto incompatível: ${joints.length}/${JOINTS.length} articulações`)
  const rests = joints.map(node => ({ node, local: node.quaternion.clone(), parentWorld: node.parent!.getWorldQuaternion(new THREE.Quaternion()) }))
  const clips = new Map<CharacterAnimation, THREE.AnimationClip>()
  for (const name of CHARACTER_ANIMATIONS) {
    const duration = name === 'sprinting' ? 0.56 : name === 'running' ? 0.72 : name === 'walking' || name === 'walk-backward' ? 1.02 : name === 'landing' ? 0.22 : name === 'idle' ? 3 : 1
    const frames = name === 'landing' ? 7 : name === 'idle' ? 33 : 25
    const times = Array.from({ length: frames }, (_, i) => i * duration / (frames - 1))
    const tracks = rests.map(({ node, local, parentWorld }) => {
      const values: number[] = []
      const inverseParent = parentWorld.clone().invert()
      for (let i = 0; i < frames; i++) {
        const angles = characterPose(name, i / (frames - 1))[node.name as Joint] ?? [0, 0, 0]
        const worldDelta = new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles, 'XYZ'))
        const q = inverseParent.clone().multiply(worldDelta).multiply(parentWorld).multiply(local).normalize()
        values.push(q.x, q.y, q.z, q.w)
      }
      return new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values)
    })
    clips.set(name, new THREE.AnimationClip(name, duration, tracks))
  }
  return clips
}
