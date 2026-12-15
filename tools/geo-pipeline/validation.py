"""Sector schema and geometry validation with OSM feature diagnostics."""
from __future__ import annotations

import math
from typing import Any, Iterator

from pyproj import Transformer
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.base import BaseGeometry


def sector_geometries(data: dict[str, Any]) -> Iterator[tuple[str, str, BaseGeometry]]:
    """Yield each exported feature geometry with its category and source ID."""
    yield "spawn", "road-network-node", Point(data["spawn"])
    for road in data["roads"]:
        yield "road", road["id"], LineString(road["centerline"])
    for building in data["buildings"]:
        yield "building", building["id"], Polygon(building["footprint"], building.get("holes", []))
    for category in ("vegetation", "water"):
        for area in data[category]:
            rings = area["rings"]
            yield category, area["id"], Polygon(rings[0], rings[1:])
    for poi in data["pointsOfInterest"]:
        yield "POI", poi["id"], Point(poi["position"])


def validate_sector(
    data: dict[str, Any],
    boundary_projected: BaseGeometry,
    origin_projected: tuple[float, float],
    crs: str = "EPSG:31982",
    tolerance_m: float = 0.02,
) -> None:
    required = ("id", "regionId", "coordinateSystem", "unit", "origin", "bounds", "roads", "buildings",
                "vegetation", "water", "pointsOfInterest", "spawn", "metadata")
    missing = [key for key in required if key not in data]
    if missing:
        raise ValueError(f"Missing sector fields: {', '.join(missing)}")
    if data["coordinateSystem"] != crs or data["unit"] != "meters":
        raise ValueError(f"Sector coordinates must be {crs} metres")
    width, height = data["bounds"]["width"], data["bounds"]["height"]
    if width <= 0 or height <= 0:
        raise ValueError("Sector dimensions must be positive")

    ox, oy = origin_projected
    boundary_local = affinity.translate(boundary_projected, xoff=-ox, yoff=-oy)
    to_geographic = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)
    permitted = boundary_local.buffer(tolerance_m)
    for collection_name in ("roads", "buildings", "vegetation", "water", "pointsOfInterest"):
        ids = [feature.get("id") for feature in data[collection_name]]
        if len(ids) != len(set(ids)):
            raise ValueError(f"Duplicate IDs in {collection_name}")
    terrain = data.get("terrain")
    if terrain is not None:
        cols, rows = terrain.get("cols", 0), terrain.get("rows", 0)
        values = terrain.get("elevationMeters", [])
        if cols < 2 or rows < 2 or len(values) != cols * rows:
            raise ValueError("Terrain grid dimensions do not match elevation data")
        if any(not isinstance(value, (int, float)) or not math.isfinite(value) for value in values):
            raise ValueError("Terrain grid contains non-finite elevations")
        if terrain.get("resolutionMeters", 0) <= 0 or terrain.get("surfaceModel") not in ("DSM", "DTM"):
            raise ValueError("Terrain metadata has invalid resolution or surface model")
    for category, osm_id, geometry in sector_geometries(data):
        if geometry.is_empty or not geometry.is_valid:
            raise ValueError(f"Invalid or empty {category} geometry: OSM ID {osm_id}")
        outside = geometry.difference(permitted)
        if outside.is_empty:
            continue
        point = outside.representative_point()
        local = (point.x, point.y)
        projected = (ox + point.x, oy + point.y)
        original = to_geographic.transform(*projected)
        distance = point.distance(boundary_local)
        raise ValueError(
            f"{category} outside sector: OSM ID {osm_id}; "
            f"original lon/lat=({original[0]:.9f}, {original[1]:.9f}); "
            f"projected {crs}=({projected[0]:.3f}, {projected[1]:.3f}); "
            f"local east/north=({local[0]:.3f}, {local[1]:.3f}); "
            f"distance outside sector={distance:.3f} m"
        )
