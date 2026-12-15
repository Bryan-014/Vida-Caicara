import type { MapTerrain } from './MapData'
export interface TerrainBlock { id:string; colStart:number;rowStart:number;colEnd:number;rowEnd:number;minX:number;maxX:number;minZ:number;maxZ:number }
/** Integer sample ranges share a border, never a triangle. Original sampling and diagonal are unchanged. */
export function terrainBlocks(t:MapTerrain,cells=32):TerrainBlock[]{
 if(!Number.isInteger(cells)||cells<1)throw Error('Invalid DEM block size')
 const result:TerrainBlock[]=[]
 for(let r=0;r<t.rows-1;r+=cells)for(let c=0;c<t.cols-1;c+=cells){
  const colEnd=Math.min(c+cells,t.cols-1),rowEnd=Math.min(r+cells,t.rows-1)
  result.push({id:`${r}:${c}`,colStart:c,rowStart:r,colEnd,rowEnd,minX:t.minEast+c*t.spacingX,maxX:t.minEast+colEnd*t.spacingX,minZ:-t.maxNorth+r*t.spacingY,maxZ:-t.maxNorth+rowEnd*t.spacingY})
 }
 return result
}
export function requiredTerrainBlocks(blocks:TerrainBlock[],p:{x:number;z:number},margin=120){
 return blocks.filter(b=>Math.hypot(Math.max(b.minX-p.x,0,p.x-b.maxX),Math.max(b.minZ-p.z,0,p.z-b.maxZ))<=margin)
}
export function terrainBlockPositions(t:MapTerrain,b:TerrainBlock){
 const result:number[]=[]
 for(let r=b.rowStart;r<=b.rowEnd;r++)for(let c=b.colStart;c<=b.colEnd;c++)result.push(t.minEast+c*t.spacingX,t.elevationMeters[r*t.cols+c],-t.maxNorth+r*t.spacingY)
 return result
}
