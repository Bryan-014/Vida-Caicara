import { VehiclePanel } from './VehiclePanel'
import { beginTeleport, cancelTeleport, destinationFor } from '../../core/world/Teleport'
import type { GameRuntime } from '../../core/input/runtime'
import type { CameraMode } from '../../shared/types/game'
import { sampleTerrainElevation } from '../../core/world/MapData'
import type { MapSector } from '../../core/world/MapData'
import type { RenderDiagnostics } from '../../core/GameWorld'
import type { DiagnosticLayers, DiagnosticPhysics } from '../../core/world/WorldDiagnostics'
import type { FrameSummary } from '../../core/world/FrameBenchmark'
import { memo, useEffect, useMemo, useState } from 'react'
import { URBAN_PILOTS } from '../../core/world/UrbanPilots'
import { CHARACTERS, CHARACTER_ANIMATIONS, type CharacterAnimation } from '../../core/player/CharacterCatalog'
import { MOVEMENT_SCENARIOS, type MovementScenario } from '../../core/world/MovementBenchmark'

export const DebugPanel = memo(function DebugPanel({ runtime, position, sector, mode, renderDiagnostics, frustumCullingEnabled, onFrustumCulling, diagnosticLayers, onDiagnosticLayer, onAllVisualLayers, diagnosticPhysics, onDiagnosticPhysics, diagnosticDpr, onDiagnosticDpr, diagnosticShadowSize, onDiagnosticShadowSize, benchmarkStatus, benchmarkActive, benchmarkSummary, onStartBenchmark, onStartMovementBenchmark, onStartSilentBenchmark, onStopBenchmark, movementScenario, onMovementScenario, onExportBenchmark, visualIntervalMs, onVisualIntervalMs, onFly, onSpeed, onMinimap, onTeleport, onCamera }: {
  runtime: GameRuntime; position: { x: number; y: number; z: number }; sector: MapSector | null; mode: CameraMode; renderDiagnostics?: RenderDiagnostics | null
  frustumCullingEnabled: boolean; onFrustumCulling: (enabled: boolean) => void
  diagnosticLayers: DiagnosticLayers; onDiagnosticLayer: (layer: keyof DiagnosticLayers, enabled: boolean) => void; onAllVisualLayers: (enabled: boolean) => void
  diagnosticPhysics: DiagnosticPhysics; onDiagnosticPhysics: (setting: keyof DiagnosticPhysics, enabled: boolean) => void
  diagnosticDpr: number | null; onDiagnosticDpr: (dpr: number | null) => void
  diagnosticShadowSize: 1024 | 2048 | null; onDiagnosticShadowSize: (size: 1024 | 2048 | null) => void
  benchmarkStatus: string; benchmarkActive: boolean; onStartBenchmark: () => void; onExportBenchmark: () => void
  onStartMovementBenchmark: () => void; onStartSilentBenchmark: () => void; onStopBenchmark: () => void; movementScenario: MovementScenario; onMovementScenario: (scenario: MovementScenario) => void
  benchmarkSummary: { runs: FrameSummary[]; valid: boolean; invalidReason: string; comparable?: boolean; comparisonNote?: string } | null
  visualIntervalMs: number; onVisualIntervalMs: (value: number) => void
  onFly: () => void; onSpeed: (speed: number) => void; onMinimap: (visible: boolean) => void; onTeleport: () => void; onCamera: () => void
}) {
  const [, refresh] = useState(0)
  const [pilotMode, setPilotMode] = useState<'surface' | 'aerial'>('surface')
  const [pilotHeight, setPilotHeight] = useState(15)
  useEffect(() => { const id = window.setInterval(() => refresh(value => value + 1), visualIntervalMs); return () => window.clearInterval(id) }, [visualIntervalMs])
  const historyPoints = useMemo(() => renderDiagnostics?.frameHistory.samples.map((ms, index, all) => `${all.length < 2 ? 0 : index * 239 / (all.length - 1)},${Math.max(0, 70 - Math.min(ms, 160) * .34)}`).join(' ') ?? '', [renderDiagnostics?.frameHistory.samples])
  const changeCollision = (update: () => void) => { update(); refresh(value => value + 1) }
  const exportGraphicState = () => {
    const state = { timestamp: new Date().toISOString(), sector: sector?.id, position, camera: runtime.camera,
      quality: runtime.settings.graphicsQuality, visibilityDistanceMeters: runtime.settings.visibilityDistanceMeters,
      diagnosticDpr, diagnosticShadowSize, frustumCullingEnabled, diagnosticLayers, diagnosticPhysics,
      hlod: { options: runtime.hlod.options, stats: runtime.hlod.stats }, renderDiagnostics,
      streaming: { region: runtime.streaming.region, cell: runtime.streaming.cell, loaded: runtime.streaming.loaded,
        preparing: runtime.streaming.preparing, frozen: runtime.debug.streamingFrozen },
      vehicle: { modelId: runtime.vehicle.modelId, driving: runtime.vehicle.driving, altitude: runtime.vehicle.altitude, agl: runtime.vehicle.agl } }
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = `vida-caicara-grafico-${Date.now()}.json`; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  return <aside className="debug-panel" aria-label="Painel de depuração">
    <header><h2>Depuração</h2><button disabled={runtime.vehicle.driving} onClick={onFly}>{runtime.debug.fly ? 'Desativar voo (F)' : 'Ativar voo (F)'}</button></header>
    <VehiclePanel runtime={runtime}/>
    <section><h3>PERSONAGEM · ANIMAÇÕES</h3><div className="debug-grid">
      <span>Modelo ativo</span><b>{CHARACTERS[runtime.character.model].label}</b>
      <span>Animação / movimento</span><b>{runtime.character.animation} / {runtime.character.movement}</b>
      <span>Velocidade física / reprodução</span><b>{runtime.character.speed.toFixed(2)} m/s / {runtime.character.playback.toFixed(2)}×</b>
      <span>Mistura ativa</span><b>{runtime.character.blend}</b>
      <span>Ossos / triângulos</span><b>{runtime.character.bones} / {runtime.character.triangles.toLocaleString('pt-BR')}</b>
      <span>Animações disponíveis</span><b>{runtime.character.available.join(', ') || 'Carregando'}</b>
    </div>
      {runtime.character.error && <p role="alert">Falha no modelo: {runtime.character.error}</p>}
      <label>Modelo <select aria-label="Modelo do personagem" value={runtime.character.selected} onChange={e => { runtime.character.selected = e.target.value as 'human-3d' | 'procedural'; runtime.character.preview = null; refresh(value => value + 1) }}><option value="human-3d">Human 3D</option><option value="procedural">Caiçara procedural</option></select></label>
      <label>Pré-visualizar animação <select aria-label="Pré-visualizar animação do personagem" value={runtime.character.preview ?? ''} onChange={e => { runtime.character.preview = (e.target.value || null) as CharacterAnimation | null; refresh(value => value + 1) }}><option value="">Seguir movimento real</option>{CHARACTER_ANIMATIONS.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
    </section>
    <section><h3>ESTADO DO MUNDO</h3><div className="debug-grid">
      <span>Setor</span><b>{sector?.id ?? 'Demonstração'}</b>
      <span>Posição X / Y / Z</span><b>{position.x.toFixed(1)} / {position.y.toFixed(1)} / {position.z.toFixed(1)}</b>
      <span>Altitude</span><b>{position.y.toFixed(1)} m</b>
      <span>Voo</span><b className={runtime.debug.fly ? 'debug-active' : ''}>{runtime.debug.fly ? 'ATIVO' : 'desativado'}</b>
      <span>Velocidade</span><b>{runtime.debug.speed}× · {5 * runtime.debug.speed} m/s {runtime.input.sprint && runtime.debug.fly ? '(Shift 2×)' : ''}</b>
    </div><button onClick={exportGraphicState}>Exportar estado gráfico JSON</button></section>
    <section><h3>Território e teleporte</h3>
    {sector?.id === 'litoral-conectado' && <><div className="debug-actions"><label>Modo do piloto <select value={pilotMode} onChange={event => setPilotMode(event.target.value as 'surface' | 'aerial')}><option value="surface">Nível da rua</option><option value="aerial">Aéreo</option></select></label><label>Altura aérea AGL <input type="number" min="5" max="500" step="1" value={pilotHeight} disabled={pilotMode !== 'aerial'} onChange={event => setPilotHeight(Number(event.target.value))} /></label></div><div className="debug-actions">{URBAN_PILOTS.map(pilot => <button key={pilot.id} disabled={runtime.vehicle.driving} onClick={() => {
      try {
        const target = destinationFor(sector, pilot.x, pilot.z, pilotMode === 'surface' ? 'surface' : 'custom', pilotMode === 'surface' ? 1.05 : pilotHeight, position)
        beginTeleport(runtime.teleport, target, performance.now(), { origin: runtime.streaming.region, destination: pilot.region, sector: sector.id })
        runtime.camera.yaw = pilot.yaw; runtime.camera.pitch = pilotMode === 'surface' ? -.08 : -.3
      } catch (error) { runtime.teleport.status = 'failed'; runtime.teleport.message = String(error) }
    }}>{pilot.label} · {pilotMode === 'surface' ? 'rua' : `${pilotHeight} m AGL`}</button>)}</div></>}
    {runtime.streaming.active && <p>Região {runtime.streaming.region} · célula {runtime.streaming.cell}<br/>
      DEM físicos {runtime.terrainReady.size} · geometria reservada {runtime.resources.used.geometries}/{runtime.resources.limits.geometries} · texturas {runtime.resources.used.textures}/{runtime.resources.limits.textures} · colisores {runtime.resources.used.colliders}/{runtime.resources.limits.colliders}<br/>Recursos carregados {runtime.streaming.loaded} · preparação {runtime.streaming.preparing} · descarregados {runtime.streaming.unloaded} · falhas {runtime.streaming.failed}<br/>
      Requisições {runtime.streaming.requests} · heap estimado {(runtime.streaming.estimatedBytes/1048576).toFixed(1)} MiB · seleção/preparação CPU {runtime.streaming.preparationMs.toFixed(2)} ms</p>}<label><input type="checkbox" checked={runtime.raster.enabled} onChange={e=>{runtime.raster.enabled=e.target.checked}}/>Representação rasterizada</label>
    <label><input type="checkbox" defaultChecked={runtime.surfaces.enabled} onChange={e=>{runtime.surfaces.enabled=e.target.checked}}/>Materiais terrestres novos</label><label><input type="checkbox" defaultChecked={runtime.surfaces.masks} onChange={e=>{runtime.surfaces.masks=e.target.checked}}/>Máscara de cobertura sem detalhe</label><p>Cobertura: {runtime.surfaces.textures} texturas · VRAM estimada {(runtime.surfaces.estimatedBytes/1048576).toFixed(1)} MiB · {runtime.surfaces.materials} materiais terrestres · preparo CPU {runtime.surfaces.preparationMs.toFixed(1)} ms</p><p>Tiles {runtime.raster.active} · cache {runtime.raster.ready.size} · {runtime.raster.resolution}px · estimativa {(runtime.raster.estimatedBytes/1048576).toFixed(1)} MiB</p><p>LOD 3–4 · carga acumulada {runtime.raster.loadMs.toFixed(0)} ms · {runtime.raster.status}</p>
    <button onClick={()=>{runtime.teleport.openMap=true;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}))}}>Abrir mapa para teleporte</button>
    <p>{runtime.teleport.status} · {runtime.teleport.message} · preparação {runtime.teleport.preparationMs.toFixed(1)} ms<br/>Origem {runtime.teleport.originRegion||'—'} · destino {runtime.teleport.destinationRegion||'—'} · setor {runtime.teleport.sectorId||'—'}<br/>Etapa {runtime.teleport.stage||'—'} · páginas solicitadas {runtime.teleport.pagesRequested}/{runtime.teleport.pagesNeeded} · carregadas {runtime.teleport.pagesReady}/{runtime.teleport.pagesNeeded} · aguardando preparo {runtime.teleport.waitingPreparation} · DEM {runtime.teleport.demReady}/{runtime.teleport.demNeeded} · colisores {runtime.teleport.collidersReady}/{runtime.teleport.collidersNeeded}<br/>Último progresso {runtime.teleport.started?((performance.now()-runtime.teleport.lastProgress)/1000).toFixed(1):'0'} s · orçamento {runtime.teleport.budgetLimited?'limitando preparação':'disponível'}{runtime.teleport.failureReason&&<> · falha {runtime.teleport.failureReason}</>}</p>
    {runtime.teleport.destination && <p>Destino X/Z {runtime.teleport.destination.x.toFixed(1)} / {runtime.teleport.destination.z.toFixed(1)} · Y {runtime.teleport.destination.y.toFixed(1)} m</p>}
    <button disabled={!['preparing','ready'].includes(runtime.teleport.status)} onClick={()=>cancelTeleport(runtime.teleport)}>Cancelar teleporte</button>
    <button disabled={runtime.vehicle.driving || !runtime.teleport.previous || ['preparing','ready'].includes(runtime.teleport.status)} onClick={()=>{
      const p=runtime.teleport.previous;if(!p||!sector)return
      try { const target=destinationFor(sector,p.x,p.z,p.fly?'keep':'surface',1.05,p);beginTeleport(runtime.teleport,target,performance.now(),{origin:runtime.teleport.destinationRegion,destination:runtime.teleport.originRegion,sector:sector.id}) }
      catch(e){runtime.teleport.message=(e as Error).message;runtime.teleport.status='failed'}
    }}>Retornar ao ponto anterior</button></section>
    <section><h3>HLOD · EDIFICAÇÕES</h3>
      <label>Representação das edificações <select aria-label="Representação das edificações" value={runtime.hlod.options.mode} onChange={e => { runtime.hlod.options.mode = e.target.value as typeof runtime.hlod.options.mode; refresh(v => v + 1) }}><option value="original">Original</option><option value="incremental">Incremental: estrutura e detalhes</option><option value="structure">Somente estrutura</option></select></label>
      <label>Fonte piloto das edificações <select aria-label="Fonte piloto das edificações" value={runtime.hlod.options.dataMode} onChange={e => {
        runtime.hlod.options.dataMode = e.target.value as typeof runtime.hlod.options.dataMode
        try { sessionStorage.setItem('buildingDataMode', runtime.hlod.options.dataMode) } catch { /* Optional diagnostic preference. */ }
        refresh(v => v + 1)
      }}><option value="json">JSON atual</option><option value="binary">VCBS1 no worker</option><option value="mesh">Malha offline piloto</option></select></label>
      <p>Páginas piloto 1_1–1_4 e 6_41; a fonte escolhida vale nas próximas páginas carregadas. Reinicie a partida para comparação A/B.</p>
      {runtime.streaming.pilot && <p>Piloto {runtime.streaming.pilot.source} · {(runtime.streaming.pilot.bytes / 1024).toFixed(1)} KiB · leitura {runtime.streaming.pilot.readMs.toFixed(1)} ms · descompressão {runtime.streaming.pilot.inflateMs.toFixed(1)} ms · validação/decode {runtime.streaming.pilot.decodeMs.toFixed(1)} ms · total {runtime.streaming.pilot.totalMs.toFixed(1)} ms{runtime.streaming.pilot.fallback ? ` · fallback: ${runtime.streaming.pilot.fallback}` : ''}</p>}
      {runtime.streaming.pilotTotals && <p>Piloto acumulado: {runtime.streaming.pilotTotals.pages} páginas · {runtime.streaming.pilotTotals.meshGroups} grupos de malha · {(runtime.streaming.pilotTotals.bytes / 1024).toFixed(1)} KiB recebidos · {(runtime.streaming.pilotTotals.transferBytes / 1024).toFixed(1)} KiB em buffers transferíveis · leitura {runtime.streaming.pilotTotals.readMs.toFixed(1)} ms · inflate {runtime.streaming.pilotTotals.inflateMs.toFixed(1)} ms · decode {runtime.streaming.pilotTotals.decodeMs.toFixed(1)} ms · {runtime.streaming.pilotTotals.fallbacks} fallback(s)</p>}
      <p>Integrações de grupos com buffers offline nesta sessão: {runtime.streaming.pilotMeshIntegrations ?? 0}</p>
      <label>Cadência de publicação (experimento) <select aria-label="Cadência de publicação" value={runtime.debug.publicationIntervalSeconds} onChange={e => { runtime.debug.publicationIntervalSeconds = Number(e.target.value); refresh(v => v + 1) }}><option value={0.25}>0,25 s</option><option value={0.5}>0,5 s</option><option value={1}>1 s padrão</option><option value={2}>2 s</option></select></label>
      {runtime.streaming.publication && <p>Publicações {runtime.streaming.publication.count} · composição {runtime.streaming.publication.composeMs.toFixed(1)} ms · render→layout {runtime.streaming.publication.commits} / {runtime.streaming.publication.commitMs.toFixed(1)} ms acumulados · máximo {runtime.streaming.publication.maxCommitMs.toFixed(1)} ms</p>}
      {runtime.streaming.deltaStats && <p>Deltas residentes: +{runtime.streaming.deltaStats.added} / −{runtime.streaming.deltaStats.removed} · último lote {runtime.streaming.deltaStats.lastBatch} recursos em {runtime.streaming.deltaStats.lastCells} células</p>}
      <div className="debug-layer-grid">{([
        ['legacy', 'Comparar representação anterior'], ['relevance', 'Seleção por relevância'],
        ['screenSize', 'Seleção por tamanho aparente'], ['regions', 'Colorir regiões LOD'], ['landmarks', 'Destacar landmarks'],
      ] as const).map(([key, label]) => <label key={key}><input type="checkbox" checked={runtime.hlod.options[key]} onChange={e => { runtime.hlod.options[key] = e.target.checked }} />{label}</label>)}</div>
      <p>Controles temporários da sessão. Fechar F3 mantém a comparação e permite coletar sem o painel.</p>
      <div className="debug-actions">{[100, 500, 1000, 3000].map(altitude => <button key={altitude} disabled={runtime.vehicle.driving} onClick={() => {
        runtime.debug.fly = true
        runtime.debug.teleportPosition = [position.x, (sampleTerrainElevation(sector?.terrain, position.x, -position.z) ?? 0) + altitude, position.z]
        runtime.debug.teleportRequest++
      }}>Voo {altitude} m AGL</button>)}
      <button onClick={() => { runtime.camera.pitch = (runtime.mode === 'first-person' ? -1 : 1) * (Math.PI / 2 - 0.01) }}>Olhar para baixo</button>
      <button onClick={() => { runtime.camera.pitch = 0 }}>Olhar horizonte</button></div>
      <div className="debug-grid">
        <span>Total / candidatas avaliadas</span><b>{runtime.hlod.stats.total} / {runtime.hlod.stats.candidates}</b>
        <span>Representadas LOD 0 / 1 / 2 / 3</span><b>{runtime.hlod.stats.lods.slice(0, 4).join(' / ')}</b>
        <span>Descartadas distância / frustum</span><b>{runtime.hlod.stats.distance} / {runtime.hlod.stats.frustum}</b>
        <span>Descartadas relevância / pixels</span><b>{runtime.hlod.stats.relevance} / {runtime.hlod.stats.screen}</b>
        <span>Landmarks / proxies / grupos</span><b>{runtime.hlod.stats.landmarks} / {runtime.hlod.stats.proxies} / {runtime.hlod.stats.groups}</b>
        <span>Atualização HLOD</span><b>{runtime.hlod.stats.updateMs.toFixed(2)} ms CPU</b>
        <span>Construção HLOD acumulada</span><b>{runtime.hlod.stats.buildMs.toFixed(2)} ms CPU</b>
        <span>Estrutura / detalhes construídos</span><b>{runtime.hlod.stats.structureBuilds} / {runtime.hlod.stats.detailBuilds}</b>
        <span>Acertos de cache estrutura / detalhes</span><b>{runtime.hlod.stats.structureHits} / {runtime.hlod.stats.detailHits}</b>
        <span>Descartes estrutura / detalhes</span><b>{runtime.hlod.stats.structureDisposals} / {runtime.hlod.stats.detailDisposals}</b>
        <span>Integração de matrizes acumulada</span><b>{runtime.hlod.stats.matrixMs.toFixed(2)} ms CPU</b>
        <span>Transições acumuladas</span><b>{runtime.hlod.stats.transitions}</b>
      </div>
      <p>Edificações são feições individuais; proxies são agregados. Malhas instanciadas compartilham draw calls. Contagens são elegíveis, antes do descarte nativo Three.js.</p>
    </section>
    <section><h3>CONTROLES</h3><div className="debug-actions">
      <button onClick={onCamera}>Câmera: {mode === 'third-person' ? '3ª' : '1ª'}</button>
      <button aria-pressed={frustumCullingEnabled} onClick={() => onFrustumCulling(!frustumCullingEnabled)}>Frustum por células: {frustumCullingEnabled ? 'ligado' : 'desligado'}</button>
      <button disabled={runtime.vehicle.driving} onClick={onTeleport}>Voltar ao spawn</button>
      <button onClick={() => onMinimap(!runtime.debug.minimapVisible)}>{runtime.debug.minimapVisible ? 'Ocultar minimapa' : 'Mostrar minimapa'}</button>
    </div>
    <label>Velocidade <b>{runtime.debug.speed}× · {5 * runtime.debug.speed} m/s</b><input aria-label="Multiplicador de velocidade de voo" type="range" min="1" max="50" step="1" value={runtime.debug.speed} onChange={(event) => onSpeed(Number(event.target.value))} /></label>
    <div className="debug-speed-presets">{[1, 2, 5, 10, 25, 50].map((speed) => <button key={speed} aria-pressed={runtime.debug.speed === speed} onClick={() => onSpeed(speed)}>{speed}×</button>)}<button onClick={() => onSpeed(1)}>Padrão</button></div>
    <p>W A S D: deslocar · Espaço: subir · Ctrl: descer · Shift: 2× · Mouse: orientar</p>
    {runtime.debug.fly && <p>Ao desligar o voo, a física é restaurada e o personagem retorna ao spawn seguro.</p>}
    </section>
    <section><h3>COLISÕES · DIAGNÓSTICO</h3>
      <label><input type="checkbox" checked={runtime.debug.collisionView} onChange={e => changeCollision(() => { runtime.debug.collisionView = e.target.checked })}/>Visualizar colisões</label>
      <div className="debug-layer-grid">{([['terrain','Terreno'],['building','Edificações'],['player','Personagem'],['infrastructure','Infraestrutura'],['safety','Segurança']] as const).map(([key,label]) => <label key={key}><input type="checkbox" checked={runtime.debug.collisionCategories[key]} onChange={e => changeCollision(() => { runtime.debug.collisionCategories[key] = e.target.checked })}/>{label}</label>)}</div>
      <label>Alcance {runtime.debug.collisionRange} m <input aria-label="Alcance das colisões" type="range" min="20" max="600" step="20" value={runtime.debug.collisionRange} onChange={e => changeCollision(() => { runtime.debug.collisionRange = Number(e.target.value) })}/></label>
      <div className="debug-layer-grid">{([['showBlockBounds','Blocos DEM'],['showCellBounds','Células'],['showSectorBounds','Setor']] as const).map(([key,label]) => <label key={key}><input type="checkbox" checked={runtime.debug[key]} onChange={e => changeCollision(() => { runtime.debug[key] = e.target.checked })}/>{label}</label>)}</div>
      <div className="debug-actions"><button onClick={() => { runtime.debug.diagnoseRevision++; refresh(value => value + 1) }}>Diagnosticar obstáculo à frente</button><button disabled={!runtime.debug.collisionReport} onClick={() => void navigator.clipboard.writeText(runtime.debug.collisionReport)}>Copiar diagnóstico de colisão</button></div>
      {runtime.debug.collisionReport && <textarea aria-label="Diagnóstico de colisão" readOnly value={runtime.debug.collisionReport} rows={12} style={{width:'100%',resize:'vertical'}}/>}
      <p>Contornos físicos são calculados apenas com esta visualização ativa. O diagnóstico lança um raio de 5 m à frente e inclui bloqueios de streaming.</p>
    </section>
    <section><h3>CAPTURA A/B · 3 REPETIÇÕES</h3>
      <label>Cenário de movimento <select value={movementScenario} disabled={benchmarkActive} onChange={event => onMovementScenario(event.target.value as MovementScenario)}>{Object.entries(MOVEMENT_SCENARIOS).map(([key, value]) => <option key={key} value={key}>{value.label} · {value.seconds} s</option>)}</select></label>
      <div className="debug-actions"><button disabled={benchmarkActive} onClick={onStartMovementBenchmark}>Iniciar percurso automatizado</button><button disabled={benchmarkActive} onClick={onStartSilentBenchmark}>Capturar com F3 oculto</button><button disabled={!benchmarkActive} onClick={onStopBenchmark}>Interromper</button></div>
      <label>Atualização visual F3 <select aria-label="Intervalo visual do F3" value={visualIntervalMs} onChange={event => onVisualIntervalMs(Number(event.target.value))}><option value={500}>0,5 s</option><option value={1000}>1 s</option><option value={2000}>2 s</option></select></label>
      <p>O cenário aplica os controles reais. Posicione o personagem no corredor desejado; entre no carro para condução ou no helicóptero e estabeleça a altitude para voo. O percurso segue a direção atual.</p>
      <button disabled={benchmarkActive} onClick={onStartBenchmark}>{benchmarkActive ? benchmarkStatus : 'Iniciar benchmark · 5 s + 30 s × 3'}</button>
      {benchmarkStatus && !benchmarkActive && <p>{benchmarkStatus}</p>}
      {benchmarkSummary && <div className="debug-grid">
        <span>Mapa</span><b>{sector?.id ?? 'Demonstração'}</b>
        <span>Estado</span><b>{benchmarkSummary.valid ? 'válido' : `inválido: ${benchmarkSummary.invalidReason}`}</b>
        {benchmarkSummary.comparisonNote && <><span>Comparação</span><b>{benchmarkSummary.comparisonNote}</b></>}
        {benchmarkSummary.runs.map((run, index) => <div className="debug-grid" key={index}>
          <span>Repetição {index + 1} · frames / FPS</span><b>{run.frames} / {run.fps.toFixed(1)}</b>
          <span>Frame médio / P95 / P99</span><b>{run.meanMs.toFixed(1)} / {run.p95Ms.toFixed(1)} / {run.p99Ms.toFixed(1)} ms</b>
          <span>Draw calls / triângulos</span><b>{run.drawCalls?.toFixed(1) ?? '—'} / {run.triangles?.toFixed(0) ?? '—'}</b>
        </div>)}
      </div>}
      {benchmarkSummary && <button onClick={onExportBenchmark}>Exportar JSON com timestamps</button>}
      <p>Três repetições: 5 s de aquecimento e 30 s de medição. Aba visível, mesmo percurso, câmera e preset.</p>
    </section>
    <section><h3>DIAGNÓSTICO DE CAMADAS</h3>
      <label><input type="checkbox" checked={runtime.debug.streamingFrozen} onChange={event => { runtime.debug.streamingFrozen = event.target.checked; refresh(value => value + 1) }} />Congelar streaming na região carregada (teste)</label>
      <label><input type="checkbox" checked={diagnosticLayers.roadsDetailed} onChange={event => onDiagnosticLayer('roadsDetailed', event.target.checked)} />Infraestrutura viária detalhada (comparar A/B)</label>
      <div className="debug-layer-grid">{([['roadTextures', 'Texturas viárias'], ['roadSidewalks', 'Calçadas'], ['roadCurbs', 'Meios-fios'], ['roadMarkings', 'Sinalização horizontal'], ['roadJunctions', 'Superfícies de cruzamento']] as const).map(([key, label]) => <label key={key}><input type="checkbox" checked={diagnosticLayers[key]} onChange={event => onDiagnosticLayer(key, event.target.checked)} />{label}</label>)}</div>
      <div className="debug-actions"><button onClick={() => onAllVisualLayers(false)}>Todas as camadas visuais desligadas</button><button onClick={() => onAllVisualLayers(true)}>Restaurar camadas visuais</button></div>
      <div className="debug-layer-grid">
        {([['buildings', 'Edifícios'], ['roads', 'Vias'], ['vegetation', 'Vegetação'], ['terrain', 'Terreno visual'], ['water', 'Água'], ['greenAreas', 'Cobertura territorial'], ['pois', 'POIs'], ['shadows', 'Sombras']] as const).map(([key, label]) => <label key={key}><input type="checkbox" checked={diagnosticLayers[key]} onChange={(event) => onDiagnosticLayer(key, event.target.checked)} />{label}</label>)}
      </div>
      <p>Os toggles visuais mantêm as malhas e colliders montados. No mapa demonstrativo, os controles de camada escondem o conjunto visual como um todo.</p>
      <h3>FÍSICA · TESTE TEMPORÁRIO</h3>
      <div className="debug-layer-grid">
        <label><input type="checkbox" checked={diagnosticPhysics.buildingColliders} onChange={(event) => onDiagnosticPhysics('buildingColliders', event.target.checked)} />Colliders de edifícios ativos</label>
        <label><input type="checkbox" checked={diagnosticPhysics.terrainCollider} onChange={(event) => onDiagnosticPhysics('terrainCollider', event.target.checked)} />Collider DEM ativo</label>
        <label><input type="checkbox" checked={!diagnosticPhysics.simulationPaused} onChange={(event) => onDiagnosticPhysics('simulationPaused', !event.target.checked)} />Simulação Rapier ativa</label>
      </div>
      <p>Use parado e em área segura; desativar o DEM pode acionar o retorno de segurança do personagem. As opções voltam ao padrão ao fechar o F3 ou sair da partida.</p>
      <label>Pixel ratio de diagnóstico <select aria-label="Pixel ratio de diagnóstico" value={diagnosticDpr ?? 'preset'} onChange={(event) => onDiagnosticDpr(event.target.value === 'preset' ? null : Number(event.target.value))}><option value="preset">Preset atual</option><option value="0.5">DPR 0,5 (isolamento GPU)</option><option value="1">DPR 1</option><option value="1.25">DPR 1,25</option><option value="1.5">DPR 1,5</option></select></label>
      <label>Resolução do shadow map <select aria-label="Resolução do shadow map" value={diagnosticShadowSize ?? 'preset'} onChange={(event) => onDiagnosticShadowSize(event.target.value === 'preset' ? null : Number(event.target.value) as 1024 | 2048)}><option value="preset">Preset atual</option><option value="1024">1.024</option><option value="2048">2.048</option></select></label>
      <p>Compare uma opção por vez. Mantenha jogador/câmera parados; ocultar camada mantém seus colliders ativos.</p>
    </section>
    {renderDiagnostics && <section><h3>RENDERIZAÇÃO · janela de 0,5 s</h3><div className="debug-grid">
      <span>FPS instantâneo / frame instantâneo</span><b>{renderDiagnostics.instantFps.toFixed(0)} / {renderDiagnostics.instantFrameMs.toFixed(1)} ms</b>
      <span>Frame P50 / P95 / P99 (30 s)</span><b>{renderDiagnostics.frameHistory.p50Ms.toFixed(1)} / {renderDiagnostics.frameHistory.p95Ms.toFixed(1)} / {renderDiagnostics.frameHistory.p99Ms.toFixed(1)} ms</b>
      <span>FPS 1% low / 0,1% low</span><b>{renderDiagnostics.frameHistory.low1Fps.toFixed(1)} / {renderDiagnostics.frameHistory.low01Fps.toFixed(1)}</b>
      <span>Frames &gt;33 / &gt;50 / &gt;100 / &gt;250 ms</span><b>{renderDiagnostics.frameHistory.over33Ms} / {renderDiagnostics.frameHistory.over50Ms} / {renderDiagnostics.frameHistory.over100Ms} / {renderDiagnostics.frameHistory.over250Ms}</b>
      <span>Maior intervalo (30 s)</span><b>{renderDiagnostics.frameHistory.maxMs.toFixed(1)} ms</b>
      <span>Velocidade / altitude / heap JS</span><b>{renderDiagnostics.playerSpeedKmh.toFixed(0)} km/h / {renderDiagnostics.playerAltitude.toFixed(0)} m / {renderDiagnostics.heapMiB?.toFixed(1) ?? '—'} MiB</b>
      <span>Workers · pendentes / concluídos / CPU / buffers</span><b>{renderDiagnostics.workers.pending} / {renderDiagnostics.workers.completed} / {renderDiagnostics.workers.cpuMs.toFixed(0)} ms / {(renderDiagnostics.workers.transferredBytes/1048576).toFixed(1)} MiB</b>
      <span>Workers · criados / encerrados / cancelados / descartados</span><b>{renderDiagnostics.workers.created} / {renderDiagnostics.workers.terminated} / {renderDiagnostics.workers.cancelled} / {renderDiagnostics.workers.discarded}</b>
      <span>Workers · espera média / postMessage total</span><b>{(renderDiagnostics.workers.queueWaitMs / Math.max(1, renderDiagnostics.workers.queueStarts)).toFixed(1)} / {renderDiagnostics.workers.postMessageMs.toFixed(1)} ms</b>
      <span>DEM para workers · base / blocos / bytes estimados</span><b>{renderDiagnostics.workers.terrainBaseSends} / {renderDiagnostics.workers.terrainTileSends} / {(renderDiagnostics.workers.terrainBytesEstimated / 1048576).toFixed(1)} MiB</b>
      <span>FPS méd / mín</span><b>{renderDiagnostics.fpsAverage.toFixed(0)} / {renderDiagnostics.fpsMinimum.toFixed(0)}</b>
      <span>Frame médio / P95 / máx</span><b>{renderDiagnostics.frameTimeMs.toFixed(1)} / {renderDiagnostics.frameTimeP95Ms.toFixed(1)} / {renderDiagnostics.frameTimeMaxMs.toFixed(1)} ms</b>
      <span>Draw calls / frame</span><b>{renderDiagnostics.drawCallsPerFrame.toFixed(1)} <small>({renderDiagnostics.drawCalls} na janela)</small></b>
      <span>Triângulos / frame</span><b>{Math.round(renderDiagnostics.trianglesPerFrame).toLocaleString()} <small>({renderDiagnostics.triangles.toLocaleString()} na janela)</small></b>
      <span>Pontos / frame</span><b>{Math.round(renderDiagnostics.pointsPerFrame).toLocaleString()} <small>({renderDiagnostics.points.toLocaleString()} na janela)</small></b>
      <span>Geometrias / texturas</span><b>{renderDiagnostics.geometries} / {renderDiagnostics.textures}</b>
      <span>Células P / M / D</span><b>{renderDiagnostics.cellsNear} / {renderDiagnostics.cellsMid} / {renderDiagnostics.cellsFar}</b>
      <span>Células total / dentro / parcial / fora</span><b>{renderDiagnostics.cellsTotal} / {renderDiagnostics.cellsInsideFrustum} / {renderDiagnostics.cellsPartialFrustum} / {renderDiagnostics.cellsOutsideFrustum}</b>
      <span>Descartadas frustum / distância</span><b>{renderDiagnostics.cellsCulledByFrustum} / {renderDiagnostics.cellsDistanceCulled} ({renderDiagnostics.cellsTotal ? (renderDiagnostics.cellsCulled / renderDiagnostics.cellsTotal * 100).toFixed(0) : '0'}% removidas)</b>
      <span>Edifícios elegíveis para desenho</span><b>{renderDiagnostics.buildingsVisible.toLocaleString()}</b>
      <span>Edifícios fora do frustum / distância</span><b>{renderDiagnostics.buildingsFrustumCulled.toLocaleString()} / {renderDiagnostics.buildingsDistanceCulled.toLocaleString()}</b>
      <span>Atualização frustum / LOD</span><b>{renderDiagnostics.visibilityUpdateMs.toFixed(2)} / {renderDiagnostics.lodUpdateMs.toFixed(2)} ms CPU</b>
      <span>Atualizações React de visibilidade (acumuladas)</span><b>{renderDiagnostics.reactVisibilityUpdates}</b>
      <span>Setor JSON · rede / corpo / parse</span><b>{renderDiagnostics.responseMs.toFixed(1)} / {renderDiagnostics.bodyReadMs.toFixed(1)} / {renderDiagnostics.jsonParseMs.toFixed(1)} ms</b>
      <span>JSON / árvores / particionamento</span><b>{(renderDiagnostics.jsonBytes / 1024 / 1024).toFixed(2)} MiB / {renderDiagnostics.vegetationGenerationMs.toFixed(1)} / {renderDiagnostics.partitionMs.toFixed(1)} ms CPU</b>
      <span>Construção geométrica acumulada · edifícios ({renderDiagnostics.buildingGeometryBuilds})</span><b>{renderDiagnostics.buildingGeometryMs.toFixed(1)} ms CPU</b>
      <span>Construção geométrica acumulada · vias ({renderDiagnostics.roadGeometryBuilds})</span><b>{renderDiagnostics.roadGeometryMs.toFixed(1)} ms CPU</b>
      <span>CPU envio de comandos render</span><b>{renderDiagnostics.cpuRenderSubmitMs.toFixed(2)} ms/frame</b>
      <span>CPU Player / camera (useFrame, média)</span><b>{renderDiagnostics.playerUpdateMs.toFixed(3)} / {renderDiagnostics.cameraUpdateMs.toFixed(3)} ms</b>
      <span>GPU · timer query</span><b>{renderDiagnostics.gpuTimerSupported ? renderDiagnostics.gpuRenderMs === null ? 'aguardando amostras' : `${renderDiagnostics.gpuRenderMs.toFixed(2)} ms/frame` : 'EXT_disjoint_timer_query_webgl2 indisponível'}</b>
      <span>Long Tasks</span><b>{renderDiagnostics.longTaskSupported ? `${renderDiagnostics.longTaskCount} · ${renderDiagnostics.longTaskTotalMs.toFixed(1)} ms (máx ${renderDiagnostics.longTaskMaxMs.toFixed(1)} ms)` : 'PerformanceObserver/longtask indisponível'}</b>
      <span>Rapier · corpos ativos / total</span><b>{renderDiagnostics.enabledRigidBodies} / {renderDiagnostics.rigidBodies}</b>
      <span>Rapier · colliders ativos / total</span><b>{renderDiagnostics.enabledColliders} / {renderDiagnostics.colliders}</b>
      <span>Sombras · projetores / receptores (malhas)</span><b>{renderDiagnostics.shadowCasters} / {renderDiagnostics.shadowReceivers}</b>
      <span>DPR efetivo</span><b>{renderDiagnostics.pixelRatio.toFixed(2)}</b>
      <span>Frustum por células</span><b>{renderDiagnostics.frustumCullingEnabled ? 'ligado' : 'desligado'}</b>
      <span>Células com colisão</span><b>{renderDiagnostics.collisionCells}</b>
      <span>Visibilidade / far plane</span><b>{renderDiagnostics.configuredDistance} / {renderDiagnostics.maxCameraDistance} m</b>
      <span>Dimensão da célula</span><b>{renderDiagnostics.cellSizeMeters} m</b>
    </div><svg viewBox="0 0 240 70" width="100%" height="70" role="img" aria-label="Histórico dos últimos 240 tempos de frame; linha amarela: 33 ms, vermelha: 100 ms" preserveAspectRatio="none" style={{ background: '#151b24' }}>
      <line x1="0" x2="240" y1="59" y2="59" stroke="#e6bf62" strokeWidth="1" /><line x1="0" x2="240" y1="36" y2="36" stroke="#e67870" strokeWidth="1" />
      <polyline fill="none" stroke="#7bd5cb" strokeWidth="1.5" points={historyPoints} />
    </svg>
    {renderDiagnostics.frameHistory.spike && <p>Último pico: {renderDiagnostics.frameHistory.spike.ms.toFixed(0)} ms · {renderDiagnostics.frameHistory.spike.event ?? 'evento interno não identificado'} {renderDiagnostics.frameHistory.spike.cell ?? ''} {renderDiagnostics.frameHistory.spike.eventMs?.toFixed(1) ?? ''} ms</p>}
    </section>}
  </aside>
})
