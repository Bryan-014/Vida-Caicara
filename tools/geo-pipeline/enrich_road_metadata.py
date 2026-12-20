"""Safely merge OSM road tags into published data without rebuilding DEM or other layers.

Usage: python enrich_road_metadata.py OLD_SECTOR EXPERIMENTAL_SECTOR OLD_STREAM OUTPUT_DIR
Inspect OUTPUT_DIR before copying its files to public/maps.
"""
import argparse
import hashlib
import json
from pathlib import Path

TAGS = ('surface', 'lanes', 'widthTag', 'oneway', 'sidewalk', 'sidewalkLeft',
        'sidewalkRight', 'maxspeed', 'bridge', 'bridgeStructure', 'layer',
        'level', 'tunnel', 'ele', 'incline', 'junction', 'crossing', 'lit',
        'service', 'cycleway', 'shoulder', 'smoothness', 'turnLanes', 'osmId')


def encoded(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def write(path, data):
    raw = encoded(data)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
    return {'path': path.name, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}


def enrich(old_path, experimental_path, stream_dir, output_dir):
    old = json.loads(old_path.read_bytes())
    experimental = json.loads(experimental_path.read_bytes())
    for key in ('id', 'origin', 'bounds', 'coverage', 'spawn', 'terrain'):
        if old[key] != experimental[key]:
            raise ValueError(f'Unsafe change to {key}')
    for category in ('buildings', 'vegetation', 'water', 'pointsOfInterest'):
        if [feature['id'] for feature in old[category]] != [feature['id'] for feature in experimental[category]]:
            raise ValueError(f'Unsafe {category} change')
    if len(old['roads']) != len(experimental['roads']):
        raise ValueError('Road count changed')
    by_id = {}
    for before, after in zip(old['roads'], experimental['roads']):
        if before['id'] != after['id'] or before['centerline'] != after['centerline']:
            raise ValueError('Road identity or geometry changed')
        enriched = {**before, **{key: after[key] for key in TAGS if key in after}}
        by_id[before['id']] = enriched
    old['roads'] = [by_id[road['id']] for road in old['roads']]
    sector_file = output_dir / 'sectors' / old_path.name
    sector_meta = write(sector_file, old)
    stream_out = output_dir / 'streaming' / old['id']
    manifest = json.loads((stream_dir / 'manifest.json').read_bytes())
    base = json.loads((stream_dir / 'base.json').read_bytes())
    base['mapOverview']['roads'] = [by_id[road['id']] for road in base['mapOverview']['roads']]
    manifest['base'] = write(stream_out / 'base.json', base)
    changed = 0
    for resource in manifest['resources']:
        if resource['category'] != 'roads':
            continue
        page = json.loads((stream_dir / resource['path']).read_bytes())
        page['features'] = [by_id[road['id']] for road in page['features']]
        meta = write(stream_out / resource['path'], page)
        resource.update(bytes=meta['bytes'], sha256=meta['sha256'])
        changed += 1
    manifest['sourceSha256'] = sector_meta['sha256']
    write(stream_out / 'manifest.json', manifest)
    return {'roads': len(by_id), 'roadPages': changed, 'sectorBytes': sector_meta['bytes'],
            'baseBytes': manifest['base']['bytes']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('old_sector', 'experimental_sector', 'old_stream', 'output_dir'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    print(json.dumps(enrich(args.old_sector, args.experimental_sector, args.old_stream, args.output_dir), indent=2))
