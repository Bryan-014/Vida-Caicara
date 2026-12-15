export const WORLD_STAGES = {
  module: 'Carregando o jogo',
  graphics: 'Preparando o contexto gráfico WebGL',
  physics: 'Inicializando a física Rapier',
  data: 'Carregando e validando os dados geográficos',
  scene: 'Montando terreno, colisores, jogador e câmera',
  ready: 'Mundo pronto',
} as const
export type WorldStage = keyof typeof WORLD_STAGES
export type WorldStageListener = (stage: WorldStage) => void
export const WORLD_STARTUP_TIMEOUT_MS = 60_000
