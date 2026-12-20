import { describe,expect,it } from 'vitest'
import { advanceRotor,flightAngularVelocity,HELICOPTER_CRUISE_DRAG,HELICOPTER_HORIZONTAL_DRAG,HELICOPTER_MAX_SPEED,HELICOPTER_MAX_TILT,helicopterAirborne,helicopterDrag,helicopterTravelReady,liftImpulse } from '../src/core/vehicles/HelicopterFlight'

describe('helicopter flight rules',()=>{
  it('spins up and down in elapsed seconds',()=>{
    let state=advanceRotor('starting',0,2)
    state=advanceRotor(state.engine,state.rotor,2)
    expect(state).toEqual({engine:'running',rotor:1})
    state=advanceRotor('stopping',state.rotor,5)
    expect(state).toEqual({engine:'off',rotor:0})
  })
  it('has no lift with the rotor stopped and inclines lift with the body',()=>{
    expect(liftImpulse(2600,0,1,1/60,{x:0,y:1,z:0}).y).toBe(0)
    const impulse=liftImpulse(2600,1,0,1/60,{x:0.5,y:0.866,z:0})
    expect(impulse.x).toBeGreaterThan(0)
    expect(impulse.y).toBeGreaterThan(0)
    expect(impulse.x/impulse.y).toBeCloseTo(.5/.866)
  })
  it('produces the same accumulated impulse at different fixed rates',()=>{
    const a=liftImpulse(2600,.8,.2,1/30,{x:0,y:1,z:0}).y
    const b=liftImpulse(2600,.8,.2,1/60,{x:0,y:1,z:0}).y
    expect(a).toBeCloseTo(2*b)
  })
  it('balances the gravity configured by GameWorld at full rotor',()=>{
    const impulse=liftImpulse(2600,1,0,1/60,{x:0,y:1,z:0})
    expect(impulse.y/2600*60).toBeCloseTo(18)
  })
  it('holds vertical lift during a moderate bank and levels without input',()=>{
    const impulse=liftImpulse(2600,1,0,1/60,{x:.2,y:Math.sqrt(.96),z:0})
    expect(impulse.y/2600*60).toBeCloseTo(18)
    const level=flightAngularVelocity(.2,-.1,0,0,0)
    expect(level.x).toBeLessThan(0)
    expect(level.z).toBeGreaterThan(0)
  })
  it('reaches a useful cruising speed with sustained forward input',()=>{
    expect(flightAngularVelocity(-HELICOPTER_MAX_TILT,0,1,0,0).x).toBeCloseTo(0)
    expect(helicopterDrag(true,true,1,0)).toBe(HELICOPTER_CRUISE_DRAG)
    expect(helicopterDrag(true,true,0,0)).toBe(HELICOPTER_HORIZONTAL_DRAG)
    expect(helicopterDrag(false,true,1,0)).toBe(HELICOPTER_HORIZONTAL_DRAG)
    expect(HELICOPTER_MAX_SPEED*3.6).toBeCloseTo(250)
    const diagonal=flightAngularVelocity(0,0,1,1,0)
    expect(Math.hypot(diagonal.x,diagonal.z)/3.8).toBeCloseTo(HELICOPTER_MAX_TILT)
  })
  it('allows an airborne helicopter over water while preserving ground and map gates',()=>{
    expect(helicopterAirborne(1,0,true,1)).toBe(true)
    expect(helicopterAirborne(1,3,true,0)).toBe(true)
    expect(helicopterAirborne(.5,3,true,1)).toBe(false)
    const modes:boolean[]=[]
    const waterGate=(fly:boolean)=>{modes.push(fly);return fly}
    expect(helicopterTravelReady(false,waterGate,()=>true)).toBe(false)
    expect(helicopterTravelReady(true,waterGate,()=>{throw Error('airborne flight must not wait for ground colliders')})).toBe(true)
    expect(modes).toEqual([false,true])
    expect(helicopterTravelReady(true,()=>false,()=>true)).toBe(false)
  })
})
