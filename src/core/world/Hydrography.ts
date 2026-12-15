import type { MapArea, MapSector } from './MapData'
import { sectorLocalBounds } from './MapData'
import { sampleTerrainSurfaceElevation } from './RoadGeometry'
import type { GraphicsQuality } from '../../shared/types/game'
export type WaterKind = 'ocean' | 'bay' | 'river' | 'lake' | 'lagoon' | 'canal' | 'estuary' | 'wetland' | 'unknown-water'
export function waterKind(area: MapArea): WaterKind {
  const k = area.kind
  if (['ocean','bay','river','lake','lagoon','canal','estuary','wetland'].includes(k)) return k as WaterKind
  if (k === 'pond' || k === 'reservoir') return 'lake'
  // Historic "waterway" lost the original waterway subtype: do not invent one.
  return 'unknown-water'
}
export function containsWaterPoint(area: MapArea, x: number, north: number) {
  const inside = (ring: [number, number][]) => {
    let result = false
    for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const a=ring[i],b=ring[j]
      if ((a[1]>north)!==(b[1]>north) && x<(b[0]-a[0])*(north-a[1])/(b[1]-a[1])+a[0]) result=!result
    }
    return result
  }
  return Boolean(area.rings[0]?.length && inside(area.rings[0]) && !area.rings.slice(1).some(inside))
}
export function surfaceAt(sector: MapSector, x: number, z: number) {
  const b=sectorLocalBounds(sector)
  if (![x,z].every(Number.isFinite) || x<b.minEast || x>b.maxEast || -z<b.minNorth || -z>b.maxNorth) return { type: 'unknown' as const }
  if (sector.coverage && !sector.coverage.some(rings=>containsWaterPoint({id:'coverage',kind:'coverage',rings},x,-z))) return {type:'unknown' as const}
  const area=sector.water?.find(a=>containsWaterPoint(a,x,-z))
  return area ? { type:'water' as const, kind:waterKind(area), id:area.id } : { type:'land-or-unmapped-water' as const }
}
/** Calm closed water has a common visual level; it is an estimate, not surveyed elevation.
 * River vertices use the shared DEM. No bathymetry is inferred from this function. */
export function waterSurfaceElevation(area: MapArea, terrain: MapSector['terrain'], x: number, north: number) {
  if (area.elevation !== undefined) return area.elevation
  if (waterKind(area)==='ocean' || waterKind(area)==='bay') return 0
  if (['lake','lagoon'].includes(waterKind(area))) {
    const heights=(area.rings[0]??[]).map(p=>sampleTerrainSurfaceElevation(terrain,...p)).sort((a,b)=>a-b)
    return (heights[Math.floor(heights.length/2)]??0)+.04
  }
  return sampleTerrainSurfaceElevation(terrain,x,north)+.04
}
export function waterProfile(quality: GraphicsQuality) {
  return { low: { waves: .15, bands: 1, glint: 0 }, balanced: { waves: .35, bands: 2, glint: 0 },
    high: { waves: .55, bands: 2, glint: 0 }, ultra: { waves: .7, bands: 3, glint: .15 } }[quality]
}
