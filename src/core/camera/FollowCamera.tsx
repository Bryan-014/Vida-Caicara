import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import type { CameraMode } from '../../shared/types/game'
import { measureFrameTask } from '../FrameTaskMetrics'

export function FollowCamera({ runtime, mode, profiling = false }: { runtime: GameRuntime; mode: CameraMode; profiling?: boolean }) {
  const { camera, scene } = useThree()
  const anchor = useRef<THREE.Object3D | null>(null)
  const target = useRef(new THREE.Vector3(0, 1.4, 2))
  const desired = useRef(new THREE.Vector3())
  const direction = useRef(new THREE.Vector3())
  const lookAt = useRef(new THREE.Vector3())
  const raycaster = useRef(new THREE.Raycaster())
  const intersections = useRef<THREE.Intersection[]>([])
  const cameraBlockers = useRef<THREE.Object3D[]>([])
  const teleportRevision = useRef(0)
  const blockerRefresh = useRef(0)

  useFrame((_, delta) => measureFrameTask('follow-camera', profiling, () => {
    if(runtime.vehicle.driving)return
    blockerRefresh.current += Math.min(delta, 0.1)
    if (blockerRefresh.current >= 0.5) {
      blockerRefresh.current = 0
      cameraBlockers.current.length = 0
      scene.traverseVisible((object) => { if (object.userData.cameraOccluder) cameraBlockers.current.push(object) })
    }
    if (!anchor.current) anchor.current = scene.getObjectByName('player-camera-anchor') ?? null
    if (anchor.current) anchor.current.getWorldPosition(target.current)
    const snapped=teleportRevision.current!==runtime.teleport.revision
    if (snapped) { target.current.set(runtime.player.position.x,runtime.player.position.y+0.75,runtime.player.position.z); cameraBlockers.current=[]; teleportRevision.current=runtime.teleport.revision }
    const yaw = runtime.camera.yaw
    const pitchLimit = runtime.debug.fly ? Math.PI / 2 - 0.01 : 0.58
    const pitch = THREE.MathUtils.clamp(runtime.camera.pitch, -pitchLimit, pitchLimit)

    if (mode === 'first-person') {
      desired.current.set(
        target.current.x - Math.sin(yaw) * Math.cos(pitch) * 0.08,
        target.current.y + 0.045,
        target.current.z - Math.cos(yaw) * Math.cos(pitch) * 0.08,
      )
    } else {
      const distance = 5.45
      desired.current.set(
        target.current.x + Math.sin(yaw) * Math.cos(pitch) * distance,
        target.current.y + 2.05 + Math.sin(pitch) * distance,
        target.current.z + Math.cos(yaw) * Math.cos(pitch) * distance,
      )
      direction.current.copy(desired.current).sub(target.current).normalize()
      raycaster.current.set(target.current, direction.current)
      raycaster.current.far = distance
      intersections.current.length = 0
      raycaster.current.intersectObjects(cameraBlockers.current, false, intersections.current)
      const obstacle = intersections.current.find(({ object }) => {
        let node: THREE.Object3D | null = object
        while (node) {
          if (node.name.startsWith('player')) return false
          node = node.parent
        }
        return true
      })
      if (obstacle) desired.current.copy(obstacle.point).addScaledVector(direction.current, -0.24)
    }

    if (snapped) camera.position.copy(desired.current)
    else camera.position.lerp(desired.current, 1 - Math.exp(-8.5 * delta))
    runtime.camera.distance = camera.position.distanceTo(target.current)
    lookAt.current.set(
      target.current.x - Math.sin(yaw) * Math.cos(pitch),
      target.current.y + Math.sin(pitch) * 1.3,
      target.current.z - Math.cos(yaw) * Math.cos(pitch),
    )
    camera.lookAt(lookAt.current)
  }))
  return null
}
