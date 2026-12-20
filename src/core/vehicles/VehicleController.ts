import type { World, RigidBody } from '@dimforge/rapier3d-compat'
import { COMPACT, type VehicleModelConfig } from './VehicleConfig'
/** Raycast controller owned by the same Rapier world as its chassis. */
export function createVehicleController(world:World,rb:RigidBody,config:VehicleModelConfig=COMPACT) {
      const c=world.createVehicleController(rb);c.indexUpAxis=1;c.setIndexForwardAxis=2
      config.wheels.forEach(([x,y,z],i)=>{
        c.addWheel({x,y,z},{x:0,y:-1,z:0},{x:-1,y:0,z:0},config.suspensionRest,config.wheelRadius)
        c.setWheelSuspensionStiffness(i,42);c.setWheelSuspensionCompression(i,4.4);c.setWheelSuspensionRelaxation(i,5.2)
        c.setWheelMaxSuspensionTravel(i,.22);c.setWheelMaxSuspensionForce(i,15000)
        c.setWheelFrictionSlip(i,1.8);c.setWheelSideFrictionStiffness(i,.65)
      });return c
}
