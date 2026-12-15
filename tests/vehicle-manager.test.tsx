// @vitest-environment jsdom
import { act,StrictMode,useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeAll,beforeEach,afterEach,it,expect,vi } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import type { MutableRefObject } from 'react'
import { createRuntime } from '../src/core/input/runtime'
import { DEFAULT_SETTINGS } from '../src/shared/types/game'
import { VehicleManager } from '../src/core/vehicles/VehicleManager'
import type { VehicleCommand } from '../src/core/vehicles/VehicleState'
const mock=vi.hoisted(()=>({frames:new Set<()=>void>(),world:null as unknown as R.World,rapier:null as unknown as typeof R,created:0}))
vi.mock('@react-three/fiber',()=>({useFrame:(fn:()=>void)=>{useEffect(()=>{mock.frames.add(fn);return()=>{mock.frames.delete(fn)}},[fn])}}))
vi.mock('@react-three/rapier',()=>({useRapier:()=>({world:mock.world,rapier:mock.rapier})}))
vi.mock('../src/core/vehicles/VehicleCamera',()=>({VehicleCamera:()=>null}))
vi.mock('../src/core/vehicles/VehiclePhysics',()=>({VehiclePhysics:({body,spawn}:{body:MutableRefObject<R.RigidBody|null>;spawn:[number,number,number]})=>{
 useEffect(()=>{const rb=mock.world.createRigidBody(mock.rapier.RigidBodyDesc.dynamic().setTranslation(...spawn));body.current=rb;mock.created++;return()=>{mock.world.removeRigidBody(rb)}},[body,spawn]);return null
}}))
let root:ReturnType<typeof createRoot>,runtime:ReturnType<typeof createRuntime>
beforeAll(async()=>{await R.init();mock.rapier=R;Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})})
beforeEach(async()=>{
 mock.world=new R.World({x:0,y:-18,z:0});mock.created=0
 const ground=mock.world.createRigidBody(R.RigidBodyDesc.fixed());ground.userData={category:'terrain'}
 mock.world.createCollider(R.ColliderDesc.cuboid(100,.1,100).setTranslation(0,-.1,0),ground);mock.world.step()
 runtime=createRuntime('third-person',DEFAULT_SETTINGS);runtime.player.position={x:0,y:1,z:0}
 root=createRoot(document.createElement('div'))
 await act(()=>root.render(<StrictMode><VehicleManager runtime={runtime} paused={false}/></StrictMode>))
})
afterEach(async()=>{await act(()=>root.unmount());mock.world.free()})
const command=async(c:VehicleCommand)=>{runtime.vehicle.command=c;await act(()=>{for(const f of mock.frames)f()})}
it('creates one vehicle under StrictMode, rejects duplicates, removes and releases budget',async()=>{
 const before={...runtime.resources.used}
 await command('spawn');expect(runtime.vehicle.active).toBe(true);expect(mock.created).toBe(2)
 const bodies=mock.world.bodies.len();await command('spawn');expect(mock.world.bodies.len()).toBe(bodies)
 expect(runtime.vehicle.message).toContain('Já existe')
 await command('remove');expect(runtime.vehicle.active).toBe(false);expect(runtime.resources.used).toEqual(before)
 await command('spawn');expect(runtime.vehicle.active).toBe(true)
})
it('transfers control near the car, refuses removal/moving exit, restores a safe exit',async()=>{
 await command('spawn');runtime.player.position={...runtime.vehicle.position,x:runtime.vehicle.position.x+2}
 await command('interact');expect(runtime.vehicle.driving).toBe(true)
 await command('remove');expect(runtime.vehicle.active).toBe(true)
 runtime.vehicle.speed=3;await command('interact');expect(runtime.vehicle.driving).toBe(true)
 runtime.vehicle.speed=0;await command('interact');expect(runtime.vehicle.driving).toBe(false);expect(runtime.vehicle.exitPosition?.y).toBeCloseTo(1.05)
})
it('processes F3 spawn while simulation is paused and clears state on exit',async()=>{
 await act(()=>root.render(<StrictMode><VehicleManager runtime={runtime} paused/></StrictMode>))
 await command('spawn');expect(runtime.vehicle.active).toBe(true)
 await act(()=>root.render(null));expect(runtime.vehicle.command).toBeUndefined();expect(runtime.vehicle.ahead).toBeUndefined()
})
