import { beforeAll, expect, it } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { HELICOPTER_MAX_SPEED,HELICOPTER_MAX_TILT,helicopterDrag,liftImpulse } from '../src/core/vehicles/HelicopterFlight'

beforeAll(async()=>{await R.init()})

it('Rapier helicopter climbs with collective and loses lift when stopped',()=>{
  const world=new R.World({x:0,y:-18,z:0});world.timestep=1/60
  const ground=world.createRigidBody(R.RigidBodyDesc.fixed())
  world.createCollider(R.ColliderDesc.cuboid(100,.1,100).setTranslation(0,-.1,0),ground)
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,1.2,0).setLinearDamping(.06))
  world.createCollider(R.ColliderDesc.cuboid(1.1,.65,4.5).setMass(2600),body)
  for(const x of [-.8,.8])world.createCollider(R.ColliderDesc.cuboid(.18,.16,3.2).setTranslation(x,-1,0),body)
  const step=(rotor:number,climb:number)=>{
    body.applyImpulse(liftImpulse(body.mass(),rotor,climb,1/60,{x:0,y:1,z:0}),true)
    world.step()
  }
  try{
    for(let i=0;i<180;i++)step(1,1)
    expect(body.translation().y).toBeGreaterThan(4)
    const high=body.translation().y
    for(let i=0;i<180;i++)step(0,0)
    expect(body.translation().y).toBeLessThan(high-2)
  }finally{world.free()}
})

it('Rapier helicopter cruises near 250 km/h and slows when controls are released',()=>{
  const world=new R.World({x:0,y:-18,z:0});world.timestep=1/60
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,50,0).setLinearDamping(.06))
  world.createCollider(R.ColliderDesc.cuboid(1.1,.65,4.5).setMass(2600),body)
  const up={x:0,y:Math.cos(HELICOPTER_MAX_TILT),z:-Math.sin(HELICOPTER_MAX_TILT)}
  try{
    for(let i=0;i<1800;i++){
      const v=body.linvel(),mass=body.mass()
      body.applyImpulse(liftImpulse(mass,1,0,1/60,up),true)
      const drag=helicopterDrag(true,true,1,0)
      body.applyImpulse({x:-v.x*mass*drag/60,y:-v.y*mass*.85/60,z:-v.z*mass*drag/60},true)
      const current=body.linvel(),speed=Math.hypot(current.x,current.z)
      if(speed>HELICOPTER_MAX_SPEED)body.setLinvel({x:current.x*HELICOPTER_MAX_SPEED/speed,y:current.y,z:current.z*HELICOPTER_MAX_SPEED/speed},true)
      world.step()
    }
    const cruise=Math.hypot(body.linvel().x,body.linvel().z)*3.6
    expect(cruise).toBeGreaterThan(245)
    expect(cruise).toBeLessThan(251)
    expect(body.translation().y).toBeGreaterThan(45)
    for(let i=0;i<180;i++){
      const v=body.linvel(),mass=body.mass(),drag=helicopterDrag(true,true,0,0)
      body.applyImpulse(liftImpulse(mass,1,0,1/60,{x:0,y:1,z:0}),true)
      body.applyImpulse({x:-v.x*mass*drag/60,y:-v.y*mass*.85/60,z:-v.z*mass*drag/60},true)
      world.step()
    }
    expect(Math.hypot(body.linvel().x,body.linvel().z)*3.6).toBeLessThan(110)
  }finally{world.free()}
})
