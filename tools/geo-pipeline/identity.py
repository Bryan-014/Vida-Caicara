"""Stable source and physical-geometry identities for exported road edges."""
from __future__ import annotations

import json
from collections.abc import Iterable


def _osm_ids(osm_id: object) -> tuple[str, ...]:
    values: Iterable[object] = osm_id if isinstance(osm_id, (list, tuple, set)) else (osm_id,)
    return tuple(sorted(str(value) for value in values))


def stable_road_id(osm_id: object, edge_index: object, part_index: int) -> str:
    """Identify an OSM-derived edge and split geometry without array indices."""
    edge = edge_index if isinstance(edge_index, tuple) else (edge_index,)
    return (
        f"{json.dumps(_osm_ids(osm_id), separators=(',', ':'))}"
        f":edge:{json.dumps([str(value) for value in edge], separators=(',', ':'))}"
        f":part:{part_index}"
    )


def physical_road_key(osm_id: object, coordinates: Iterable[tuple[float, float]]) -> tuple[tuple[str, ...], tuple[tuple[float, float], ...]]:
    """Canonicalize a physical line independent of its directed edge orientation."""
    points = tuple((round(x, 3), round(y, 3)) for x, y in coordinates)
    canonical = min(points, tuple(reversed(points)))
    return _osm_ids(osm_id), canonical
