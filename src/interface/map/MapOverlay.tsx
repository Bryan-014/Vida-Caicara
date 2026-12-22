import { layoutMapPois } from './MapPoiLayout'
import { useMapAtlas, type AtlasLevel } from './useMapAtlas'
import { mapVisibleFeatures } from './MapSelection'
import { beginTeleport, isWater, destinationFor, mapPointer, type AltitudeMode } from '../../core/world/Teleport'
import { sampleTerrainSurfaceElevation } from '../../core/world/RoadGeometry'
import { worldCellId } from '../../core/world/SpatialRendering'
import type { GameRuntime } from '../../core/input/runtime'
import { useMemo, useRef, useState, useEffect, type PointerEvent, type WheelEvent } from 'react'
import type { MapSector } from '../../core/world/MapData'
import { areaDisplayColor, buildingDisplayColor, mapCoordinateToSvg, mapMarkerRotation, roadDisplayStyle, sectorLocalBounds, worldCoordinateToSvg } from '../../core/world/MapData'

export type MapLayer = 'roads' | 'buildings' | 'vegetation' | 'water' | 'pois' | 'player'
export type MapOrientation = 'north' | 'player'
export interface MapPlayer { x: number; y: number; z: number; yaw: number }

const LAYERS: { id: MapLayer; label: string; color: string }[] = [
  { id: 'roads', label: 'Vias', color: '#646b66' }, { id: 'buildings', label: 'Edificações', color: '#b87859' },
  { id: 'vegetation', label: 'Áreas verdes', color: '#628565' }, { id: 'water', label: 'Água', color: '#4c9ca5' },
  { id: 'pois', label: 'Pontos de interesse', color: '#d78d4d' }, { id: 'player', label: 'Jogador', color: '#f0c65e' },
]
const DEFAULT_LAYERS: Record<MapLayer, boolean> = { roads: true, buildings: true, vegetation: true, water: true, pois: true, player: true }

function pathFromRings(rings: [number, number][][]) {
  return rings.map((ring) => ring.map((point, index) => {
    const [x, y] = mapCoordinateToSvg(point)
    return `${index ? 'L' : 'M'}${x},${y}`
  }).join(' ') + ' Z').join(' ')
}

function sectorPaths(sector: MapSector) {
  return {
    roads: sector.roads.map((road) => ({ road, d: road.centerline.map((point, index) => {
      const [x, y] = mapCoordinateToSvg(point)
      return `${index ? 'L' : 'M'}${x},${y}`
    }).join(' ') })),
    buildings: sector.buildings.map((building) => ({ building, d: pathFromRings([building.footprint, ...(building.holes ?? [])]) })),
    vegetation: (sector.vegetation ?? []).map((area) => ({ area, d: pathFromRings(area.rings) })),
    water: (sector.water ?? []).map((area) => ({ area, d: pathFromRings(area.rings) })),
  }
}

function MapSvg({ sector, player, orientation, layers, center, width, height, onPan, onZoom, onSelect, destination, compact = false }: {
  sector: MapSector; player: MapPlayer; orientation: MapOrientation; layers: Record<MapLayer, boolean>
  center: [number, number]; width: number; height: number; onPan?: (dx: number, dy: number, rect: DOMRect) => void
  onSelect?: (point: [number, number]) => void; destination?: [number, number] | null
  onZoom?: (delta: number) => void; compact?: boolean
}) {
  // The viewBox and player marker move continuously; territorial SVG paths
  // only change when the selection crosses a coarse map cell or pages arrive.
  const queryX = compact ? Math.floor(center[0] / 100) * 100 + 50 : center[0]
  const queryY = compact ? Math.floor(center[1] / 100) * 100 + 50 : center[1]
  const staticContent = useMemo(() => {
    const bounds = sectorLocalBounds(sector)
    const selected = mapVisibleFeatures(sector, [queryX, queryY], width + (compact ? 200 : 0), height + (compact ? 200 : 0))
    const paths = sectorPaths(selected)
    const pois = layoutMapPois(selected.pointsOfInterest ?? [], width, compact)
    const poiRadius = width / (compact ? 90 : 230)
    return <>
      {sector.cartographicOcean?.map((rings,i)=><path key={`sea:${i}`} d={pathFromRings(rings)} fill="#438e96" fillRule="evenodd" />)}
      {sector.cartographicLand?.map((rings,i)=><path key={`land:${i}`} d={pathFromRings(rings)} fill="#d8ccab" fillRule="evenodd" />)}
      {layers.vegetation && paths.vegetation.map(({ area, d }) => <path key={`vegetation:${area.id}`} d={d} fill={areaDisplayColor(area.kind)} stroke="#648460" strokeWidth={width / 900} />)}
      {layers.water && paths.water.map(({ area, d }) => <path key={`water:${area.id}`} d={d} fillRule="evenodd" fill={areaDisplayColor(area.kind, true)} stroke="#377f88" strokeWidth={width / 700} />)}
      {layers.roads && paths.roads.map(({ road, d }) => {
        const style = roadDisplayStyle(road.highway, road.kind, road.width, road.surface)
        return <path key={`road:${road.id}`} d={d} fill="none" stroke={style.color} strokeWidth={style.width} strokeLinecap="round" strokeLinejoin="round" opacity={style.trail ? 0.85 : 1} />
      })}
      {layers.buildings && paths.buildings.map(({ building, d }) => <path key={`building:${building.id}`} d={d} fill={buildingDisplayColor(building.buildingType, building.id)} fillRule="evenodd" stroke="#9c715b" strokeWidth={width / 1000} />)}
      {layers.pois && pois.map((poi) => <g key={`poi:${poi.id}`}>
        <circle cx={mapCoordinateToSvg(poi.position)[0]} cy={mapCoordinateToSvg(poi.position)[1]} r={poiRadius} fill="#d78d4d" stroke="#fff4d9" strokeWidth={poiRadius * 0.28} />
        {!compact && poi.name && width < bounds.width * 0.55 && <text x={mapCoordinateToSvg(poi.position)[0] + poiRadius * 1.5} y={mapCoordinateToSvg(poi.position)[1] - poiRadius} fontSize={poiRadius * 1.1} fill="#3e4943">{poi.name}</text>}
      </g>)}
      {!compact && sector.destinations?.map(d=><g key={d.id} pointerEvents="none"><circle cx={d.position[0]} cy={-d.position[1]} r={Math.max(width/280,70)} fill="#765c39" stroke="#f6eaca" strokeWidth={width/1200}/><text x={d.position[0]+width/170} y={-d.position[1]-width/240} fontSize={Math.max(width/75,180)} fontWeight="700" fill="#183b37" stroke="#f6eaca" strokeWidth={width/800} paintOrder="stroke">{d.name}</text></g>)}
    </>
  }, [sector, queryX, queryY, width, height, compact, layers])
  const viewBox = `${center[0] - width / 2} ${center[1] - height / 2} ${width} ${height}`
  const markerSize = width / (compact ? 18 : 85)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const startPointer = useRef<{x:number;y:number} | null>(null)
  const dragged = useRef(false)
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current || !onPan) return
    if (startPointer.current && Math.hypot(event.clientX-startPointer.current.x,event.clientY-startPointer.current.y)>5) dragged.current=true
    const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y
    drag.current = { x: event.clientX, y: event.clientY }
    onPan(dx, dy, event.currentTarget.getBoundingClientRect())
  }
  const wheel = (event: WheelEvent<SVGSVGElement>) => { if (onZoom) { event.preventDefault(); dragged.current=true; onZoom(event.deltaY) } }
  return <svg className={compact ? 'map-svg map-svg-compact' : 'map-svg'} viewBox={viewBox} preserveAspectRatio="xMidYMid meet"
    onPointerDown={(event) => { if (onPan) { startPointer.current={x:event.clientX,y:event.clientY}; dragged.current=false; drag.current = { x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId) } }}
    onPointerMove={move} onPointerUp={(event) => { if (startPointer.current && !dragged.current && onSelect) onSelect(mapPointer(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),center,width,height,orientation==='player'?player.yaw:0)); drag.current = null; startPointer.current=null }} onPointerCancel={() => { drag.current = null;startPointer.current=null;dragged.current=true }} onWheel={wheel}>
    <rect x={center[0] - width} y={center[1] - height} width={width * 2} height={height * 2} fill={sector.cartographicLand?'#c5c6bb':'#e7dec7'} />
    <g transform={orientation === 'player' ? `translate(${center[0]} ${center[1]}) rotate(${-player.yaw * 180 / Math.PI}) translate(${-center[0]} ${-center[1]})` : undefined}>
      {staticContent}
      {destination && <circle cx={destination[0]} cy={destination[1]} r={markerSize} fill="#ff5678" stroke="white" strokeWidth={markerSize/4} />}
      {layers.player && <g transform={`translate(${worldCoordinateToSvg(player)[0]} ${worldCoordinateToSvg(player)[1]}) rotate(${orientation === 'player' ? 0 : mapMarkerRotation(player.yaw) * 180 / Math.PI})`}>
        <circle r={markerSize * 1.15} fill="#284b46" opacity=".82" />
        <path d={`M 0 ${-markerSize} L ${markerSize * .63} ${markerSize * .72} L 0 ${markerSize * .42} L ${-markerSize * .63} ${markerSize * .72} Z`} fill="#f0c65e" stroke="#263d37" strokeWidth={markerSize * .13} />
      </g>}
    </g>
  </svg>
}

export function MiniMap({ sector, player, onOpen, visible }: { sector: MapSector; player: MapPlayer; onOpen: () => void; visible: boolean }) {
  const mapCenter=worldCoordinateToSvg(player)
  const atlas=useMapAtlas(sector.id,'near',mapCenter,280,280)
  const mapSector=atlas??sector
  const [orientation, setOrientation] = useState<MapOrientation>('north')
  if (!visible) return <button className="map-reopen" onClick={onOpen} aria-label="Abrir mapa">＋ MAPA</button>
  const span = 280
  const center = worldCoordinateToSvg(player)
  return <div className="minimap-wrap">
    <button className="minimap" onClick={onOpen} aria-label="Abrir mapa ampliado">
      <MapSvg sector={mapSector} player={player} orientation={orientation} layers={DEFAULT_LAYERS} center={center} width={span} height={span} compact />
      <span className="minimap-north" aria-hidden="true">{orientation === 'north' ? 'N' : '↑'}</span>
    </button>
    <button className="minimap-orientation" onClick={() => setOrientation((value) => value === 'north' ? 'player' : 'north')}
      aria-label="Alternar orientação do minimapa">{orientation === 'north' ? 'N fixo' : 'Jogador ↑'}</button>
  </div>
}

export function FullMap({ sector, player, onClose, runtime, onMapPreference }: { sector: MapSector; player: MapPlayer; onClose: () => void; runtime?: GameRuntime; onMapPreference?: (patch:Partial<GameRuntime['settings']>)=>void }) {
  const [selecting,setSelecting]=useState(runtime?.teleport.openMap ?? false), [destination,setDestination]=useState<[number,number]|null>(null)
  const [altitudeMode,setAltitudeMode]=useState<AltitudeMode>('surface'), [altitude,setAltitude]=useState(100), [error,setError]=useState('')
  const confirm=()=>{ if (!runtime?.debug.open || !destination) return; try {
    if(runtime.vehicle.driving)throw new Error('Saia do veículo antes de teleportar.')
    const target=destinationFor(sector,...destination,altitudeMode,altitude,player)
    const region=(x:number,z:number)=>sector.destinations?.reduce((best,d)=>Math.hypot(d.position[0]-x,d.position[1]+z)<Math.hypot(best.position[0]-x,best.position[1]+z)?d:best).name??sector.regionId
    beginTeleport(runtime.teleport,target,performance.now(),{origin:region(player.x,player.z),destination:region(target.x,target.z),sector:sector.id}); runtime.teleport.openMap=false; onClose()
  } catch(e){setError((e as Error).message)} }
  const bounds = sectorLocalBounds(sector)
  const regionName = sector.regionId.split(/[-_ ]/).map((part) => part ? part[0].toUpperCase() + part.slice(1) : '').join(' ')
  const sectorId = sector.id.startsWith(`${sector.regionId}-`) ? sector.id.slice(sector.regionId.length + 1) : sector.id
  const sectorName = sectorId.split(/[-_ ]/).map((part) => part ? part[0].toUpperCase() + part.slice(1) : '').join(' ')
  const carto=sector.id==='litoral-conectado' ? [-38118.69,-33563.86,54040.59,62354.77] : [bounds.minEast,bounds.minNorth,bounds.maxEast,bounds.maxNorth]
  const mapCenter = mapCoordinateToSvg([(carto[0] + carto[2]) / 2, (carto[1] + carto[3]) / 2])
  const [center, setCenter] = useState<[number, number]>(()=>[player.x,player.z])
  const [widthMeters,setWidthMeters]=useState(()=>Math.min(180000,Math.max(300,runtime?.settings.mapWidthMeters??85000)))
  const canvas=useRef<HTMLDivElement>(null)
  const [aspect,setAspect]=useState(1.5)
  useEffect(()=>{const el=canvas.current;if(!el)return;const observer=new ResizeObserver(()=>setAspect(el.clientWidth/Math.max(1,el.clientHeight)));observer.observe(el);return()=>observer.disconnect()},[])
  const [orientation, setOrientation] = useState<MapOrientation>(runtime?.settings.mapOrientation??'north')
  const [layers, setLayers] = useState<Record<MapLayer,boolean>>(runtime?.settings.mapLayers??DEFAULT_LAYERS)
  const initialWidth=Math.max(carto[2]-carto[0],(carto[3]-carto[1])*aspect)
  const width=widthMeters
  const height=width/aspect
  const manualZoom=(next:number)=>{const valid=Math.max(300,Math.min(180000,next));setWidthMeters(valid);onMapPreference?.({mapWidthMeters:valid})}
  const level:AtlasLevel=width>18000?'far':width>2400?'mid':'near'
  const displayedCenter = center
  const atlas=useMapAtlas(sector.id,level,displayedCenter,width,height)
  const mapSector=atlas??sector
  const onPan = (dx: number, dy: number, rect: DOMRect) => {
    const scale=Math.min(rect.width/width,rect.height/height)
    setCenter(([x, y]) => [x - dx/scale, y - dy/scale])
  }
  return <div className="map-fullscreen" role="dialog" aria-modal="true" aria-label="Mapa territorial">
    <header className="map-header"><div><span className="eyebrow">NAVEGAÇÃO</span><h2>{regionName} · {sectorName}</h2></div>
      <div className="map-toolbar"><label>Orientação <select value={orientation} onChange={(event) => {const value=event.target.value as MapOrientation;setOrientation(value);onMapPreference?.({mapOrientation:value})}}><option value="north">Norte fixo</option><option value="player">Jogador para cima</option></select></label>
        <button onClick={() => manualZoom(widthMeters/1.35)} aria-label="Aumentar zoom">＋</button><button onClick={() => manualZoom(widthMeters*1.35)} aria-label="Diminuir zoom">−</button>
        <button onClick={() => { const position=runtime?.player.position??player;setCenter([position.x,position.z]) }}>Centralizar no jogador</button><button className="map-close" onClick={onClose} aria-label="Fechar mapa">×</button>
      </div>
    </header>
    <main className="map-content"><div className="map-canvas-wrap" ref={canvas}><MapSvg sector={mapSector} player={player} orientation={orientation} layers={layers} center={displayedCenter} width={width} height={height} destination={destination} onSelect={selecting ? p=>{setDestination(p);setError('')} : undefined} onPan={onPan} onZoom={(delta) => manualZoom(widthMeters*(delta > 0 ? 1.14 : 0.88))} />
      <span className="map-scale">{Math.round(width)} m de leste a oeste</span></div>
      <aside className="map-layers">{sector.destinations && <section><h3>Regiões disponíveis</h3>{sector.destinations.map(d=><button key={d.id} onClick={()=>{setCenter([d.position[0],-d.position[1]]);setWidthMeters(initialWidth/12);if(selecting)setDestination([d.position[0],-d.position[1]])}}>{d.name}</button>)}<button onClick={()=>{setCenter(mapCenter);setWidthMeters(initialWidth)}}>Todo o corredor</button></section>}{runtime?.debug.open && <section><button onClick={()=>setSelecting(!selecting)}>Teleporte de debug</button>{selecting && <>
        <p>Clique/toque para selecionar. Para teclado, selecione o centro ou informe X/Z.</p><button onClick={()=>setDestination(displayedCenter)}>Selecionar centro do mapa</button><label>X (m)<input type="number" value={destination?.[0]??displayedCenter[0]} onChange={e=>setDestination([Number(e.target.value),destination?.[1]??displayedCenter[1]])}/></label><label>Z (m)<input type="number" value={destination?.[1]??displayedCenter[1]} onChange={e=>setDestination([destination?.[0]??displayedCenter[0],Number(e.target.value)])}/></label><button onClick={()=>setDestination([player.x,player.z])}>Selecionar posição do jogador</button>
        {destination && <p>X {destination[0].toFixed(1)} · Z {destination[1].toFixed(1)} · distância {Math.hypot(destination[0]-player.x,destination[1]-player.z).toFixed(0)} m · setor {sector.id}<br/>DEM {sampleTerrainSurfaceElevation(sector.terrain,destination[0],-destination[1]).toFixed(2)} m · {isWater(sector,...destination)?'água':'terra / água não mapeada'}<br/>Célula {worldCellId(destination[0],-destination[1])}</p>}
        <label>Altitude<select value={altitudeMode} onChange={e=>setAltitudeMode(e.target.value as AltitudeMode)}><option value="surface">Superfície do terreno</option><option value="keep">Manter altitude atual (AGL)</option><option value="custom">Altitude personalizada</option></select></label>
        {altitudeMode==='custom' && <label>Metros AGL<input type="number" min="1.05" max="6500" value={altitude} onChange={e=>setAltitude(Number(e.target.value))}/></label>}
        <button disabled={!destination} onClick={confirm}>Confirmar teleporte</button><button onClick={()=>{setSelecting(false);setDestination(null);setError('')}}>Cancelar seleção</button><p role="alert">{error}</p>
      </>}</section>}<h3>Camadas</h3>{LAYERS.map((layer) => <label key={layer.id}><input type="checkbox" checked={layers[layer.id]} onChange={(event) => {const next={...layers,[layer.id]:event.target.checked};setLayers(next);onMapPreference?.({mapLayers:next})}} /><i style={{ background: layer.color }} />{layer.label}</label>)}
        <div className="map-legend"><strong>Setor</strong><span>{bounds.width.toFixed(0)} × {bounds.height.toFixed(0)} m</span><span>EPSG:31982 · 1 unidade = 1 m</span><span>Arraste para mover · Scroll para zoom</span></div></aside></main>
  </div>
}
