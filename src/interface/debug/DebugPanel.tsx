import { VehiclePanel } from './VehiclePanel'
import { beginTeleport, cancelTeleport, destinationFor } from '../../core/world/Teleport'
import type { GameRuntime } from '../../core/input/runtime'
import type { CameraMode } from '../../shared/types/game'
import { sampleTerrainElevation } from '../../core/world/MapData'
import type { MapSector } from '../../core/world/MapData'
import type { RenderDiagnostics } from '../../core/GameWorld'
import { BENCHMARK_TARGET_SAMPLE_COUNT, type DiagnosticLayers, type DiagnosticPhysics } from '../../core/world/WorldDiagnostics'
import { useEffect, useState } from 'react'

export function DebugPanel({ runtime, position, sector, mode, renderDiagnostics, frustumCullingEnabled, onFrustumCulling, diagnosticLayers, onDiagnosticLayer, onAllVisualLayers, diagnosticPhysics, onDiagnosticPhysics, diagnosticDpr, onDiagnosticDpr, diagnosticShadowSize, onDiagnosticShadowSize, benchmarkStatus, benchmarkActive, benchmarkSummary, onStartBenchmark, onFly, onSpeed, onMinimap, onTeleport, onCamera }: {
  runtime: GameRuntime; position: { x: number; y: number; z: number }; sector: MapSector | null; mode: CameraMode; renderDiagnostics?: RenderDiagnostics | null
  frustumCullingEnabled: boolean; onFrustumCulling: (enabled: boolean) => void
  diagnosticLayers: DiagnosticLayers; onDiagnosticLayer: (layer: keyof DiagnosticLayers, enabled: boolean) => void; onAllVisualLayers: (enabled: boolean) => void
  diagnosticPhysics: DiagnosticPhysics; onDiagnosticPhysics: (setting: keyof DiagnosticPhysics, enabled: boolean) => void
  diagnosticDpr: number | null; onDiagnosticDpr: (dpr: number | null) => void
  diagnosticShadowSize: 1024 | 2048 | null; onDiagnosticShadowSize: (size: 1024 | 2048 | null) => void
  benchmarkStatus: string; benchmarkActive: boolean; onStartBenchmark: () => void
  benchmarkSummary: { repetitions: number; sampleCounts: number[]; sufficientSamples: boolean; fpsMean: number; fpsRange: [number, number]; frameTimeMean: number; frameTimeP95: number; gpuMean: number | null; cpuSubmitMean: number; drawCalls: number; triangles: number; colliders: number } | null
  onFly: () => void; onSpeed: (speed: number) => void; onMinimap: (visible: boolean) => void; onTeleport: () => void; onCamera: () => void
}) {
  const [, refresh] = useState(0)
  useEffect(() => { const id = window.setInterval(() => refresh(value => value + 1), 500); return () => window.clearInterval(id) }, [])
  const changeCollision = (update: () => void) => { update(); refresh(value => value + 1) }
  return <aside className="debug-panel" aria-label="Painel de depuração">
    <header><h2>Depuração</h2><button disabled={runtime.vehicle.driving} onClick={onFly}>{runtime.debug.fly ? 'Desativar voo (F)' : 'Ativar voo (F)'}</button></header>
    <VehiclePanel runtime={runtime}/>
    <section><h3>ESTADO DO MUNDO</h3><div className="debug-grid">
      <span>Setor</span><b>{sector?.id ?? 'Demonstração'}</b>
      <span>Posição X / Y / Z</span><b>{position.x.toFixed(1)} / {position.y.toFixed(1)} / {position.z.toFixed(1)}</b>
      <span>Altitude</span><b>{position.y.toFixed(1)} m</b>
      <span>Voo</span><b className={runtime.debug.fly ? 'debug-active' : ''}>{runtime.debug.fly ? 'ATIVO' : 'desativado'}</b>
      <span>Velocidade</span><b>{runtime.debug.speed}× · {5 * runtime.debug.speed} m/s {runtime.input.sprint && runtime.debug.fly ? '(Shift 2×)' : ''}</b>
    </div></section>
    <section><h3>Território e teleporte</h3>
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
      <button disabled={benchmarkActive} onClick={onStartBenchmark}>{benchmarkActive ? benchmarkStatus : 'Iniciar benchmark · 5 s + 10 s × 3'}</button>
      {benchmarkStatus && !benchmarkActive && <p>{benchmarkStatus}</p>}
      {benchmarkSummary?.sufficientSamples && <div className="debug-grid">
        <span>Mapa</span><b>{sector?.id ?? 'Demonstração'}</b>
        <span>FPS médio · faixa entre repetições</span><b>{benchmarkSummary.fpsMean.toFixed(1)} · {benchmarkSummary.fpsRange[0].toFixed(1)}–{benchmarkSummary.fpsRange[1].toFixed(1)}</b>
        <span>Frametime médio / P95</span><b>{benchmarkSummary.frameTimeMean.toFixed(1)} / {benchmarkSummary.frameTimeP95.toFixed(1)} ms</b>
        <span>CPU render-submit / GPU médio</span><b>{benchmarkSummary.cpuSubmitMean.toFixed(2)} / {benchmarkSummary.gpuMean === null ? 'indisponível' : `${benchmarkSummary.gpuMean.toFixed(2)} ms`}</b>
        <span>Draw calls / triângulos</span><b>{benchmarkSummary.drawCalls.toFixed(1)} / {Math.round(benchmarkSummary.triangles).toLocaleString()}</b>
        <span>Colliders ativos</span><b>{benchmarkSummary.colliders.toFixed(0)}</b>
        <span>Amostras / repetição</span><b>{benchmarkSummary.sampleCounts.map((count, index) => `${index + 1}: ${count}/${BENCHMARK_TARGET_SAMPLE_COUNT}`).join(' · ')}</b>
      </div>}
      {benchmarkSummary && !benchmarkSummary.sufficientSamples && <p role="status">Amostragem insuficiente: são necessárias ao menos 15 das {BENCHMARK_TARGET_SAMPLE_COUNT} janelas em cada repetição. Capturadas: {benchmarkSummary.sampleCounts.map((count, index) => `${index + 1}: ${count}`).join(' · ') || 'nenhuma'}. Mantenha o jogo em primeiro plano e repita; os valores desta captura foram ocultados.</p>}
      <p>Fique parado e não altere camada, câmera, DPR ou sombras durante a captura. Cada repetição aquece 5 s e coleta por 10 s.</p>
    </section>
    <section><h3>DIAGNÓSTICO DE CAMADAS</h3>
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
      <label>Pixel ratio de diagnóstico <select aria-label="Pixel ratio de diagnóstico" value={diagnosticDpr ?? 'preset'} onChange={(event) => onDiagnosticDpr(event.target.value === 'preset' ? null : Number(event.target.value))}><option value="preset">Preset atual</option><option value="1">DPR 1</option><option value="1.25">DPR 1,25</option><option value="1.5">DPR 1,5</option></select></label>
      <label>Resolução do shadow map <select aria-label="Resolução do shadow map" value={diagnosticShadowSize ?? 'preset'} onChange={(event) => onDiagnosticShadowSize(event.target.value === 'preset' ? null : Number(event.target.value) as 1024 | 2048)}><option value="preset">Preset atual</option><option value="1024">1.024</option><option value="2048">2.048</option></select></label>
      <p>Compare uma opção por vez. Mantenha jogador/câmera parados; ocultar camada mantém seus colliders ativos.</p>
    </section>
    {renderDiagnostics && <section><h3>RENDERIZAÇÃO · janela de 0,5 s</h3><div className="debug-grid">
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
    </div></section>}
  </aside>
}
