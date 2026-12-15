import { beforeAll,expect,it } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { DEFAULT_VEHICLE_TUNING,naturalResistance } from '../src/core/vehicles/VehicleTuning'
import { createVehicleController } from '../src/core/vehicles/VehicleController'
import { vehicleControls } from '../src/core/vehicles/VehicleControls'
beforeAll(async()=>{await R.init()})
it('resistance cannot reverse a slow moving chassis in one fixed step',()=>{
 for(const speed of [-.5,-.1,-.01,.01,.1,.5]){
  const force=naturalResistance(speed,DEFAULT_VEHICLE_TUNING,1100,1/60,4)
  const next=speed-force/1100/60
  expect(next*speed).toBeGreaterThanOrEqual(-1e-10)
  expect(Math.abs(next)).toBeLessThanOrEqual(Math.abs(speed))
 }
 expect(naturalResistance(.01,DEFAULT_VEHICLE_TUNING,1100,1/60,0)).toBeCloseTo(0,3)
})
it('Rapier stays at rest for 30 seconds, coasts without sign oscillation, and can roll downhill',()=>{
 const w=new R.World({x:0,y:-18,z:0});w.timestep=1/60
 const floor=w.createRigidBody(R.RigidBodyDesc.fixed());w.createCollider(R.ColliderDesc.cuboid(500,.1,500).setTranslation(0,-.1,0),floor)
 const rb=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.85,0).setLinearDamping(.12).setAngularDamping(1.5));w.createCollider(R.ColliderDesc.cuboid(.85,.25,2).setMass(1100),rb)
 const controller=createVehicleController(w,rb)
 const step=(input=0)=>{if(input)rb.wakeUp();const v=rb.linvel(),speed=-v.z,c=vehicleControls(input,0,false,speed,120)
  for(let i=0;i<4;i++){controller.setWheelEngineForce(i,i<2?-c.force:0);controller.setWheelBrake(i,c.brake)}
  const force=naturalResistance(speed,DEFAULT_VEHICLE_TUNING,rb.mass(),1/60,[0,1,2,3].filter(i=>controller.wheelIsInContact(i)).length)
  rb.applyImpulse({x:0,y:0,z:force/60},true);controller.updateVehicle(1/60);w.step();return -rb.linvel().z}
 try{
  for(let i=0;i<1800;i++)step()
  expect(Math.abs(rb.linvel().z)).toBeLessThan(.1)
  for(let i=0;i<180;i++)step(1)
  const initial=-rb.linvel().z;expect(initial).toBeGreaterThan(5)
  let reversals=0,last=initial
  for(let i=0;i<1200;i++){const next=step();if(last>0.05&&next<-.05)reversals++;last=next}
  expect(reversals).toBe(0);expect(last).toBeLessThan(initial)
 }finally{w.free()}
})
