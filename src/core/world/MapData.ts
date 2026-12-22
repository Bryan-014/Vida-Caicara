import { terrainAt, type ResidentDem } from './DemStreaming'
import { validateMapSector } from './validateMapSector'
import buildingPalette from './buildingPalette.json'
/** Processed metric map contract. Coordinates use metres in SIRGAS 2000 / UTM 22S (EPSG:31982). */
export interface MapTerrain {
  detailTiles?: Map<string, MapTerrain>
  surfacePositions?: number[]
  oceanMask?: [number,number][][][]

  cols: number; rows: number; minEast: number; maxEast: number; minNorth: number; maxNorth: number
  spacingX: number; spacingY: number; resolutionMeters: number; verticalDatum: string; surfaceModel: 'DSM' | 'DTM'
  source: string; sourceUrl?: string; elevationMeters: number[]; minElevation: number; maxElevation: number
}
export interface MapBuilding { id: string; source?: string; name?: string; footprint: [number, number][]; holes?: [number, number][][]; height: number; elevation?: number; heightSource?: string; confidence?: number; color?: string; levels?: string | null; buildingType?: string; buildingUse?: string; roofShape?: string }
export interface MapRoad { id: string; centerline: [number, number][]; width: number; kind: 'street' | 'sidewalk' | 'trail'; name?: string; highway?: string; surface?: string; lanes?: string; maxspeed?: string; oneway?: boolean; sidewalk?: string; sidewalkLeft?: string; sidewalkRight?: string; service?: string; cycleway?: string; shoulder?: string; smoothness?: string; turnLanes?: string; junction?: string; crossing?: string; lit?: string; widthTag?: string; bridge?: string; bridgeStructure?: string; layer?: number; level?: string; tunnel?: string; ele?: string; incline?: string; osmId?: string; stationOffsetMeters?: number }
export interface MapArea { id: string; rings: [number, number][][]; kind: string; name?: string; elevation?: number }
export interface MapPointOfInterest { id: string; position: [number, number]; kind: string; name?: string }
export interface MapSector {
  cartographicLand?: [number,number][][][]
  cartographicOcean?: [number,number][][][]
  cartographicBounds?: [number,number,number,number]
  terrainTiles?: ResidentDem[]
  coverage?: [number,number][][][]
  destinations?: Array<{id:string;name:string;position:[number,number];elevation:number}>

  mapOverview?: { roads: MapRoad[] }
  /** Offline vegetation pilot; an empty array is a valid prepared resident set. */
  preparedTrees?: [number, number][]
  id: string; regionId: string; origin: [number, number]; buildings: MapBuilding[]; roads: MapRoad[]
  coordinateSystem?: string; unit?: 'meters'; bounds?: { west: number; south: number; east: number; north: number; width: number; height: number; minEast?: number; maxEast?: number; minNorth?: number; maxNorth?: number }
  vegetation?: MapArea[]; water?: MapArea[]; pointsOfInterest?: MapPointOfInterest[]; spawn?: [number, number]; spawnElevation?: number; terrain?: MapTerrain
  metadata?: {
    source: string; attribution: string; retrievedAt: string; license: string; queryMode?: string
    osmSnapshots?: Array<{ timestamp: string; generator: string }>
    supplementalBuildingSources?: Array<Record<string, unknown>>
    buildingAudit?: { sourceElements: number; sourceByElementType: Record<string, number>; exportedFootprints: number; outsideSector: number; withoutPolygon: number; invalidGeometryRepaired: number }
    elevation?: { source: string; sourceUrl?: string; resolutionMeters: number; surfaceModel: 'DSM' | 'DTM'; verticalDatum: string }
  }
}
/** Registry entry in the shared projected coordinate frame; bounds and origin are absolute UTM metres. */
export interface MapSectorDescriptor {
  id: string; name: string; path: string
  geographicBounds: { west: number; south: number; east: number; north: number }
  projectedBounds: { minEast: number; maxEast: number; minNorth: number; maxNorth: number }
  projectedOrigin: [number, number]
  elevation: { source: string; resolutionMeters: number; verticalDatum: string }
  layers: Array<'terrain' | 'roads' | 'buildings' | 'vegetation' | 'water' | 'pointsOfInterest'>
  sources: Array<{ name: string; license: string; attribution: string }>
  generatedAt: string
  neighbors: string[]
}
/** Manifest fixes one global projected origin so sector-local vertices can share one world frame. */
export interface MapSectorManifest {
  schemaVersion: 1; regionId: string; coordinateSystem: 'EPSG:31982'; unit: 'meters'
  globalOrigin: [number, number]; sectors: MapSectorDescriptor[]
}
/** Translate a projected sector origin into Three.js X/Z relative to the manifest origin. */
export function sectorWorldOffset(projectedOrigin: [number, number], globalOrigin: [number, number]): [number, number] {
  const east = projectedOrigin[0] - globalOrigin[0]
  const northInWorldZ = -(projectedOrigin[1] - globalOrigin[1])
  return [east === 0 ? 0 : east, northInWorldZ === 0 ? 0 : northInWorldZ]
}
/** Sector rectangles touch within tolerance; overlap is intentionally not treated as adjacency. */
export function sectorsShareEdge(
  a: MapSectorDescriptor['projectedBounds'], b: MapSectorDescriptor['projectedBounds'], toleranceMeters = 0.05,
): boolean {
  const verticalTouch = Math.abs(a.maxEast - b.minEast) <= toleranceMeters || Math.abs(b.maxEast - a.minEast) <= toleranceMeters
  const verticalOverlap = Math.min(a.maxNorth, b.maxNorth) - Math.max(a.minNorth, b.minNorth) > toleranceMeters
  const horizontalTouch = Math.abs(a.maxNorth - b.minNorth) <= toleranceMeters || Math.abs(b.maxNorth - a.minNorth) <= toleranceMeters
  const horizontalOverlap = Math.min(a.maxEast, b.maxEast) - Math.max(a.minEast, b.minEast) > toleranceMeters
  return (verticalTouch && verticalOverlap) || (horizontalTouch && horizontalOverlap)
}
/** Bilinear sample of the north-to-south grid; returns undefined for legacy sectors without a DEM. */
export function sampleTerrainElevation(terrain: MapTerrain | undefined, east: number, north: number): number | undefined {
  if (!terrain || terrain.elevationMeters.length !== terrain.cols * terrain.rows || terrain.cols < 2 || terrain.rows < 2) return undefined
  terrain = terrainAt(terrain, east, north)
  const x = Math.min(terrain.cols - 1, Math.max(0, (east - terrain.minEast) / terrain.spacingX))
  const y = Math.min(terrain.rows - 1, Math.max(0, (terrain.maxNorth - north) / terrain.spacingY))
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(terrain.cols - 1, x0 + 1), y1 = Math.min(terrain.rows - 1, y0 + 1)
  const tx = x - x0, ty = y - y0
  const at = (col: number, row: number) => terrain.elevationMeters[row * terrain.cols + col]
  const top = at(x0, y0) * (1 - tx) + at(x1, y0) * tx
  const bottom = at(x0, y1) * (1 - tx) + at(x1, y1) * tx
  return top * (1 - ty) + bottom * ty
}
export type BuildingClass = 'residential' | 'commercial' | 'industrial' | 'public' | 'generic'
export interface BuildingVisualIdentity { buildingId: string; wallColor: string; roofColor: string; accentColor: string; materialType: string; proceduralSeed: number }
/** Classification is visual only and uses the OSM `building=*` value when present. */
export function classifyBuilding(type?: string): BuildingClass {
  switch ((type ?? '').toLowerCase()) {
    case 'house': case 'detached': case 'semidetached_house': case 'residential': case 'apartments': case 'bungalow': return 'residential'
    case 'commercial': case 'retail': case 'hotel': case 'pharmacy': case 'kiosk': case 'office': return 'commercial'
    case 'industrial': case 'warehouse': case 'factory': case 'garages': return 'industrial'
    case 'school': case 'civic': case 'public': case 'stadium': case 'hospital': case 'university': return 'public'
    default: return 'generic'
  }
}
export const BUILDING_WALL_PALETTES: Record<BuildingClass, readonly string[]> = buildingPalette.wall
export const BUILDING_ROOF_PALETTES: Record<BuildingClass, readonly string[]> = buildingPalette.roof
export function buildingVisualIdentity(type: string | undefined, id: string): BuildingVisualIdentity {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  const category = classifyBuilding(type), seed = Math.abs(hash)
  return { buildingId: id, wallColor: BUILDING_WALL_PALETTES[category][seed % BUILDING_WALL_PALETTES[category].length],
    roofColor: BUILDING_ROOF_PALETTES[category][Math.floor(seed / 7) % BUILDING_ROOF_PALETTES[category].length],
    accentColor: category === 'industrial' ? '#474e4e' : '#536b72', materialType: category, proceduralSeed: seed }
}
export function buildingDisplayColor(type: string | undefined, id: string): string { return buildingVisualIdentity(type, id).wallColor }
/** Convert local UTM metres (east, north) to Three.js (x, y, z). */
export function mapCoordinateToWorld(position: [number, number], elevation = 0): [number, number, number] {
  return [position[0], elevation, -position[1]]
}
/** Convert Three.js world X/Z back to local map east/north metres. */
export function worldCoordinateToMap(position: { x: number; z: number }): [number, number] {
  return [position.x, -position.z]
}
/** SVG map coordinates retain east as X and use Three.js Z as screen-down Y. */
export function mapCoordinateToSvg(position: [number, number]): [number, number] {
  return [position[0], -position[1]]
}
export function worldCoordinateToSvg(position: { x: number; z: number }): [number, number] {
  return [position.x, position.z]
}
/** SVG uses positive Y downward; this rotation keeps the camera's forward vector pointing up. */
export function mapMarkerRotation(yaw: number): number { return yaw === 0 ? 0 : -yaw }
export function sectorLocalBounds(sector: MapSector) {
  const bounds = sector.bounds
  const minEast = bounds?.minEast ?? 0
  const maxEast = bounds?.maxEast ?? minEast + (bounds?.width ?? 1000)
  const minNorth = bounds?.minNorth ?? 0
  const maxNorth = bounds?.maxNorth ?? minNorth + (bounds?.height ?? 1000)
  return { minEast, maxEast, minNorth, maxNorth, width: maxEast - minEast, height: maxNorth - minNorth }
}
export function areaDisplayColor(kind: string, water = false): string {
  if (water) return kind === 'waterway' ? '#4c9ca5' : kind === 'ocean' ? '#438e96' : '#5cabb0'
  if (kind === 'beach') return '#d9bd86'
  if (kind === 'wood' || kind === 'forest') return '#587c59'
  if (kind === 'sports_hall') return '#a6a28e'
  if (kind === 'peak') return '#a6a188'
  return '#86a179'
}
export function roadDisplayStyle(highway: string | undefined, kind: MapRoad['kind'], width: number, surface?: string) {
  const primary = ['motorway', 'trunk', 'primary', 'secondary', 'primary_link'].includes(highway ?? '')
  const trail = kind === 'trail' || ['footway', 'path', 'track', 'cycleway'].includes(highway ?? '')
  const surfaceColor: Record<string, string> = { asphalt: '#555f5c', concrete: '#85847d', 'concrete:plates': '#85847d', paving_stones: '#a29b87', sett: '#827b6a', gravel: '#aa936e', fine_gravel: '#aa936e', sand: '#c3ad80', ground: '#a88f68', dirt: '#9e805d', unpaved: '#a88f68', wood: '#92795d' }
  return { color: kind === 'sidewalk' ? '#c9bea5' : trail ? '#b18a5f' : surfaceColor[surface ?? ''] ?? (primary ? '#555f5c' : '#777b73'),
    width: Math.max(trail ? 1.5 : 2, width * (primary ? 1.25 : kind === 'sidewalk' ? 0.65 : 0.85)), trail }
}

function pointInRing(point: [number, number], ring: [number, number][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [jx, jy] = ring[j]
    if ((y > point[1]) !== (jy > point[1]) && point[0] < (jx - x) * (point[1] - y) / (jy - y) + x) inside = !inside
  }
  return inside
}
function pointInArea(point: [number, number], rings: [number, number][][]) {
  return Boolean(rings[0] && pointInRing(point, rings[0]) && !rings.slice(1).some((ring) => pointInRing(point, ring)))
}
function segmentDistance(point: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy))
}
function distanceToRings(point: [number, number], rings: [number, number][][]) {
  return Math.min(...rings.flatMap((ring) => ring.map((vertex, index) => segmentDistance(point, vertex, ring[(index + 1) % ring.length]))))
}
function stableHash(value: string) {
  let hash = 2166136261
  for (const char of value) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619) }
  return hash >>> 0
}
/** Sparse deterministic trees sampled only inside mapped green polygons and clear of mapped features. */
const vegetationObstacleIndexes = new WeakMap<object, Map<string, unknown[]>>()
export function createVegetationTreePositions(sector: MapSector, onTree?: (areaId: string, point: [number, number]) => void): [number, number][] {
  const result: [number, number][] = []
  const treeBins = new Map<string, [number, number][]>()
  const treeBinSize = 3.4
  const nearbyTree = ([east, north]: [number, number]) => {
    const x = Math.floor(east / treeBinSize), y = Math.floor(north / treeBinSize)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
      if (treeBins.get(`${x + dx}:${y + dy}`)?.some(([px, py]) => Math.hypot(east - px, north - py) < treeBinSize)) return true
    return false
  }
  const addTree = (point: [number, number], areaId: string) => {
    result.push(point)
    onTree?.(areaId, point)
    const key = `${Math.floor(point[0] / treeBinSize)}:${Math.floor(point[1] / treeBinSize)}`
    const bin = treeBins.get(key) ?? []; bin.push(point); treeBins.set(key, bin)
  }
  const greenKinds = new Set(['park', 'garden', 'grass', 'wood', 'forest', 'orchard', 'recreation_ground'])
  const indexSize = 100, obstaclePadding = 24
  const index = <T,>(features: T[], coordinates: (feature: T) => [number, number][]) => {
    const cached = vegetationObstacleIndexes.get(features)
    if (cached) return cached as Map<string, T[]>
    const bins = new Map<string, T[]>()
    for (const feature of features) {
      const points = coordinates(feature)
      if (!points.length) continue
      const xs = points.map(([x]) => x), ns = points.map(([, n]) => n)
      const minX = Math.floor((Math.min(...xs) - obstaclePadding) / indexSize), maxX = Math.floor((Math.max(...xs) + obstaclePadding) / indexSize)
      const minZ = Math.floor((-Math.max(...ns) - obstaclePadding) / indexSize), maxZ = Math.floor((-Math.min(...ns) + obstaclePadding) / indexSize)
      for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
        const key = `${x}:${z}`, bin = bins.get(key) ?? []; bin.push(feature); bins.set(key, bin)
      }
    }
    vegetationObstacleIndexes.set(features, bins as Map<string, unknown[]>)
    return bins
  }
  const buildingIndex = index(sector.buildings, (b) => b.footprint)
  const roadIndex = index(sector.roads, (r) => r.centerline)
  const waterIndex = index(sector.water ?? [], (w) => w.rings.flat())
  const nearby = <T,>(bins: Map<string, T[]>, east: number, north: number) => bins.get(`${Math.floor(east / indexSize)}:${Math.floor(-north / indexSize)}`) ?? []
  for (const area of sector.vegetation ?? []) {
    if (!greenKinds.has(area.kind) || !area.rings[0]?.length) continue
    const ring = area.rings[0]
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const [x, y] of ring) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
    const polygonArea = Math.abs(ring.reduce((sum, [x, y], index) => {
      const [nx, ny] = ring[(index + 1) % ring.length]
      return sum + x * ny - nx * y
    }, 0)) / 2
    if (polygonArea < 45) continue
    const density = area.kind === 'wood' || area.kind === 'forest' ? 120 : 230
    const target = Math.min(30, Math.max(1, Math.floor(polygonArea / density)))
    let seed = stableHash(area.id)
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    let tries = 0, placed = 0
    while (placed < target && tries++ < target * 35) {
      const point: [number, number] = [minX + random() * (maxX - minX), minY + random() * (maxY - minY)]
      if (!pointInArea(point, area.rings)) continue
      if (nearby(waterIndex, ...point).some((water) => pointInArea(point, water.rings) || distanceToRings(point, water.rings) < 1.5)) continue
      if (nearby(buildingIndex, ...point).some((building) => pointInRing(point, building.footprint) || distanceToRings(point, [building.footprint]) < 1.5)) continue
      const nearRoad = nearby(roadIndex, ...point).some((road) => road.centerline.slice(1).some((next, index) => segmentDistance(point, road.centerline[index], next) < road.width / 2 + 1.8))
      if (nearRoad || nearbyTree(point)) continue
      addTree(point, area.id); placed++
    }
  }
  return result
}
export type MapFeatureCategory = 'road' | 'building' | 'vegetation' | 'water' | 'poi'
/** Namespace each source ID by category to prevent cross-layer React key collisions. */
export function mapFeatureKey(category: MapFeatureCategory, id: string): string {
  return `${category}:${id}`
}
export interface MapLoader { loadSector(sectorId: string, signal?: AbortSignal): Promise<MapSector> }
export interface MapSectorLoadMetrics { responseMs: number; bodyReadMs: number; jsonParseMs: number; jsonBytes: number }
/** Demo stays separate from this interface; future loaders can read processed GeoJSON/JSON sectors. */
export class JsonMapLoader implements MapLoader {
  constructor(private readonly baseUrl = '/maps/sectors') {}
  async loadSector(sectorId: string, signal?: AbortSignal): Promise<MapSector> {
    return (await this.loadSectorWithMetrics(sectorId, signal)).sector
  }
  async loadSectorWithMetrics(sectorId: string, signal?: AbortSignal): Promise<{ sector: MapSector; metrics: MapSectorLoadMetrics }> {
    const started = performance.now()
    const response = await fetch(`${this.baseUrl}/${encodeURIComponent(sectorId)}.json`, { signal })
    if (!response.ok) throw new Error(`Não foi possível baixar o mapa ${sectorId} (HTTP ${response.status}).`)
    const responseMs = performance.now() - started
    const bodyStarted = performance.now()
    const text = await response.text()
    const bodyReadMs = performance.now() - bodyStarted
    const jsonBytes = new TextEncoder().encode(text).byteLength
    const parseStarted = performance.now()
    let sector: unknown
    try { sector = JSON.parse(text) } catch { throw new Error(`O arquivo do mapa ${sectorId} não contém JSON válido.`) }
    const jsonParseMs = performance.now() - parseStarted
    validateMapSector(sector, sectorId)
    return { sector, metrics: { responseMs, bodyReadMs, jsonParseMs, jsonBytes } }
  }
  async loadManifest(signal?: AbortSignal): Promise<MapSectorManifest> {
    const response = await fetch(`${this.baseUrl}/../manifest.json`, { signal })
    if (!response.ok) throw new Error(`Could not load map sector manifest: ${response.status}`)
    return response.json() as Promise<MapSectorManifest>
  }
}
