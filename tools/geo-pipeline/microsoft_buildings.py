"""Import licensed Microsoft building-footprint tiles as OSM-priority supplements."""
from __future__ import annotations

import gzip
import hashlib
import json
from pathlib import Path
from typing import Any

from pyproj import Transformer
from shapely import affinity
from shapely.geometry import Polygon, shape
from shapely.ops import transform as transform_geometry
from shapely.validation import make_valid
from shapely.strtree import STRtree

from coordinates import local_xy
from elevation import building_ground_elevation

SOURCE = "Microsoft Global ML Building Footprints"
LICENSE = "CDLA-Permissive-2.0"
ATTRIBUTION = "Microsoft Global ML Building Footprints, release 2026-11-12"
MIN_CONFIDENCE = 0.8
MIN_AREA_M2 = 8.0
OSM_DUPLICATE_COVERAGE = 0.5


def _polygon_parts(geometry: Any) -> list[Polygon]:
    if geometry is None or geometry.is_empty:
        return []
    if isinstance(geometry, Polygon):
        return [geometry]
    if hasattr(geometry, "geoms"):
        return [part for child in geometry.geoms for part in _polygon_parts(child)]
    return []


def _rings(polygon: Polygon, origin: tuple[float, float]) -> tuple[list[list[float]], list[list[list[float]]]]:
    exterior = [local_xy(x, y, *origin) for x, y in list(polygon.exterior.coords)[:-1]]
    holes = [[local_xy(x, y, *origin) for x, y in list(ring.coords)[:-1]] for ring in polygon.interiors]
    return exterior, holes


def import_microsoft_buildings(
    tile_paths: list[Path], boundary_projected: Any, origin: tuple[float, float], terrain: dict[str, Any],
    osm_buildings: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Clip candidate footprints, apply documented quality filters, and prefer OSM on duplicates."""
    transformer = Transformer.from_crs("EPSG:4326", "EPSG:31982", always_xy=True)
    existing = [
        affinity.translate(Polygon(building["footprint"], building.get("holes", [])), xoff=origin[0], yoff=origin[1])
        for building in osm_buildings
    ]
    osm_tree = STRtree(existing) if existing else None
    exported: list[dict[str, Any]] = []
    audit: dict[str, Any] = {
        "license": LICENSE, "attribution": ATTRIBUTION, "minConfidence": MIN_CONFIDENCE,
        "minAreaSquareMeters": MIN_AREA_M2, "osmDuplicateOverlapOfSmallerFootprint": OSM_DUPLICATE_COVERAGE,
        "tiles": [], "sourceFeatures": 0, "intersectingSector": 0, "lowConfidence": 0,
        "tooSmall": 0, "invalidGeometryRepaired": 0, "outsideSector": 0,
        "invalidGeometryDiscarded": 0, "duplicateAgainstOsm": 0, "exportedFootprints": 0, "heightEstimated": 0,
    }
    for path in sorted(tile_paths):
        if not path.is_file():
            raise FileNotFoundError(f"Microsoft building tile not found: {path}")
        tile_audit = {"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "sourceFeatures": 0}
        audit["tiles"].append(tile_audit)
        with gzip.open(path, "rt", encoding="utf-8") as source_file:
            for line in source_file:
                if not line.strip():
                    continue
                feature = json.loads(line)
                tile_audit["sourceFeatures"] += 1
                audit["sourceFeatures"] += 1
                raw_geometry = feature.get("geometry")
                if not raw_geometry:
                    audit["outsideSector"] += 1
                    continue
                geometry = transform_geometry(transformer.transform, shape(raw_geometry))
                if not geometry.is_valid:
                    geometry = make_valid(geometry)
                    audit["invalidGeometryRepaired"] += 1
                if not geometry.intersects(boundary_projected):
                    audit["outsideSector"] += 1
                    continue
                audit["intersectingSector"] += 1
                geometry = geometry.intersection(boundary_projected)
                properties = feature.get("properties") or {}
                try:
                    confidence = float(properties.get("confidence"))
                except (TypeError, ValueError):
                    confidence = 0.0
                if confidence < MIN_CONFIDENCE:
                    audit["lowConfidence"] += 1
                    continue

                source_geometry_key = hashlib.sha256(
                    json.dumps(raw_geometry, sort_keys=True, separators=(",", ":")).encode("utf-8")
                ).hexdigest()[:20]
                for part_index, polygon in enumerate(_polygon_parts(geometry)):
                    if polygon.area < MIN_AREA_M2:
                        audit["tooSmall"] += 1
                        continue
                    covered_by_osm = any(
                        polygon.intersection(osm_polygon).area / min(polygon.area, osm_polygon.area) >= OSM_DUPLICATE_COVERAGE
                        for osm_polygon in (existing[int(i)] for i in (osm_tree.query(polygon) if osm_tree is not None else ())) if osm_polygon.area > 0
                    )
                    if covered_by_osm:
                        audit["duplicateAgainstOsm"] += 1
                        continue
                    footprint, holes = _rings(polygon, origin)
                    local_polygon = Polygon(footprint, holes)
                    if not local_polygon.is_valid:
                        local_polygon = make_valid(local_polygon)
                        audit["invalidGeometryRepaired"] += 1
                    valid_local_parts = _polygon_parts(local_polygon)
                    if not valid_local_parts:
                        audit["invalidGeometryDiscarded"] += 1
                        continue
                    for repaired_index, local_part in enumerate(valid_local_parts):
                        if local_part.area < MIN_AREA_M2:
                            audit["invalidGeometryDiscarded"] += 1
                            continue
                        local_footprint, local_holes = _rings(local_part, (0.0, 0.0))
                        building: dict[str, Any] = {
                            "id": f"microsoft-gml:{source_geometry_key}:{part_index}:{repaired_index}",
                            "source": SOURCE,
                            "footprint": local_footprint,
                            "height": 6.0,
                            "heightSource": "visual-default",
                            "confidence": round(confidence, 4),
                            "elevation": building_ground_elevation(terrain, local_footprint),
                        }
                        if local_holes:
                            building["holes"] = local_holes
                        exported.append(building)
                        audit["heightEstimated"] += 1
    audit["exportedFootprints"] = len(exported)
    return exported, audit
