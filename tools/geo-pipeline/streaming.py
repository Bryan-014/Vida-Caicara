"""Split existing real sectors into independently fetched 800 m resource pages.

No clipping/resampling: each source feature has exactly one owner. Bounds include
its whole geometry, so a long road is requested from either side of a cell edge.
The immutable DEM and hydrography remain in a small common base in this pilot.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

CATEGORIES = ('buildings', 'roads', 'vegetation', 'pointsOfInterest')
CELL_METERS = 800


def vertices(category, feature):
    if category == 'buildings':
        return feature['footprint']
    if category == 'roads':
        return feature['centerline']
    if category == 'vegetation':
        return [p for ring in feature['rings'] for p in ring]
    return [feature['position']]


def generate(source, destination):
    raw = source.read_bytes()
    sector = json.loads(raw)
    destination.mkdir(parents=True, exist_ok=True)
    def write(name, value):
        content = json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
        (destination / name).write_bytes(content)
        return {'path': name, 'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest()}
    base = {**sector, **{category: [] for category in CATEGORIES}}
    base['mapOverview'] = {'roads': [r for r in sector['roads'] if r.get('highway') in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')]}
    manifest = {'version': 1, 'sectorId': sector['id'], 'regionId': sector['regionId'],
                'coordinateSystem': 'EPSG:31982', 'globalOrigin': sector['origin'],
                'cellMeters': CELL_METERS, 'sourceSha256': hashlib.sha256(raw).hexdigest(),
                'coverage': sector['bounds'], 'provenance': sector.get('metadata', {}),
                'base': write('base.json', base), 'resources': []}
    for category in CATEGORIES:
        pages = {}
        seen = set()
        for feature in sector.get(category, []):
            if feature['id'] in seen:
                raise ValueError(f"Duplicate {category} ID: {feature['id']}")
            seen.add(feature['id'])
            points = vertices(category, feature)
            xs, ns = zip(*points)
            key = (math.floor((min(xs)+max(xs))/2/CELL_METERS), math.floor((min(ns)+max(ns))/2/CELL_METERS))
            page = pages.setdefault(key, [])
            page.append(feature)
        for (x, n), features in sorted(pages.items()):
            points = [p for feature in features for p in vertices(category, feature)]
            xs, ns = zip(*points)
            identity = f'{x}_{n}_{category}'
            resource = write(identity + '.json', {'category': category, 'features': features})
            manifest['resources'].append({**resource, 'id': identity, 'cell': f'{x}_{n}', 'category': category,
                                          'bounds': [min(xs), min(ns), max(xs), max(ns)], 'count': len(features)})
    write('manifest.json', manifest)
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    result = generate(args.source, args.destination)
    print(f"{result['sectorId']}: {len(result['resources'])} resources; {sum(r['bytes'] for r in result['resources']) + result['base']['bytes']} bytes")
