"""Attach versioned, deterministic tree positions to existing vegetation pages.

The geometry comes from prepare_trees.ts using the exact runtime algorithm.
This step keeps unrelated streaming pages, DEM tiles and manifest extensions intact.
"""
import argparse
import hashlib
import json
from pathlib import Path


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def attach(source: Path, directory: Path, prepared: Path):
    raw_source = source.read_bytes()
    source_hash = hashlib.sha256(raw_source).hexdigest()
    tree_data = json.loads(prepared.read_text())
    manifest_path = directory / 'manifest.json'
    manifest = json.loads(manifest_path.read_text())
    if manifest['sourceSha256'] != source_hash or tree_data['sourceSha256'] != source_hash:
        raise ValueError('Tree pilot and streaming pages must use the same source revision')
    if tree_data['version'] != 1 or tree_data['seed'] != 'fnv1a-lcg-v1':
        raise ValueError('Unsupported tree pilot version')
    source_areas = {area['id'] for area in json.loads(raw_source)['vegetation']}
    if not set(tree_data['areas']).issubset(source_areas):
        raise ValueError('Tree pilot contains an unknown vegetation area')
    assigned = set()
    total = 0
    for resource in manifest['resources']:
        if resource['category'] != 'vegetation':
            continue
        path = directory / resource['path']
        payload = json.loads(path.read_text())
        positions = []
        for area in payload['features']:
            if area['id'] in assigned:
                raise ValueError(f"Repeated vegetation area: {area['id']}")
            assigned.add(area['id'])
            positions.extend(tree_data['areas'].get(area['id'], []))
        payload['treePilot'] = {'version': 1, 'positions': positions}
        content = compact(payload)
        path.write_bytes(content)
        resource['bytes'] = len(content)
        resource['sha256'] = hashlib.sha256(content).hexdigest()
        total += len(positions)
    if assigned != source_areas:
        raise ValueError('Streaming pages do not cover all vegetation areas')
    manifest['treePilot'] = {'version': 1, 'seed': tree_data['seed'], 'sourceSha256': source_hash}
    manifest_path.write_bytes(compact(manifest))
    return total


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('directory', type=Path)
    parser.add_argument('prepared', type=Path)
    args = parser.parse_args()
    print(f'{attach(args.source, args.directory, args.prepared)} prepared trees attached')
