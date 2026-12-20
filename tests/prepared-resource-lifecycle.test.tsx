// @vitest-environment jsdom
import { act, StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { PreparationBudget } from '../src/core/world/PreparationBudget'
import type { GameRuntime } from '../src/core/input/runtime'
const frames: Array<(state: { clock: { elapsedTime: number } }) => void> = []
vi.mock('@react-three/fiber', () => ({ useFrame: (fn: (state: { clock: { elapsedTime: number } }) => void) => { frames.push(fn) } }))
import { usePreparedResource } from '../src/core/world/usePreparedResource'
beforeAll(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }) })

describe('asynchronous road integration', () => {
 it('never runs the pending closure when worker data arrives later, including StrictMode remount', async () => {
  const runtime = { resources: new PreparationBudget(), teleport: { status: 'idle' }, streaming: { cell: '0_0' } } as unknown as GameRuntime
  let update!: (value: number[] | undefined) => void
  let created = 0
  function Consumer() {
   const [prepared, setPrepared] = useState<number[]>()
   update = setPrepared
   const result = usePreparedResource(runtime, () => { created++; return prepared!.map(x => x * 2) }, () => {}, { geometries: 1 }, [prepared], false, Boolean(prepared))
   return <span>{result?.join(',') ?? 'loading'}</span>
  }
  const container = document.createElement('div'), root = createRoot(container)
  await act(() => root.render(<StrictMode><Consumer /></StrictMode>))
  await act(() => { for(const frame of frames.splice(0)) frame({ clock: { elapsedTime: 1 } }) })
  expect(created).toBe(0); expect(container.textContent).toBe('loading')
  await act(() => update([3]))
  await act(() => { for(const frame of frames.splice(0)) frame({ clock: { elapsedTime: 1 } }) })
  expect(created).toBe(1); expect(container.textContent).toBe('6')
  await act(() => root.unmount())
 })
})
