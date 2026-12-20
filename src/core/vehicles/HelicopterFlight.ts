export type EngineState='off'|'starting'|'running'|'stopping'
export const HELICOPTER_MAX_TILT=.38
export const HELICOPTER_HORIZONTAL_DRAG=.28
export const HELICOPTER_CRUISE_DRAG=.025
export const HELICOPTER_MAX_SPEED=250/3.6
export function advanceRotor(state:EngineState,rotor:number,dt:number) {
  const next=state==='starting'?Math.min(1,rotor+dt/4):state==='stopping'?Math.max(0,rotor-dt/5):rotor
  return {rotor:next,engine:state==='starting'&&next>=1?'running':state==='stopping'&&next<=0?'off':state} as {rotor:number;engine:EngineState}
}
// GameWorld runs Rapier at -18 m/s²; hover thrust must match that world gravity.
export function liftImpulse(mass:number,rotor:number,climb:number,dt:number,up:{x:number;y:number;z:number}) {
  const magnitude=mass*18*rotor*rotor*(1+Math.max(-1,Math.min(1,climb))*.34)*dt/Math.max(.85,up.y)
  return {x:up.x*magnitude,y:up.y*magnitude,z:up.z*magnitude}
}

export function flightAngularVelocity(pitch:number,roll:number,
  pitchInput:number,rollInput:number,yawInput:number) {
  const clamp=(value:number,limit:number)=>Math.max(-limit,Math.min(limit,value))
  const diagonal=Math.max(1,Math.hypot(pitchInput,rollInput))
  return {
    x:clamp((-pitchInput/diagonal*HELICOPTER_MAX_TILT-pitch)*3.8,1.5),
    y:clamp(yawInput*.85,.85),
    z:clamp((-rollInput/diagonal*HELICOPTER_MAX_TILT-roll)*3.8,1.5),
  }
}

export function helicopterDrag(driving:boolean,running:boolean,pitchInput:number,rollInput:number) {
  return driving&&running&&(pitchInput!==0||rollInput!==0)?HELICOPTER_CRUISE_DRAG:HELICOPTER_HORIZONTAL_DRAG
}

export function helicopterTravelReady(airborne:boolean,canEnter:(fly:boolean)=>boolean,collidersReady:()=>boolean) {
  return canEnter(airborne) && (airborne || collidersReady())
}

export function helicopterAirborne(rotor:number,agl:number,driving:boolean,climbInput:number) {
  return rotor>.8 && (agl>2 || driving && climbInput>0)
}
