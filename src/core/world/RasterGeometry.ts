import * as THREE from 'three'
import type { MapTerrain } from './MapData'
import type { RenderProfile } from './SpatialRendering'
type Vertex = [number,number,number]
export function terrainStride(x:number,z:number,cx:number,cz:number,profile:RenderProfile):1|2|4 {
 const d=Math.hypot(x-cx,z-cz)
 return d<=profile.terrainNearDistance?1:d<=profile.terrainMidDistance?2:4
}
export function rasterTerrainChunks(t:MapTerrain,b:[number,number,number,number],player:{x:number;z:number},p:RenderProfile) {
 const chunks:Array<{c:number;r:number;ce:number;re:number;stride:number}>=[]
 for(let r=0;r<t.rows-1;r+=32)for(let c=0;c<t.cols-1;c+=32){
  const ce=Math.min(c+32,t.cols-1),re=Math.min(r+32,t.rows-1)
  if(t.minEast+ce*t.spacingX<=b[0]||t.minEast+c*t.spacingX>=b[2]||t.maxNorth-r*t.spacingY<=b[1]||t.maxNorth-re*t.spacingY>=b[3])continue
  chunks.push({c,r,ce,re,stride:terrainStride(player.x,player.z,t.minEast+(c+ce)*.5*t.spacingX,-t.maxNorth+(r+re)*.5*t.spacingY,p)})
 }
 return chunks
}
/** Clip the SAME terrain LOD triangles, interpolating height on their planes, never a second sampled grid. */
export function rasterGeometry(t:MapTerrain,b:[number,number,number,number],chunks:ReturnType<typeof rasterTerrainChunks>) {
 const positions:number[]=[],uvs:number[]=[]
 const vertex=(c:number,r:number):Vertex=>[t.minEast+c*t.spacingX,t.elevationMeters[r*t.cols+c],-t.maxNorth+r*t.spacingY]
 function append(vertices:Vertex[]){
  for(const [axis,bound,sign] of [[0,b[0],1],[0,b[2],-1],[2,-b[3],1],[2,-b[1],-1]]){
   const input=vertices;vertices=[];if(!input.length)return
   let a=input[input.length-1],ai=(a[axis]-bound)*sign>=0
   for(const v of input){const vi=(v[axis]-bound)*sign>=0
    if(ai!==vi){const f=(bound-a[axis])/(v[axis]-a[axis]);vertices.push(a.map((n,i)=>n+(v[i]-n)*f) as Vertex)}
    if(vi)vertices.push(v);a=v;ai=vi
   }
  }
  for(let i=1;i<vertices.length-1;i++)for(const v of [vertices[0],vertices[i],vertices[i+1]]){
   positions.push(...v);uvs.push((v[0]-b[0])/(b[2]-b[0]),(-v[2]-b[1])/(b[3]-b[1]))
  }
 }
 for(const {c,r,ce,re,stride} of chunks)for(let row=r;row<re;row+=stride)for(let col=c;col<ce;col+=stride){
  const nr=Math.min(re,row+stride),nc=Math.min(ce,col+stride)
  const a=vertex(col,row),d=vertex(nc,row),bb=vertex(col,nr),cc=vertex(nc,nr)
  append([a,bb,d]);append([bb,cc,d])
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.computeBoundingSphere();return g
}
