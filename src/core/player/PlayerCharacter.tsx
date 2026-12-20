import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { MutableRefObject } from 'react'
import type { AnimationState } from './animation'

export interface PlayerMotion {
  state: AnimationState
  speed: number
  verticalSpeed: number
  grounded: boolean
  landingRemaining: number
  sprintRequested?: boolean
  acceleration?: number
  turnRate?: number
}

function createCharacterAssets() {
  const geometry = {
    torso: new THREE.CapsuleGeometry(0.255, 0.39, 3, 7),
    shorts: new THREE.BoxGeometry(0.38, 0.28, 0.28),
    neck: new THREE.CylinderGeometry(0.075, 0.09, 0.14, 6),
    head: new THREE.SphereGeometry(0.19, 8, 6),
    hair: new THREE.SphereGeometry(0.195, 7, 5),
    sleeve: new THREE.CapsuleGeometry(0.085, 0.15, 2, 6),
    arm: new THREE.CapsuleGeometry(0.064, 0.24, 2, 6),
    hand: new THREE.SphereGeometry(0.068, 6, 5),
    thigh: new THREE.CapsuleGeometry(0.09, 0.24, 2, 6),
    shin: new THREE.CapsuleGeometry(0.065, 0.27, 2, 6),
    shoe: new THREE.BoxGeometry(0.15, 0.105, 0.25),
    eye: new THREE.SphereGeometry(0.026, 6, 5),
    ear: new THREE.SphereGeometry(0.045, 6, 5),
    nose: new THREE.ConeGeometry(0.035, 0.09, 5),
    trim: new THREE.BoxGeometry(0.26, 0.025, 0.025),
    pocket: new THREE.BoxGeometry(0.09, 0.1, 0.018),
    belt: new THREE.BoxGeometry(0.39, 0.055, 0.24),
  }
  const material = {
    shirt: new THREE.MeshStandardMaterial({ color: '#287c78', roughness: 0.92, flatShading: true }),
    shirtLight: new THREE.MeshStandardMaterial({ color: '#d8c594', roughness: 0.96, flatShading: true }),
    skin: new THREE.MeshStandardMaterial({ color: '#a96f4e', roughness: 0.95, flatShading: true }),
    skinLight: new THREE.MeshStandardMaterial({ color: '#bc805c', roughness: 0.95, flatShading: true }),
    shorts: new THREE.MeshStandardMaterial({ color: '#bd7554', roughness: 0.96, flatShading: true }),
    hair: new THREE.MeshStandardMaterial({ color: '#312b28', roughness: 1, flatShading: true }),
    shoes: new THREE.MeshStandardMaterial({ color: '#e6ddc5', roughness: 0.85, flatShading: true }),
    sole: new THREE.MeshStandardMaterial({ color: '#554a3f', roughness: 1, flatShading: true }),
    eyes: new THREE.MeshStandardMaterial({ color: '#342d29', roughness: 1 }),
    belt: new THREE.MeshStandardMaterial({ color: '#66503b', roughness: 1 }),
  }
  return { geometry, material }
}

function Part({ geometry, material, position, scale, rotation, castShadow = true }: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  position: [number, number, number]
  scale?: [number, number, number]
  rotation?: [number, number, number]
  castShadow?: boolean
}) {
  return <mesh geometry={geometry} material={material} position={position} scale={scale} rotation={rotation} castShadow={castShadow} />
}

/** Procedural rig, kept independent from Rapier so a GLB/AnimationMixer model can replace it later. */
export function PlayerCharacter({ motion }: { motion: MutableRefObject<PlayerMotion> }) {
  const root = useRef<THREE.Group>(null)
  const torso = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const leftForearm = useRef<THREE.Group>(null)
  const rightForearm = useRef<THREE.Group>(null)
  const leftLeg = useRef<THREE.Group>(null)
  const rightLeg = useRef<THREE.Group>(null)
  const leftShin = useRef<THREE.Group>(null)
  const rightShin = useRef<THREE.Group>(null)
  const assets = useMemo(createCharacterAssets, [])
  const phase = useRef(0)
  const runBlend = useRef(0)

  useFrame((_, delta) => {
    const sample = motion.current
    const running = sample.state === 'running'
    runBlend.current = THREE.MathUtils.damp(runBlend.current, running ? 1 : 0, 7, delta)
    const moving = sample.state === 'walking' || running
    const rate = moving ? (5.8 + sample.speed * 0.9) * (1 + runBlend.current * 0.23) : 2.1
    phase.current += delta * rate
    const swing = moving ? Math.sin(phase.current) : 0
    const stride = moving ? (0.38 + Math.min(sample.speed / 7, 1) * 0.12) * (1 + runBlend.current * 0.24) : 0
    const airborne = sample.state === 'jumping' || sample.state === 'falling'
    const landing = sample.state === 'landing'
    const bob = moving ? Math.abs(Math.sin(phase.current * 2)) * 0.035 : Math.sin(phase.current) * 0.009

    if (root.current) root.current.position.y = -0.65 + bob
    if (torso.current) {
      torso.current.rotation.x = moving ? runBlend.current * 0.09 : 0
      if (sample.state === 'jumping') torso.current.rotation.x = -0.12
      if (sample.state === 'falling') torso.current.rotation.x = 0.16
      if (landing) torso.current.rotation.x = 0.2 * (sample.landingRemaining / 0.18)
    }
    if (head.current) {
      head.current.rotation.x = Math.sin(phase.current * 0.5) * (moving ? 0.025 : 0.018)
      head.current.rotation.y = Math.sin(phase.current * 0.25) * 0.025
    }

    const airborneArm = sample.state === 'jumping' ? -0.68 : sample.state === 'falling' ? -0.32 : 0
    const armSwing = moving ? swing * stride * (1 + runBlend.current * 0.42) : Math.sin(phase.current) * 0.018
    if (leftArm.current) {
      leftArm.current.rotation.x = airborne ? airborneArm + armSwing : armSwing
      leftArm.current.rotation.z = airborne ? 0.16 : 0.045
    }
    if (rightArm.current) {
      rightArm.current.rotation.x = airborne ? airborneArm - armSwing : -armSwing
      rightArm.current.rotation.z = airborne ? -0.16 : -0.045
    }
    if (leftForearm.current) leftForearm.current.rotation.x = airborne ? -0.18 : -0.08 - Math.max(0, swing) * runBlend.current * 0.16
    if (rightForearm.current) rightForearm.current.rotation.x = airborne ? -0.18 : -0.08 - Math.max(0, -swing) * runBlend.current * 0.16

    const legSwing = moving ? swing * stride : 0
    const tuck = sample.state === 'jumping' ? 0.3 : sample.state === 'falling' ? 0.12 : landing ? 0.18 : 0
    if (leftLeg.current) leftLeg.current.rotation.x = -legSwing + tuck
    if (rightLeg.current) rightLeg.current.rotation.x = legSwing + tuck
    if (leftShin.current) leftShin.current.rotation.x = Math.max(0, swing) * stride * 0.7 + tuck * 0.35
    if (rightShin.current) rightShin.current.rotation.x = Math.max(0, -swing) * stride * 0.7 + tuck * 0.35
  })

  const { geometry: g, material: m } = assets
  return <group ref={root} position={[0, -0.65, 0]}>
    <group ref={torso}>
      <Part geometry={g.torso} material={m.shirt} position={[0, 1.03, 0]} />
      <Part geometry={g.belt} material={m.belt} position={[0, 0.77, 0]} />
      <Part geometry={g.trim} material={m.shirtLight} position={[0, 1.11, 0.248]} />
      <Part geometry={g.trim} material={m.shirtLight} position={[0, 0.96, 0.248]} />
      <Part geometry={g.pocket} material={m.shirt} position={[0.15, 1.14, 0.235]} />
      <Part geometry={g.neck} material={m.skin} position={[0, 1.32, 0]} />
      <group ref={head} position={[0, 1.56, 0]}>
        <Part geometry={g.head} material={m.skinLight} position={[0, 0, 0]} scale={[1, 1.08, 0.96]} />
        <Part geometry={g.hair} material={m.hair} position={[0, 0.112, -0.015]} scale={[1.02, 0.47, 1.03]} />
        <Part geometry={g.hair} material={m.hair} position={[0, -0.035, -0.135]} scale={[0.91, 0.78, 0.52]} />
        <Part geometry={g.ear} material={m.skin} position={[-0.19, -0.015, 0]} />
        <Part geometry={g.ear} material={m.skin} position={[0.19, -0.015, 0]} />
        <Part geometry={g.eye} material={m.eyes} position={[-0.066, 0.018, 0.176]} scale={[1, 0.8, 0.45]} />
        <Part geometry={g.eye} material={m.eyes} position={[0.066, 0.018, 0.176]} scale={[1, 0.8, 0.45]} />
        <Part geometry={g.nose} material={m.skin} position={[0, -0.04, 0.188]} rotation={[Math.PI / 2, 0, 0]} />
      </group>
    </group>

    <Part geometry={g.shorts} material={m.shorts} position={[0, 0.66, 0]} />
    <group ref={leftArm} position={[-0.29, 1.22, 0]}>
      <Part geometry={g.sleeve} material={m.shirt} position={[0, -0.105, 0]} />
      <group ref={leftForearm} position={[0, -0.25, 0]}>
        <Part geometry={g.arm} material={m.skin} position={[0, -0.12, 0]} />
        <Part geometry={g.hand} material={m.skinLight} position={[0, -0.29, 0.015]} scale={[0.9, 1.1, 0.75]} />
      </group>
    </group>
    <group ref={rightArm} position={[0.29, 1.22, 0]}>
      <Part geometry={g.sleeve} material={m.shirt} position={[0, -0.105, 0]} />
      <group ref={rightForearm} position={[0, -0.25, 0]}>
        <Part geometry={g.arm} material={m.skin} position={[0, -0.12, 0]} />
        <Part geometry={g.hand} material={m.skinLight} position={[0, -0.29, 0.015]} scale={[0.9, 1.1, 0.75]} />
      </group>
    </group>
    <group ref={leftLeg} position={[-0.115, 0.57, 0]}>
      <Part geometry={g.thigh} material={m.skin} position={[0, -0.16, 0]} />
      <group ref={leftShin} position={[0, -0.34, 0]}>
        <Part geometry={g.shin} material={m.skinLight} position={[0, -0.16, 0]} />
        <Part geometry={g.shoe} material={m.sole} position={[0, -0.34, 0.065]} scale={[1.06, 0.55, 1.1]} />
        <Part geometry={g.shoe} material={m.shoes} position={[0, -0.315, 0.055]} />
      </group>
    </group>
    <group ref={rightLeg} position={[0.115, 0.57, 0]}>
      <Part geometry={g.thigh} material={m.skin} position={[0, -0.16, 0]} />
      <group ref={rightShin} position={[0, -0.34, 0]}>
        <Part geometry={g.shin} material={m.skinLight} position={[0, -0.16, 0]} />
        <Part geometry={g.shoe} material={m.sole} position={[0, -0.34, 0.065]} scale={[1.06, 0.55, 1.1]} />
        <Part geometry={g.shoe} material={m.shoes} position={[0, -0.315, 0.055]} />
      </group>
    </group>
  </group>
}
