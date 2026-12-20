import { createVehicleState, type VehicleState } from '../vehicles/VehicleState'
import { PreparationBudget } from '../world/PreparationBudget'
import { emptyStreamingRuntime, type StreamingRuntime } from '../world/WorldStreaming'
import { createTeleportState, type TeleportState } from '../world/Teleport'
import { DEFAULT_HLOD_OPTIONS, emptyHlodStats, type HlodOptions, type HlodStats } from '../world/Hlod'
import type { CameraMode, GameSettings } from '../../shared/types/game'
import type { CharacterAnimation, CharacterId } from '../player/CharacterCatalog'
export interface InputState { forward: number; right: number; sprint: boolean; jumpQueued: boolean }
export interface CameraState { yaw: number; pitch: number; sensitivity: number; distance: number }
export interface PlayerRuntimeState {
  position: { x: number; y: number; z: number }
  spawn: [number, number, number]
  facingYaw: number
}
export interface CharacterRuntimeState {
  selected: CharacterId
  model: CharacterId
  animation: CharacterAnimation
  movement: string
  speed: number
  playback: number
  blend: string
  bones: number
  triangles: number
  available: CharacterAnimation[]
  preview: CharacterAnimation | null
  error: string
}
export type CollisionCategory='terrain'|'building'|'player'|'infrastructure'|'safety'
export interface DebugRuntimeState {
  collisionView:boolean;collisionRange:number;collisionCategories:Record<CollisionCategory,boolean>
  showBlockBounds:boolean;showCellBounds:boolean;showSectorBounds:boolean
  diagnoseRevision:number;collisionReport:string;collisionReportAt:number
  blockBounds:Map<string,{minX:number;maxX:number;minZ:number;maxZ:number}>
  cellBounds:Map<string,{minX:number;maxX:number;minZ:number;maxZ:number}>
  open: boolean
  streamingFrozen: boolean
  publicationIntervalSeconds: number
  fly: boolean
  minimapVisible: boolean
  speed: number
  vertical: number
  teleportRequest: number
  teleportPosition?: [number, number, number]
}
export interface GameRuntime {
  vehicle: VehicleState
  vehicleCollidersReady?: (p:{x:number;z:number}) => boolean
  input: InputState; camera: CameraState; mode: CameraMode; settings: GameSettings
  player: PlayerRuntimeState; debug: DebugRuntimeState; character: CharacterRuntimeState
  surfaces: {enabled:boolean;masks:boolean;coverage:boolean;textures:number;estimatedBytes:number;materials:number;preparationMs:number}
  raster: {enabled:boolean;ready:Set<string>;active:number;resolution:number;estimatedBytes:number;loadMs:number;status:string}
  resources: PreparationBudget
  terrainReady: Set<string>
  terrainAvailable?: (p: {x:number;z:number}) => boolean
  streaming: StreamingRuntime
  teleport: TeleportState
  hlod: { options: HlodOptions; stats: HlodStats }
}

export function adjustCameraPitch(pitch: number, verticalDelta: number, sensitivity: number, mode: CameraMode, scale = 1, fly = false): number {
  const direction = mode === 'first-person' ? -1 : 1
  const limit = fly ? Math.PI / 2 - 0.01 : 0.58
  return Math.max(-limit, Math.min(limit, pitch + verticalDelta * sensitivity * scale * direction))
}

export function createRuntime(mode: CameraMode, settings: GameSettings): GameRuntime {
  const resources=new PreparationBudget()
  resources.reserve({geometries:96,textures:8,colliders:8}) // Reserved for player, sky, two shared surface textures and fixed scene primitives.
  return {
    vehicle: createVehicleState(),
    surfaces: {enabled:true,masks:false,coverage:true,textures:0,estimatedBytes:0,materials:0,preparationMs:0},
    raster: {enabled:true,ready:new Set(),active:0,resolution:512,estimatedBytes:0,loadMs:0,status:'Aguardando manifesto'},
    resources,
    terrainReady: new Set(),
    streaming: emptyStreamingRuntime(),
    teleport: createTeleportState(),
    hlod: { options: { ...DEFAULT_HLOD_OPTIONS }, stats: emptyHlodStats() },
    input: { forward: 0, right: 0, sprint: false, jumpQueued: false },
    camera: { yaw: 0, pitch: -0.18, sensitivity: settings.cameraSensitivity, distance: 5.45 }, mode, settings,
    player: { position: { x: 0, y: 1.05, z: 2 }, spawn: [0, 1.05, 2], facingYaw: 0 },
    character: { selected: 'human-3d', model: 'procedural', animation: 'idle', movement: 'idle', speed: 0, playback: 1, blend: 'idle 100%', bones: 0, triangles: 0, available: [], preview: null, error: '' },
    debug: { collisionView:false,collisionRange:160,collisionCategories:{terrain:true,building:true,player:true,infrastructure:true,safety:true},showBlockBounds:false,showCellBounds:false,showSectorBounds:false,diagnoseRevision:0,collisionReport:'',collisionReportAt:0,blockBounds:new Map(),cellBounds:new Map(),open: false, streamingFrozen: false, publicationIntervalSeconds: 1, fly: false, minimapVisible: true, speed: 1, vertical: 0, teleportRequest: 0 },
  }
}
