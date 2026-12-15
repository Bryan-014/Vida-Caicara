export interface VehicleTuning {
 rolling:number; aerodynamic:number; engineBrake:number; serviceBrake:number; handBrake:number; brakeRise:number
 frontGrip:number; rearGrip:number; driftGrip:number; gripRecovery:number
}
export const DEFAULT_VEHICLE_TUNING:VehicleTuning={rolling:190,aerodynamic:.32,engineBrake:0,serviceBrake:260,handBrake:110,brakeRise:.22,frontGrip:1,rearGrip:.65,driftGrip:.24,gripRecovery:2.5}
export const VEHICLE_TUNING_LIMITS:Record<keyof VehicleTuning,[number,number]>={
 rolling:[0,600],aerodynamic:[0,2],engineBrake:[0,500],serviceBrake:[50,800],handBrake:[20,400],brakeRise:[.1,.5],
 frontGrip:[.3,2],rearGrip:[.3,2],driftGrip:[.05,.8],gripRecovery:[.3,8],
}
export function clampVehicleTuning<K extends keyof VehicleTuning>(key:K,value:number){const [min,max]=VEHICLE_TUNING_LIMITS[key];return Number.isFinite(value)?Math.max(min,Math.min(max,value)):DEFAULT_VEHICLE_TUNING[key]}
export function naturalResistance(speed:number,tuning:VehicleTuning,mass=1100,dt=1/60,wheelsGrounded=4){
 const magnitude=(wheelsGrounded>0?tuning.rolling:0)+tuning.engineBrake+tuning.aerodynamic*speed*speed
 // A force integrated over dt cannot consume more longitudinal momentum than exists.
 return Math.sign(speed)*Math.min(magnitude,Math.abs(speed)*mass/dt)
}
