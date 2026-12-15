import { DEFAULT_VEHICLE_TUNING, type VehicleTuning } from './VehicleTuning'
export type VehicleCommand = 'spawn' | 'remove' | 'reposition' | 'upright' | 'interact'
export interface VehicleState {
  active: boolean; driving: boolean; color: string; maxKmh: number; command?: VehicleCommand
  position: {x:number;y:number;z:number}; yaw: number; speed: number; signedSpeed: number
  tuning: VehicleTuning; rearGripApplied:number; lateralSpeed:number; slipAngle:number; driveForce:number; brakeForce:number
  handbrake: boolean; gear: 'D'|'N'|'R'; near: boolean; message: string; gate: string
  lookAhead: number; ahead?: {x:number;y:number;z:number}; ready: boolean
  wheels: {contact:boolean;length:number;force:number}[]; lastCollider: string; bodyStatus: string
  gateMs: number; gateQueries: number; controllerMs: number; controllers: number
  exitPosition?: {x:number;y:number;z:number}
}
export const createVehicleState = (): VehicleState => ({
  active:false,driving:false,color:'#d76645',maxKmh:120,position:{x:0,y:0,z:0},yaw:0,
  speed:0,signedSpeed:0,handbrake:false,gear:'N',near:false,message:'Protótipo experimental · um veículo por sessão',
  tuning:{...DEFAULT_VEHICLE_TUNING},rearGripApplied:DEFAULT_VEHICLE_TUNING.rearGrip,lateralSpeed:0,slipAngle:0,driveForce:0,brakeForce:0,gate:'',lookAhead:8,ready:false,gateMs:0,gateQueries:0,controllerMs:0,controllers:0,wheels:[],lastCollider:'—',bodyStatus:'ausente',
})
export function vehicleLookAhead(speed:number) { return Math.min(120, Math.max(8, Math.abs(speed)*2.5+4)) }
