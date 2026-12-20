// @vitest-environment jsdom
import { act, StrictMode, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorldSession } from '../src/app/WorldSession'
import App from '../src/app/App'
import { createRuntime } from '../src/core/input/runtime'
import { DEFAULT_SETTINGS } from '../src/shared/types/game'
import { WORLD_STARTUP_TIMEOUT_MS, type WorldStageListener } from '../src/core/world/WorldStartup'

const simulation = vi.hoisted(() => ({ mode: 'ready' }))
vi.mock('../src/core/GameWorld', () => ({
  GameWorld: ({ onStage, onFailure }: { onStage: WorldStageListener; onFailure: (error: Error) => void }) => {
    useEffect(() => {
      onStage('physics')
      if (simulation.mode === 'ready') { onStage('scene'); onStage('ready') }
      if (simulation.mode === 'context-lost') onFailure(new Error('O navegador perdeu o contexto WebGL.'))
    }, [onStage, onFailure])
    if (simulation.mode === 'crash') throw new Error('Falha Rapier simulada')
    return <canvas aria-label="Mundo 3D" />
  },
}))

let host: HTMLDivElement, root: Root
const ready = vi.fn(), menu = vi.fn(), restore = vi.fn()
const runtime = createRuntime('third-person', DEFAULT_SETTINGS)
const render = () => act(async () => {
  root.render(<StrictMode><span>HUD preservado</span><WorldSession runtime={runtime} mode="third-person" quality="balanced" paused={false} worldMap="matinhos-praia-central" onMenu={menu} onRestoreGraphics={restore} onReadyChange={ready} /></StrictMode>)
  await vi.dynamicImportSettled()
})
const click = async (text: string) => act(() => {
  const button = [...host.querySelectorAll('button')].find((element) => element.textContent === text)
  expect(button).toBeTruthy(); button!.click()
})

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  simulation.mode = 'ready'; vi.clearAllMocks()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  // Expected failure diagnostics are asserted below, not suppressed in the game.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => { await act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('visible world startup and recovery', () => {
  it('removes loading only after scene readiness, without a false WebGL alert', async () => {
    await render()
    expect(host.querySelector('canvas')).toBeTruthy()
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(host.querySelector('[role="status"]')).toBeTruthy()
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 650)) })
    expect(host.querySelector('[role="status"]')).toBeNull()
    expect(ready).toHaveBeenLastCalledWith(true)
  })
  it('contains a React failure, preserves the HUD and retries the world', async () => {
    simulation.mode = 'crash'; await render()
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Falha Rapier simulada')
    expect(host.textContent).toContain('HUD preservado')
    expect(console.error).toHaveBeenCalled()
    simulation.mode = 'ready'; await click('Tentar novamente'); await act(() => vi.dynamicImportSettled())
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(host.querySelector('canvas')).toBeTruthy()
  })
  it('turns a stalled physics startup into a visible error with recovery actions', async () => {
    simulation.mode = 'stalled'; await render(); vi.useFakeTimers()
    // Start a fresh attempt so its watchdog uses the fake clock.
    await act(() => root.unmount()); root = createRoot(host); await render()
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Inicializando a física Rapier')
    await act(() => vi.advanceTimersByTime(WORLD_STARTUP_TIMEOUT_MS))
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('demorou demais')
    await click('Voltar ao menu principal'); expect(menu).toHaveBeenCalledOnce()
    await click('Restaurar configurações gráficas padrão'); expect(restore).toHaveBeenCalledOnce()
  })
  it('reports a real context-loss notification and asynchronous frame errors', async () => {
    simulation.mode = 'context-lost'; await render()
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('perdeu o contexto WebGL')
    simulation.mode = 'ready'; await click('Tentar novamente'); await act(() => vi.dynamicImportSettled())
    await act(() => window.dispatchEvent(new ErrorEvent('error', { error: new Error('Erro no frame') })))
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Erro no frame')
  })
  it('starts the app with legacy preferences without overwriting them automatically', async () => {
    const legacy = JSON.stringify({ ...DEFAULT_SETTINGS, graphicsQuality: 'medium', worldMap: 'matinhos-urbano-expandido', visibilityDistanceMeters: null })
    localStorage.setItem('caicara-settings', legacy)
    await act(() => root.render(<StrictMode><App /></StrictMode>))
    expect(host.textContent).toContain('preferências antigas')
    expect(localStorage.getItem('caicara-settings')).toBe(legacy)
    await click('Iniciar jornada↗'); await act(() => vi.dynamicImportSettled())
    expect(host.querySelector('canvas')).toBeTruthy()
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(host.textContent).toContain('FAIXA URBANA EXPANDIDA')
    expect(localStorage.getItem('caicara-settings')).toBe(legacy)
    localStorage.removeItem('caicara-settings')
  })
})
