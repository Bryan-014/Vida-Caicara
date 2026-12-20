import { expect,it,vi } from 'vitest'
import { setAudioPosition } from '../src/core/vehicles/VehicleAudio'

it('uses the legacy spatial audio API when AudioParam coordinates are missing',()=>{
  const setPosition=vi.fn()
  setAudioPosition({setPosition} as unknown as AudioListener,1,2,3,0)
  expect(setPosition).toHaveBeenCalledWith(1,2,3)
})

it('updates supported AudioParam coordinates at the context time',()=>{
  const x=vi.fn(),y=vi.fn(),z=vi.fn(),fallback=vi.fn()
  setAudioPosition({positionX:{setValueAtTime:x},positionY:{setValueAtTime:y},positionZ:{setValueAtTime:z},setPosition:fallback} as unknown as PannerNode,1,2,3,4)
  expect(x).toHaveBeenCalledWith(1,4)
  expect(y).toHaveBeenCalledWith(2,4)
  expect(z).toHaveBeenCalledWith(3,4)
  expect(fallback).not.toHaveBeenCalled()
})

it('keeps the game running if a browser exposes neither position API',()=>{
  expect(()=>setAudioPosition({} as AudioListener,1,2,3,0)).not.toThrow()
})
