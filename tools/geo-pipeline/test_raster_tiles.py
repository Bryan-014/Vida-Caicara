import unittest
import numpy as np
from shapely.geometry import box
from raster_tiles import render_tile, features
from pilot_building_structure import building_color
class RasterTests(unittest.TestCase):
    def test_determinism_and_water(self):
        items=[(box(0,0,10,10),(180,150,120,255)),(box(5,0,10,10),(0,0,0,0))]
        a=render_tile(items,[0,0,10,10],256)
        self.assertTrue(np.array_equal(a,render_tile(items,[0,0,10,10],256)))
        self.assertEqual(int(a[100,10,3]),255)
        self.assertEqual(int(a[100,240,3]),0)
    def test_alignment(self):
        items=[(box(8,0,12,10),(180,150,120,255))]
        a=render_tile(items,[0,0,10,10],256);b=render_tile(items,[10,0,20,10],256)
        self.assertTrue(np.array_equal(a[:,-1],b[:,0]))
    def test_building_pixels_use_the_same_identity_as_vcbs1(self):
        building = {'id': 'way/459247253:0', 'buildingType': 'school', 'footprint': [[0, 0], [10, 0], [10, 10], [0, 10]]}
        color = features({'roads': [], 'buildings': [building], 'water': []})[0][1]
        self.assertEqual(color, (*bytes.fromhex(building_color(building)[1:]), 255))
