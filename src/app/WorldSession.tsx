import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentProps, type ErrorInfo, type ReactNode } from 'react'
import type { GameWorld } from '../core/GameWorld'
import { WORLD_STAGES, WORLD_STARTUP_TIMEOUT_MS, type WorldStage } from '../core/world/WorldStartup'
import { LoadingScreen } from '../interface/loading/LoadingScreen'

type WorldProps = ComponentProps<typeof GameWorld>
type SessionProps = WorldProps & { onMenu: () => void; onRestoreGraphics: () => void; onReadyChange: (ready: boolean) => void }

export class WorldErrorBoundary extends Component<{ children: ReactNode; onError: (error: Error, info?: ErrorInfo) => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Vida Caiçara] Falha na árvore do mundo', error, info.componentStack)
    this.props.onError(error, info)
  }
  render() { return this.state.failed ? null : this.props.children }
}

export function WorldSession(props: SessionProps) {
  const [attempt, setAttempt] = useState(0)
  return <WorldAttempt key={`${props.worldMap}:${attempt}`} {...props} onRetry={() => setAttempt((value) => value + 1)} />
}

function WorldAttempt({ onMenu, onRestoreGraphics, onReadyChange, onRetry, ...props }: SessionProps & { onRetry: () => void }) {
  // A rejected lazy import must also be recreated when the player retries.
  const [LazyWorld] = useState(() => lazy(() => import('../core/GameWorld').then(({ GameWorld }) => ({ default: GameWorld }))))
  const [stage, setStage] = useState<WorldStage>('module')
  const stageRef = useRef<WorldStage>('module')
  const [error, setError] = useState<Error | null>(null)
  const [showLoading, setShowLoading] = useState(true)
  const failed = useRef(false)
  const [componentStack, setComponentStack] = useState('')
  const reportStage = useCallback((next: WorldStage) => {
    if (failed.current) return
    const stages = Object.keys(WORLD_STAGES)
    if (stages.indexOf(next) < stages.indexOf(stageRef.current)) return
    stageRef.current = next
    setStage(next)
    if (next === 'ready') onReadyChange(true)
  }, [onReadyChange])
  const reportError = useCallback((cause: unknown, info?: ErrorInfo) => {
    if (failed.current) return
    failed.current = true
    const failure = cause instanceof Error ? cause : new Error(String(cause))
    console.error('[Vida Caiçara] Inicialização/execução interrompida', { stage: stageRef.current, map: props.worldMap, quality: props.quality }, failure)
    setError(failure)
    if (info) setComponentStack(info.componentStack ?? '')
    onReadyChange(false)
    document.exitPointerLock?.()
  }, [onReadyChange, props.worldMap, props.quality])

  useEffect(() => {
    onReadyChange(false)
    props.onSectorChange?.(null)
  }, [onReadyChange, props.onSectorChange])
  useEffect(() => {
    // Frame callbacks and asynchronous errors are outside React error boundaries.
    const onError = (event: ErrorEvent) => reportError(event.error ?? new Error(event.message || 'Falha no código do jogo.'))
    const onRejection = (event: PromiseRejectionEvent) => reportError(event.reason)
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [reportError])
  useEffect(() => {
    if (stage === 'ready' || error) return
    const timer = window.setTimeout(() => reportError(new Error(`O carregamento demorou demais na etapa: ${WORLD_STAGES[stage]}. Verifique a conexão e tente novamente.`)), WORLD_STARTUP_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [stage, error, reportError])
  useEffect(() => {
    if (stage !== 'ready' || error) return
    const timer = window.setTimeout(() => setShowLoading(false), 600)
    return () => window.clearTimeout(timer)
  }, [stage, error])

  return <>
    {!error && <WorldErrorBoundary onError={reportError}><Suspense fallback={null}>
      <LazyWorld {...props} onStage={reportStage} onFailure={reportError} />
    </Suspense></WorldErrorBoundary>}
    {!error && showLoading && <LoadingScreen stage={stage} closing={stage==='ready'} onMenu={onMenu}/>}
    {error && <div className="world-startup" role="alert" aria-live="polite">
      <section className="panel">
        <span className="eyebrow">VIDA CAIÇARA · {error ? 'CARREGAMENTO INTERROMPIDO' : 'PREPARANDO SUA JORNADA'}</span>
        <h2>{error ? 'Não foi possível abrir o mundo' : 'Preparando o mundo…'}</h2>
        <p>Etapa: {WORLD_STAGES[stage]}</p>
        {error && <><p>O jogo encontrou uma falha. Você pode tentar novamente ou restaurar a qualidade gráfica padrão.</p><details><summary>Detalhes do erro</summary><p>{error.message}</p>{(import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV && <pre>{error.stack}{componentStack}</pre>}</details><button className="text-button" onClick={() => navigator.clipboard.writeText(JSON.stringify({ message:error.message,stack:error.stack,componentStack,stage:stageRef.current,map:props.worldMap,quality:props.quality,cell:props.runtime.streaming.cell,roadReady:[...props.runtime.streaming.roadReady],streaming:{loaded:props.runtime.streaming.loaded,preparing:props.runtime.streaming.preparing,requests:props.runtime.streaming.requests,lastEvent:props.runtime.streaming.lastEvent},colliderCells:[...props.runtime.teleport.collisionCells],time:new Date().toISOString()},null,2))}>Copiar relatório de erro</button></>}
        {error && <button className="primary-button" onClick={onRetry}>Tentar novamente</button>}
        <button className="text-button" onClick={onMenu}>Voltar ao menu principal</button>
        {error && <button className="text-button" onClick={() => { onRestoreGraphics(); onRetry() }}>Restaurar configurações gráficas padrão</button>}
      </section>
    </div>}
  </>
}
