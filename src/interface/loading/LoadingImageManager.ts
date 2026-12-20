export interface LoadingImage { id: string; src: string; enabled: boolean; weight: number; position: string }
export interface LoadingManifest { version: 1; rotationSeconds: number; transitionMs: number; images: LoadingImage[] }
export function parseLoadingManifest(value: unknown): LoadingManifest {
 const data=value as LoadingManifest
 if(!data||data.version!==1||!Array.isArray(data.images))throw Error('Manifesto visual inválido')
 const images=data.images.filter(i=>i&&typeof i.id==='string'&&/^\/assets\/loading\/[a-zA-Z0-9_-]+\.webp$/.test(i.src)&&i.enabled&&Number.isFinite(i.weight)&&i.weight>0&&typeof i.position==='string'&&/^(center|left|right|top|bottom|[0-9]{1,3}% [0-9]{1,3}%)$/.test(i.position))
 return {version:1,rotationSeconds:Math.max(0,Math.min(60,Number(data.rotationSeconds)||0)),transitionMs:Math.max(0,Math.min(2000,Number(data.transitionMs)||0)),images}
}
export function chooseLoadingImage(images: LoadingImage[], previous?: string, random=Math.random): LoadingImage|undefined {
 const pool=images.length>1?images.filter(i=>i.id!==previous):images
 if(!pool.length)return undefined
 const total=pool.reduce((sum,i)=>sum+i.weight,0)
 let pick=Math.min(.999999,Math.max(0,random()))*total
 for(const image of pool){pick-=image.weight;if(pick<0)return image}
 return pool.at(-1)
}
export function preloadLoadingImage(src:string):Promise<boolean> {
 return new Promise(resolve=>{const image=new Image();image.onload=()=>resolve(true);image.onerror=()=>resolve(false);image.src=src})
}
