#!/usr/bin/env python3
"""Download a reproducible OSM extract and export a local metric game sector."""
from __future__ import annotations

import argparse
import json
import logging
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import osmnx as ox
import pandas as pd
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon
from shapely import affinity
from shapely.validation import make_valid
from coordinates import local_xy
from geo_config import BBOX, CRS, EXPECTED_AREA_M2, MAX_EXPANDED_AREA_M2, osmnx_bbox, project_bbox
from overpass import OVERPASS_SNAPSHOTS, OverpassUnavailableError, reject_transient_response, with_overpass_endpoints
from validation import validate_sector
from spatial import clip_to_boundary
from identity import physical_road_key, stable_road_id
from coastal import ocean_polygons
from elevation import DEM_TILE, building_ground_elevation, build_terrain_grid, ensure_dem_tile, terrain_elevation_at
from microsoft_buildings import SOURCE as MICROSOFT_BUILDING_SOURCE, import_microsoft_buildings

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "public/maps/sectors/matinhos-praia-central.json"
DEM_PATH = ROOT / "cache/dem" / DEM_TILE
GLOBAL_ORIGIN = (746096.464, 7141176.729)
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
LOG = logging.getLogger("geo-pipeline")


def geometry_parts(geometry: Any, accepted: tuple[type, ...]) -> list[Any]:
    if geometry is None or geometry.is_empty:
        return []
    if not geometry.is_valid:
        geometry = make_valid(geometry)
    if isinstance(geometry, accepted):
        return [geometry]
    if hasattr(geometry, "geoms"):
        return [part for child in geometry.geoms for part in geometry_parts(child, accepted)]
    return []


def polygon_rings(poly: Polygon, ox_: float, oy_: float) -> list[list[list[float]]]:
    rings = [poly.exterior, *poly.interiors]
    return [[local_xy(x, y, ox_, oy_) for x, y in ring.coords[:-1]] for ring in rings]


def has_value(value: Any) -> bool:
    if value is None:
        return False
    missing = pd.isna(value)
    return True if getattr(missing, "ndim", 0) else not bool(missing)


def feature_name(tags: dict[str, Any]) -> str | None:
    value = tags.get("name")
    return str(value) if has_value(value) and str(value) else None


def building_dimensions(tags: dict[str, Any]) -> tuple[float, str, str | None]:
    """Keep measured height/levels distinct from the conservative visual default."""
    levels = tags.get("building:levels")
    height_raw = tags.get("height")
    try:
        if height_raw:
            height = float(str(height_raw).replace(" m", ""))
            source = "osm:height"
        elif levels:
            height = float(levels) * 3.0
            source = "osm:building:levels"
        else:
            height = 6.0
            source = "visual-default"
    except (TypeError, ValueError):
        height, source = 6.0, "visual-default"
    return max(2.5, min(height, 60)), source, str(levels) if levels else None


def building_record(osm_id: str, part_index: int, polygon: Polygon, tags: dict[str, Any], terrain: dict[str, Any], origin: tuple[float, float]) -> dict[str, Any]:
    """Export a real polygon part without dropping interior rings or tag provenance."""
    rings = polygon_rings(polygon, *origin)
    height, height_source, levels = building_dimensions(tags)
    record = {
        "id": f"{osm_id}:{part_index}",
        "source": "OpenStreetMap",
        "footprint": rings[0],
        "height": height,
        "levels": levels,
        "heightSource": height_source,
        "buildingType": str(tags.get("building", "yes")),
        "buildingUse": str(tags["building:use"]) if tags.get("building:use") else None,
        "roofShape": str(tags["roof:shape"]) if tags.get("roof:shape") else None,
        "elevation": building_ground_elevation(terrain, rings[0]),
    }
    if tags.get("name"):
        record["name"] = str(tags["name"])
    if rings[1:]:
        record["holes"] = rings[1:]
    return record


def build(output: Path = OUTPUT, *, offline: bool = False, refresh_osm: bool = False,
          microsoft_tiles: list[Path] | None = None, bbox: tuple[float, float, float, float] = BBOX,
          sector_id: str | None = None) -> dict[str, Any]:
    if offline and refresh_osm:
        raise ValueError("Choose either --offline or --refresh-osm, not both")
    OVERPASS_SNAPSHOTS.clear()
    west, south, east, north = bbox
    # Validate order, location, projection and expected area before any API call.
    area_range = None if bbox == BBOX else (EXPECTED_AREA_M2[0], MAX_EXPANDED_AREA_M2)
    projected_bbox = project_bbox(bbox, CRS, area_range)
    projected_west, projected_south, projected_east, projected_north = projected_bbox.bounds
    LOG.info("Recorte EPSG:31982 validado: %.3f km² (%0.1f × %0.1f m)",
             projected_bbox.area / 1_000_000, projected_east - projected_west, projected_north - projected_south)
    original_use_cache_setting = ox.settings.use_cache
    original_http_user_agent = ox.settings.http_user_agent
    ox.settings.http_user_agent = "CaicaraLifeGeoPipeline/0.1 (OpenStreetMap data extraction)"
    ox.settings.use_cache = not refresh_osm
    ox.settings.log_console = False
    ox.settings.requests_timeout = 180
    # OSMnx 2.0.6 otherwise recursively retries 429/504 with no attempt limit.
    request_kwargs = dict(ox.settings.requests_kwargs)
    hooks = dict(request_kwargs.get("hooks", {}))
    hooks["response"] = [*hooks.get("response", []), reject_transient_response]
    request_kwargs["hooks"] = hooks
    original_request_kwargs = ox.settings.requests_kwargs
    original_overpass_url = ox.settings.overpass_url
    original_cache_only_mode = ox.settings.cache_only_mode
    ox.settings.requests_kwargs = request_kwargs
    ox.settings.cache_only_mode = offline
    query_bbox = osmnx_bbox(bbox)
    def request(label: str, operation):
        return with_overpass_endpoints(
            operation, label, lambda endpoint: setattr(ox.settings, "overpass_url", endpoint)
        )

    LOG.info("Baixando vias OSM dentro de %s (cache local habilitado)", bbox)
    try:
        graph = request(
            "vias",
            lambda: ox.graph.graph_from_bbox(query_bbox, network_type="all", simplify=True, retain_all=True),
        )
        roads_gdf = ox.convert.graph_to_gdfs(graph, nodes=False, edges=True).to_crs(CRS)

        tags = {
            "building": True, "leisure": ["park", "garden", "playground", "pitch"],
            "landuse": ["grass", "forest", "recreation_ground", "village_green", "meadow", "wood"],
            "natural": ["wood", "water", "wetland", "beach", "scrub"],
            "water": True, "waterway": ["river", "canal", "stream"],
            "amenity": True, "tourism": True, "shop": True, "public_transport": True,
        }
        LOG.info("Baixando edificações, áreas naturais, água e pontos de interesse")
        features = request(
            "elementos geográficos",
            lambda: ox.features.features_from_bbox(query_bbox, tags),
        ).to_crs(CRS)
    finally:
        ox.settings.requests_kwargs = original_request_kwargs
        ox.settings.overpass_url = original_overpass_url
        ox.settings.cache_only_mode = original_cache_only_mode
        ox.settings.use_cache = original_use_cache_setting
        ox.settings.http_user_agent = original_http_user_agent

    # Query a small halo only for connected coastline context. Export remains
    # clipped to the original sector and no wider road/building dataset is used.
    coast_context = (west - 0.03, south - 0.03, east + 0.03, north + 0.03)
    coast_original_use_cache = ox.settings.use_cache
    ox.settings.use_cache = not refresh_osm
    try:
        if offline:
            LOG.info("Modo offline: sem consulta de contexto costeiro; usando apenas consultas OSM já em cache")
            coast_features = None
        else:
            coast_features = request(
                "contexto da costa",
                lambda: ox.features.features_from_bbox(coast_context, {"natural": "coastline"}),
            ).to_crs(CRS)
    except OverpassUnavailableError as error:
        LOG.warning("Não foi possível atualizar a costa pelo Overpass; mantendo apenas dados OSM em cache: %s", error)
        coast_features = None
    finally:
        ox.settings.overpass_url = original_overpass_url
        ox.settings.use_cache = coast_original_use_cache
    # Origin is the projected southwest corner, aligned to the same sector bounds.
    transformer = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
    origin_x, origin_y = projected_bbox.exterior.coords[0] if bbox == BBOX else GLOBAL_ORIGIN
    local_boundary = affinity.translate(projected_bbox, xoff=-origin_x, yoff=-origin_y)
    local_min_east, local_min_north, local_max_east, local_max_north = local_boundary.bounds
    dem_tile = ensure_dem_tile(DEM_PATH)
    terrain = build_terrain_grid(dem_tile, projected_bbox, (origin_x, origin_y), crs=CRS)
    LOG.info("DEM Copernicus GLO-30: malha %d × %d, %.1f–%.1f m (DSM)",
             terrain["cols"], terrain["rows"], terrain["minElevation"], terrain["maxElevation"])
    buildings: list[dict[str, Any]] = []
    building_polygons: list[Polygon] = []
    vegetation: list[dict[str, Any]] = []
    water: list[dict[str, Any]] = []
    coastlines: list[LineString] = []
    pois: list[dict[str, Any]] = []
    building_source_count = sum(
        has_value(value) and str(value).lower() not in ("no", "false")
        for value in features["building"]
    ) if "building" in features else 0
    building_source_by_element_type: dict[str, int] = {}
    if building_source_count:
        for index, row in features.iterrows():
            if "building" not in row or not has_value(row["building"]) or str(row["building"]).lower() in ("no", "false"):
                continue
            element_type = str(index[0]) if isinstance(index, tuple) else "unknown"
            building_source_by_element_type[element_type] = building_source_by_element_type.get(element_type, 0) + 1
    building_clipped_count = 0
    building_outside_count = 0
    building_without_polygon_count = 0
    building_invalid_repaired_count = 0
    for idx, row in features.iterrows():
        props = row.drop(labels=["geometry"], errors="ignore").to_dict()
        tags_row = {key: value for key, value in props.items() if has_value(value)}
        osm_id = f"{idx[0]}/{idx[1]}" if isinstance(idx, tuple) else str(idx)
        is_building = tags_row.get("building") is not None and str(tags_row.get("building")).lower() not in ("no", "false")
        if is_building and row.geometry is not None and not row.geometry.is_valid:
            building_invalid_repaired_count += 1
        geom = clip_to_boundary(row.geometry, projected_bbox)
        if geom is None:
            if is_building:
                building_outside_count += 1
            continue
        if is_building:
            polygons = geometry_parts(geom, (Polygon,))
            if not polygons:
                building_without_polygon_count += 1
            for part_i, poly in enumerate(polygons):
                building_polygons.append(poly)
                building_clipped_count += 1
                buildings.append(building_record(osm_id, part_i, poly, tags_row, terrain, (origin_x, origin_y)))
        natural = tags_row.get("natural")
        nature = str(tags_row.get("leisure") or tags_row.get("landuse") or (natural if natural != "water" else "") or "")
        water_kind = str(tags_row.get("water") or (str(tags_row["waterway"]) if tags_row.get("waterway") else "natural_water" if natural == "water" else ""))
        if nature:
            for part_i, poly in enumerate(geometry_parts(geom, (Polygon,))):
                vegetation.append({"id": f"{osm_id}:{part_i}", "rings": polygon_rings(poly, origin_x, origin_y),
                                   "kind": nature, "name": feature_name(tags_row)})
        if water_kind:
            width_source = None
            width_m = None
            water_polygons = geometry_parts(geom, (Polygon,))
            # OSM maps many rivers/streams as lines. Buffer in projected metres
            # to make a walkable, visible surface; mapped width wins if present.
            if not water_polygons and tags_row.get("waterway"):
                try:
                    width_m = float(str(tags_row.get("width", "4")).replace(" m", ""))
                    if not math.isfinite(width_m) or width_m <= 0:
                        raise ValueError("Invalid waterway width")
                    width_source = "osm:width" if tags_row.get("width") else "visual-estimate-4m"
                except (ValueError, TypeError):
                    width_m = 4.0
                    width_source = "visual-estimate-4m"
                water_polygons = [clipped for line in geometry_parts(geom, (LineString,))
                                  if (clipped := clip_to_boundary(line.buffer(max(1.0, width_m) / 2), projected_bbox)) is not None]
            for part_i, poly in enumerate(water_polygons):
                water.append({"id": f"{osm_id}:{part_i}", "rings": polygon_rings(poly, origin_x, origin_y),
                              "kind": water_kind, "name": feature_name(tags_row),
                              "widthMeters": width_m, "widthSource": width_source})
        if any(tags_row.get(key) for key in ("amenity", "tourism", "shop", "public_transport")):
            point = geom.representative_point()
            pois.append({"id": osm_id, "position": local_xy(point.x, point.y, origin_x, origin_y),
                         "kind": str(tags_row.get("amenity") or tags_row.get("tourism") or tags_row.get("shop") or tags_row.get("public_transport")),
                         "name": feature_name(tags_row)})

    supplemental_building_audit = None
    if microsoft_tiles:
        supplemental_buildings, supplemental_building_audit = import_microsoft_buildings(
            microsoft_tiles, projected_bbox, (origin_x, origin_y), terrain, buildings,
        )
        buildings.extend(supplemental_buildings)
        for building in supplemental_buildings:
            local_polygon = Polygon(building["footprint"], building.get("holes", []))
            building_polygons.append(affinity.translate(local_polygon, xoff=origin_x, yoff=origin_y))
        LOG.info("Footprints Microsoft: %d exportados; %d duplicados OSM; %d descartados por confiança/área",
                 supplemental_building_audit["exportedFootprints"], supplemental_building_audit["duplicateAgainstOsm"],
                 supplemental_building_audit["lowConfidence"] + supplemental_building_audit["tooSmall"])

    roads: list[dict[str, Any]] = []
    physical_roads: set[tuple[tuple[str, ...], tuple[tuple[float, float], ...]]] = set()
    duplicate_road_arcs = 0
    for idx, row in roads_gdf.iterrows():
        geom = clip_to_boundary(row.geometry, projected_bbox)
        if geom is None:
            continue
        lines = geometry_parts(geom, (LineString,))
        props = {key: value for key, value in row.to_dict().items() if has_value(value)}
        highway = props.get("highway", "residential")
        if isinstance(highway, list):
            highway = highway[0]
        width = props.get("width")
        try:
            width_m = float(str(width).replace(" m", "")) if width else {"motorway": 12, "trunk": 10, "primary": 9, "secondary": 8, "tertiary": 7, "residential": 6, "service": 4, "footway": 2, "path": 2}.get(str(highway), 5)
        except ValueError:
            width_m = 5
        surface = props.get("surface")
        if isinstance(surface, (list, tuple)):
            surface = surface[0] if surface else None
        lanes = props.get("lanes")
        if isinstance(lanes, (list, tuple)):
            lanes = lanes[0] if lanes else None
        maxspeed = props.get("maxspeed")
        if isinstance(maxspeed, (list, tuple)):
            maxspeed = maxspeed[0] if maxspeed else None
        osm_id = str(props.get("osmid", idx[0] if isinstance(idx, tuple) else idx))
        for part_i, line in enumerate(lines):
            if len(line.coords) >= 2:
                local_line = [local_xy(x, y, origin_x, origin_y) for x, y in line.coords]
                oneway = str(props.get("oneway", "no")).lower() in ("yes", "1", "-1", "true")
                geometry_key = physical_road_key(props.get("osmid", osm_id), local_line)
                if not oneway:
                    if geometry_key in physical_roads:
                        duplicate_road_arcs += 1
                        continue
                    physical_roads.add(geometry_key)
                road_data = {"id": stable_road_id(props.get("osmid", osm_id), idx, part_i), "centerline": local_line,
                             "width": width_m, "kind": "trail" if str(highway) in ("path", "footway", "track", "cycleway") else "street",
                             "name": feature_name(props), "highway": str(highway), "oneway": oneway}
                for key, value in (("surface", surface), ("lanes", lanes), ("maxspeed", maxspeed)):
                    if value:
                        road_data[key] = str(value)
                for src,dst in (("bridge","bridge"),("bridge:structure","bridgeStructure"),("level","level"),("tunnel","tunnel"),("ele","ele"),("incline","incline")):
                    if props.get(src) is not None:road_data[dst]=str(props[src])
                for src,dst in (("sidewalk","sidewalk"),("sidewalk:left","sidewalkLeft"),("sidewalk:right","sidewalkRight"),("service","service"),("cycleway","cycleway"),("shoulder","shoulder"),("smoothness","smoothness"),("turn:lanes","turnLanes"),("junction","junction"),("crossing","crossing"),("lit","lit"),("width","widthTag")):
                    if props.get(src) is not None:road_data[dst]=str(props[src])
                if str(props.get("layer","")).lstrip("-").isdigit():road_data["layer"]=int(props["layer"])
                road_data["osmId"]=osm_id
                roads.append(road_data)
    if duplicate_road_arcs:
        LOG.info("Removidos %d arcos bidirecionais duplicados com geometria física idêntica", duplicate_road_arcs)

    if coast_features is not None:
        for _, row in coast_features.iterrows():
            clipped = clip_to_boundary(row.geometry, projected_bbox)
            if clipped is not None:
                coastlines.extend(geometry_parts(clipped, (LineString,)))

    for part_i, ocean in enumerate(ocean_polygons(coastlines, projected_bbox)):
        water.append({"id": f"coastline:ocean:{part_i}", "rings": polygon_rings(ocean, origin_x, origin_y),
                      "kind": "ocean", "name": None})

    # Select the nearest actual road node to the area centre; never synthesize a spawn.
    projected_target = transformer.transform((west + east) / 2, (south + north) / 2)
    projected_nodes = ox.convert.graph_to_gdfs(graph, edges=False, nodes=True).to_crs(CRS)
    spawn_candidates = [(node_id, point) for node_id, point in projected_nodes.geometry.items()
                        if projected_bbox.covers(point)
                        and not any(building.contains(point) for building in building_polygons)]
    if not spawn_candidates:
        raise RuntimeError("No road node outside mapped building footprints; cannot select a safe spawn")
    spawn_node = min(spawn_candidates, key=lambda item: item[1].distance(Point(*projected_target)))
    spawn = local_xy(spawn_node[1].x, spawn_node[1].y, origin_x, origin_y)
    spawn_elevation = round(terrain_elevation_at(terrain, *spawn), 1)

    data = {
        "id": sector_id or ("matinhos-praia-central" if bbox == BBOX else "matinhos-urbano-expandido"),
        "regionId": "matinhos", "origin": [round(origin_x, 3), round(origin_y, 3)],
        "coordinateSystem": CRS, "unit": "meters",
        "bounds": {"west": west, "south": south, "east": east, "north": north,
                   "width": round(local_max_east - local_min_east, 2), "height": round(local_max_north - local_min_north, 2),
                   "minEast": round(local_min_east, 3), "maxEast": round(local_max_east, 3),
                   "minNorth": round(local_min_north, 3), "maxNorth": round(local_max_north, 3)},
        "roads": roads, "buildings": buildings, "vegetation": vegetation, "water": water,
        "pointsOfInterest": pois, "spawn": spawn, "spawnElevation": spawn_elevation, "terrain": terrain,
        "metadata": {"source": "OpenStreetMap via OSMnx/Overpass", "attribution": "© OpenStreetMap contributors",
                     "retrievedAt": datetime.now(timezone.utc).isoformat(), "license": "ODbL-1.0",
                     "queryMode": "live-cache-bypassed" if refresh_osm else "cache-enabled",
                     "osmSnapshots": [{"timestamp": stamp, "generator": generator}
                                      for stamp, generator in sorted(OVERPASS_SNAPSHOTS)],
                     "buildingAudit": {"sourceElements": building_source_count,
                                       "sourceByElementType": building_source_by_element_type,
                                       "exportedFootprints": building_clipped_count,
                                       "outsideSector": building_outside_count,
                                       "withoutPolygon": building_without_polygon_count,
                                       "invalidGeometryRepaired": building_invalid_repaired_count},
                     "elevation": {"source": terrain["source"], "sourceUrl": terrain["sourceUrl"],
                                   "resolutionMeters": terrain["resolutionMeters"],
                                   "surfaceModel": terrain["surfaceModel"],
                                   "verticalDatum": terrain["verticalDatum"]}},
    }
    if supplemental_building_audit:
        data["metadata"]["supplementalBuildingSources"] = [supplemental_building_audit]
        data["metadata"]["buildingAudit"]["exportedFootprints"] += supplemental_building_audit["exportedFootprints"]
        data["metadata"]["buildingAudit"]["supplementalSources"] = [
            {"source": MICROSOFT_BUILDING_SOURCE, "exportedFootprints": supplemental_building_audit["exportedFootprints"]}
        ]
    validate_sector(data, projected_bbox, (origin_x, origin_y), CRS)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    LOG.info("Auditoria de edifícios: %d elementos OSM com building=*, %d footprints exportados, %d fora do setor, %d sem polígono",
             building_source_count, building_clipped_count, building_outside_count, building_without_polygon_count)
    LOG.info("Exportado %s: %d vias, %d edificações, %d áreas verdes, %d águas, %d POIs (%d bytes)",
             output, len(roads), len(buildings), len(vegetation), len(water), len(pois), output.stat().st_size)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--offline", action="store_true", help="Reutiliza apenas respostas OSMnx em cache e pula o contexto adicional da costa")
    parser.add_argument("--refresh-osm", action="store_true", help="Ignora o cache OSMnx nesta execução e consulta os endpoints Overpass")
    parser.add_argument("--microsoft-footprints", action="append", type=Path, default=[],
                        help="Tile CSV.GZ do Microsoft Global ML Building Footprints para suplementar footprints OSM; pode repetir")
    parser.add_argument("--bbox", nargs=4, type=float, metavar=("WEST", "SOUTH", "EAST", "NORTH"), default=BBOX,
                        help="Recorte geográfico oeste/sul/leste/norte; recortes novos são limitados a 70 km² projetados")
    parser.add_argument("--sector-id", help="ID do setor exportado; padrão do recorte novo: matinhos-urbano-expandido")
    args = parser.parse_args()
    try:
        build(args.output, offline=args.offline, refresh_osm=args.refresh_osm,
              microsoft_tiles=args.microsoft_footprints, bbox=tuple(args.bbox), sector_id=args.sector_id)
    except OverpassUnavailableError as error:
        LOG.error("Falha temporária na obtenção dos dados OSM: %s", error)
        raise SystemExit(2) from error
