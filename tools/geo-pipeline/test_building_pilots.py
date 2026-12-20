"""Compatibility checks for the bounded offline building pilots."""

import json
import unittest
from pathlib import Path

from pilot_building_structure import building_color, encode, verify
from pilot_building_mesh import GROUPS, build_group, group_id, roof_color


ROOT = Path(__file__).resolve().parents[2]


class BuildingPilotTests(unittest.TestCase):
    def test_real_page_round_trip_and_roof_palette(self):
        features = json.loads((ROOT / "public/maps/streaming/litoral-conectado/1_1_buildings.json").read_text())["features"]
        encoded, stats = encode(features)
        verify(encoded, features, stats["palette"])
        self.assertEqual(stats["buildings"], 436)
        self.assertGreater(len({building_color(item) for item in features}), 5)
        self.assertTrue(all(roof_color(item).startswith("#") for item in features))

    def test_spawn_mesh_groups_cover_every_selected_building(self):
        features = json.loads((ROOT / "public/maps/streaming/litoral-conectado/1_1_buildings.json").read_text())["features"]
        for key in GROUPS:
            members = [item for item in features if group_id(item) == key]
            self.assertTrue(members)
            layers = build_group(members)
            self.assertGreater(sum(len(layer["indices"]) for layer in layers.values()), 0)


if __name__ == "__main__":
    unittest.main()
