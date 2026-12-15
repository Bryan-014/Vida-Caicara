import unittest
import numpy as np
from shapely.geometry import box
from raster_tiles import render_tile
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
