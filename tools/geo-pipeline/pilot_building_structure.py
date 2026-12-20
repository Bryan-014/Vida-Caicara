"""One-page, standard-library pilot for compact deterministic building structure data.

This is an experiment, not a published map format. It leaves source pages intact.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
import time
import zlib
from pathlib import Path

PALETTES = json.loads((Path(__file__).resolve().parents[2] / "src/core/world/buildingPalette.json").read_text())["wall"]


def category(kind: str | None) -> str:
    kind = (kind or "").lower()
    if kind in {"house", "detached", "semidetached_house", "residential", "apartments", "bungalow"}:
        return "residential"
    if kind in {"commercial", "retail", "hotel", "pharmacy", "kiosk", "office"}:
        return "commercial"
    if kind in {"industrial", "warehouse", "factory", "garages"}:
        return "industrial"
    if kind in {"school", "civic", "public", "stadium", "hospital", "university"}:
        return "public"
    return "generic"


def building_color(building: dict) -> str:
    hash_value = 0
    for character in building["id"]:
        hash_value = (hash_value * 31 + ord(character)) & 0xFFFFFFFF
    signed = hash_value if hash_value < 0x80000000 else hash_value - 0x100000000
    palette = PALETTES[category(building.get("buildingType"))]
    return palette[abs(signed) % len(palette)]


def encode(features: list[dict]) -> tuple[bytes, dict]:
    palette = sorted({building_color(b) for b in features})
    colors = {value: index for index, value in enumerate(palette)}
    body = bytearray(b"VCBS1")
    body.extend(struct.pack("<IH", len(features), len(palette)))
    for color in palette:
        body.extend(bytes.fromhex(color[1:]))
    groups: dict[str, int] = {}
    vertices = 0
    for building in features:
        identifier = building["id"].encode("utf-8")
        shape = (building.get("roofShape") or "").encode("utf-8")
        rings = [building["footprint"], *(building.get("holes") or [])]
        if len(identifier) > 65535 or len(shape) > 255 or len(rings) > 255:
            raise ValueError(f"Building record exceeds pilot format: {building['id']}")
        center_x = sum(p[0] for p in building["footprint"]) / len(building["footprint"])
        center_n = sum(p[1] for p in building["footprint"]) / len(building["footprint"])
        group = f"{int(center_x // 100)}:{int(-center_n // 100)}"
        groups[group] = groups.get(group, 0) + 1
        body.extend(struct.pack("<H", len(identifier)))
        body.extend(identifier)
        body.extend(struct.pack("<ffBiiB", float(building.get("elevation") or 0),
                                float(building["height"]), colors[building_color(building)],
                                int(center_x // 100), int(-center_n // 100), len(shape)))
        body.extend(shape)
        body.extend(struct.pack("<B", len(rings)))
        for ring in rings:
            if len(ring) > 65535:
                raise ValueError(f"Ring exceeds pilot format: {building['id']}")
            body.extend(struct.pack("<H", len(ring)))
            for east, north in ring:
                body.extend(struct.pack("<ff", east, north))
            vertices += len(ring)
    return bytes(body), {"buildings": len(features), "vertices": vertices, "groups100m": len(groups), "palette": palette}


def verify(encoded: bytes, features: list[dict], palette: list[str]) -> None:
    if encoded[:5] != b"VCBS1":
        raise ValueError("Invalid pilot header")
    count, color_count = struct.unpack_from("<IH", encoded, 5)
    if count != len(features) or color_count != len(palette):
        raise ValueError("Pilot record count differs from source")
    offset = 11 + color_count * 3
    for expected in features:
        (id_length,) = struct.unpack_from("<H", encoded, offset); offset += 2
        identifier = encoded[offset:offset + id_length].decode(); offset += id_length
        elevation, height, color_index, _, _, shape_length = struct.unpack_from("<ffBiiB", encoded, offset); offset += 18
        shape = encoded[offset:offset + shape_length].decode(); offset += shape_length
        (ring_count,) = struct.unpack_from("<B", encoded, offset); offset += 1
        rings = [expected["footprint"], *(expected.get("holes") or [])]
        if identifier != expected["id"] or abs(elevation - float(expected.get("elevation") or 0)) > .003 or abs(height - expected["height"]) > .003 or palette[color_index] != building_color(expected) or shape != (expected.get("roofShape") or "") or ring_count != len(rings):
            raise ValueError(f"Pilot metadata mismatch: {expected['id']}")
        for ring in rings:
            (length,) = struct.unpack_from("<H", encoded, offset); offset += 2
            if length != len(ring):
                raise ValueError(f"Pilot ring mismatch: {expected['id']}")
            for point in ring:
                x, north = struct.unpack_from("<ff", encoded, offset); offset += 8
                if abs(x - point[0]) > .003 or abs(north - point[1]) > .003:
                    raise ValueError(f"Pilot coordinate mismatch: {expected['id']}")
    if offset != len(encoded):
        raise ValueError("Trailing bytes in pilot output")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("page", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    started = time.perf_counter()
    source = args.page.read_bytes()
    features = json.loads(source)["features"]
    encoded, stats = encode(features)
    verify(encoded, features, stats["palette"])
    compressed = zlib.compress(encoded, 6)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(compressed)
    metadata_fields = ("source", "name", "heightSource", "confidence", "levels", "buildingType", "buildingUse")
    metadata = {"version": 1, "format": "VCBS1", "count": len(features), "sourceSha256": hashlib.sha256(source).hexdigest(),
                "sha256": hashlib.sha256(encoded).hexdigest(),
                "buildings": [{"id": b["id"], **{key: b[key] for key in metadata_fields if key in b}} for b in features]}
    metadata_bytes = json.dumps(metadata, separators=(",", ":"), ensure_ascii=False).encode()
    metadata_compressed = zlib.compress(metadata_bytes, 6)
    args.output.with_suffix(args.output.suffix + ".meta.z").write_bytes(metadata_compressed)
    report = {"source": str(args.page), **stats, "sourceBytes": len(source), "binaryBytes": len(encoded),
              "compressedBytes": len(compressed), "metadataBytes": len(metadata_bytes), "metadataCompressedBytes": len(metadata_compressed),
              "jsonZlibBytes": len(zlib.compress(source, 6)), "elapsedMs": round((time.perf_counter() - started) * 1000, 2),
              "format": "experimental VCBS1 + zlib + metadata sidecar"}
    args.output.with_suffix(args.output.suffix + ".json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
