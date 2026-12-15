"""Deterministic local EPSG:31982 occupation tiles; generated sources stay immutable."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_bounds
import rasterio
from shapely.geometry import Polygon, LineString, mapping, box
from shapely.strtree import STRtree

TILE_METERS = 800
RESOLUTIONS = (256, 512, 1024)
PALETTE = [(199, 174, 143, 255), (185, 153, 124, 255), (213, 192, 161, 255), (171, 173, 155, 255)]

def features(sector):
    result = []
    # Land cover now lives on the actual DEM material (surface_cover.py).
    for road in sorted(sector['roads'], key=lambda a: a['id']):
        if len(road['centerline']) >= 2:
            result.append((LineString(road['centerline']).buffer(max(1, road.get('width', 5)) / 2), (121, 126, 115, 255)))
    for b in sorted(sector['buildings'], key=lambda a: a['id']):
        color = PALETTE[int(hashlib.sha256(b['id'].encode()).hexdigest()[:8], 16) % len(PALETTE)]
        result.append((Polygon(b['footprint'], b.get('holes', [])), color))
    # Water always clears urban pixels, including overlapping source footprints.
    for area in sorted(sector.get('water', []), key=lambda a: a['id']):
        rings = area['rings']
        result.append((Polygon(rings[0], rings[1:]), (0, 0, 0, 0)))
    return [(g, c) for g, c in result if not g.is_empty and g.is_valid]

def render_tile(items, bounds, resolution):
    transform = from_bounds(*bounds, resolution, resolution)
    selected = [(mapping(g), c) for g, c in items if g.intersects(box(*bounds))]
    output = np.zeros((resolution, resolution, 4), dtype=np.uint8)
    if selected:
        for channel in range(4):
            output[:, :, channel] = rasterize([(g, c[channel]) for g, c in selected], out_shape=(resolution, resolution), transform=transform, fill=0, dtype='uint8')
    water = [g for g,c in selected if c[3] == 0]
    if water:
        mask = rasterize([(g,1) for g in water], out_shape=(resolution,resolution), transform=transform, fill=0, all_touched=True, dtype='uint8')
        output[mask == 1] = 0
    return output

def generate(source, destination):
    raw = source.read_bytes()
    sector = json.loads(raw)
    bounds = sector['bounds']
    items = features(sector)
    tree = STRtree([g for g,c in items])
    destination.mkdir(parents=True, exist_ok=True)
    manifest = {'version': 1, 'sectorId': sector['id'], 'crs': 'EPSG:31982', 'sourceSha256': hashlib.sha256(raw).hexdigest(), 'tileMeters': TILE_METERS, 'resolutions': list(RESOLUTIONS), 'tiles': [], 'origin': sector['origin'], 'coordinateFrame': 'local east/north metres relative to origin', 'sourceMetadata': sector.get('metadata', {}), 'paletteVersion': 2, 'landCover': 'separate DEM material'}
    for x in range(math.floor(bounds['minEast'] / TILE_METERS), math.ceil(bounds['maxEast'] / TILE_METERS)):
        for n in range(math.floor(bounds['minNorth'] / TILE_METERS), math.ceil(bounds['maxNorth'] / TILE_METERS)):
            limits = [x*TILE_METERS, n*TILE_METERS, (x+1)*TILE_METERS, (n+1)*TILE_METERS]
            local_items = [items[int(i)] for i in sorted(tree.query(box(*limits)))]
            if not local_items:
                continue
            tile = {'id': f'{x}_{n}', 'bounds': limits, 'images': {}}
            for resolution in RESOLUTIONS:
                pixels = render_tile(local_items, limits, resolution)
                filename = f'{x}_{n}_{resolution}.png'
                with rasterio.open(destination / filename, 'w', driver='PNG', width=resolution, height=resolution, count=4, dtype='uint8', zlevel=9) as image:
                    image.write(pixels.transpose(2, 0, 1))
                tile['images'][str(resolution)] = filename
            manifest['tiles'].append(tile)
    (destination / 'manifest.json').write_text(json.dumps(manifest, sort_keys=True, separators=(',', ':')))
    return manifest

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    manifest = generate(args.source, args.destination)
    print(f"{manifest['sectorId']}: {len(manifest['tiles'])} tiles × {len(RESOLUTIONS)} resolutions")
