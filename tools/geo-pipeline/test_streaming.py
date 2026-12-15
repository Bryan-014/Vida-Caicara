import json
import tempfile
import unittest
from pathlib import Path
from streaming import generate, CATEGORIES

ROOT = Path(__file__).resolve().parents[2]

class StreamingTests(unittest.TestCase):
    def test_real_features_roundtrip_once_and_dem_unchanged(self):
        for name in ('matinhos-praia-central', 'matinhos-urbano-expandido'):
            source = ROOT / f'public/maps/sectors/{name}.json'
            original = json.loads(source.read_text())
            with tempfile.TemporaryDirectory() as directory:
                output = Path(directory)
                manifest = generate(source, output)
                base = json.loads((output / manifest['base']['path']).read_text())
                self.assertEqual(base['terrain'], original['terrain'])
                self.assertEqual(base['water'], original['water'])
                self.assertEqual(base['origin'], original['origin'])
                for category in CATEGORIES:
                    restored = []
                    for resource in manifest['resources']:
                        if resource['category'] == category:
                            path = output / resource['path']
                            self.assertEqual(path.stat().st_size, resource['bytes'])
                            restored.extend(json.loads(path.read_text())['features'])
                    self.assertEqual(sorted(restored,key=lambda f:f['id']), sorted(original.get(category,[]),key=lambda f:f['id']))
                    self.assertEqual(len(restored),len({f['id'] for f in restored}))

    def test_deterministic_export(self):
        source = ROOT / 'public/maps/sectors/matinhos-praia-central.json'
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            self.assertEqual(generate(source,out),generate(source,out))

if __name__ == '__main__':
    unittest.main()
