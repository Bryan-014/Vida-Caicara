import { useCallback, useEffect, useRef } from 'react'
import type { RapierRigidBody } from '@react-three/rapier'

/** Apply to each new body, including child-only StrictMode replay, and to updates. */
export function useRigidBodyEnabled(enabled: boolean) {
  const ref = useRef<RapierRigidBody | null>(null)
  const desired = useRef(enabled)
  desired.current = enabled
  const attach = useCallback((body: RapierRigidBody | null) => {
    ref.current = body
    if (body?.isValid()) body.setEnabled(desired.current)
  }, [])
  // Rapier creates/destroys bodies in passive effects. Layout effects can see
  // the removed WASM handle between destruction and StrictMode recreation.
  useEffect(() => {
    const body = ref.current
    if (body?.isValid()) body.setEnabled(enabled)
  }, [enabled])
  return attach
}
