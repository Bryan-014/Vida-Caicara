"""Geographic extent validation and projected-sector calculations."""
from __future__ import annotations

from typing import TypeAlias

from pyproj import Transformer
from shapely.geometry import Polygon

BBox: TypeAlias = tuple[float, float, float, float]
# OSMnx 2.x bbox order: west, south, east, north (EPSG:4326).
BBOX: BBox = (-48.545, -25.827, -48.527, -25.811)
CRS = "EPSG:31982"
MATINHOS_REGION = {"west": (-48.62, -48.45), "south": (-25.92, -25.72)}
EXPECTED_AREA_M2 = (2_800_000, 3_600_000)
MAX_EXPANDED_AREA_M2 = 70_000_000


def validate_bbox(bbox: BBox) -> None:
    west, south, east, north = bbox
    if not west < east:
        raise ValueError(f"Invalid bbox: west ({west}) must be less than east ({east})")
    if not south < north:
        raise ValueError(f"Invalid bbox: south ({south}) must be less than north ({north})")
    if not MATINHOS_REGION["west"][0] <= west < east <= MATINHOS_REGION["west"][1]:
        raise ValueError(f"Bounding box longitude is outside expected Matinhos region: {bbox}")
    if not MATINHOS_REGION["south"][0] <= south < north <= MATINHOS_REGION["south"][1]:
        raise ValueError(f"Bounding box latitude is outside expected Matinhos region: {bbox}")


def project_bbox(
    bbox: BBox = BBOX, crs: str = CRS, expected_area_m2: tuple[float, float] | None = None,
) -> Polygon:
    """Project geographic bbox corners and reject unexpected projected area."""
    validate_bbox(bbox)
    west, south, east, north = bbox
    transformer = Transformer.from_crs("EPSG:4326", crs, always_xy=True)
    projected = Polygon([
        transformer.transform(west, south),
        transformer.transform(east, south),
        transformer.transform(east, north),
        transformer.transform(west, north),
    ])
    area_min, area_max = expected_area_m2 or EXPECTED_AREA_M2
    if not area_min <= projected.area <= area_max:
        raise ValueError(
            f"Projected map area is {projected.area:,.0f} m² ({projected.area / 1_000_000:.3f} km²), "
            f"outside expected range {area_min / 1_000_000:.1f}–{area_max / 1_000_000:.1f} km²"
        )
    return projected


def osmnx_bbox(bbox: BBox = BBOX) -> BBox:
    """Return the OSMnx 2.x west/south/east/north tuple unchanged."""
    validate_bbox(bbox)
    return bbox
