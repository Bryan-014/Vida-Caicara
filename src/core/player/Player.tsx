import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier } from '@react-three/rapier'
import { useRef } from 'react'
import * as THREE from 'three'
import type { GameRuntime } from '../input/runtime'
import type { CameraMode } from '../../shared/types/game'
import { getMovementVector } from './movement'
import { resolveAnimationState } from './animation'
import type { PlayerMotion } from './PlayerCharacter'
import { SkinnedCharacter } from './SkinnedCharacter'
import { mapCoordinateToWorld } from '../world/MapData'
import { getFreeFlyDirection, getFreeFlySpeed } from './fly'
import { failTeleport, teleportTimeout } from '../world/Teleport'
import { isBelowGeographicWorld } from './geo-spawn'
import { measureFrameTask } from '../FrameTaskMetrics'

const RAY_DOWN = new THREE.Vector3(0, -1, 0)

export function Player({ runtime, mode, spawn = [0, -2], baseElevation = 0, minimumTerrainElevation, profiling = false }: { runtime: GameRuntime; mode: CameraMode; spawn?: [number, number]; baseElevation?: number; minimumTerrainElevation?: number; profiling?: boolean }) {
  const body = useRef<any>(null)
  const visual = useRef<THREE.Group>(null)
  const facingYaw = useRef(Math.PI)
  const { world, rapier } = useRapier()
  const rayOrigin = useRef(new THREE.Vector3())
  const jumpBuffer = useRef(0)
  const coyoteTime = useRef(0)
  const lastGrounded = useRef(false)
  const hasLeftGround = useRef(false)
  const landingRemaining = useRef(0)
  const flying = useRef(false)
  const teleportRequest = useRef(0)
  const preparing = useRef(false)
  const readyFrames = useRef(0)
  const spawnWorld = useRef(new THREE.Vector3())
  const flightDirection = useRef(new THREE.Vector3())
  const motion = useRef<PlayerMotion>({ state: 'idle', speed: 0, verticalSpeed: 0, grounded: false, landingRemaining: 0 })
  const previousSpeed = useRef(0)

  spawnWorld.current.set(...mapCoordinateToWorld(spawn, baseElevation + 1.05))

  useFrame((_, rawDelta) => measureFrameTask('player-controller', profiling, () => {
    const rb = body.current
    if (!rb?.isValid()) return
    const vehicle=runtime.vehicle
    if(vehicle.driving){
      rb.setEnabled(false)
      if(visual.current)visual.current.visible=false
      runtime.player.position={...vehicle.position}
      runtime.debug.teleportPosition=undefined
      teleportRequest.current=runtime.debug.teleportRequest
      return
    }
    if(vehicle.exitPosition){
      rb.setTranslation(vehicle.exitPosition,true);rb.setLinvel({x:0,y:0,z:0},true)
      rb.setEnabled(true);vehicle.exitPosition=undefined
      jumpBuffer.current=0;coyoteTime.current=0;runtime.input.jumpQueued=false
    }
    runtime.player.position = { ...rb.translation() }
    const delta = Math.min(rawDelta, 0.05)
    const input = runtime.input
    runtime.player.spawn = [spawnWorld.current.x, spawnWorld.current.y, spawnWorld.current.z]
    const tp=runtime.teleport
    if (preparing.current && tp.status!=='preparing' && tp.status!=='ready') {
      rb.setBodyType(runtime.debug.fly?rapier.RigidBodyType.KinematicPositionBased:rapier.RigidBodyType.Dynamic,true)
      rb.setGravityScale(runtime.debug.fly?0:1,true);preparing.current=false;readyFrames.current=0
    }
    if (tp.status==='preparing'  || tp.status==='ready') {
      input.forward=0; input.right=0; input.jumpQueued=false; input.sprint=false; runtime.debug.vertical=0
      preparing.current=true
      rb.setLinvel({x:0,y:0,z:0},true); rb.setAngvel({x:0,y:0,z:0},true)
      rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased,true)
      tp.preparationMs=performance.now()-tp.started
      if(teleportTimeout(tp)){rb.setBodyType(runtime.debug.fly?rapier.RigidBodyType.KinematicPositionBased:rapier.RigidBodyType.Dynamic,true);return}
      rb.setNextKinematicTranslation(rb.translation())
      if (tp.status==='preparing') { readyFrames.current=0;return }
      if (++readyFrames.current<3) return
      const target=tp.destination!
      if (world.intersectionWithShape(target,{x:0,y:0,z:0,w:1},new rapier.Capsule(.48,.32),undefined,undefined,undefined,rb)) { failTeleport(tp,'Destino ocupado por colisão.');return }
      const old=rb.translation(); tp.previous={...old,ground:0,water:false,fly:runtime.debug.fly}
      runtime.debug.fly=target.fly; flying.current=target.fly
      rb.setBodyType(target.fly?rapier.RigidBodyType.KinematicPositionBased:rapier.RigidBodyType.Dynamic,true)
      rb.setTranslation(target,true)
      if(target.fly) rb.setNextKinematicTranslation(target)
      rb.setGravityScale(target.fly?0:1,true)
      runtime.player.position={x:target.x,y:target.y,z:target.z}
      jumpBuffer.current=0; coyoteTime.current=0; lastGrounded.current=false; hasLeftGround.current=false; landingRemaining.current=0
      tp.preparationMs=performance.now()-tp.started; tp.status='complete';tp.stage='Concluído'; tp.message='Teleporte concluído'; tp.revision++
      return
    }
    if (!runtime.debug.fly && runtime.streaming.active && runtime.terrainAvailable && !runtime.terrainAvailable(rb.translation())) {
      rb.setLinvel({x:0,y:0,z:0},true)
      rb.setGravityScale(0,true)
      return
    }
    if (!runtime.debug.fly) rb.setGravityScale(1,true)
    const flightRequested = runtime.debug.fly
    if (flightRequested && !flying.current) {
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true)
      rb.setGravityScale(0, true)
      rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true)
      flying.current = true
    } else if (!flightRequested && flying.current) {
      rb.setBodyType(rapier.RigidBodyType.Dynamic, true)
      rb.setGravityScale(1, true)
      rb.setTranslation(spawnWorld.current, true)
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true)
      flying.current = false
    }

    if (runtime.debug.teleportRequest !== teleportRequest.current) {
      teleportRequest.current = runtime.debug.teleportRequest
      const requested = runtime.debug.fly ? runtime.debug.teleportPosition : undefined
      rb.setTranslation(requested ? { x: requested[0], y: requested[1], z: requested[2] } : spawnWorld.current, true)
      runtime.debug.teleportPosition = undefined
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true)
    }

    if (flying.current) {
      const direction = flightDirection.current.set(...getFreeFlyDirection({ forward: input.forward, right: input.right, vertical: runtime.debug.vertical }, runtime.camera.yaw, runtime.camera.pitch))
      const speed = getFreeFlySpeed(runtime.debug.speed, input.sprint)
      const next = rb.translation()
      const delta = Math.min(rawDelta, 0.05)
      next.x += direction.x * speed * delta
      next.y += direction.y * speed * delta
      next.z += direction.z * speed * delta
      if (runtime.streaming.active && !runtime.streaming.canEnter?.(next, true)) return
      rb.setNextKinematicTranslation(next)
      runtime.player.position = { x: next.x, y: next.y, z: next.z }
      motion.current.state = 'idle'; motion.current.speed = 0; motion.current.verticalSpeed = 0; motion.current.grounded = false
      if (visual.current) {
        visual.current.visible = mode === 'third-person' && runtime.camera.distance > 1.45
        if (Math.hypot(direction.x, direction.z) > 0.01) visual.current.rotation.y = Math.atan2(direction.x, direction.z)
      }
      return
    }

    const currentPosition = rb.translation()
    if (minimumTerrainElevation !== undefined && isBelowGeographicWorld(currentPosition.y, minimumTerrainElevation)) {
      rb.setTranslation(spawnWorld.current, true)
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true)
      runtime.player.position = { x: spawnWorld.current.x, y: spawnWorld.current.y, z: spawnWorld.current.z }
      return
    }

    const desired = getMovementVector(input, runtime.camera.yaw)
    const velocity = rb.linvel()
    const position = rb.translation()
    runtime.player.position = { x: position.x, y: position.y, z: position.z }

    rayOrigin.current.set(position.x, position.y - 0.58, position.z)
    const ray = new rapier.Ray(rayOrigin.current, RAY_DOWN)
    const grounded = Boolean(world.castRay(ray, 0.3, true, undefined, undefined, undefined, rb))

    if (input.jumpQueued) jumpBuffer.current = 0.16
    input.jumpQueued = false
    jumpBuffer.current = Math.max(0, jumpBuffer.current - delta)
    coyoteTime.current = grounded ? 0.12 : Math.max(0, coyoteTime.current - delta)
    const jump = jumpBuffer.current > 0 && coyoteTime.current > 0
    let verticalVelocity = velocity.y
    if (jump) {
      verticalVelocity = 6.2
      jumpBuffer.current = 0
      coyoteTime.current = 0
      hasLeftGround.current = true
    }

    const isMoving = Math.hypot(desired.x, desired.z) > 0.01
    const acceleration = isMoving ? 13 : 21
    const blend = 1 - Math.exp(-acceleration * delta)
    const nextX = velocity.x + (desired.x - velocity.x) * blend
    const nextZ = velocity.z + (desired.z - velocity.z) * blend
    const candidate = { x: position.x + nextX * delta + Math.sign(nextX) * 1.5, z: position.z + nextZ * delta + Math.sign(nextZ) * 1.5 }
    const ready = !runtime.streaming.active || runtime.streaming.canEnter?.(candidate, false)
    if(!ready && runtime.debug.open && performance.now()-runtime.debug.collisionReportAt>1000){runtime.debug.collisionReportAt=performance.now();runtime.debug.collisionReport=JSON.stringify({kind:'streaming-gate',reason:runtime.streaming.gateReason,position,attempt:candidate,cell:runtime.streaming.cell,terrainReady:[...runtime.terrainReady],time:new Date().toISOString()},null,2)}
    rb.setLinvel({ x: ready ? nextX : 0, y: verticalVelocity, z: ready ? nextZ : 0 }, true)

    if (!grounded && lastGrounded.current) hasLeftGround.current = true
    if (grounded && !lastGrounded.current && hasLeftGround.current) {
      landingRemaining.current = 0.18
      hasLeftGround.current = false
    } else {
      landingRemaining.current = Math.max(0, landingRemaining.current - delta)
    }
    lastGrounded.current = grounded

    const speed = Math.hypot(velocity.x, velocity.z)
    const state = resolveAnimationState({
      grounded,
      verticalSpeed: velocity.y,
      horizontalSpeed: speed,
      sprintRequested: input.sprint,
      landingRemaining: landingRemaining.current,
    })
    motion.current.state = state
    motion.current.speed = speed
    motion.current.verticalSpeed = velocity.y
    motion.current.grounded = grounded
    motion.current.landingRemaining = landingRemaining.current
    motion.current.sprintRequested = input.sprint
    motion.current.acceleration = THREE.MathUtils.clamp((speed - previousSpeed.current) / Math.max(delta, 0.001), -15, 15)
    previousSpeed.current = speed
    motion.current.turnRate = 0
    if (visual.current) visual.current.visible = mode === 'third-person' && runtime.camera.distance > 1.45

    const facingSpeed = Math.hypot(nextX, nextZ)
    if (facingSpeed > 0.1) {
      const targetYaw = Math.atan2(nextX, nextZ)
      const currentYaw = facingYaw.current
      const angle = Math.atan2(Math.sin(targetYaw - currentYaw), Math.cos(targetYaw - currentYaw))
      facingYaw.current = currentYaw + angle * (1 - Math.exp(-10 * delta))
      motion.current.turnRate = THREE.MathUtils.clamp((facingYaw.current - currentYaw) / Math.max(delta, 0.001), -5, 5)
      if (visual.current) visual.current.rotation.y = facingYaw.current
    }
  }))

  return <RigidBody ref={body} userData={{category:"player",owner:"player",source:"capsule"}} position={mapCoordinateToWorld(spawn, baseElevation + 1.05)} colliders={false} enabledRotations={[false, false, false]} linearDamping={0} friction={0}>
    <CapsuleCollider args={[0.48, 0.32]} />
    <group name="player-camera-anchor" position={[0, 0.75, 0]} />
    <group ref={visual} name="player-visual" rotation={[0, Math.PI, 0]}>
      <SkinnedCharacter motion={motion} runtime={runtime} />
    </group>
  </RigidBody>
}
