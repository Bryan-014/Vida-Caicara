import { acquireArtTexture, type ArtTexture } from './ArtTextures'
import { useEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GraphicsQuality } from '../../shared/types/game'
import type { GameRuntime } from '../input/runtime'
import { loadRasterTexture, textureBytes } from './RasterResources'

export const surfaceResolution = (quality: GraphicsQuality, regional = true) =>
  (quality === 'low' ? 1024 : quality === 'balanced' ? 2048 : 4096) / (regional ? 1 : 2)
export const detailResolution = (quality: GraphicsQuality) => quality === 'low' ? 256 : quality === 'balanced' ? 512 : 1024
export function surfaceUv(x: number, z: number, bounds: number[]) {
  return [(x - bounds[0]) / (bounds[2] - bounds[0]), (-z - bounds[1]) / (bounds[3] - bounds[1])]
}
export function createDetailTexture(size: number) {
  const data = new Uint8Array(size * size * 4)
  let state = 0x12345678
  for (let i=0;i<size*size;i++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5
    const value = 100 + (state >>> 0) % 56
    const offset=i*4
    data[offset]=data[offset+1]=data[offset+2]=value;data[offset+3]=255
  }
  const texture = new THREE.DataTexture(data,size,size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true; texture.needsUpdate = true
  return texture
}
interface Cover { preparationMs:number; texture: THREE.Texture; detail: THREE.DataTexture; bounds: THREE.Vector4 }
interface Entry { users: number; cover?: Cover; cancel: () => void; listeners: Set<(c: Cover | undefined) => void> }
const covers = new Map<string, Entry>()
/** Reference-counted masks shared by all terrain blocks and the regional panorama. */
export function acquireCover(id: string, quality: GraphicsQuality, ready: (c: Cover | undefined) => void) {
  const resolution = surfaceResolution(quality, id === 'litoral-conectado'), key = `${id}:${resolution}`
  let entry = covers.get(key)
  if (!entry) {
    const controller = new AbortController()
    entry = { users: 0, cancel: () => controller.abort(), listeners: new Set() }
    covers.set(key, entry)
    const own = entry, root = `/maps/surfaces/${encodeURIComponent(id)}/`
    fetch(root + 'manifest.json', { signal: controller.signal }).then(r => {
      if (!r.ok) throw Error('Máscara indisponível'); return r.json()
    }).then(m => {
      if (controller.signal.aborted) return
      if (m.version !== 1 || m.sectorId !== id || m.crs !== 'EPSG:31982' || !Array.isArray(m.bounds) || m.bounds.length !== 4 || !m.bounds.every(Number.isFinite) || m.bounds[2] <= m.bounds[0] || m.bounds[3] <= m.bounds[1] || !m.images[String(resolution)]) throw Error('Máscara incompatível')
      const cancelTexture = loadRasterTexture(root + m.images[String(resolution)], texture => {
        texture.anisotropy = quality === 'low' ? 1 : quality === 'balanced' ? 2 : 4
        const started=performance.now(), detail=createDetailTexture(detailResolution(quality))
        own.cover = { preparationMs:performance.now()-started, texture, detail, bounds: new THREE.Vector4(...m.bounds as [number, number, number, number]) }
        own.listeners.forEach(fn => fn(own.cover))
      }, () => own.listeners.forEach(fn => fn(undefined)))
      own.cancel = () => { controller.abort(); cancelTexture() }
    }).catch(() => { if (!controller.signal.aborted) own.listeners.forEach(fn => fn(undefined)) })
  }
  entry.users++; entry.listeners.add(ready); ready(entry.cover)
  const own = entry
  return () => {
    own.listeners.delete(ready); own.users--
    queueMicrotask(() => { if (!own.users && covers.get(key) === own) { own.cancel(); own.cover?.detail.dispose(); covers.delete(key) } })
  }
}
export function surfaceMemory() {
  let bytes = 0, textures = 0
  covers.forEach(e => { if (e.cover) { textures+=2; bytes+=textureBytes(e.cover.detail.image.width); const image = e.cover.texture.image as { width: number }; bytes += textureBytes(image.width) } })
  return { bytes, textures }
}

/** World metre coordinates are identical across DEM blocks and panorama LODs. */
export const coverGlsl = `
uniform sampler2D surfaceCover;
uniform sampler2D surfaceDetail;
uniform vec4 surfaceBounds;
uniform float surfaceReady;
uniform float surfaceEnabled;
uniform float surfaceDebug;
uniform sampler2D groundGrass;
uniform sampler2D groundDirt;
uniform sampler2D groundSand;
uniform sampler2D groundRock;
uniform sampler2D groundSidewalk;
uniform float groundReady;
vec3 landColor(vec3 p, vec3 fallbackColor) {
  vec2 uv = (vec2(p.x,-p.z)-surfaceBounds.xy)/(surfaceBounds.zw-surfaceBounds.xy);
  float inside = step(0.0,uv.x)*step(0.0,uv.y)*step(uv.x,1.0)*step(uv.y,1.0);
  vec3 mapped = texture2D(surfaceCover,clamp(uv,0.0,1.0)).rgb;
  // WebGL2 sRGB texture storage decodes the albedo sampler to linear RGB.
  vec3 base = mix(vec3(0.376,0.402,0.262),mapped,surfaceReady*inside);
  float broad = sin(p.x*.012+sin(p.z*.009))*sin(p.z*.016)*.045;
  float closeFade = 1.0-smoothstep(70.0,320.0,distance(p,cameraPosition));
  float fine = (texture2D(surfaceDetail,p.xz/32.0).r-.5)*.3*closeFade*surfaceReady;
  vec3 slopeNormal=normalize(cross(dFdx(p),dFdy(p)));
  float rock=smoothstep(.65,.9,1.0-abs(slopeNormal.y))*.35;
  vec2 metreUv=p.xz/4.0;
  // The published georeferenced mask encodes these land classes as palette colors.
  float grass=1.0-smoothstep(.07,.20,distance(mapped,pow(vec3(.558,.667,.451),vec3(2.2))));
  float sand=1.0-smoothstep(.07,.20,distance(mapped,pow(vec3(.847,.773,.604),vec3(2.2))));
  float dirt=1.0-smoothstep(.07,.20,distance(mapped,pow(vec3(.667,.573,.439),vec3(2.2))));
  float paved=1.0-smoothstep(.07,.20,distance(mapped,pow(vec3(.522,.537,.518),vec3(2.2))));
  vec3 detailColor=base;
  if(groundReady>0.5 && surfaceReady>0.5) {
  detailColor=mix(detailColor,texture2D(groundGrass,metreUv).rgb,grass*.55);
  detailColor=mix(detailColor,texture2D(groundSand,metreUv).rgb,sand*.55);
  detailColor=mix(detailColor,texture2D(groundDirt,metreUv).rgb,dirt*.55);
  detailColor=mix(detailColor,texture2D(groundSidewalk,metreUv).rgb,paved*.55);
  detailColor=mix(detailColor,texture2D(groundRock,metreUv).rgb,rock*.65);
  }
  vec3 result=mix(base,detailColor,groundReady*surfaceReady*closeFade)*(1.0+broad+fine);
  if(surfaceDebug>0.5) result=base;
  return mix(fallbackColor,result,surfaceEnabled);
}`
export function coverUniforms() {
  return { surfaceDetail: { value: null as THREE.Texture | null }, surfaceCover: { value: null as THREE.Texture | null }, surfaceBounds: { value: new THREE.Vector4(0, 0, 1, 1) }, surfaceReady: { value: 0 }, surfaceEnabled: { value: 1 }, surfaceDebug: { value: 0 }, groundGrass: { value: null as THREE.Texture | null }, groundDirt: { value: null as THREE.Texture | null }, groundSand: { value: null as THREE.Texture | null }, groundRock: { value: null as THREE.Texture | null }, groundSidewalk: { value: null as THREE.Texture | null }, groundReady: { value: 0 } }
}
export function useCover(id: string, quality: GraphicsQuality) {
  const [cover, setCover] = useState<Cover>()
  useEffect(() => { setCover(undefined); return acquireCover(id, quality, setCover) }, [id, quality])
  return cover
}
export function bindCover(uniforms: ReturnType<typeof coverUniforms>, cover: Cover | undefined, runtime: GameRuntime) {
  uniforms.surfaceDetail.value = cover?.detail ?? null
  uniforms.surfaceCover.value = cover?.texture ?? null
  if (cover) uniforms.surfaceBounds.value.copy(cover.bounds)
  uniforms.surfaceReady.value = cover ? 1 : 0
  uniforms.surfaceEnabled.value = runtime.surfaces.enabled && runtime.surfaces.coverage ? 1 : 0
  uniforms.surfaceDebug.value = runtime.surfaces.masks ? 1 : 0
}
export function createTerrainMaterial() {
    const uniforms = coverUniforms()
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = 'varying vec3 vLandPosition;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLandPosition=(modelMatrix*vec4(position,1.0)).xyz;')
      shader.fragmentShader = 'varying vec3 vLandPosition;\n' + coverGlsl + '\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=landColor(vLandPosition,diffuseColor.rgb);')
    }
    material.customProgramCacheKey = () => 'land-cover-v2'
    return {material,uniforms}
}
/** One material per loaded sector, never one per DEM block. Construction occurs in an effect. */
export function useTerrainMaterial(id: string, quality: GraphicsQuality, runtime: GameRuntime) {
  const cover = useCover(id, quality)
  const [resource, setResource] = useState<{ material: THREE.MeshStandardMaterial; uniforms: ReturnType<typeof coverUniforms> }>()
  useEffect(() => {
    const {material,uniforms}=createTerrainMaterial()
    const releases = (['grass','dirt','sand','rock','sidewalk'] as const).map(kind => acquireArtTexture(kind, texture => {
      const key = `ground${kind[0].toUpperCase()}${kind.slice(1)}` as 'groundGrass' | 'groundDirt' | 'groundSand' | 'groundRock' | 'groundSidewalk'
      uniforms[key].value = texture
      uniforms.groundReady.value = Number(['groundGrass','groundDirt','groundSand','groundRock','groundSidewalk'].every(name => uniforms[name as 'groundGrass'].value))
    }))
    setResource({ material, uniforms })
    return () => { releases.forEach(release => release()); material.dispose() }
  }, [])
  useFrame(() => {
    if (resource) bindCover(resource.uniforms, cover, runtime)
    const memory = surfaceMemory(); runtime.surfaces.textures = memory.textures; runtime.surfaces.estimatedBytes = memory.bytes
    runtime.surfaces.materials=finishes.size+1+(id==='litoral-conectado'?1:0);runtime.surfaces.preparationMs=cover?.preparationMs??0
  })
  return resource?.material
}

/** Shared world-scale procedural finishes; no UV changes, geometry changes or per-building material. */
export type FinishKind = 'wall' | 'roof' | 'road' | 'roadHex' | 'roadPavers' | 'roadConcrete' | 'roadEarth' | 'concrete' | 'brick' | 'metal' | 'flat' | 'glass' | 'commercial' | 'industrial'
export const FINISH_ROUGHNESS: Record<FinishKind,number> = {wall:.95,roof:.8,road:1,roadHex:1,roadPavers:1,roadConcrete:1,roadEarth:1,concrete:1,brick:.96,metal:.48,flat:.94,glass:.34,commercial:.82,industrial:.9}
export function wallFinish(color:string):FinishKind {
  if (['#c7c8c2','#9fa9a8','#b59e82','#a87363','#7f8e8d'].includes(color)) return 'industrial'
  if (['#ece7db','#d7c6aa','#aeb4b1','#c0755b','#b69349','#6f91a2','#8c927b'].includes(color)) return 'commercial'
  if (['#eee9dc','#d9cfb5','#b9b9b0','#cb9c6c','#829a90'].includes(color)) return 'concrete'
  return ['#c78767','#a84e40'].includes(color) ? 'brick' : 'wall'
}
export const roofFinish = (color:string):FinishKind => ['#6b7472','#797d78','#8b8275'].includes(color) ? 'metal' : 'roof'
const finishes = new Map<string, { material: THREE.MeshStandardMaterial; users: number }>()
export function FinishMaterial({ color, kind = 'wall', untextured = false }: { color: string; kind?: FinishKind; untextured?: boolean }) {
  const [material, setMaterial] = useState<THREE.MeshStandardMaterial>()
  useEffect(() => {
    const key = `${kind}:${color}:${untextured}`
    let entry = finishes.get(key)
    if (!entry) {
      const next = new THREE.MeshStandardMaterial({ color, roughness: FINISH_ROUGHNESS[kind], metalness: kind === 'metal' ? .35 : kind === 'glass' ? .05 : 0, flatShading: true, side: THREE.DoubleSide })
      const textureKind: ArtTexture = kind === 'roof' ? 'ceramic' : kind === 'metal' || kind === 'industrial' ? 'metal' : kind === 'roadEarth' ? 'dirt' : ['roadHex','roadPavers','roadConcrete'].includes(kind) ? 'sidewalk' : kind === 'road' ? 'asphalt' : kind === 'brick' ? 'brick' : kind === 'concrete' || kind === 'flat' ? 'concrete' : 'plaster'
      const releaseTexture = untextured ? () => {} : acquireArtTexture(textureKind, texture => { next.map = texture; next.needsUpdate = true })
      next.userData.releaseTexture = releaseTexture
      next.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 vFinish; varying vec3 vFinishNormal;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish=(modelMatrix*vec4(position,1.0)).xyz; vFinishNormal=normalize(mat3(modelMatrix)*normal);')
        // Three broad, incommensurate frequencies avoid the visible grid produced by
        // multiplying two high-frequency sine waves in world space.
        const pattern = untextured || kind === 'glass' || kind === 'flat' ? '0.0'
          : kind === 'road' ? 'sin(vFinish.x*.73+vFinish.z*.41)*.35+sin(vFinish.x*2.3-vFinish.z*1.7)*.12'
          : kind === 'roof' ? 'sin(vFinish.x*2.1+vFinish.z*.37)*.35+sin(vFinish.z*4.4)*.12'
          : kind === 'metal' || kind === 'industrial' ? 'sin(vFinish.x*2.8+vFinish.z*.31)*.28'
          : kind === 'brick' ? 'sin(vFinish.y*2.7+vFinish.x*.43)*.28'
          : 'sin(vFinish.x*.61+vFinish.y*.29+vFinish.z*.47)*.28+sin(vFinish.x*1.7-vFinish.z*.53)*.1'
        const pavement = kind === 'roadHex' ? `
          vec2 h=vFinish.xz/.34;
          vec2 r=vec2(1.0,1.73205);
          vec2 a=mod(h,r)-r*.5;
          vec2 b=mod(h-r*.5,r)-r*.5;
          vec2 q=dot(a,a)<dot(b,b)?a:b;
          float edge=max(abs(q.x)*.866025+abs(q.y)*.5,abs(q.y));
          float grout=smoothstep(.43,.48,edge);
          float tint=fract(sin(dot(floor(h/r),vec2(127.1,311.7)))*43758.5453);
          diffuseColor.rgb*=mix(.90,1.06,tint)*(1.0-grout*.30);` : kind === 'roadPavers' ? `
          vec2 tile=fract(vFinish.xz/vec2(.42,.24));
          float joint=max(step(.94,tile.x),step(.93,tile.y));
          diffuseColor.rgb*=1.0-joint*.23;` : kind === 'roadConcrete' ? `
          vec2 tile=fract(vFinish.xz/2.0);
          float joint=max(step(.985,tile.x),step(.985,tile.y));
          diffuseColor.rgb*=1.0-joint*.12;` : ''
        const mapSample = kind.startsWith('road')
          ? 'diffuseColor.rgb*=.84+texture2D(map,metricUv).r*.38;'
          : 'vec3 texel=texture2D(map,metricUv).rgb;float luminance=dot(texel,vec3(.2126,.7152,.0722));diffuseColor.rgb*=.92+luminance*.16;'
        shader.fragmentShader = 'varying vec3 vFinish; varying vec3 vFinishNormal;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP\nvec3 n=abs(normalize(vFinishNormal));vec2 metricUv=n.y>max(n.x,n.z)?vFinish.xz/2.0:n.x>n.z?vFinish.zy/2.0:vFinish.xy/2.0;${mapSample}\n#endif`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat fade=1.0-smoothstep(25.0,100.0,distance(vFinish,cameraPosition));diffuseColor.rgb*=1.0+(${pattern})*.10*fade;${pavement}`)
      }
      next.customProgramCacheKey = () => `finish-v2-${kind}-${untextured}`
      entry = { material: next, users: 0 }; finishes.set(key, entry)
    }
    entry.users++; setMaterial(entry.material)
    const own = entry
    return () => { own.users--; queueMicrotask(() => { if (!own.users && finishes.get(key) === own) { own.material.userData.releaseTexture?.(); own.material.dispose(); finishes.delete(key) } }) }
  }, [color, kind, untextured])
  return material ? <primitive object={material} attach="material" dispose={null} /> : <meshStandardMaterial color={color} roughness={1} />
}
