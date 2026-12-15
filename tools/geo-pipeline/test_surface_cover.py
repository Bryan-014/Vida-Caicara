import unittest
import numpy as np
from shapely.geometry import box
from surface_cover import classify, color, render

class SurfaceCoverTests(unittest.TestCase):
    def test_classification_does_not_invent_habitats(self):
        self.assertEqual(classify('wood'),'forest')
        self.assertEqual(classify('wetland'),'wetland')
        self.assertEqual(classify('mangrove'),'mangrove')
        self.assertEqual(classify('peak'),'unknown')
        self.assertEqual(classify('beach'),'sand')

    def test_mask_determinism_and_holes(self):
        land=box(0,0,8,8).difference(box(2,2,6,6))
        items=[(land,'forest')]
        a=render(items,[0,0,8,8],8)
        self.assertTrue(np.array_equal(a,render(items,[0,0,8,8],8)))
        self.assertEqual(tuple(a[3,3]),color('unknown'))
        self.assertEqual(tuple(a[0,0]),color('forest'))

    def test_same_metric_grid_across_tiles(self):
        items=[(box(0,0,4,4),'sand'),(box(4,0,8,4),'forest')]
        whole=render(items,[0,0,8,8],8)
        west=render(items,[0,0,4,4],4)
        east=render(items,[4,0,8,4],4)
        self.assertTrue(np.array_equal(whole[4:,:4],west))
        self.assertTrue(np.array_equal(whole[4:,4:],east))

    def test_fallback_and_priority(self):
        self.assertEqual(tuple(render([], [0,0,4,4],4)[0,0]),color('unknown'))
        pixels=render([(box(0,0,4,4),'sand'),(box(0,0,2,4),'wet_sand')],[0,0,4,4],4)
        self.assertEqual(tuple(pixels[0,0]),color('wet_sand'))
        self.assertEqual(tuple(pixels[0,3]),color('sand'))
