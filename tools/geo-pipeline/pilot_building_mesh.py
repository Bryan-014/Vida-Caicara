"""Build a bounded VCBM1 pilot for four 100 m groups beside the Matinhos spawn."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
import zlib
from collections import defaultdict
from pathlib import Path

from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon

from pilot_building_structure import PALETTES, building_color, category

GROUPS = {"8:-9", "9:-9", "8:-10", "9:-10"}
ROOFS = json.loads((Path(__file__).resolve().parents[2] / "src/core/world/buildingPalette.json").read_text())["roof"]


def roof_color(building: dict) -> str:
    hashed = 0
    for character in building["id"]:
        hashed = (hashed * 31 + ord(character)) & 0xFFFFFFFF
    signed = hashed if hashed < 0x80000000 else hashed - 0x100000000
    seed = abs(signed)
    palette = ROOFS[category(building.get("buildingType"))]
    return palette[(seed // 7) % len(palette)]


def group_id(building: dict) -> str:
    xs = [p[0] for p in building["footprint"]]
    ns = [p[1] for p in building["footprint"]]
    return f"{math.floor((min(xs) + max(xs)) / 200)}:{math.floor(-(min(ns) + max(ns)) / 200)}"


def add_triangle(layer: dict, vertices: list[tuple[float, float, float]], normal: tuple[float, float, float]) -> None:
    first = len(layer["positions"]) // 3
    for vertex in vertices:
        layer["positions"].extend(vertex)
        layer["normals"].extend(normal)
    layer["indices"].extend((first, first + 1, first + 2))


def build_group(features: list[dict]) -> dict:
    layers = defaultdict(lambda: {"positions": [], "normals": [], "indices": []})
    for building in features:
        footprint = building["footprint"]
        if building.get("holes") or building.get("roofShape") in {"gabled", "sawtooth"} or category(building.get("buildingType")) == "residential":
            raise ValueError(f"Unsupported roof/hole in mesh pilot: {building['id']}")
        base = float(building.get("elevation") or 0)
        top = base + float(building["height"])
        wall = layers[(0, building_color(building))]
        for a, b in zip(footprint, footprint[1:] + footprint[:1]):
            dx, dn = b[0] - a[0], b[1] - a[1]
            length = math.hypot(dx, dn)
            if length < 1e-6:
                continue
            normal = (dn / length, 0.0, dx / length)
            p0, p1 = (a[0], base, -a[1]), (b[0], base, -b[1])
            p2, p3 = (b[0], top, -b[1]), (a[0], top, -a[1])
            add_triangle(wall, [p0, p1, p2], normal)
            add_triangle(wall, [p0, p2, p3], normal)
        poly = Polygon(footprint)
        if not poly.is_valid or poly.area <= 0:
            raise ValueError(f"Invalid footprint: {building['id']}")
        roof = layers[(1, roof_color(building))]
        area = 0.0
        for triangle in constrained_delaunay_triangles(poly).geoms:
            if not poly.covers(triangle):
                continue
            coords = list(triangle.exterior.coords)[:3]
            add_triangle(roof, [(x, top + .008, -north) for x, north in coords], (0.0, 1.0, 0.0))
            area += triangle.area
        if abs(area - poly.area) > max(.01, poly.area * .0001):
            raise ValueError(f"Triangulation coverage mismatch: {building['id']}")
    return layers


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("page", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = args.page.read_bytes()
    buildings = json.loads(source)["features"]
    groups: dict[str, list[dict]] = defaultdict(list)
    for building in buildings:
        key = group_id(building)
        if key in GROUPS:
            groups[key].append(building)
    if set(groups) != GROUPS:
        raise ValueError("Pilot groups missing from source")
    body = bytearray(b"VCBM1")
    body.extend(hashlib.sha256(source).digest())
    body.extend(struct.pack("<H", len(groups)))
    totals = {"buildings": 0, "vertices": 0, "indices": 0}
    for key, features in sorted(groups.items()):
        layers = build_group(features)
        key_bytes = key.encode()
        body.extend(struct.pack("<B", len(key_bytes)))
        body.extend(key_bytes)
        body.extend(struct.pack("<H", len(features)))
        for feature in features:
            identifier = feature["id"].encode()
            body.extend(struct.pack("<H", len(identifier)))
            body.extend(identifier)
        body.extend(struct.pack("<B", len(layers)))
        totals["buildings"] += len(features)
        for (kind, color), layer in sorted(layers.items()):
            positions, normals, indices = layer["positions"], layer["normals"], layer["indices"]
            count = len(positions) // 3
            xs, ys, zs = positions[::3], positions[1::3], positions[2::3]
            bounds = [min(xs), min(ys), min(zs), max(xs), max(ys), max(zs)]
            center = [(bounds[i] + bounds[i + 3]) / 2 for i in range(3)]
            radius = max(math.dist(center, positions[i:i + 3]) for i in range(0, len(positions), 3))
            body.extend(struct.pack("<B3sII6f4f", kind, bytes.fromhex(color[1:]), count, len(indices), *bounds, *center, radius))
            body.extend(struct.pack(f"<{len(positions)}f", *positions))
            body.extend(struct.pack(f"<{len(normals)}f", *normals))
            body.extend(struct.pack(f"<{len(indices)}I", *indices))
            totals["vertices"] += count
            totals["indices"] += len(indices)
    compressed = zlib.compress(body, 6)
    args.output.write_bytes(compressed)
    summary = {"source": str(args.page), "groups": sorted(groups), **totals, "binaryBytes": len(body), "compressedBytes": len(compressed), "format": "VCBM1 pilot; four 100 m groups"}
    args.output.with_suffix(args.output.suffix + ".json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
