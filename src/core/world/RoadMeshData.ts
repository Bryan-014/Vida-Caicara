import * as THREE from 'three'
import { createRoadSurfacePositions } from './RoadGeometry'
import { createRoadDetails } from './RoadDetails'
import { classifyRoad, ROAD_COLORS, type RoadSurface } from './RoadProfile'
import { junctionSurfacePositions } from './RoadTopology'
import { roadDisplayStyle, type MapRoad, type MapTerrain } from './MapData'
import type { RoadNeighborhood } from './RoadNeighborhood'
import type { DiagnosticLayers } from './WorldDiagnostics'
import type { GraphicsQuality } from '../../shared/types/game'
export interface RoadMeshInput { roads: MapRoad[]; neighborhood: Pick<RoadNeighborhood,'buildings'|'water'|'junctions'|'patches'>; terrain?: MapTerrain; lod: 'near'|'mid'|'far'; quality: GraphicsQuality; options: DiagnosticLayers }
function roadFinish(surface: RoadSurface): 'road' | 'roadHex' | 'roadPavers' | 'roadConcrete' | 'roadEarth' {
  return surface === 'hexagonal' ? 'roadHex' : surface === 'pavers' ? 'roadPavers' : surface === 'concrete' ? 'roadConcrete' : ['gravel', 'earth', 'sand', 'path'].includes(surface) ? 'roadEarth' : 'road'
}
export function prepareRoadMesh({ roads, neighborhood, terrain, lod, quality, options }: RoadMeshInput) {
 const { roadsDetailed: detailed, roadTextures, roadSidewalks, roadCurbs, roadMarkings, roadJunctions } = options
    const grouped = new Map<string, { color: string; positions: number[]; finish: 'road' | 'roadHex' | 'roadPavers' | 'roadConcrete' | 'roadEarth' | 'detail' }>()
    const junctions = detailed ? neighborhood.junctions : new Set<string>()
    for (const road of roads) {
      const style = roadDisplayStyle(road.highway, road.kind, road.width, road.surface)
      const profile = classifyRoad(road)
      const detail = detailed && lod === 'near' ? createRoadDetails(road, terrain, quality === 'low' ? 6 : quality === 'balanced' ? 4 : 3, neighborhood.buildings, neighborhood.water, junctions, { sidewalks: roadSidewalks, curbs: quality !== 'low' && roadCurbs, markings: roadMarkings }) : null
      const color = !detailed || lod === 'far' ? style.color : ROAD_COLORS[profile.surface]
      const finish = !roadTextures ? 'detail' : !detailed || lod === 'far' || quality === 'low' ? 'road' : roadFinish(profile.surface)
      const key = `${color}:${finish}`
      const layer = grouped.get(key) ?? { color, positions: [], finish }
      const maxSpacing = lod === 'near' ? 2 : lod === 'mid' ? 8 : 24
      layer.positions.push(...(detail ? detail.surface : createRoadSurfacePositions(road.centerline, detailed ? profile.width : style.width, terrain, maxSpacing,
        profile.category === 'pedestrian' || profile.category === 'trail' ? .07 : .1)))
      grouped.set(key, layer)
      if (detail) for (const [key, positions] of [
        ['#b5aea0', detail.sidewalks], ['#ddd2bc', detail.curbs], ['#d7bb60', detail.markings], ['#e4dfcf', detail.whiteMarkings],
      ] as const) {
        if (key === '#ddd2bc' && quality === 'low') continue
        if (!positions.length) continue
        const detailLayer = grouped.get(key) ?? { color: key, positions: [], finish: 'detail' as const }
        detailLayer.positions.push(...positions)
        grouped.set(key, detailLayer)
      }
    }
    if (roadJunctions && lod === 'near') {
      for (const junction of neighborhood.patches) {
        const positions = junctionSurfacePositions(junction, terrain)
        const color = detailed ? ROAD_COLORS[junction.surface] : roadDisplayStyle(undefined, 'street', Math.max(...junction.arms.map(arm => arm.width)), junction.surface).color
        const finish = !roadTextures ? 'detail' : detailed ? roadFinish(junction.surface) : 'road'
        const key = `${color}:${finish}`
        const layer = grouped.get(key) ?? { color, positions: [], finish }
        layer.positions.push(...positions)
        grouped.set(key, layer)
      }
    }
    const result = [...grouped.values()].filter((layer) => layer.positions.length).map((layer) => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(layer.positions, 3))
      geometry.computeVertexNormals()
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      const positions = geometry.getAttribute('position').array as Float32Array
      const normals = geometry.getAttribute('normal').array as Float32Array
      geometry.dispose()
      return { color: layer.color, finish: layer.finish, positions, normals }
    })
 return result
}
export type RoadMeshResult = ReturnType<typeof prepareRoadMesh>
