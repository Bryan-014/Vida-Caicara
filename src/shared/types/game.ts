export type CameraMode = 'third-person' | 'first-person'
export type GameScreen = 'menu' | 'playing' | 'paused' | 'map'
export type GraphicsQuality = 'low' | 'balanced' | 'high' | 'ultra'
export type WorldMapId = 'demo' | 'matinhos-praia-central' | 'matinhos-urbano-expandido' | 'litoral-conectado'
export interface GameSettings {
  cameraSensitivity: number
  masterVolume: number
  graphicsQuality: GraphicsQuality
  distantBuildingDensity: number
  visibilityDistanceMeters: number
  preferredCamera: CameraMode
  worldMap: WorldMapId
  mapWidthMeters: number
  mapOrientation: 'north' | 'player'
  mapLayers: Record<'roads' | 'buildings' | 'vegetation' | 'water' | 'pois' | 'player', boolean>
}
export const DEFAULT_SETTINGS: GameSettings = {
  cameraSensitivity: 0.0032,
  masterVolume: 0.7,
  graphicsQuality: 'balanced',
  distantBuildingDensity: 1,
  visibilityDistanceMeters: 2800,
  preferredCamera: 'third-person',
  worldMap: 'demo',
  mapWidthMeters: 85000,
  mapOrientation: 'north',
  mapLayers: { roads:true,buildings:true,vegetation:true,water:true,pois:true,player:true },
}
