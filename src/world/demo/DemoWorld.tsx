import { RigidBody, CuboidCollider } from '@react-three/rapier'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

interface Building { x: number; z: number; w: number; d: number; h: number; color: string; roof: string; floors: 1 | 2; balcony?: boolean }
const buildings: Building[] = [
  { x: -10, z: -9, w: 4.5, d: 4.4, h: 3.5, color: '#e8d4ae', roof: '#9b6048', floors: 1 },
  { x: -3.5, z: -12, w: 3.9, d: 5.1, h: 4.2, color: '#d9866d', roof: '#754c43', floors: 1 },
  { x: 6, z: -10.5, w: 5.3, d: 4.7, h: 5.4, color: '#f0e3c6', roof: '#8a5544', floors: 2, balcony: true },
  { x: 12.5, z: -6, w: 4.2, d: 5, h: 3.6, color: '#85b3a0', roof: '#72564b', floors: 1 },
  { x: -12, z: 3, w: 5.2, d: 4.5, h: 5.2, color: '#f0e0c3', roof: '#75534a', floors: 2, balcony: true },
  { x: 12, z: 5, w: 4.7, d: 4.5, h: 6.2, color: '#d98c70', roof: '#614b43', floors: 2, balcony: true },
  { x: -10, z: 13, w: 4.4, d: 5.2, h: 3.7, color: '#a3bd9d', roof: '#795344', floors: 1 },
  { x: 9, z: 14, w: 5.3, d: 4.3, h: 4.3, color: '#eed4a2', roof: '#825346', floors: 1 },
  { x: 1, z: 17, w: 4.8, d: 4.7, h: 5.7, color: '#df987e', roof: '#684e45', floors: 2, balcony: true },
]

function createGableRoof(width: number, depth: number, height: number) {
  const front = -depth / 2, back = depth / 2, ridge = height + Math.min(0.95, width * 0.19)
  const p = [
    -width / 2, height, front, 0, ridge, front, width / 2, height, front,
    -width / 2, height, back, 0, ridge, back, width / 2, height, back,
  ]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geometry.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 0, 2, 1, 3, 4, 5])
  geometry.computeVertexNormals()
  return geometry
}

function House({ house }: { house: Building }) {
  const roof = useMemo(() => createGableRoof(house.w + 0.42, house.d + 0.42, house.h), [house])
  const floorHeight = house.h / house.floors
  const wallWidth = (house.w - 1.2) / 2
  const wallOffset = wallWidth / 2 + 0.6
  const frontWallZ = house.d / 2 + 1.05
  return <RigidBody type="fixed" colliders={false} position={[house.x, 0, house.z]}>
    <CuboidCollider args={[house.w / 2, house.h / 2, house.d / 2]} position={[0, house.h / 2, 0]} />
    <mesh castShadow receiveShadow position={[0, house.h / 2, 0]}><boxGeometry args={[house.w, house.h, house.d]} /><meshStandardMaterial color={house.color} flatShading roughness={0.94} /></mesh>
    <mesh castShadow geometry={roof} position={[0, 0, 0]}><meshStandardMaterial color={house.roof} side={THREE.DoubleSide} flatShading roughness={1} /></mesh>
    <mesh receiveShadow position={[0, 0.13, house.d / 2 + 0.05]}><boxGeometry args={[house.w + 0.28, 0.18, 0.2]} /><meshStandardMaterial color="#d7c9a7" flatShading /></mesh>
    <mesh castShadow position={[0, 0.72, house.d / 2 + 0.045]}><boxGeometry args={[0.82, 1.42, 0.08]} /><meshStandardMaterial color="#79513e" flatShading /></mesh>
    <mesh position={[0, 0.72, house.d / 2 + 0.09]}><boxGeometry args={[0.09, 1.3, 0.02]} /><meshStandardMaterial color="#c18b5f" /></mesh>
    {[-1, 1].map((side) => <group key={`yard-${side}`}>
      <CuboidCollider args={[wallWidth / 2, 0.28, 0.12]} position={[side * wallOffset, 0.13, frontWallZ]} />
      <mesh castShadow receiveShadow position={[side * wallOffset, 0.13, frontWallZ]}><boxGeometry args={[wallWidth, 0.56, 0.24]} /><meshStandardMaterial color="#d3c5a4" flatShading /></mesh>
      <mesh castShadow position={[side * (wallOffset - wallWidth / 2 + 0.08), 0.22, frontWallZ]}><boxGeometry args={[0.16, 0.74, 0.3]} /><meshStandardMaterial color="#eee0bf" flatShading /></mesh>
      <mesh castShadow position={[side * (wallOffset + wallWidth / 2 - 0.08), 0.22, frontWallZ]}><boxGeometry args={[0.16, 0.74, 0.3]} /><meshStandardMaterial color="#eee0bf" flatShading /></mesh>
    </group>)}
    {Array.from({ length: house.floors }, (_, floor) => [-1, 1].map((side) => {
      const y = floorHeight * (floor + 0.55)
      const x = side * house.w * 0.29
      return <group key={`${floor}-${side}`} position={[x, y, house.d / 2 + 0.07]}>
        <mesh castShadow><boxGeometry args={[0.92, 0.76, 0.08]} /><meshStandardMaterial color="#6f8f86" flatShading /></mesh>
        <mesh position={[0, 0, 0.055]}><boxGeometry args={[0.75, 0.59, 0.025]} /><meshStandardMaterial color="#95c4c2" roughness={0.26} metalness={0.08} /></mesh>
        <mesh position={[0, -0.43, 0.08]}><boxGeometry args={[1.08, 0.07, 0.12]} /><meshStandardMaterial color="#ead8b5" /></mesh>
        <mesh position={[0, 0, 0.085]}><boxGeometry args={[0.045, 0.76, 0.04]} /><meshStandardMaterial color="#e7d6b5" /></mesh>
      </group>
    }))}
    {house.balcony && <group position={[0, floorHeight * 1.07, house.d / 2 + 0.25]}>
      <mesh castShadow position={[0, 0, 0]}><boxGeometry args={[house.w * 0.64, 0.12, 0.75]} /><meshStandardMaterial color="#d9c8a2" /></mesh>
      <mesh position={[0, 0.47, 0.34]}><boxGeometry args={[house.w * 0.62, 0.055, 0.055]} /><meshStandardMaterial color="#f0e4c9" /></mesh>
      {Array.from({ length: 6 }, (_, i) => <mesh key={i} position={[-house.w * 0.29 + i * house.w * 0.116, 0.25, 0.34]}><cylinderGeometry args={[0.025, 0.025, 0.44, 5]} /><meshStandardMaterial color="#f0e4c9" /></mesh>)}
    </group>}
    <mesh castShadow position={[0, house.h + 0.08, 0]}><boxGeometry args={[house.w + 0.5, 0.14, house.d + 0.5]} /><meshStandardMaterial color={house.roof} flatShading /></mesh>
  </RigidBody>
}

const palmPositions = Array.from({ length: 16 }, (_, i) => {
  const row = Math.floor(i / 2)
  return { x: (i % 2 ? -1 : 1) * (7.65 + (row % 3) * 0.22), z: -16 + row * 5.9, seed: i + 11 }
})
function PalmInstances() {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const fronds = useRef<THREE.InstancedMesh>(null)
  const matrices = useMemo(() => {
    const helper = new THREE.Object3D()
    const trunkMatrices: THREE.Matrix4[] = []
    const leafMatrices: THREE.Matrix4[] = []
    const leafColors: THREE.Color[] = []
    for (const tree of palmPositions) {
      const height = 3.5 + ((tree.seed * 37) % 17) / 10
      const lean = Math.sin(tree.seed * 1.7) * 0.11
      helper.position.set(tree.x, height / 2, tree.z)
      helper.rotation.set(0, 0, lean)
      helper.scale.set(0.82 + (tree.seed % 4) * 0.08, height, 0.82 + (tree.seed % 4) * 0.08)
      helper.updateMatrix(); trunkMatrices.push(helper.matrix.clone())
      const count = 7 + tree.seed % 3
      for (let leaf = 0; leaf < count; leaf++) {
        const angle = leaf / count * Math.PI * 2 + tree.seed * 0.7
        const droop = 0.92 + ((tree.seed + leaf) % 4) * 0.075
        helper.position.set(tree.x + Math.sin(lean) * height * 0.48, height - 0.12, tree.z)
        helper.rotation.set(1.08 + droop * 0.08, angle, Math.sin(tree.seed + leaf) * 0.08)
        const length = 0.86 + ((tree.seed * 3 + leaf * 7) % 11) / 36
        helper.scale.set(0.78, length, 0.78)
        helper.updateMatrix(); leafMatrices.push(helper.matrix.clone())
        leafColors.push(new THREE.Color(['#457c58', '#588c5d', '#70965f'][(tree.seed + leaf) % 3]))
      }
    }
    return { trunkMatrices, leafMatrices, leafColors }
  }, [])
  useLayoutEffect(() => {
    if (trunks.current) matrices.trunkMatrices.forEach((matrix, i) => trunks.current!.setMatrixAt(i, matrix))
    if (fronds.current) {
      matrices.leafMatrices.forEach((matrix, i) => { fronds.current!.setMatrixAt(i, matrix); fronds.current!.setColorAt(i, matrices.leafColors[i]) })
      fronds.current.instanceMatrix.needsUpdate = true
      if (fronds.current.instanceColor) fronds.current.instanceColor.needsUpdate = true
    }
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
  }, [matrices])
  return <>
    <instancedMesh ref={trunks} args={[undefined, undefined, palmPositions.length]} castShadow receiveShadow><cylinderGeometry args={[0.11, 0.18, 1, 5]} /><meshStandardMaterial color="#8b6847" flatShading roughness={1} /></instancedMesh>
    <instancedMesh ref={fronds} args={[undefined, undefined, matrices.leafMatrices.length]}><coneGeometry args={[0.2, 1.65, 4]} /><meshStandardMaterial color="#fff" flatShading roughness={1} /></instancedMesh>
  </>
}

function BroadleafTrees() {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const crowns = useRef<THREE.InstancedMesh>(null)
  const placements = useMemo(() => [[-19, 15], [19, 17], [-20, -1], [20, -9]] as const, [])
  useLayoutEffect(() => {
    const helper = new THREE.Object3D()
    placements.forEach(([x, z], i) => {
      const height = 2.1 + (i % 3) * 0.35
      helper.position.set(x, height / 2, z); helper.rotation.set(0, i * 0.6, i % 2 ? 0.08 : -0.08); helper.scale.set(0.83, height, 0.83); helper.updateMatrix(); trunks.current?.setMatrixAt(i, helper.matrix)
      for (let cluster = 0; cluster < 3; cluster++) {
        const index = i * 3 + cluster
        const angle = cluster * 2.1 + i
        helper.position.set(x + Math.cos(angle) * 0.55, height + 0.3 + (cluster % 2) * 0.38, z + Math.sin(angle) * 0.52)
        helper.rotation.set(angle * 0.17, angle, 0)
        helper.scale.set(0.72 + cluster * 0.05, 0.75 + (cluster % 2) * 0.15, 0.7)
        helper.updateMatrix(); crowns.current?.setMatrixAt(index, helper.matrix)
        crowns.current?.setColorAt(index, new THREE.Color(['#577c52', '#698b59', '#78955d'][(i + cluster) % 3]))
      }
    })
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
    if (crowns.current) { crowns.current.instanceMatrix.needsUpdate = true; if (crowns.current.instanceColor) crowns.current.instanceColor.needsUpdate = true }
  }, [placements])
  return <>
    <instancedMesh ref={trunks} args={[undefined, undefined, placements.length]} castShadow receiveShadow><cylinderGeometry args={[0.14, 0.23, 1, 6]} /><meshStandardMaterial color="#816548" flatShading /></instancedMesh>
    <instancedMesh ref={crowns} args={[undefined, undefined, placements.length * 3]}><icosahedronGeometry args={[0.92, 0]} /><meshStandardMaterial color="#fff" flatShading roughness={1} /></instancedMesh>
  </>
}

function CoastalShrubs() {
  const shrubs = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!shrubs.current) return
    const helper = new THREE.Object3D()
    const positions = [[-17, -3], [-14, -4], [15, -2], [18, -4], [-17, 23], [16, 24], [-7, -5.4], [8, -5.2]] as const
    positions.forEach(([x, z], i) => {
      helper.position.set(x, 0.35, z); helper.rotation.set(0, i * 0.7, 0); helper.scale.set(0.68 + i % 3 * 0.16, 0.45 + i % 2 * 0.13, 0.66); helper.updateMatrix(); shrubs.current!.setMatrixAt(i, helper.matrix)
      shrubs.current!.setColorAt(i, new THREE.Color(i % 2 ? '#78905e' : '#8a9b64'))
    })
    shrubs.current.instanceMatrix.needsUpdate = true
    if (shrubs.current.instanceColor) shrubs.current.instanceColor.needsUpdate = true
  }, [])
  return <instancedMesh ref={shrubs} args={[undefined, undefined, 8]}><icosahedronGeometry args={[0.85, 0]} /><meshStandardMaterial color="#fff" flatShading /></instancedMesh>
}

function StreetFurniture() {
  return <>
    {[-14, 14].map((x) => <group key={`lamp-${x}`} position={[x, 0, -1]}>
      <mesh castShadow position={[0, 2.5, 0]}><cylinderGeometry args={[0.07, 0.1, 5, 5]} /><meshStandardMaterial color="#566965" /></mesh>
      <mesh position={[0.65, 4.7, 0]} rotation={[0, 0, -0.15]}><boxGeometry args={[1.4, 0.08, 0.08]} /><meshStandardMaterial color="#566965" /></mesh>
      <mesh position={[1.25, 4.35, 0]}><boxGeometry args={[0.52, 0.42, 0.32]} /><meshStandardMaterial color="#e8d69a" emissive="#a98f46" emissiveIntensity={0.14} /></mesh>
    </group>)}
    {[-5.8, 5.8].map((x) => <group key={`bench-${x}`} position={[x, 0.03, -2.8]}>
      <mesh castShadow position={[0, 0.47, 0]}><boxGeometry args={[1.65, 0.12, 0.48]} /><meshStandardMaterial color="#9c6c4c" /></mesh>
      <mesh castShadow position={[0, 0.88, -0.19]}><boxGeometry args={[1.65, 0.62, 0.1]} /><meshStandardMaterial color="#9c6c4c" /></mesh>
      {[-0.58, 0.58].map((leg) => <mesh key={leg} position={[leg, 0.24, 0]}><boxGeometry args={[0.09, 0.48, 0.12]} /><meshStandardMaterial color="#58665d" /></mesh>)}
    </group>)}
    {[-5.8, 5.8].map((x) => <group key={`bin-${x}`} position={[x, 0.02, -6.1]}>
      <mesh castShadow position={[0, 0.43, 0]}><cylinderGeometry args={[0.22, 0.27, 0.78, 7]} /><meshStandardMaterial color="#4d7770" flatShading /></mesh>
      <mesh position={[0, 0.84, 0]}><cylinderGeometry args={[0.25, 0.25, 0.07, 7]} /><meshStandardMaterial color="#d1b477" flatShading /></mesh>
    </group>)}
  </>
}

function BeachSign() {
  return <RigidBody type="fixed" colliders={false} position={[16, 0, -19]}>
    <CuboidCollider args={[0.07, 1.15, 0.07]} position={[0, 1.15, 0]} />
    <mesh castShadow position={[0, 1.18, 0]}><cylinderGeometry args={[0.065, 0.085, 2.36, 6]} /><meshStandardMaterial color="#75644f" flatShading /></mesh>
    <mesh castShadow position={[0, 2.08, 0]}><boxGeometry args={[2.5, 0.78, 0.16]} /><meshStandardMaterial color="#2b716c" flatShading /></mesh>
    <mesh position={[0, 2.08, 0.09]}><boxGeometry args={[2.26, 0.56, 0.025]} /><meshStandardMaterial color="#e4d3aa" flatShading /></mesh>
    <mesh position={[0, 2.08, 0.11]}><boxGeometry args={[1.98, 0.08, 0.018]} /><meshStandardMaterial color="#2b716c" /></mesh>
    <mesh position={[0, 1.89, 0.11]}><boxGeometry args={[1.12, 0.045, 0.018]} /><meshStandardMaterial color="#bd7959" /></mesh>
  </RigidBody>
}

function Ocean() {
  const mesh = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => new THREE.PlaneGeometry(120, 50, 28, 16), [])
  const base = useMemo(() => Float32Array.from(geometry.attributes.position.array as ArrayLike<number>), [geometry])
  const tick = useRef(0)
  useFrame(({ clock }) => {
    if (!mesh.current) return
    const attribute = geometry.attributes.position as THREE.BufferAttribute
    const time = clock.elapsedTime
    for (let i = 0; i < attribute.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 1]
      attribute.setZ(i, Math.sin(x * 0.19 + time * 0.7) * 0.035 + Math.sin(z * 0.34 - time * 0.48) * 0.023)
    }
    attribute.needsUpdate = true
    if (tick.current++ % 5 === 0) geometry.computeVertexNormals()
  })
  return <mesh ref={mesh} geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, -44]} receiveShadow>
    <meshStandardMaterial color="#438e96" roughness={0.25} metalness={0.04} flatShading />
  </mesh>
}

function RoadMarkings() {
  const centerLine = useRef<THREE.InstancedMesh>(null)
  const crosswalk = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const object = new THREE.Object3D()
    if (centerLine.current) {
      for (let i = 0; i < 18; i++) { object.position.set(0, 0.065, -20 + i * 2.4); object.scale.set(1, 1, 1); object.updateMatrix(); centerLine.current.setMatrixAt(i, object.matrix) }
      centerLine.current.instanceMatrix.needsUpdate = true
    }
    if (crosswalk.current) {
      for (let i = 0; i < 7; i++) { object.position.set(0, 0.067, 17.4 + i * 0.62); object.updateMatrix(); crosswalk.current.setMatrixAt(i, object.matrix) }
      crosswalk.current.instanceMatrix.needsUpdate = true
    }
  }, [])
  return <>
    <instancedMesh ref={centerLine} args={[undefined, undefined, 18]}><boxGeometry args={[0.12, 0.018, 1.12]} /><meshStandardMaterial color="#e6d39b" /></instancedMesh>
    <instancedMesh ref={crosswalk} args={[undefined, undefined, 7]}><boxGeometry args={[8.25, 0.018, 0.29]} /><meshStandardMaterial color="#ede7d4" /></instancedMesh>
  </>
}

function ShoreFoam() {
  const curve = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(-60, 0.05, -24.2), new THREE.Vector3(-34, 0.05, -24), new THREE.Vector3(-10, 0.05, -24.35),
    new THREE.Vector3(12, 0.05, -23.95), new THREE.Vector3(37, 0.05, -24.25), new THREE.Vector3(60, 0.05, -24.05),
  ]), [])
  const geometry = useMemo(() => new THREE.TubeGeometry(curve, 48, 0.07, 4, false), [curve])
  return <mesh geometry={geometry}><meshStandardMaterial color="#f5efd9" transparent opacity={0.55} roughness={0.7} /></mesh>
}

export function DemoWorld() {
  return <>
    <color attach="background" args={['#a8d3d1']} /><fog attach="fog" args={['#a8d3d1', 48, 94]} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.12, 0]}><planeGeometry args={[120, 120]} /><meshStandardMaterial color="#d7c99f" flatShading roughness={1} /></mesh>
    <RigidBody type="fixed" colliders={false}><CuboidCollider args={[60, 0.15, 60]} position={[0, -0.3, 0]} /></RigidBody>

    <mesh receiveShadow position={[0, 0.01, 1]}><boxGeometry args={[9, 0.04, 46]} /><meshStandardMaterial color="#626e6b" roughness={1} /></mesh>
    <mesh receiveShadow position={[0, 0.01, 23]}><boxGeometry args={[44, 0.04, 8]} /><meshStandardMaterial color="#626e6b" roughness={1} /></mesh>
    <mesh receiveShadow position={[-5.5, 0.03, 1]}><boxGeometry args={[1.8, 0.06, 46]} /><meshStandardMaterial color="#c7bda4" roughness={1} /></mesh>
    <mesh receiveShadow position={[5.5, 0.03, 1]}><boxGeometry args={[1.8, 0.06, 46]} /><meshStandardMaterial color="#c7bda4" roughness={1} /></mesh>
    <mesh receiveShadow position={[0, 0.03, 16.5]}><boxGeometry args={[0.65, 0.06, 5]} /><meshStandardMaterial color="#b3a98f" roughness={1} /></mesh>
    <mesh receiveShadow position={[0, 0.03, 29.5]}><boxGeometry args={[0.65, 0.06, 5]} /><meshStandardMaterial color="#b3a98f" roughness={1} /></mesh>
    <RoadMarkings />
    <Ocean />
    <ShoreFoam />
    <mesh position={[0, 0.024, -19]}><boxGeometry args={[120, 0.012, 8]} /><meshStandardMaterial color="#e9dab6" roughness={1} /></mesh>
    <mesh position={[0, 0.03, -22.6]}><boxGeometry args={[120, 0.012, 1.6]} /><meshStandardMaterial color="#c9b996" roughness={1} /></mesh>

    {buildings.map((house) => <House key={`${house.x}-${house.z}`} house={house} />)}
    <PalmInstances />
    <BroadleafTrees />
    <CoastalShrubs />
    <StreetFurniture />
    <BeachSign />
    <group position={[20, 0.02, -18]}>
      <mesh><boxGeometry args={[8, 0.03, 3]} /><meshStandardMaterial color="#729769" /></mesh>
      {[-2.8, 2.8].map((x) => <mesh key={x} position={[x, 0.8, 0]}><cylinderGeometry args={[0.08, 0.08, 1.6, 6]} /><meshStandardMaterial color="#efe1bd" /></mesh>)}
      <mesh position={[0, 1.55, 0]}><boxGeometry args={[5.8, 0.09, 0.12]} /><meshStandardMaterial color="#b97755" /></mesh>
    </group>
  </>
}
