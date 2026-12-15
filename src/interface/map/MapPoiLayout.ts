import type { MapPointOfInterest } from '../../core/world/MapData'
/** Keep one representative per roughly 32 screen pixels, independent of map scale. */
export function layoutMapPois(points:MapPointOfInterest[],width:number,compact:boolean){
 if(compact||width>20000)return []
 const cell=Math.max(1,width/32)
 const buckets=new Map<string,MapPointOfInterest>()
 for(const p of points){
  const [x,n]=p.position,key=`${Math.floor(x/cell)}:${Math.floor(n/cell)}`
  const old=buckets.get(key)
  if(!old || (!old.name && p.name) || (Boolean(old.name)===Boolean(p.name) && p.id.localeCompare(old.id)<0))buckets.set(key,p)
 }
 return [...buckets.values()].slice(0,width<1500?100:width<6000?65:35)
}
