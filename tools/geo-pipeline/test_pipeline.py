"""Unit tests for geographic bounds, metric normalization, and Overpass retries."""
import unittest
import tempfile
import gzip
import json
from pathlib import Path
from unittest.mock import Mock

import numpy as np
import requests
import rasterio
from pyproj import Transformer
from rasterio.transform import from_origin
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box

from coordinates import local_xy
from geo_config import BBOX, CRS, MAX_EXPANDED_AREA_M2, EXPECTED_AREA_M2, osmnx_bbox, project_bbox, validate_bbox
from identity import physical_road_key, stable_road_id
from overpass import OVERPASS_SNAPSHOTS, OverpassUnavailableError, reject_transient_response, with_overpass_endpoints, with_overpass_retries
from spatial import clip_to_boundary
from validation import validate_sector
from coastal import ocean_polygons
from elevation import building_ground_elevation, build_terrain_grid, terrain_elevation_at
from build_map import building_record, geometry_parts
from microsoft_buildings import import_microsoft_buildings
from supplement_buildings import supplement

OSM_BUILDING_WAY_1180486762 = [
    (-48.5444074, -25.8275404), (-48.5442052, -25.826988), (-48.5438751, -25.8270859),
    (-48.543896, -25.827143), (-48.543738, -25.8271899), (-48.5438153, -25.8274129),
    (-48.5438926, -25.8276359), (-48.5442106, -25.8275326), (-48.5442324, -25.8275923),
]
OSM_ROAD_WAY_667363749 = [
    (-48.5442913, -25.8252371), (-48.544379, -25.8260563),
    (-48.5444185, -25.826824), (-48.5445402, -25.8276792),
]


def local_sector():
    projected = project_bbox(BBOX)
    origin = projected.exterior.coords[0]
    boundary = affinity.translate(projected, xoff=-origin[0], yoff=-origin[1])
    return projected, origin, boundary


def projected_osm_line(coordinates):
    transformer = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
    return LineString([transformer.transform(lon, lat) for lon, lat in coordinates])


class LocalCoordinatesTests(unittest.TestCase):
    def test_origin_maps_to_zero(self):
        self.assertEqual(local_xy(500000, 7140000, 500000, 7140000), [0, 0])

    def test_projected_distance_remains_metres(self):
        self.assertEqual(local_xy(500125.5, 7140840.25, 500000, 7140000), [125.5, 840.25])

    def test_sector_validation_rejects_coordinates_outside_bounds(self):
        _, origin, _ = local_sector()
        sector = {
            "id": "fixture", "regionId": "matinhos", "coordinateSystem": "EPSG:31982", "unit": "meters",
            "origin": origin, "bounds": {"width": 1838.4, "height": 1806.7}, "roads": [], "buildings": [],
            "vegetation": [], "water": [], "pointsOfInterest": [{"id": "poi-outside", "position": [3000, 20], "kind": "test"}], "spawn": [10, 20], "metadata": {},
        }
        with self.assertRaisesRegex(ValueError, "POI outside sector"):
            projected, _, _ = local_sector()
            validate_sector(sector, projected, origin)


class MatinhosBoundsTests(unittest.TestCase):
    EXPANDED_BBOX = (-48.575, -25.865, -48.505, -25.785)

    def test_bbox_order_and_expected_region(self):
        west, south, east, north = osmnx_bbox(BBOX)
        self.assertLess(west, east)
        self.assertLess(south, north)
        self.assertEqual((west, south, east, north), (-48.545, -25.827, -48.527, -25.811))
        validate_bbox(BBOX)

    def test_bbox_rejects_inverted_or_out_of_region_bounds(self):
        with self.assertRaisesRegex(ValueError, "west"):
            validate_bbox((-48.527, -25.827, -48.545, -25.811))
        with self.assertRaisesRegex(ValueError, "south"):
            validate_bbox((-48.545, -25.811, -48.527, -25.827))
        with self.assertRaisesRegex(ValueError, "outside expected Matinhos"):
            validate_bbox((-49.0, -25.827, -48.9, -25.811))

    def test_projected_geometry_crs_area_dimensions_and_southwest_origin(self):
        projected = project_bbox(BBOX, CRS)
        self.assertEqual(CRS, "EPSG:31982")
        self.assertGreater(projected.area, 3_000_000)
        self.assertLess(projected.area, 3_400_000)
        self.assertAlmostEqual(projected.area / 1_000_000, 3.2015, places=3)
        origin = projected.exterior.coords[0]
        self.assertEqual(local_xy(origin[0], origin[1], origin[0], origin[1]), [0, 0])
        self.assertGreater(origin[0], 700_000)
        self.assertGreater(origin[1], 7_000_000)

    def test_expanded_extent_is_bounded_and_uses_the_stable_global_origin(self):
        expanded = project_bbox(self.EXPANDED_BBOX, CRS, (EXPECTED_AREA_M2[0], MAX_EXPANDED_AREA_M2))
        self.assertAlmostEqual(expanded.area / 1_000_000, 62.2482, places=3)
        self.assertLessEqual(expanded.area, MAX_EXPANDED_AREA_M2)
        validate_bbox(self.EXPANDED_BBOX)
        self.assertEqual(osmnx_bbox(self.EXPANDED_BBOX), self.EXPANDED_BBOX)
        with self.assertRaisesRegex(ValueError, "outside expected range"):
            project_bbox((-48.62, -25.92, -48.45, -25.72), CRS,
                         (EXPECTED_AREA_M2[0], MAX_EXPANDED_AREA_M2))

    def test_point_inside_outside_and_on_projected_sector_edge(self):
        _, _, boundary = local_sector()
        inside = boundary.representative_point()
        edge = boundary.exterior.interpolate(0.5, normalized=True)
        outside = Point(93.052569, -14.769541)
        self.assertTrue(boundary.covers(inside))
        self.assertTrue(boundary.covers(edge))
        self.assertFalse(boundary.covers(outside))
        self.assertIsNotNone(clip_to_boundary(inside, boundary))
        self.assertIsNotNone(clip_to_boundary(edge, boundary))
        self.assertIsNone(clip_to_boundary(outside, boundary))


class SpatialClippingTests(unittest.TestCase):
    def test_osm_building_crossing_sector_is_clipped_and_valid(self):
        projected, _, _ = local_sector()
        building = projected_osm_line(OSM_BUILDING_WAY_1180486762)
        polygon = Polygon(building.coords)
        clipped = clip_to_boundary(polygon, projected)
        self.assertIsNotNone(clipped)
        self.assertTrue(clipped.is_valid)
        self.assertLess(clipped.area, polygon.area)
        self.assertTrue(projected.buffer(0.001).covers(clipped))

    def test_osm_road_crossing_sector_is_clipped_without_losing_connected_line(self):
        projected, _, _ = local_sector()
        road = projected_osm_line(OSM_ROAD_WAY_667363749)
        clipped = clip_to_boundary(road, projected)
        self.assertIsNotNone(clipped)
        self.assertIn(clipped.geom_type, ("LineString", "MultiLineString"))
        self.assertTrue(projected.buffer(0.001).covers(clipped))
        self.assertLess(clipped.length, road.length)

    def test_polygon_completely_outside_is_discarded(self):
        projected, _, _ = local_sector()
        building = Polygon(projected_osm_line(OSM_BUILDING_WAY_1180486762).coords)
        outside = affinity.translate(building, xoff=10_000)
        self.assertIsNone(clip_to_boundary(outside, projected))

    def test_invalid_geometry_is_repaired_and_empty_geometry_removed(self):
        _, _, boundary = local_sector()
        bowtie = Polygon([(0, 0), (20, 20), (0, 20), (20, 0), (0, 0)])
        repaired = clip_to_boundary(bowtie, boundary)
        self.assertIsNotNone(repaired)
        self.assertTrue(repaired.is_valid)
        self.assertIsNone(clip_to_boundary(Polygon(), boundary))

    def test_multipolygon_buildings_export_separate_stable_parts_and_keep_holes(self):
        outer = [(10, 10), (30, 10), (30, 30), (10, 30), (10, 10)]
        inner = [(15, 15), (15, 20), (20, 20), (20, 15), (15, 15)]
        first = Polygon(outer, [inner])
        second = Polygon([(40, 10), (50, 10), (50, 20), (40, 20), (40, 10)])
        parts = geometry_parts(MultiPolygon([first, second]), (Polygon,))
        self.assertEqual(len(parts), 2)
        terrain = {"cols": 2, "rows": 2, "minEast": 0, "maxNorth": 100,
                   "spacingX": 100, "spacingY": 100, "elevationMeters": [0, 0, 0, 0]}
        tags = {"building": "yes"}  # deliberately unnamed and unclassified
        records = [building_record("relation/700", part, polygon, tags, terrain, (0, 0))
                   for part, polygon in enumerate(parts)]
        self.assertEqual([record["id"] for record in records], ["relation/700:0", "relation/700:1"])
        self.assertEqual(records[0]["buildingType"], "yes")
        self.assertEqual(records[0]["source"], "OpenStreetMap")
        self.assertNotIn("name", records[0])
        self.assertEqual(len(records[0]["footprint"]), 4)
        self.assertEqual(len(records[0]["holes"]), 1)
        self.assertEqual(len(records[1]["footprint"]), 4)

    def test_clipped_multipolygon_building_parts_stay_inside_sector(self):
        projected, _, _ = local_sector()
        first = Polygon(projected_osm_line(OSM_BUILDING_WAY_1180486762).coords)
        second = affinity.translate(first, xoff=50)
        clipped = clip_to_boundary(MultiPolygon([first, second]), projected)
        parts = geometry_parts(clipped, (Polygon,))
        self.assertGreaterEqual(len(parts), 1)
        self.assertTrue(all(part.is_valid and projected.buffer(0.001).covers(part) for part in parts))


class CoastlineTests(unittest.TestCase):
    def test_open_coastline_is_polygonized_only_on_osm_water_side(self):
        boundary = Polygon([(0, 0), (100, 0), (100, 100), (0, 100)])
        # Directed northward: OSM land is left (west), sea is right (east).
        coastline = LineString([(50, -10), (50, 40), (50, 110)])
        ocean = ocean_polygons([coastline], boundary)
        self.assertEqual(len(ocean), 1)
        self.assertTrue(ocean[0].is_valid)
        self.assertAlmostEqual(ocean[0].area, 5_000, delta=1)
        self.assertTrue(ocean[0].covers(Point(75, 50)))
        self.assertFalse(ocean[0].covers(Point(25, 50)))
        self.assertTrue(boundary.covers(ocean[0]))

    def test_reversed_coastline_reverses_water_side_and_clips_edges(self):
        boundary = Polygon([(0, 0), (100, 0), (100, 100), (0, 100)])
        coastline = LineString([(50, 110), (50, 0), (50, -10)])
        ocean = ocean_polygons([coastline], boundary)
        self.assertEqual(len(ocean), 1)
        self.assertAlmostEqual(ocean[0].area, 5_000, delta=1)
        self.assertTrue(ocean[0].covers(Point(25, 50)))
        self.assertFalse(ocean[0].covers(Point(75, 50)))

    def test_missing_or_non_crossing_coastline_does_not_create_ocean(self):
        boundary = Polygon([(0, 0), (100, 0), (100, 100), (0, 100)])
        self.assertEqual(ocean_polygons([], boundary), [])
        self.assertEqual(ocean_polygons([LineString([(20, 20), (80, 20)])], boundary), [])


class TerrainTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.tile = Path(self.temp.name) / "dem-fixture.tif"
        values = np.arange(16, dtype=np.float32).reshape((4, 4))
        with rasterio.open(self.tile, "w", driver="GTiff", height=4, width=4, count=1,
                           dtype="float32", crs="EPSG:31982",
                           transform=from_origin(500000, 7140120, 30, 30), nodata=-9999) as dataset:
            dataset.write(values, 1)
        self.boundary = box(500015, 7140045, 500075, 7140105)
        self.terrain = build_terrain_grid(self.tile, self.boundary, (500015, 7140045), resolution_m=30)

    def tearDown(self):
        self.temp.cleanup()

    def test_dem_clip_grid_resolution_vertical_datum_and_sample_range(self):
        self.assertEqual((self.terrain["cols"], self.terrain["rows"]), (3, 3))
        self.assertEqual(self.terrain["resolutionMeters"], 30)
        self.assertEqual(len(self.terrain["elevationMeters"]), 9)
        self.assertEqual((self.terrain["minElevation"], self.terrain["maxElevation"]), (0, 10))
        self.assertEqual(self.terrain["surfaceModel"], "DSM")
        self.assertEqual(self.terrain["verticalDatum"], "EGM2008 (EPSG:3855)")

    def test_bilinear_elevation_sampling_and_clamping(self):
        self.assertAlmostEqual(terrain_elevation_at(self.terrain, 30, 30), 5)
        self.assertAlmostEqual(terrain_elevation_at(self.terrain, 0, 60), 0)
        self.assertAlmostEqual(terrain_elevation_at(self.terrain, -100, 300), 0)

    def test_building_base_uses_median_of_neighboring_dem_samples(self):
        elevation = building_ground_elevation(self.terrain, [[25, 25], [35, 25], [35, 35], [25, 35]])
        self.assertGreaterEqual(elevation, self.terrain["minElevation"])
        self.assertLessEqual(elevation, self.terrain["maxElevation"])

    def test_diagnostic_identifies_actual_osm_poi_coordinate_and_distance(self):
        projected, origin, boundary = local_sector()
        sector = {
            "id": "test", "regionId": "matinhos", "coordinateSystem": CRS, "unit": "meters",
            "origin": origin, "bounds": {"width": 1838.4, "height": 1806.7}, "roads": [], "buildings": [],
            "vegetation": [], "water": [], "spawn": [10, 10],
            "pointsOfInterest": [{"id": "way/1180486762", "position": [93.052569, -14.769541], "kind": "supermarket"}],
            "metadata": {},
        }
        with self.assertRaisesRegex(ValueError, "POI outside sector: OSM ID way/1180486762") as raised:
            validate_sector(sector, projected, origin)
        for text in ("original lon/lat=", "projected EPSG:31982=", "local east/north=", "distance outside sector="):
            self.assertIn(text, str(raised.exception))
        self.assertIn("distance outside sector=13.023 m", str(raised.exception))


class StableIdentityTests(unittest.TestCase):
    def test_road_identity_is_stable_unique_and_reversal_aware(self):
        osm_ids = [191907742, 926383559]
        forward = stable_road_id(osm_ids, (10, 20, 0), 0)
        reverse = stable_road_id(osm_ids, (20, 10, 0), 0)
        self.assertEqual(forward, stable_road_id(list(reversed(osm_ids)), (10, 20, 0), 0))
        self.assertNotEqual(forward, reverse)
        self.assertEqual(
            physical_road_key(osm_ids, [(0, 0), (1, 1)]),
            physical_road_key(osm_ids, [(1, 1), (0, 0)]),
        )


class MicrosoftBuildingTests(unittest.TestCase):
    def test_supplement_filters_confidence_and_area_deduplicates_osm_and_keeps_provenance(self):
        projected, origin, _ = local_sector()
        transformer = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
        duplicate_lonlat = [(-48.5360, -25.8190), (-48.5359, -25.8190),
                            (-48.5359, -25.8189), (-48.5360, -25.8189), (-48.5360, -25.8190)]
        unique_lonlat = [(-48.5340, -25.8190), (-48.5339, -25.8190),
                         (-48.5339, -25.8189), (-48.5340, -25.8189), (-48.5340, -25.8190)]
        duplicate_projected = [transformer.transform(*point) for point in duplicate_lonlat]
        osm_buildings = [{"footprint": [local_xy(x, y, *origin) for x, y in duplicate_projected]}]
        features = [
            {"geometry": {"type": "Polygon", "coordinates": [duplicate_lonlat]}, "properties": {"confidence": 0.99, "height": None}},
            {"geometry": {"type": "Polygon", "coordinates": [unique_lonlat]}, "properties": {"confidence": 0.95, "height": None}},
            {"geometry": {"type": "Polygon", "coordinates": [unique_lonlat]}, "properties": {"confidence": 0.79}},
            {"geometry": {"type": "Polygon", "coordinates": [[(-48.5340, -25.8190), (-48.53398, -25.8190), (-48.53398, -25.81898), (-48.5340, -25.81898), (-48.5340, -25.8190)]]}, "properties": {"confidence": 0.99}},
            {"geometry": {"type": "Polygon", "coordinates": [[(-48.70, -25.82), (-48.6999, -25.82), (-48.6999, -25.8199), (-48.70, -25.8199), (-48.70, -25.82)]]}, "properties": {"confidence": 1.0}},
        ]
        with tempfile.TemporaryDirectory() as temporary:
            tile = Path(temporary) / "fixture.csv.gz"
            with gzip.open(tile, "wt", encoding="utf-8") as output:
                for feature in features:
                    output.write(json.dumps(feature) + "\n")
            terrain = {"minEast": -1000, "maxNorth": 2000, "spacingX": 1000, "spacingY": 1000,
                       "cols": 2, "rows": 2, "elevationMeters": [1, 1, 1, 1]}
            exported, audit = import_microsoft_buildings([tile], projected, origin, terrain, osm_buildings)

        self.assertEqual(len(exported), 1)
        self.assertEqual(exported[0]["source"], "Microsoft Global ML Building Footprints")
        self.assertEqual(exported[0]["heightSource"], "visual-default")
        self.assertEqual(exported[0]["height"], 6.0)
        self.assertEqual(exported[0]["confidence"], 0.95)
        self.assertNotIn("buildingType", exported[0])
        self.assertEqual(audit["duplicateAgainstOsm"], 1)
        self.assertEqual(audit["lowConfidence"], 1)
        self.assertEqual(audit["tooSmall"], 1)
        self.assertEqual(audit["outsideSector"], 1)
        self.assertEqual(audit["exportedFootprints"], 1)

    def test_sector_supplement_is_validated_and_idempotent(self):
        projected, origin, local_boundary = local_sector()
        transformer = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
        footprint = [(-48.5360, -25.8190), (-48.5359, -25.8190),
                     (-48.5359, -25.8189), (-48.5360, -25.8189), (-48.5360, -25.8190)]
        sector = {
            "id": "matinhos-praia-central", "regionId": "matinhos", "origin": list(origin),
            "coordinateSystem": CRS, "unit": "meters",
            "bounds": {"west": BBOX[0], "south": BBOX[1], "east": BBOX[2], "north": BBOX[3],
                       "width": 1838.4, "height": 1806.7,
                       "minEast": local_boundary.bounds[0], "maxEast": local_boundary.bounds[2],
                       "minNorth": local_boundary.bounds[1], "maxNorth": local_boundary.bounds[3]},
            "roads": [], "buildings": [], "vegetation": [], "water": [], "pointsOfInterest": [],
            "spawn": local_xy(*projected.representative_point().coords[0], *origin),
            "terrain": {"cols": 2, "rows": 2, "minEast": local_boundary.bounds[0], "maxEast": local_boundary.bounds[2],
                        "minNorth": local_boundary.bounds[1], "maxNorth": local_boundary.bounds[3],
                        "spacingX": 1838.4, "spacingY": 1806.7, "resolutionMeters": 30,
                        "surfaceModel": "DSM", "elevationMeters": [0, 0, 0, 0]},
            "metadata": {"buildingAudit": {"sourceElements": 0, "exportedFootprints": 0}},
        }
        with tempfile.TemporaryDirectory() as temporary:
            sector_path = Path(temporary) / "sector.json"
            tile = Path(temporary) / "tile.csv.gz"
            sector_path.write_text(json.dumps(sector))
            with gzip.open(tile, "wt", encoding="utf-8") as output:
                feature = {"geometry": {"type": "Polygon", "coordinates": [footprint]},
                           "properties": {"confidence": 0.99, "height": None}}
                output.write(json.dumps(feature) + "\n")
            first = supplement(sector_path, [tile])
            second = supplement(sector_path, [tile])
        self.assertEqual(len(first["buildings"]), 1)
        self.assertEqual(len(second["buildings"]), 1)
        self.assertEqual(second["metadata"]["buildingAudit"]["exportedFootprints"], 1)
        self.assertEqual(second["metadata"]["supplementalBuildingSources"][0]["alreadyPresent"], 1)
        self.assertEqual(second["metadata"]["supplementalBuildingSources"][0]["exportedFootprints"], 1)


class OverpassRetryTests(unittest.TestCase):
    def test_successful_overpass_response_captures_snapshot_timestamp(self):
        OVERPASS_SNAPSHOTS.clear()
        response = requests.Response()
        response.status_code = 200
        response._content = json.dumps({"generator": "Overpass fixture", "osm3s": {
            "timestamp_osm_base": "2026-12-10T21:21:06Z"}}).encode()
        reject_transient_response(response)
        self.assertEqual(OVERPASS_SNAPSHOTS, {("2026-12-10T21:21:06Z", "Overpass fixture")})
        OVERPASS_SNAPSHOTS.clear()

    def test_transient_response_hook_intercepts_osmnx_recursive_retry(self):
        response = requests.Response()
        response.status_code = 502
        with self.assertRaises(requests.HTTPError):
            reject_transient_response(response)

    def test_retries_osmnx_non_json_gateway_error(self):
        attempts = 0
        waits = []
        osmnx_error = type("ResponseStatusCodeError", (Exception,), {})

        def call():
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise osmnx_error("overpass-api.de responded: 502 Bad Gateway")
            return "ok"

        self.assertEqual(with_overpass_retries(call, "gateway", sleep=waits.append), "ok")
        self.assertEqual(attempts, 2)
        self.assertEqual(waits, [5])

    def test_retries_osmnx_html_overpass_capacity_response_even_when_status_is_200(self):
        attempts = 0
        waits = []
        insufficient_response = type("InsufficientResponseError", (Exception,), {})

        def call():
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise insufficient_response("200 OK: <title>OSM3S Response</title>")
            return "ok"

        self.assertEqual(with_overpass_retries(call, "html response", sleep=waits.append), "ok")
        self.assertEqual(attempts, 2)
        self.assertEqual(waits, [5])

    def test_retries_transient_status_with_exponential_delays(self):
        attempts = 0
        waits = []

        def call():
            nonlocal attempts
            attempts += 1
            if attempts < 3:
                response = requests.Response()
                response.status_code = 502
                raise requests.HTTPError("temporary", response=response)
            return "ok"

        result = with_overpass_retries(call, "test", sleep=waits.append)
        self.assertEqual(result, "ok")
        self.assertEqual(attempts, 3)
        self.assertEqual(waits, [5, 10])

    def test_stops_after_bounded_attempts(self):
        waits = []

        def unavailable():
            response = requests.Response()
            response.status_code = 504
            raise requests.HTTPError("temporary", response=response)

        with self.assertRaisesRegex(OverpassUnavailableError, "after 4 attempts: HTTP 504"):
            with_overpass_retries(unavailable, "test", sleep=waits.append)
        self.assertEqual(waits, [5, 10, 20])

    def test_does_not_retry_permanent_http_errors(self):
        response = requests.Response()
        response.status_code = 400
        failure = requests.HTTPError("bad request", response=response)
        operation = Mock(side_effect=failure)
        with self.assertRaises(requests.HTTPError):
            with_overpass_retries(operation, "test", sleep=Mock())
        operation.assert_called_once()

    def test_fails_over_to_second_endpoint_after_bounded_dns_failures(self):
        selected = []
        calls = 0

        def configure(endpoint):
            selected.append(endpoint)

        def operation():
            nonlocal calls
            calls += 1
            if selected[-1].endswith('api-a'):
                raise requests.ConnectionError("DNS unavailable")
            return "cached-compatible response"

        result = with_overpass_endpoints(
            operation, "test", configure,
            endpoints=("https://api-a", "https://api-b"),
            sleep=Mock(), max_attempts_per_endpoint=2,
        )
        self.assertEqual(result, "cached-compatible response")
        self.assertEqual(selected, ["https://api-a", "https://api-b"])
        self.assertEqual(calls, 3)


if __name__ == "__main__":
    unittest.main()
