// @vitest-environment jsdom
import { act, StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeAll, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { useRigidBodyEnabled } from '../src/core/world/useRigidBodyEnabled'

beforeAll(async () => { await RAPIER.init(); Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }) })

describe('Rapier diagnostic body lifecycle', () => {
  it('handles StrictMode destruction/recreation, toggles and conditional remounts without using freed WASM bodies', async () => {
    const world = new RAPIER.World({ x: 0, y: -18, z: 0 })
    const created: RAPIER.RigidBody[] = []
    // Reproduces @react-three/rapier: creation/destruction in child passive effects;
    // the forwarded ref still points to the removed body until recreation.
    function Body({ bodyRef }: { bodyRef: (body: RAPIER.RigidBody | null) => void }) {
      useEffect(() => {
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
        bodyRef(body); created.push(body)
        return () => world.removeRigidBody(body)
      }, [bodyRef])
      return null
    }
    function Owner({ enabled, mounted }: { enabled: boolean; mounted: boolean }) {
      const ref = useRigidBodyEnabled(enabled)
      return mounted ? <Body bodyRef={ref} /> : null
    }
    const root = createRoot(document.createElement('div'))
    const render = async (enabled: boolean, mounted = true) => act(() => root.render(<StrictMode><Owner enabled={enabled} mounted={mounted} /></StrictMode>))
    try {
      await render(false)
      expect(created.length).toBe(2)
      expect(created[0].isValid()).toBe(false)
      expect(created.at(-1)!.isEnabled()).toBe(false)
      await render(true); expect(created.at(-1)!.isEnabled()).toBe(true)
      await render(false, false)
      await render(false); expect(created.at(-1)!.isEnabled()).toBe(false)
      await render(true); expect(created.at(-1)!.isEnabled()).toBe(true)
    } finally { await act(() => root.unmount()); world.free() }
  })
})
