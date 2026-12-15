#!/usr/bin/env python3
"""Supplement a validated OSM sector with licensed building-footprint tiles."""
from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path
from typing import Any
from datetime import datetime, timezone

from geo_config import BBOX, CRS, project_bbox
from microsoft_buildings import SOURCE, import_microsoft_buildings
from validation import validate_sector

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SECTOR = ROOT / "public/maps/sectors/matinhos-praia-central.json"
LOG = logging.getLogger("geo-pipeline.microsoft")


def supplement(sector_path: Path, tile_paths: list[Path], output: Path | None = None) -> dict[str, Any]:
    sector = json.loads(sector_path.read_text(encoding="utf-8"))
    if sector.get("coordinateSystem") != CRS or sector.get("unit") != "meters":
        raise ValueError(f"Sector must use {CRS} metres")
    geographic_bounds = sector.get("bounds", {})
    if tuple(geographic_bounds.get(key) for key in ("west", "south", "east", "north")) != BBOX:
        raise ValueError("This supplement command only supports the published Matinhos Praia Central sector extent")
    origin = tuple(sector["origin"])
    terrain = sector.get("terrain")
    if terrain is None:
        raise ValueError("A sector DEM is required to place supplemental building footprints")
    boundary = project_bbox(BBOX)
    existing_osm = [building for building in sector["buildings"] if building.get("source") == "OpenStreetMap"]
    additions, audit = import_microsoft_buildings(tile_paths, boundary, origin, terrain, existing_osm)
    audit["processedAt"] = datetime.now(timezone.utc).isoformat()
    existing_ids = {building.get("id") for building in sector["buildings"]}
    new_additions = [building for building in additions if building["id"] not in existing_ids]
    audit["alreadyPresent"] = len(additions) - len(new_additions)
    audit["addedThisRun"] = len(new_additions)
    sector["buildings"].extend(new_additions)
    audit["exportedFootprints"] = sum(building.get("source") == SOURCE for building in sector["buildings"])
    metadata = sector.setdefault("metadata", {})
    prior_audits = metadata.setdefault("supplementalBuildingSources", [])
    metadata["supplementalBuildingSources"] = [entry for entry in prior_audits if entry.get("source") != SOURCE]
    audit["source"] = SOURCE
    metadata["supplementalBuildingSources"].append(audit)
    building_audit = metadata.setdefault("buildingAudit", {})
    building_audit["exportedFootprints"] = len(sector["buildings"])
    building_audit["supplementalSources"] = [
        {"source": SOURCE, "exportedFootprints": sum(b.get("source") == SOURCE for b in sector["buildings"]),
         "addedThisRun": len(new_additions)}
    ]
    validate_sector(sector, boundary, origin, CRS)
    destination = output or sector_path
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(sector, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    LOG.info("Setor validado e exportado: %s", destination)
    LOG.info("Footprints: OSM %d; Microsoft +%d; total %d; JSON %d bytes",
             len(existing_osm), len(new_additions), len(sector["buildings"]), destination.stat().st_size)
    LOG.info("Filtro Microsoft: confiança >= %.2f, área >= %.1f m², descartes por duplicação OSM %d",
             audit["minConfidence"], audit["minAreaSquareMeters"], audit["duplicateAgainstOsm"])
    return sector


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sector", type=Path, default=DEFAULT_SECTOR)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--microsoft-footprints", action="append", required=True, type=Path,
                        help="Tile CSV.GZ da edição licenciada; use uma opção por tile")
    args = parser.parse_args()
    supplement(args.sector, args.microsoft_footprints, args.output)
