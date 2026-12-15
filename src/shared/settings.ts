import { DEFAULT_SETTINGS, type GameSettings } from './types/game'

const STORAGE_KEY = 'caicara-settings'
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
export function normalizeSettings(value: unknown): GameSettings {
  const source = isRecord(value) ? value : {}
  const number = (key: keyof GameSettings, min: number, max: number) => {
    const candidate = source[key]
    return typeof candidate === 'number' && Number.isFinite(candidate)
      ? Math.min(max, Math.max(min, candidate)) : DEFAULT_SETTINGS[key] as number
  }
  const quality = source.graphicsQuality === 'medium' ? 'balanced' : source.graphicsQuality
  return {
    distantBuildingDensity: number('distantBuildingDensity', 0.25, 2),
    cameraSensitivity: number('cameraSensitivity', 0.001, 0.008),
    masterVolume: number('masterVolume', 0, 1),
    visibilityDistanceMeters: number('visibilityDistanceMeters', 700, 6500),
    graphicsQuality: typeof quality === 'string' && ['low', 'balanced', 'high', 'ultra'].includes(quality) ? quality as GameSettings['graphicsQuality'] : DEFAULT_SETTINGS.graphicsQuality,
    preferredCamera: source.preferredCamera === 'first-person' ? 'first-person' : 'third-person',
    mapWidthMeters:number('mapWidthMeters',300,180000),
    mapOrientation:source.mapOrientation==='player'?'player':'north',
    mapLayers:Object.fromEntries(Object.entries(DEFAULT_SETTINGS.mapLayers).map(([key,defaultValue])=>[key,isRecord(source.mapLayers)&&typeof source.mapLayers[key]==='boolean'?source.mapLayers[key]:defaultValue])) as GameSettings['mapLayers'],
    worldMap: typeof source.worldMap === 'string' && ['demo', 'matinhos-praia-central', 'matinhos-urbano-expandido', 'litoral-conectado'].includes(source.worldMap) ? source.worldMap as GameSettings['worldMap'] : DEFAULT_SETTINGS.worldMap,
  }
}

export function readSettings(storage: Pick<Storage, 'getItem'>): { settings: GameSettings; notice: string } {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    const settings = normalizeSettings(parsed)
    const changed = raw !== null && (!isRecord(parsed) || Object.entries(settings).some(([key, value]) => parsed[key] !== undefined && parsed[key] !== value))
    if (changed) console.warn('[Vida Caiçara] Preferências antigas/incompatíveis normalizadas em memória; original preservado.')
    return { settings, notice: changed ? 'Algumas preferências antigas eram incompatíveis. Usamos valores seguros nesta sessão; o registro original foi preservado.' : '' }
  } catch (error) {
    console.warn('[Vida Caiçara] Não foi possível ler as preferências; usando padrões sem apagar o registro.', error)
    return { settings: { ...DEFAULT_SETTINGS }, notice: 'Não foi possível ler as preferências salvas. Usamos os padrões nesta sessão, sem apagar seus dados.' }
  }
}

/** Only called for an explicit settings change, never on mount/migration. */
export function saveSettings(storage: Pick<Storage, 'getItem' | 'setItem'>, settings: GameSettings): string {
  try {
    let previous: unknown = {}
    try { previous = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') } catch { /* An explicit save replaces an unreadable settings record. */ }
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...(isRecord(previous) ? previous : {}), ...settings, schemaVersion: 1 }))
    return ''
  } catch (error) {
    console.warn('[Vida Caiçara] Preferências alteradas apenas nesta sessão: armazenamento indisponível.', error)
    return 'As preferências funcionam nesta sessão, mas o navegador não permitiu salvá-las.'
  }
}
