import type { MapRoad } from './MapData'

export type RoadSurface = 'asphalt' | 'concrete' | 'pavers' | 'hexagonal' | 'gravel' | 'earth' | 'sand' | 'path'
export interface RoadProfile {
  category: 'highway' | 'arterial' | 'collector' | 'residential' | 'service' | 'cycleway' | 'pedestrian' | 'trail'
  surface: RoadSurface
  surfaceOrigin: 'osm' | 'override' | 'inferred'
  width: number
  lanes: number
  lanesOrigin: 'osm' | 'inferred'
  sidewalkLeft: boolean
  sidewalkRight: boolean
  sidewalkOrigin: 'osm' | 'inferred'
  sidewalkWidth: number
  markings: 'none' | 'center' | 'lanes'
}

const paved: Record<string, RoadSurface> = {
  asphalt: 'asphalt', concrete: 'concrete', 'concrete:plates': 'concrete',
  paving_stones: 'pavers', sett: 'pavers', bricks: 'pavers',
  hexagonal: 'hexagonal', 'paving_stones:hexagonal': 'hexagonal',
  gravel: 'gravel', fine_gravel: 'gravel', compacted: 'gravel',
  dirt: 'earth', ground: 'earth', earth: 'earth', unpaved: 'earth',
  sand: 'sand', wood: 'path',
}

/** Reviewed OSM IDs can be corrected here without modifying source geography. */
export const ROAD_SURFACE_OVERRIDES: Readonly<Record<string, RoadSurface>> = {}

function inferredCoastalHex(road: MapRoad, category: RoadProfile['category']): boolean {
  if (category !== 'residential' || !road.centerline.length || road.surface) return false
  const [east, north] = road.centerline[Math.floor(road.centerline.length / 2)]
  // Pilot neighborhood only; selection is deterministic and explicitly inferred.
  if (Math.hypot(east - 716.31, north - 876.49) > 1200) return false
  const id = road.osmId ?? road.id.split('@')[0]
  let hash = 2166136261
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return (hash >>> 0) % 9 === 0
}

/** The profile records whether a decision came from OSM or from a visual fallback. */
export function classifyRoad(road: MapRoad): RoadProfile {
  const highway = road.highway ?? ''
  const category: RoadProfile['category'] =
    ['motorway', 'trunk', 'motorway_link', 'trunk_link'].includes(highway) ? 'highway' :
    ['primary', 'secondary', 'primary_link', 'secondary_link'].includes(highway) ? 'arterial' :
    ['tertiary', 'tertiary_link', 'unclassified'].includes(highway) ? 'collector' :
    highway === 'cycleway' ? 'cycleway' :
    ['footway', 'pedestrian', 'steps'].includes(highway) || road.kind === 'sidewalk' ? 'pedestrian' :
    ['path', 'track', 'bridleway'].includes(highway) || road.kind === 'trail' ? 'trail' :
    highway === 'service' ? 'service' : 'residential'
  const taggedSurface = paved[(road.surface ?? '').toLowerCase()]
  const override = ROAD_SURFACE_OVERRIDES[road.osmId ?? '']
  const surface = taggedSurface ?? override ?? (inferredCoastalHex(road, category) ? 'hexagonal' : category === 'trail' || category === 'pedestrian' ? 'path' : category === 'cycleway' ? 'concrete' : 'asphalt')
  const parsedLanes = Number(road.lanes)
  const lanesExplicit = Number.isInteger(parsedLanes) && parsedLanes >= 1 && parsedLanes <= 8
  const lanes = lanesExplicit ? parsedLanes : category === 'highway' || category === 'arterial' || category === 'collector' ? 2 : 1
  const walkable = ['residential', 'collector', 'arterial', 'service'].includes(category)
    && !['gravel', 'earth', 'sand', 'path'].includes(surface)
    && !['yes', 'true', '1'].includes((road.bridge ?? '').toLowerCase())
    && !['yes', 'true', '1'].includes((road.tunnel ?? '').toLowerCase())
  const sidewalk = (road.sidewalk ?? '').toLowerCase()
  const explicit = Boolean(sidewalk || road.sidewalkLeft || road.sidewalkRight)
  const enabled = (side: string | undefined) => side === 'yes' || side === 'both' || side === 'separate'
  const left = explicit ? (road.sidewalkLeft ? enabled(road.sidewalkLeft) : ['yes', 'both', 'left'].includes(sidewalk)) : walkable && category !== 'service'
  const right = explicit ? (road.sidewalkRight ? enabled(road.sidewalkRight) : ['yes', 'both', 'right'].includes(sidewalk)) : walkable && category !== 'service'
  return {
    category, surface, surfaceOrigin: taggedSurface ? 'osm' : override ? 'override' : 'inferred',
    width: Math.max(1, Math.min(30, Number.isFinite(road.width) ? road.width : 5)),
    lanes, lanesOrigin: lanesExplicit ? 'osm' : 'inferred',
    sidewalkLeft: left, sidewalkRight: right, sidewalkOrigin: explicit ? 'osm' : 'inferred',
    sidewalkWidth: category === 'arterial' ? 1.8 : 1.35,
    markings: ['highway', 'arterial', 'collector'].includes(category) && lanes > 1 ? (road.oneway || lanes > 2 ? 'lanes' : 'center') : 'none',
  }
}

export const ROAD_COLORS: Record<RoadSurface, string> = {
  asphalt: '#585f5e', concrete: '#93928a', pavers: '#aaa38f', hexagonal: '#a49d8e',
  gravel: '#a89777', earth: '#987d60', sand: '#c4ad80', path: '#ac9570',
}
