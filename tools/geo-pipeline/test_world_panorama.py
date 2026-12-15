"""Audit the published ocean/land boundary, including coastal triangles."""
import json
import struct
import unittest
from pathlib import Path

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[2] / 'public/maps/panorama/litoral-conectado'


class PanoramaCoastAudit(unittest.TestCase):
    def test_land_triangles_do_not_cover_confirmed_ocean(self):
        manifest = json.loads((ROOT / 'manifest.json').read_text())
        sea = unary_union([Polygon(rings[0], rings[1:]).buffer(0) for rings in manifest['ocean']])
        prepared = prep(sea)
        self.assertFalse(prepared.covers(Point(10260, 17870)))  # Pontal
        self.assertFalse(prepared.covers(Point(23313, 27799)))  # Ilha do Mel
        self.assertTrue(prepared.covers(Point(28000, 18000)))   # Atlantic, previously beige
        for label in ('low', 'high'):
            with self.subTest(lod=label):
                data = (ROOT / manifest['lods'][label]['path']).read_bytes()
                magic, vertex_count, index_count = struct.unpack_from('<4sII', data)
                self.assertEqual(magic, b'PANO')
                vertices = struct.unpack_from(f'<{vertex_count * 3}f', data, 12)
                indices = struct.unpack_from(f'<{index_count}I', data, 12 + vertex_count * 12)
                overlap = 0.0
                for offset in range(0, index_count, 3):
                    triangle = Polygon([(vertices[indices[i] * 3], -vertices[indices[i] * 3 + 2]) for i in range(offset, offset + 3)])
                    if prepared.intersects(triangle):
                        overlap += sea.intersection(triangle).area
                # 1e-2 m coordinate and float32 quantization leave a few hundred m² across the region.
                self.assertLess(overlap, 1000, f'{label}: {overlap:.1f} m² of land overlaps mapped sea')


if __name__ == '__main__':
    unittest.main()
