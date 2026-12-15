import type { MapSector } from './MapData'

/** Validate once, before any coordinates reach Three.js or Rapier/WASM. */
export function validateMapSector(value: unknown, expectedId: string): asserts value is MapSector {
  const fail = (field: string): never => { throw new Error(`Dados geográficos inválidos (${expectedId}): ${field}.`) }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('objeto do setor ausente')
  const data = value as MapSector
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  const point = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(finite)
  const points = (p: unknown, min: number) => Array.isArray(p) && p.length >= min && p.every(point)
  if (data.id !== expectedId || typeof data.regionId !== 'string') fail('identificação do setor')
  if (data.coordinateSystem !== 'EPSG:31982' || data.unit !== 'meters' || !point(data.origin)) fail('sistema de coordenadas/origem')
  const bounds = data.bounds
  if (!bounds || !finite(bounds.width) || bounds.width <= 0 || !finite(bounds.height) || bounds.height <= 0) fail('dimensões do recorte')
  if (!point(data.spawn) || (data.spawnElevation !== undefined && !finite(data.spawnElevation))) fail('posição inicial')
  if (!Array.isArray(data.roads) || !Array.isArray(data.buildings)) fail('vias/edificações ausentes')
  for (const road of data.roads) if (!road || !points(road.centerline, 2) || !finite(road.width) || road.width <= 0) fail('geometria de via')
  for (const building of data.buildings) {
    if (!building || !points(building.footprint, 3) || !finite(building.height) || building.height <= 0 || (building.elevation !== undefined && !finite(building.elevation))) fail('geometria de edificação')
    if (building.holes !== undefined && (!Array.isArray(building.holes) || !building.holes.every((ring) => points(ring, 3)))) fail('anéis da edificação')
  }
  for (const areas of [data.vegetation, data.water]) {
    if (areas === undefined) continue
    if (!Array.isArray(areas)) fail('áreas naturais')
    for (const area of areas) if (!area || !Array.isArray(area.rings) || !area.rings.length || !area.rings.every((ring) => points(ring, 3)) || (area.elevation !== undefined && !finite(area.elevation))) fail('geometria de área natural')
  }
  if (data.pointsOfInterest !== undefined && (!Array.isArray(data.pointsOfInterest) || !data.pointsOfInterest.every((poi) => poi && point(poi.position)))) fail('pontos de interesse')
  const terrain = data.terrain
  if (terrain) {
    if (!Number.isInteger(terrain.cols) || !Number.isInteger(terrain.rows) || terrain.cols < 2 || terrain.rows < 2 ||
      ![terrain.minEast, terrain.maxEast, terrain.minNorth, terrain.maxNorth, terrain.minElevation, terrain.maxElevation, terrain.spacingX, terrain.spacingY].every(finite) ||
      terrain.maxEast <= terrain.minEast || terrain.maxNorth <= terrain.minNorth || terrain.spacingX <= 0 || terrain.spacingY <= 0 ||
      !Array.isArray(terrain.elevationMeters) || terrain.elevationMeters.length !== terrain.rows * terrain.cols || !terrain.elevationMeters.every(finite)) fail('grade de elevação do terreno')
  }
}
