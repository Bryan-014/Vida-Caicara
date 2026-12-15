import { describe, expect, it, vi, afterEach } from 'vitest'
import * as THREE from 'three'
import { acquireCover, createTerrainMaterial, createDetailTexture, detailResolution, surfaceMemory, surfaceResolution, surfaceUv } from '../src/core/world/SurfaceMaterials'

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
describe('ground cover resources',()=>{
  it('injects world-space cover into the standard shader without changing geometry or joining preprocessor lines',()=>{
    const {material,uniforms}=createTerrainMaterial()
    const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#define STANDARD\n#include <color_fragment>',uniforms:{}}
    material.onBeforeCompile(shader as never,{} as never)
    expect(shader.fragmentShader).toContain('}\n#define STANDARD')
    expect(shader.vertexShader).toContain('(modelMatrix*vec4(position,1.0)).xyz')
    expect(shader.vertexShader).not.toContain('position.y=')
    expect(uniforms.surfaceReady.value).toBe(0)
    material.dispose()
  })
  it('scales masks separately from repeating textures without 4K detail',()=>{
    expect(['low','balanced','high','ultra'].map(q=>detailResolution(q as never))).toEqual([256,512,1024,1024])
    expect(['low','balanced','high','ultra'].map(q=>surfaceResolution(q as never))).toEqual([1024,2048,4096,4096])
    expect(surfaceResolution('low',false)).toBe(512)
  })
  it('uses east/north and identical UVs at adjacent DEM boundaries and every LOD',()=>{
    const bounds=[-800,-1600,2400,1600]
    expect(surfaceUv(-800,1600,bounds)).toEqual([0,0])
    expect(surfaceUv(2400,-1600,bounds)).toEqual([1,1])
    expect(surfaceUv(800,0,bounds)).toEqual([.5,.5])
  })
  it('produces repeatable detail with mipmaps and repeat wrapping',()=>{
    const a=createDetailTexture(256),b=createDetailTexture(256)
    expect(a.image.data).toEqual(b.image.data)
    expect(a.wrapS).toBe(THREE.RepeatWrapping)
    expect(a.generateMipmaps).toBe(true)
    a.dispose();b.dispose()
  })
  it('shares masks, survives StrictMode cleanup/setup and releases final GPU resources',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({version:1,sectorId:'test',crs:'EPSG:31982',bounds:[0,0,800,800],images:{512:'512.png'}})}))
    const texture=new THREE.Texture({width:512,height:512} as never),dispose=vi.spyOn(texture,'dispose')
    vi.spyOn(THREE.TextureLoader.prototype,'load').mockImplementation((_url,onLoad)=>{queueMicrotask(()=>onLoad?.(texture));return texture})
    const first=vi.fn(),second=vi.fn()
    const release=acquireCover('test','low',first);release()
    const releaseAgain=acquireCover('test','low',second)
    await new Promise(r=>setTimeout(r,0))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(second.mock.calls.at(-1)?.[0]?.texture).toBe(texture)
    expect(surfaceMemory().textures).toBe(2)
    releaseAgain();await Promise.resolve()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(surfaceMemory()).toEqual({bytes:0,textures:0})
  })
  it('keeps fallback after unavailable masks and cancels abandoned fetches',async()=>{
    let signal:AbortSignal|undefined
    vi.stubGlobal('fetch',vi.fn((_url,options)=>{signal=options.signal;return Promise.reject(Error('offline'))}))
    const ready=vi.fn(),release=acquireCover('missing','low',ready)
    await new Promise(r=>setTimeout(r,0))
    expect(ready.mock.calls.every(c=>c[0]===undefined)).toBe(true)
    release();await Promise.resolve()
    expect(signal?.aborted).toBe(true)
    expect(surfaceMemory().textures).toBe(0)
  })
})
