import type { MapSector } from '../../core/world/MapData'
/** Conservative viewport selection (diagonal circle covers a rotated minimap).
 * Hard DOM caps make the cost explicit even in very dense imported datasets. */
export function mapVisibleFeatures(sector: MapSector, center: [number,number], width:number, height:number) {
  const radius=Math.hypot(width,height)/2
  const intersects=(points:[number,number][])=>{
    let x0=Infinity,n0=Infinity,x1=-Infinity,n1=-Infinity
    for(const [x,n] of points){x0=Math.min(x0,x);x1=Math.max(x1,x);n0=Math.min(n0,n);n1=Math.max(n1,n)}
    return x1>=center[0]-radius && x0<=center[0]+radius && n1>=-center[1]-radius && n0<=-center[1]+radius
  }
  const roads=[...new Map([...(sector.mapOverview?.roads??[]),...sector.roads].map(r=>[r.id,r])).values()]
  return {...sector,
    roads:roads.filter(r=>intersects(r.centerline)&&(width<18000||['motorway','trunk','primary','secondary','tertiary'].includes(r.highway??''))).slice(0,1200),
    buildings:width<1800?sector.buildings.filter(b=>intersects(b.footprint)).slice(0,1000):[],
    vegetation:sector.vegetation?.filter(a=>intersects(a.rings.flat())),
    water:sector.water?.filter(a=>intersects(a.rings.flat()) || a.kind==='ocean'),
    pointsOfInterest:sector.pointsOfInterest?.filter(p=>intersects([p.position])),
  }
}
