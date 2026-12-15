import { createDetailTexture, detailResolution, surfaceResolution } from '../../src/core/world/SurfaceMaterials'
import { textureBytes } from '../../src/core/world/RasterResources'
const rows=[]
for(const quality of ['low','balanced','high','ultra'] as const){
 const size=detailResolution(quality)
 createDetailTexture(size).dispose()
 const samples=[]
 for(let i=0;i<10;i++) { const start=performance.now();const texture=createDetailTexture(size);samples.push(performance.now()-start);texture.dispose() }
 const ordered=[...samples].sort((a,b)=>a-b)
 rows.push({quality,repeatPixels:size,maskPixels:surfaceResolution(quality),estimatedTextureBytes:textureBytes(size)+textureBytes(surfaceResolution(quality)),meanPreparationMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95PreparationMs:ordered[Math.ceil(samples.length*.95)-1],samples})
}
console.log(JSON.stringify({kind:'CPU texture creation only; not FPS, GPU upload, network, sustained benchmark or heap measurement',warmups:1,samples:10,rows},null,2))
