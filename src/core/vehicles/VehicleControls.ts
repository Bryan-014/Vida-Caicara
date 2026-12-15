import type { VehicleTuning } from './VehicleTuning'
import { DEFAULT_VEHICLE_TUNING } from './VehicleTuning'
export function canEnterVehicle(distance:number,speed:number,fly:boolean) { return distance<=3.5 && Math.abs(speed)<.8 && !fly }
export function canExitVehicle(speed:number) { return Math.abs(speed)<.8 }
export function vehicleControls(forward:number,right:number,handbrake:boolean,speed:number,maxKmh:number,tuning:VehicleTuning=DEFAULT_VEHICLE_TUNING) {
  const limit=Math.max(20,Math.min(180,Number.isFinite(maxKmh)?maxKmh:120))/3.6
  const braking=(forward<0&&speed>.6)||(forward>0&&speed<-.6)
  const throttle=braking||handbrake?0:forward>0?(speed<limit?1:0):forward<0?(speed>-5?-0.55:0):0
  return {force:throttle*2800,brake:braking?tuning.serviceBrake:0,rearBrake:handbrake?tuning.handBrake:0,
    steering:-Math.max(-1,Math.min(1,right))*.48/(1+Math.abs(speed)*.07),
    gear:(speed<-.3?'R':speed>.3?'D':'N') as 'D'|'N'|'R'}
}
