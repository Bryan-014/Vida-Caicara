"""Geometry normalization and clipping against the projected sector polygon."""
from __future__ import annotations

from typing import Any

from shapely.geometry.base import BaseGeometry
from shapely.validation import make_valid


def clip_to_boundary(geometry: BaseGeometry | None, boundary: BaseGeometry) -> BaseGeometry | None:
    """Repair, clip and revalidate an OSM geometry, dropping only empty results."""
    if geometry is None or geometry.is_empty:
        return None
    normalized = geometry if geometry.is_valid else make_valid(geometry)
    clipped = normalized.intersection(boundary)
    if clipped.is_empty:
        return None
    if not clipped.is_valid:
        clipped = make_valid(clipped)
    return None if clipped.is_empty else clipped
