"""Rebuild a sector-local ocean polygon from directed OSM coastline ways."""
from __future__ import annotations

from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union
from shapely.validation import make_valid


def ocean_polygons(coastlines: list[LineString], boundary: Polygon) -> list[Polygon]:
    """Polygonize coastline against the sector edge and keep the OSM sea side.

    OSM coastline ways are directed with land on their left and sea on their
    right. They are lines, not closed water polygons; closing them against the
    clip boundary creates only the within-sector face on the sea side.
    """
    clipped = [line.intersection(boundary) for line in coastlines if line and not line.is_empty]
    lines = [part for geom in clipped for part in _line_parts(geom) if part.length > 0.01]
    if not lines:
        return []
    noded = unary_union([boundary.boundary, *lines])
    faces = [face for face in polygonize(noded) if face.area > 1]
    if not faces:
        return []

    sea_faces = []
    for face in faces:
        point = face.representative_point()
        coastline = min(lines, key=lambda line: line.distance(point))
        along = coastline.project(point)
        nearest = coastline.interpolate(along)
        before = coastline.interpolate(max(0, along - 1))
        after = coastline.interpolate(min(coastline.length, along + 1))
        dx, dy = after.x - before.x, after.y - before.y
        cross = dx * (point.y - nearest.y) - dy * (point.x - nearest.x)
        if cross < 0:
            valid = make_valid(face.intersection(boundary))
            sea_faces.extend(_polygon_parts(valid))
    return sea_faces


def _line_parts(geometry):
    if isinstance(geometry, LineString):
        return [geometry]
    if hasattr(geometry, "geoms"):
        return [part for child in geometry.geoms for part in _line_parts(child)]
    return []


def _polygon_parts(geometry):
    if isinstance(geometry, Polygon):
        return [geometry] if not geometry.is_empty and geometry.area > 1 else []
    if hasattr(geometry, "geoms"):
        return [part for child in geometry.geoms for part in _polygon_parts(child)]
    return []
