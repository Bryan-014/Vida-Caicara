import json
import tempfile
import unittest
from pathlib import Path

from audit_road_osm import audit


class RoadOsmAuditTest(unittest.TestCase):
    def test_deduplicates_osm_ids_and_keeps_richest_tags(self):
        with tempfile.TemporaryDirectory() as directory:
            a, b = Path(directory) / 'a.json', Path(directory) / 'b.json'
            a.write_text(json.dumps({'elements': [{'type': 'way', 'id': 1, 'tags': {'highway': 'residential'}},
                                                  {'type': 'node', 'id': 3, 'tags': {'crossing': 'marked'}}]}))
            b.write_text(json.dumps({'elements': [{'type': 'way', 'id': 1, 'tags': {'highway': 'residential', 'surface': 'asphalt'}},
                                                  {'type': 'way', 'id': 2, 'tags': {'highway': 'service'}}]}))
            result = audit([a, b])
            self.assertEqual(result['rawHighwayWayRecords'], 3)
            self.assertEqual(result['uniqueHighwayWayIds'], 2)
            self.assertEqual(result['tagCounts']['surface'], 1)
            self.assertEqual(result['crossingNodes'], 1)


if __name__ == '__main__':
    unittest.main()
