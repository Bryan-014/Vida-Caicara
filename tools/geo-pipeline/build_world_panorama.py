"""Build static, non-physical regional horizon meshes from existing DEM and OSM coast."""
import json
import struct
from pathlib import Path

from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'public/maps/streaming/litoral-conectado/base.json'
ATLAS = ROOT / 'public/maps/atlas/litoral-conectado/far.json'
OUT = ROOT / 'public/maps/panorama/litoral-conectado'


def polygons(rings_list):
    for rings in rings_list:
        if not rings or len(rings[0]) < 3:
            continue
        polygon = Polygon(rings[0], rings[1:])
        if not polygon.is_valid:
            polygon = polygon.buffer(0)
        if not polygon.is_empty:
            yield polygon


def rings_of(geometry):
    parts = [geometry] if geometry.geom_type == 'Polygon' else list(geometry.geoms)
    result = []
    for part in parts:
        if part.geom_type != 'Polygon' or part.area < 100:
            continue
        rings = [part.exterior, *part.interiors]
        result.append([[[round(x, 2), round(y, 2)] for x, y in ring.coords[:-1]] for ring in rings if len(ring.coords) >= 4])
    return result


def open_sea_start(sea, bounds, north):
    """Find the marine border interval connected to the eastern open ocean."""
    edge = bounds[3] - 1 if north else bounds[1] + 1
    pieces = sea.intersection(LineString([(bounds[0], edge), (bounds[2], edge)]))
    segments = list(pieces.geoms) if hasattr(pieces, 'geoms') else [pieces]
    connected = [part for part in segments if part.geom_type == 'LineString' and part.bounds[2] >= bounds[2] - 2]
    if not connected:
        raise ValueError('Oceano aberto ausente na borda cartográfica')
    return min(part.bounds[0] for part in connected)


def terrain_mesh(terrain, sea, stride, path):
    prepared_sea = prep(sea)
    cols, rows = terrain['cols'], terrain['rows']
    elevations = terrain['elevationMeters']
    x_indices = list(range(0, cols - 1, stride)) + [cols - 1]
    y_indices = list(range(0, rows - 1, stride)) + [rows - 1]
    x_values = [terrain['minEast'] + col * terrain['spacingX'] for col in x_indices]
    n_values = [terrain['maxNorth'] - row * terrain['spacingY'] for row in y_indices]
    vertices = [coordinate for row in y_indices for col in x_indices
                for coordinate in (terrain['minEast'] + col * terrain['spacingX'],
                                   elevations[row * cols + col] - 0.35,
                                   -(terrain['maxNorth'] - row * terrain['spacingY']))]
    indices = []
    clipped = 0
    extra = {}
    def add_vertex(x, north, height):
        key = (round(x, 5), round(north, 5), round(height, 4))
        if key not in extra:
            extra[key] = len(vertices) // 3
            vertices.extend((x, height, -north))
        return extra[key]
    row_width = len(x_indices)
    for row in range(len(y_indices) - 1):
        for col in range(row_width - 1):
            x0, x1 = x_values[col:col + 2]
            n0, n1 = n_values[row:row + 2]
            i = row * row_width + col
            for triangle in [(i, i + row_width, i + 1), (i + row_width, i + row_width + 1, i + 1)]:
                points = [(vertices[index * 3], -vertices[index * 3 + 2]) for index in triangle]
                polygon = Polygon(points)
                if prepared_sea.covers(polygon):
                    continue
                if not prepared_sea.intersects(polygon):
                    indices.extend(triangle)
                    continue
                clipped += 1
                dry = polygon.difference(sea)
                pieces = [dry] if dry.geom_type == 'Polygon' else list(dry.geoms)
                (ax, ay), (bx, by), (cx, cy) = points
                ah, bh, ch = [vertices[index * 3 + 1] for index in triangle]
                denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
                for piece in pieces:
                    if piece.geom_type != 'Polygon' or piece.area < .001:
                        continue
                    for sub in constrained_delaunay_triangles(piece).geoms:
                        if sub.area < .001:
                            continue
                        coords = list(sub.exterior.coords)[:3]
                        if (coords[1][0] - coords[0][0]) * (coords[2][1] - coords[0][1]) < (coords[1][1] - coords[0][1]) * (coords[2][0] - coords[0][0]):
                            coords[1], coords[2] = coords[2], coords[1]
                        for x, north in coords:
                            wa = ((by - cy) * (x - cx) + (cx - bx) * (north - cy)) / denominator
                            wb = ((cy - ay) * (x - cx) + (ax - cx) * (north - cy)) / denominator
                            height = wa * ah + wb * bh + (1 - wa - wb) * ch
                            indices.append(add_vertex(x, north, height))
    used = sorted(set(indices))
    remap = {old: new for new, old in enumerate(used)}
    vertices = [coordinate for old in used for coordinate in vertices[old * 3:old * 3 + 3]]
    indices = [remap[index] for index in indices]
    with path.open('wb') as output:
        output.write(struct.pack('<4sII', b'PANO', len(vertices) // 3, len(indices)))
        output.write(struct.pack(f'<{len(vertices)}f', *vertices))
        output.write(struct.pack(f'<{len(indices)}I', *indices))
    return {'path': path.name, 'vertices': len(vertices) // 3, 'triangles': len(indices) // 3, 'bytes': path.stat().st_size,
            'gridMeters': terrain['spacingX'] * stride, 'coastalTrianglesClipped': clipped}


def main():
    base = json.loads(BASE.read_text())
    atlas = json.loads(ATLAS.read_text())
    precise_sea = unary_union(list(polygons([w['rings'] for w in base['water'] if w['kind'] == 'ocean'])))
    carto_sea = unary_union(list(polygons(atlas['cartographicOcean'])))
    island_holes = unary_union(list(polygons([[ring] for w in base['water'] if w['kind'] == 'ocean' for ring in w['rings'][1:]])))
    # The corridor mask covers only playable water. Atlas coast classifies the full DEM rectangle.
    classified_sea = carto_sea.union(precise_sea).difference(island_holes)
    bounds = atlas['cartographicBounds']
    terrain = base['terrain']
    terrain_rect = box(terrain['minEast'], terrain['minNorth'], terrain['maxEast'], terrain['maxNorth'])
    # Extend only open-water intervals at the mapped east/south/north borders.
    # These flat seaward skirts are visual horizon, not surveyed hydrography/bathymetry.
    south_start = open_sea_start(carto_sea, bounds, False)
    north_start = open_sea_start(carto_sea, bounds, True)
    reach = 250000
    skirts = [box(bounds[2] - 1, bounds[1] - reach, bounds[2] + reach, bounds[3] + reach),
              box(south_start, bounds[1] - reach, bounds[2] + reach, bounds[1] + 1),
              box(north_start, bounds[3] - 1, bounds[2] + reach, bounds[3] + reach)]
    ocean = unary_union([classified_sea, *skirts]).difference(island_holes)
    OUT.mkdir(parents=True, exist_ok=True)
    lods = {name: terrain_mesh(base['terrain'], classified_sea, stride, OUT / f'{name}.bin') for name, stride in [('low', 4), ('high', 2)]}
    manifest = {'version': 1, 'sectorId': base['id'], 'source': base['terrain']['source'], 'coastSource': 'OpenStreetMap contributors (ODbL)',
                'terrainBounds': [base['terrain'][key] for key in ('minEast', 'minNorth', 'maxEast', 'maxNorth')],
                'oceanBounds': [round(x, 2) for x in ocean.bounds], 'coastMaskSource': 'atlas union corridor ocean; preserved island holes',
                'maskAuditKm2': {'corridorSea': round(precise_sea.intersection(terrain_rect).area / 1e6, 3),
                                 'classifiedSea': round(classified_sea.intersection(terrain_rect).area / 1e6, 3),
                                 'newlyMaskedSea': round(classified_sea.difference(precise_sea).intersection(terrain_rect).area / 1e6, 3)},
                'seawardExtensions': {'east': bounds[2], 'southFromEast': round(south_start, 2), 'northFromEast': round(north_start, 2), 'reachMeters': reach},
                'lods': lods, 'ocean': rings_of(ocean)}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, separators=(',', ':')))
    print(json.dumps({'lods': lods, 'oceanPolygons': len(manifest['ocean']), 'oceanBytes': (OUT / 'manifest.json').stat().st_size}))


if __name__ == '__main__':
    main()
