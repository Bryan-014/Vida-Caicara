"""Download and resample Copernicus GLO-30 to a compact local terrain grid."""
from __future__ import annotations

import math
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject
from shapely.geometry import Polygon


DEM_URL = (
    "https://copernicus-dem-30m.s3.amazonaws.com/"
    "Copernicus_DSM_COG_10_S26_00_W049_00_DEM/"
    "Copernicus_DSM_COG_10_S26_00_W049_00_DEM.tif"
)
DEM_SOURCE = "Copernicus DEM GLO-30 Public, 2021 release"
DEM_TILE = "Copernicus_DSM_COG_10_S26_00_W049_00_DEM.tif"


def ensure_dem_tile(path: Path) -> Path:
    """Use the cached source tile or fetch it once from the public S3 bucket."""
    if path.exists():
        _validate_tile(path)
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".part")
    request = Request(DEM_URL, headers={"User-Agent": "CaicaraLife-GeoPipeline/1.0"})
    try:
        with urlopen(request, timeout=60) as response, temporary.open("wb") as output:
            while chunk := response.read(1024 * 1024):
                output.write(chunk)
        _validate_tile(temporary)
        temporary.replace(path)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    return path


def _validate_tile(path: Path) -> None:
    with rasterio.open(path) as dataset:
        if dataset.crs is None or dataset.count < 1 or dataset.width < 1000 or dataset.height < 1000:
            raise ValueError(f"Invalid Copernicus DEM tile: {path}")
        if dataset.dtypes[0] not in ("float32", "float64", "int16", "int32"):
            raise ValueError(f"Unsupported Copernicus DEM pixel type: {dataset.dtypes[0]}")


def build_terrain_grid(
    dem_path: Path,
    boundary_projected: Polygon,
    origin_projected: tuple[float, float],
    *,
    crs: str = "EPSG:31982",
    resolution_m: float = 30.0,
) -> dict:
    """Warp the real DEM to a bounded, sector-local grid at source resolution."""
    if resolution_m <= 0:
        raise ValueError("DEM resolution must be positive")
    ox, oy = origin_projected
    min_x, min_y, max_x, max_y = boundary_projected.bounds
    width, height = max_x - min_x, max_y - min_y
    cols = max(2, math.ceil(width / resolution_m) + 1)
    rows = max(2, math.ceil(height / resolution_m) + 1)
    spacing_x, spacing_y = width / (cols - 1), height / (rows - 1)
    # Rasterio's affine transform addresses pixel edges; offset by half a cell
    # so each raster sample lands exactly on a terrain mesh vertex.
    destination_transform = from_origin(
        min_x - spacing_x / 2, max_y + spacing_y / 2, spacing_x, spacing_y
    )
    destination = np.full((rows, cols), np.nan, dtype=np.float32)
    with rasterio.open(dem_path) as source:
        reproject(
            source=rasterio.band(source, 1),
            destination=destination,
            src_transform=source.transform,
            src_crs=source.crs,
            src_nodata=source.nodata,
            dst_transform=destination_transform,
            dst_crs=crs,
            dst_nodata=np.nan,
            resampling=Resampling.bilinear,
        )
    if not np.isfinite(destination).all():
        missing = int(np.count_nonzero(~np.isfinite(destination)))
        raise ValueError(f"Copernicus DEM has {missing} missing samples inside the terrain grid")
    rounded = np.round(destination, 1)
    return {
        "cols": cols,
        "rows": rows,
        "minEast": round(min_x - ox, 3),
        "maxEast": round(max_x - ox, 3),
        "minNorth": round(min_y - oy, 3),
        "maxNorth": round(max_y - oy, 3),
        "spacingX": round(spacing_x, 4),
        "spacingY": round(spacing_y, 4),
        "resolutionMeters": resolution_m,
        "verticalDatum": "EGM2008 (EPSG:3855)",
        "surfaceModel": "DSM",
        "source": DEM_SOURCE,
        "sourceUrl": DEM_URL,
        "elevationMeters": rounded.reshape(-1).tolist(),
        "minElevation": round(float(rounded.min()), 1),
        "maxElevation": round(float(rounded.max()), 1),
    }


def terrain_elevation_at(terrain: dict, east: float, north: float) -> float:
    """Bilinearly sample the exported north-to-south elevation grid."""
    cols, rows = terrain["cols"], terrain["rows"]
    x = (east - terrain["minEast"]) / terrain["spacingX"]
    y = (terrain["maxNorth"] - north) / terrain["spacingY"]
    x = min(cols - 1, max(0.0, x)); y = min(rows - 1, max(0.0, y))
    x0, y0 = int(math.floor(x)), int(math.floor(y))
    x1, y1 = min(cols - 1, x0 + 1), min(rows - 1, y0 + 1)
    tx, ty = x - x0, y - y0
    values = terrain["elevationMeters"]
    at = lambda col, row: values[row * cols + col]
    top = at(x0, y0) * (1 - tx) + at(x1, y0) * tx
    bottom = at(x0, y1) * (1 - tx) + at(x1, y1) * tx
    return top * (1 - ty) + bottom * ty


def building_ground_elevation(terrain: dict, footprint: list[list[float]]) -> float:
    """Use median samples just outside a footprint to avoid placing a house on DSM roofs."""
    center_x = sum(point[0] for point in footprint) / len(footprint)
    center_north = sum(point[1] for point in footprint) / len(footprint)
    radius = min(20.0, max(12.0, max(
        max(point[0] for point in footprint) - min(point[0] for point in footprint),
        max(point[1] for point in footprint) - min(point[1] for point in footprint),
    ) / 2 + 8))
    offsets = [(radius, 0), (-radius, 0), (0, radius), (0, -radius),
               (radius * 0.707, radius * 0.707), (-radius * 0.707, radius * 0.707),
               (radius * 0.707, -radius * 0.707), (-radius * 0.707, -radius * 0.707)]
    samples = sorted(terrain_elevation_at(terrain, center_x + dx, center_north + dy) for dx, dy in offsets)
    return round((samples[3] + samples[4]) / 2, 1)
