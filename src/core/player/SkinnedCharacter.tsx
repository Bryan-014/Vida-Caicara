import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as THREE from 'three'
import type { MutableRefObject } from 'react'
import type { PlayerMotion } from './PlayerCharacter'
import type { GameRuntime } from '../input/runtime'
import { CHARACTERS, type CharacterAnimation } from './CharacterCatalog'
import { createCharacterClips } from './CharacterClips'
import { advanceBlendWeights, dominantAnimation, emptyBlendWeights, targetBlendWeights } from './CharacterBlend'
import { PlayerCharacter } from './PlayerCharacter'

const definition = CHARACTERS['human-3d']
let sourcePromise: Promise<THREE.Group> | undefined

function loadSource(): Promise<THREE.Group> {
  if (!sourcePromise) sourcePromise = new GLTFLoader().loadAsync(definition.url!).then(gltf => gltf.scene)
  return sourcePromise
}

type Rig = { scene: THREE.Group; mixer: THREE.AnimationMixer; actions: Map<CharacterAnimation, THREE.AnimationAction>; triangles: number; bones: number }

function createRig(source: THREE.Group): Rig {
  const scene = clone(source) as THREE.Group
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(scene)
  const size = box.getSize(new THREE.Vector3())
  if (!Number.isFinite(size.y) || size.y < 0.1) throw new Error('Dimensões inválidas no modelo')
  const scale = definition.height / size.y
  scene.scale.setScalar(scale)
  scene.position.set(-box.min.x * scale - size.x * scale / 2, -box.min.y * scale - 0.65, -box.min.z * scale - size.z * scale / 2)
  scene.rotation.y = definition.forwardYaw
  let triangles = 0, bones = 0
  scene.traverse(node => {
    if (node instanceof THREE.Bone) bones++
    if (node instanceof THREE.SkinnedMesh) {
      node.castShadow = true
      node.frustumCulled = false
      const geometry = node.geometry
      triangles += geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3
    }
  })
  const clips = createCharacterClips(scene)
  const mixer = new THREE.AnimationMixer(scene)
  const actions = new Map<CharacterAnimation, THREE.AnimationAction>()
  for (const [name, clip] of clips) {
    const action = mixer.clipAction(clip)
    action.enabled = true
    actions.set(name, action)
  }
  return { scene, mixer, actions, triangles: Math.round(triangles), bones }
}

export function SkinnedCharacter({ motion, runtime }: { motion: MutableRefObject<PlayerMotion>; runtime: GameRuntime }) {
  const [rig, setRig] = useState<Rig | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(runtime.character.selected)
  const weights = useRef(emptyBlendWeights())
  const phase = useRef(0)
  const rigRef = useRef<Rig | null>(null)
  useEffect(() => {
    let alive = true
    loadSource().then(source => {
      if (!alive) return
      try { setRig(createRig(source)); setError('') }
      catch (cause) { setError(String(cause)) }
    }).catch(cause => { if (alive) setError(String(cause)) })
    return () => { alive = false }
  }, [])
  useEffect(() => {
    rigRef.current = rig
    if (!rig) return
    for (const [name, action] of rig.actions) action.reset().setEffectiveWeight(name === 'idle' ? 1 : 0).play()
    weights.current = emptyBlendWeights()
    phase.current = 0
    runtime.character.model = definition.id
    runtime.character.bones = rig.bones
    runtime.character.triangles = rig.triangles
    runtime.character.available = [...rig.actions.keys()]
    runtime.character.error = ''
    // StrictMode can replay this effect with the same rig. Uncaching the root
    // invalidates the actions above and makes their next play() fail.
    return () => { rig.mixer.stopAllAction(); rigRef.current = null }
  }, [rig, runtime])
  useEffect(() => {
    if (!error) return
    runtime.character.error = error
    runtime.character.model = 'procedural'
  }, [error, runtime])
  useFrame((_, rawDelta) => {
    if (selected !== runtime.character.selected) setSelected(runtime.character.selected)
    const current = rigRef.current
    if (!current) return
    if (runtime.character.selected === 'procedural') {
      runtime.character.model = 'procedural'
      runtime.character.animation = motion.current.state
      runtime.character.movement = motion.current.state
      runtime.character.speed = motion.current.speed
      runtime.character.playback = 1
      runtime.character.blend = `${motion.current.state} 100%`
      runtime.character.bones = 0
      runtime.character.triangles = 0
      runtime.character.available = [...CHARACTERS.procedural.animations]
      return
    }
    runtime.character.model = definition.id
    runtime.character.bones = current.bones
    runtime.character.triangles = current.triangles
    runtime.character.available = [...current.actions.keys()]
    const delta = Math.min(rawDelta, 0.05)
    const sample = motion.current
    const target = targetBlendWeights({ state: sample.state, speed: sample.speed, sprintRequested: Boolean(sample.sprintRequested), preview: runtime.character.preview })
    weights.current = advanceBlendWeights(weights.current, target, delta)
    const previewSpeed = runtime.character.preview === 'sprinting' ? 7 : runtime.character.preview === 'running' ? 5.5 : 2.8
    const gaitSpeed = runtime.character.preview ? previewSpeed : sample.speed
    const strideMeters = gaitSpeed > 5.3 ? 2.65 : gaitSpeed > 3.5 ? 2.25 : 1.6
    const gaitHz = Math.max(0.2, gaitSpeed) / strideMeters
    phase.current = (phase.current + delta * gaitHz) % 1
    for (const [name, action] of current.actions) {
      action.setEffectiveWeight(weights.current[name])
      if (name === 'walking' || name === 'running' || name === 'sprinting' || name === 'walk-backward' || name.startsWith('strafe')) {
        action.time = phase.current * action.getClip().duration
        action.timeScale = 0
      } else if (name === 'landing' && !runtime.character.preview) {
        action.time = (1 - THREE.MathUtils.clamp(sample.landingRemaining / 0.18, 0, 1)) * action.getClip().duration
        action.timeScale = 0
      } else action.timeScale = 1
    }
    current.mixer.update(delta)
    // Small visual-only responses to physical acceleration and turning, after the mixer writes its pose.
    if (!runtime.character.preview) {
      current.scene.updateMatrixWorld(true)
      const acceleration = THREE.MathUtils.clamp(sample.acceleration ?? 0, -12, 12)
      const turn = THREE.MathUtils.clamp(sample.turnRate ?? 0, -4, 4)
      for (const [name, x, z] of [
        ['Hip', 0, -turn * 0.007],
        ['Waist', acceleration * 0.004, turn * 0.004],
        ['Head', -acceleration * 0.0015, -turn * 0.003],
      ] as const) {
        const joint = current.scene.getObjectByName(name)
        if (!joint?.parent) continue
        const parent = joint.parent.getWorldQuaternion(new THREE.Quaternion())
        const deltaWorld = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z))
        joint.quaternion.premultiply(parent.clone().invert().multiply(deltaWorld).multiply(parent))
        joint.updateMatrixWorld(true)
      }
    }
    const animation = dominantAnimation(weights.current)
    runtime.character.animation = animation
    runtime.character.movement = sample.state
    runtime.character.speed = sample.speed
    runtime.character.playback = animation === 'idle' ? 1 : gaitHz * current.actions.get(animation)!.getClip().duration
    if (runtime.debug.open) runtime.character.blend = Object.entries(weights.current).filter(([, value]) => value > 0.02).map(([name, value]) => `${name} ${Math.round(value * 100)}%`).join(' · ')
  })
  if (!rig || selected === 'procedural') return <PlayerCharacter motion={motion} />
  return <primitive object={rig.scene} />
}
