import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from attach_tree_pilot import attach
from streaming import generate

ROOT = Path(__file__).resolve().parents[2]


class TreePilotTests(unittest.TestCase):
    def test_exact_sampler_positions_survive_page_packaging(self):
        source = ROOT / 'public/maps/sectors/matinhos-praia-central.json'
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            pages = root / 'pages'
            prepared = root / 'trees.json'
            generate(source, pages)
            subprocess.run([str(ROOT / 'node_modules/.bin/vite-node'),
                            str(ROOT / 'tools/geo-pipeline/prepare_trees.ts'),
                            str(source), str(prepared)], cwd=ROOT, check=True, capture_output=True)
            original = json.loads(prepared.read_text())
            self.assertEqual(attach(source, pages, prepared), sum(len(points) for points in original['areas'].values()))
            manifest = json.loads((pages / 'manifest.json').read_text())
            restored = {}
            for resource in manifest['resources']:
                if resource['category'] != 'vegetation':
                    continue
                payload = json.loads((pages / resource['path']).read_text())
                points = payload['treePilot']['positions']
                cursor = 0
                for area in payload['features']:
                    expected = original['areas'].get(area['id'], [])
                    self.assertEqual(points[cursor:cursor + len(expected)], expected)
                    restored[area['id']] = expected
                    cursor += len(expected)
                self.assertEqual(cursor, len(points))
            self.assertEqual(set(restored), {area['id'] for area in json.loads(source.read_text())['vegetation']})
            snapshot = (pages / 'manifest.json').read_bytes()
            attach(source, pages, prepared)
            self.assertEqual((pages / 'manifest.json').read_bytes(), snapshot)


if __name__ == '__main__':
    unittest.main()
