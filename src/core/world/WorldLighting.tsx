import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GraphicsQuality } from '../../shared/types/game'

/** Shared scene lights: both worlds use lit materials and an appropriately framed shadow camera. */
export function WorldLighting({ geoCenter, quality = 'balanced', shadowsEnabled = true, shadowMapSizeOverride }: { geoCenter?: [number, number]; quality?: GraphicsQuality; shadowsEnabled?: boolean; shadowMapSizeOverride?: 1024 | 2048 | null }) {
  const light = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  const shadowElapsed = useRef(0)
  const isGeo = Boolean(geoCenter)
  useLayoutEffect(() => {
    if (!light.current) return
    light.current.target = target
    target.updateMatrixWorld()
    light.current.shadow.camera.updateProjectionMatrix()
    light.current.shadow.autoUpdate = false
    light.current.shadow.needsUpdate = true
  }, [geoCenter, quality, shadowsEnabled, shadowMapSizeOverride, target])
  useFrame((_, delta) => {
    if (!light.current || quality === 'low' || !shadowsEnabled) return
    shadowElapsed.current += delta
    if (shadowElapsed.current >= 0.75) {
      shadowElapsed.current = 0
      light.current.shadow.needsUpdate = true
    }
  })
  const centerEast = geoCenter?.[0] ?? 0
  const centerNorth = geoCenter?.[1] ?? 0
  const shadowRange = quality === 'low' ? 260 : quality === 'balanced' ? 520 : quality === 'high' ? 760 : 920
  const shadowMapSize = shadowMapSizeOverride ?? (quality === 'low' ? 0 : quality === 'balanced' ? 1024 : 2048)
  return <>
    <hemisphereLight args={['#eff3dc', '#738871', 1.1]} />
    <ambientLight intensity={0.65} />
    <directionalLight ref={light} castShadow={quality !== 'low' && shadowsEnabled} position={[centerEast - 18, 28, -centerNorth + 12]} intensity={2.25}
      shadow-mapSize={[shadowMapSize, shadowMapSize]}
      shadow-camera-left={isGeo ? -shadowRange : -35} shadow-camera-right={isGeo ? shadowRange : 35}
      shadow-camera-top={isGeo ? shadowRange : 35} shadow-camera-bottom={isGeo ? -shadowRange : -35}
      shadow-camera-near={0.1} shadow-camera-far={isGeo ? shadowRange * 2.5 : 500} shadow-bias={-0.00025} />
    <primitive object={target} position={[centerEast, 0, -centerNorth]} />
  </>
}
