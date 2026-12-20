import { buildingDisplayColor, type MapBuilding } from './MapData'
import type { GraphicsQuality } from '../../shared/types/game'

export type Relevance = 0 | 1 | 2 | 3
export type BuildingLod = 0 | 1 | 2 | 3 | 4
/** Separate, authored data. Never write these fields into generated map files. */
export interface WorldOverride {
  buildingId: string
  relevance?: Relevance
  lodDistances?: [number, number, number, number]
  modelGlb?: string
  simplifiedModelGlb?: string
  geographicImportance?: number
  landscapeImportance?: number
}
export type BuildingRenderMode = 'original' | 'incremental' | 'structure'
export type BuildingDataMode = 'json' | 'binary' | 'mesh'
export interface HlodOptions { legacy: boolean; mode: BuildingRenderMode; dataMode: BuildingDataMode; relevance: boolean; screenSize: boolean; regions: boolean; landmarks: boolean }
export const DEFAULT_HLOD_OPTIONS: HlodOptions = { legacy: false, mode: 'incremental', dataMode: 'json', relevance: true, screenSize: true, regions: false, landmarks: false }
export const HLOD_RULES = {
  leafSize: 100, parentSize: 800, hysteresis: 0.12, updateSeconds: 0.2,
  relevantArea: 400, highArea: 1800, landmarkArea: 6000,
  relevantVolume: 6000, highVolume: 30000, relevantSpan: 60,
  relevantHeight: 15, highHeight: 30, landmarkHeight: 60,
} as const
export interface HlodProfile { distances: [number, number, number, number]; maxDistance: number; pixels: number; density: number }
export function hlodProfile(quality: GraphicsQuality, maxDistance: number, density = 1): HlodProfile {
  const scale = { low: 0.7, balanced: 1, high: 1.2, ultra: 1.4 }[quality]
  return { distances: [250 * scale, 800 * scale, 2000 * scale, Math.min(5000 * scale, maxDistance)], maxDistance, pixels: 12 / scale, density: density * scale }
}
export interface PreparedBuilding {
  building: MapBuilding; x: number; y: number; z: number; width: number; depth: number
  area: number; volume: number; size: number; relevance: Relevance; heightReliability: 'measured' | 'levels' | 'fallback'
  override?: WorldOverride
}
function ringArea(ring: [number, number][]) {
  return Math.abs(ring.reduce((s, a, i) => { const b = ring[(i + 1) % ring.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)) / 2
}
export function prepareBuilding(building: MapBuilding, override?: WorldOverride): PreparedBuilding {
  const xs = building.footprint.map(p => p[0]), zs = building.footprint.map(p => -p[1])
  const width = Math.max(...xs) - Math.min(...xs), depth = Math.max(...zs) - Math.min(...zs)
  const area = Math.max(0, ringArea(building.footprint) - (building.holes ?? []).reduce((s, r) => s + ringArea(r), 0))
  const heightReliability = building.heightSource === 'osm:height' || building.heightSource === 'height' || building.heightSource === 'osm-height' ? 'measured' : building.heightSource === 'osm:building:levels' || building.heightSource === 'levels' || building.heightSource === 'building:levels' ? 'levels' : 'fallback'
  const trustedHeight = heightReliability === 'fallback' ? 0 : building.height
  const trustedVolume = area * trustedHeight
  const confidence = building.confidence ?? 1
  let relevance: Relevance = area >= HLOD_RULES.landmarkArea || trustedHeight >= HLOD_RULES.landmarkHeight ? 3
    : area >= HLOD_RULES.highArea || trustedHeight >= HLOD_RULES.highHeight || trustedVolume >= HLOD_RULES.highVolume ? 2
    : area >= HLOD_RULES.relevantArea || trustedHeight >= HLOD_RULES.relevantHeight || trustedVolume >= HLOD_RULES.relevantVolume || (Math.max(width, depth) >= HLOD_RULES.relevantSpan && area >= 200) ? 1 : 0
  if (['church', 'cathedral', 'tower', 'monument'].includes(building.buildingType ?? '')) relevance = Math.max(relevance, 2) as Relevance
  if (confidence < 0.8) relevance = Math.min(relevance, 1) as Relevance
  if (override?.geographicImportance || override?.landscapeImportance) relevance = Math.max(relevance, Math.min(3, override.geographicImportance ?? 0) , Math.min(3, override.landscapeImportance ?? 0)) as Relevance
  relevance = override?.relevance ?? relevance
  return { building, x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2,
    y: (building.elevation ?? 0) + building.height / 2, width, depth, area, volume: area * building.height,
    size: Math.max(width, depth, building.height), relevance, heightReliability, override }
}
export interface UrbanGroup {
  id: string; parentId: string; buildings: PreparedBuilding[]
  minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number
}
/** A content key survives page eviction/reload and changes with the structural source. */
export function buildingStructureKey(group: UrbanGroup): string {
  return `structure:${group.id}:${JSON.stringify(group.buildings.map(({ building: b }) =>
    [b.id, b.height, b.elevation, b.buildingType, b.roofShape, b.footprint, b.holes]))}`
}
export function buildingBaseColor(building: MapBuilding): string {
  return buildingDisplayColor(building.buildingType, building.id)
}
export function dominantBuildingColor(buildings: PreparedBuilding[]): string {
  const counts = new Map<string, number>()
  for (const { building } of buildings) {
    const color = buildingBaseColor(building)
    counts.set(color, (counts.get(color) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '#c9b89d'
}
/** Two-level hierarchy. Leaves retain stable feature IDs; parents match the existing cells. */
export function buildUrbanHierarchy(buildings: MapBuilding[], overrides: WorldOverride[] = []): Map<string, UrbanGroup[]> {
  const authored = new Map(overrides.map(o => [o.buildingId, o]))
  const leaves = new Map<string, UrbanGroup>()
  for (const b of buildings) {
    if (!b.footprint.length) continue
    const p = prepareBuilding(b, authored.get(b.id)), x = Math.floor(p.x / 100), z = Math.floor(p.z / 100)
    const id = `${x}:${z}`, parentId = `${Math.floor(p.x / 800)}:${Math.floor(p.z / 800)}:800`
    let g = leaves.get(id)
    if (!g) { g = { id, parentId, buildings: [], minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity }; leaves.set(id, g) }
    g.buildings.push(p)
    g.minX = Math.min(g.minX, p.x - p.width / 2); g.maxX = Math.max(g.maxX, p.x + p.width / 2)
    g.minZ = Math.min(g.minZ, p.z - p.depth / 2); g.maxZ = Math.max(g.maxZ, p.z + p.depth / 2)
    g.minY = Math.min(g.minY, b.elevation ?? 0); g.maxY = Math.max(g.maxY, (b.elevation ?? 0) + b.height)
  }
  const parents = new Map<string, UrbanGroup[]>()
  for (const g of leaves.values()) { const groups = parents.get(g.parentId) ?? []; groups.push(g); parents.set(g.parentId, groups) }
  return parents
}
export function projectedPixels(size: number, distance: number, fov: number, renderHeight: number) {
  return size * renderHeight / (2 * Math.tan(fov * Math.PI / 360) * Math.max(1, distance))
}
export function resolveBuildingLod(distance: number, profile: HlodProfile, previous?: BuildingLod, custom?: WorldOverride['lodDistances']): BuildingLod {
  const thresholds = custom ?? profile.distances
  let result: BuildingLod = 4
  for (let i = 0; i < 4; i++) {
    const margin = previous === undefined ? 1 : previous <= i ? 1 + HLOD_RULES.hysteresis : 1 - HLOD_RULES.hysteresis
    if (distance <= thresholds[i] * margin) { result = i as BuildingLod; break }
  }
  return result
}
export type DiscardReason = 'distance' | 'frustum' | 'relevance' | 'screen' | null
export function selectBuilding(p: PreparedBuilding, camera: { x: number; y: number; z: number }, fov: number, renderHeight: number,
  profile: HlodProfile, options: HlodOptions, previous?: BuildingLod, wasVisible = false): { lod: BuildingLod; reason: DiscardReason } {
  const distance = Math.hypot(camera.x - p.x, camera.y - p.y, camera.z - p.z)
  const lod = resolveBuildingLod(distance, profile, previous, p.override?.lodDistances)
  if (distance > profile.maxDistance) return { lod, reason: 'distance' }
  if (lod === 4) return { lod, reason: 'relevance' }
  if (options.relevance && ((lod === 2 && p.relevance < 1) || (lod === 3 && p.relevance < 2))) return { lod, reason: 'relevance' }
  const pixels = projectedPixels(p.size, distance, fov, renderHeight)
  const threshold = profile.pixels / Math.max(0.25, profile.density) * (wasVisible ? 0.8 : 1.2)
  if (options.screenSize && lod > 0 && p.relevance !== 3 && pixels < threshold) return { lod, reason: 'screen' }
  return { lod, reason: null }
}
export interface HlodStats {
  total: number; candidates: number; lods: number[]; distance: number; frustum: number; relevance: number; screen: number
  landmarks: number; proxies: number; groups: number; updateMs: number; transitions: number; buildMs: number
  structureBuilds: number; detailBuilds: number; structureHits: number; detailHits: number; structureDisposals: number; detailDisposals: number; matrixMs: number
}
export function emptyHlodStats(total = 0): HlodStats {
  return { total, candidates: 0, lods: [0, 0, 0, 0, 0], distance: 0, frustum: 0, relevance: 0, screen: 0, landmarks: 0, proxies: 0, groups: 0, updateMs: 0, transitions: 0, buildMs: 0,
    structureBuilds: 0, detailBuilds: 0, structureHits: 0, detailHits: 0, structureDisposals: 0, detailDisposals: 0, matrixMs: 0 }
}
