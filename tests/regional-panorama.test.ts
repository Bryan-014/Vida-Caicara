// @ts-expect-error Vitest runs on Node; production TypeScript intentionally has no Node typings.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PANORAMA_RANGE, panoramaLod, parsePanoramaMesh } from '../src/core/world/RegionalPanorama'
import { containsWaterPoint } from '../src/core/world/Hydrography'

const root = new URL('../public/maps/panorama/litoral-conectado/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json',root),'utf8')) as {
  version:number;sectorId:string;lods:Record<'low'|'high',{path:string;vertices:number;triangles:number;bytes:number;gridMeters:number}>;ocean:number[][][][]
  seawardExtensions:{east:number;southFromEast:number;northFromEast:number;reachMeters:number}
  maskAuditKm2:{corridorSea:number;classifiedSea:number;newlyMaskedSea:number}
}

function landCovers(geometry:ReturnType<typeof parsePanoramaMesh>,x:number,north:number){
  const positions=geometry.getAttribute('position'),faces=geometry.index!
  const side=(ax:number,ay:number,bx:number,by:number,px:number,py:number)=>(bx-ax)*(py-ay)-(by-ay)*(px-ax)
  for(let i=0;i<faces.count;i+=3){
    const a=faces.getX(i),b=faces.getX(i+1),c=faces.getX(i+2)
    const ax=positions.getX(a),ay=-positions.getZ(a),bx=positions.getX(b),by=-positions.getZ(b),cx=positions.getX(c),cy=-positions.getZ(c)
    const u=side(ax,ay,bx,by,x,north),v=side(bx,by,cx,cy,x,north),w=side(cx,cy,ax,ay,x,north)
    if((u>=0&&v>=0&&w>=0)||(u<=0&&v<=0&&w<=0))return true
  }
  return false
}

describe('regional horizon data',()=>{
  it('keeps the distant camera independent from detailed streaming distance',()=>{
    expect(PANORAMA_RANGE.low).toBeGreaterThan(16000)
    expect(PANORAMA_RANGE.balanced).toBeGreaterThan(PANORAMA_RANGE.low)
    expect(PANORAMA_RANGE.ultra).toBeGreaterThan(PANORAMA_RANGE.high)
    expect(panoramaLod('low')).toBe('low')
    expect(panoramaLod('high')).toBe('high')
  })
  it.each(['low','high'] as const)('provides bounded land geometry with Ilha do Mel relief at %s detail',lod=>{
    const info=manifest.lods[lod]
    const raw=readFileSync(new URL(info.path,root))
    const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)
    const geometry=parsePanoramaMesh(bytes,info)
    expect(geometry.getAttribute('position').count).toBe(info.vertices)
    expect(geometry.index?.count).toBe(info.triangles*3)
    expect(info.bytes).toBeLessThan(lod==='low'?400000:900000)
    const positions=geometry.getAttribute('position')
    let islandHeight=-Infinity
    for(let i=0;i<positions.count;i++)if(Math.hypot(positions.getX(i)-23313,positions.getZ(i)+27799)<2000)islandHeight=Math.max(islandHeight,positions.getY(i))
    expect(islandHeight).toBeGreaterThan(35)
    expect(landCovers(geometry,28000,18000)).toBe(false)
    expect(landCovers(geometry,29000,0)).toBe(false)
    expect(landCovers(geometry,20000,-12000)).toBe(false)
    geometry.dispose()
  })
  it('keeps Pontal and Ilha do Mel out of the distant ocean mask',()=>{
    expect(manifest.version).toBe(1)
    expect(manifest.sectorId).toBe('litoral-conectado')
    const sea=(x:number,north:number)=>manifest.ocean.some(rings=>containsWaterPoint({id:'ocean',kind:'ocean',rings:rings as [number,number][][]},x,north))
    expect(sea(10260,17870)).toBe(false)
    expect(sea(23313,27799)).toBe(false)
    for(const [x,north] of [[-3006,-5987],[846,877],[4076,34015]])expect(sea(x,north)).toBe(false)
    expect(sea(35000,20000)).toBe(true)
    expect(sea(28000,18000)).toBe(true)
    expect(sea(29000,0)).toBe(true)
    expect(sea(20000,-12000)).toBe(true)
    expect(sea(300000,0)).toBe(true)
    expect(sea(0,-200000)).toBe(true)
    expect(sea(50000,200000)).toBe(true)
    expect(manifest.seawardExtensions.reachMeters).toBeGreaterThan(PANORAMA_RANGE.ultra)
    expect(manifest.maskAuditKm2.newlyMaskedSea).toBeGreaterThan(700)
    expect(manifest.maskAuditKm2.classifiedSea).toBeGreaterThan(manifest.maskAuditKm2.corridorSea)
  })
})
