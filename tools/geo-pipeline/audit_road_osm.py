"""Offline audit of cached Overpass responses. Does not regenerate or publish sectors."""
import argparse
import json
from collections import Counter
from pathlib import Path

TAGS = ('highway', 'surface', 'lanes', 'width', 'oneway', 'sidewalk', 'sidewalk:left',
        'sidewalk:right', 'maxspeed', 'bridge', 'layer', 'tunnel', 'junction',
        'crossing', 'lit', 'name', 'service', 'cycleway', 'shoulder', 'smoothness',
        'turn:lanes')


def audit(paths):
    ways = {}
    nodes = {}
    relations = {}
    raw_highways = 0
    per_file = {}
    for path in sorted(paths):
        data = json.loads(Path(path).read_text())
        counts = Counter()
        for element in data.get('elements', []):
            kind = element.get('type')
            identifier = element.get('id')
            if not isinstance(identifier, int):
                continue
            if kind == 'way' and 'highway' in element.get('tags', {}):
                raw_highways += 1
                counts['highwayWays'] += 1
                old = ways.get(identifier)
                # Prefer the richest cached record when snapshots overlap.
                if old is None or len(element.get('tags', {})) > len(old.get('tags', {})):
                    ways[identifier] = element
            elif kind == 'node':
                nodes[identifier] = element
            elif kind == 'relation':
                relations[identifier] = element
        per_file[Path(path).name] = dict(counts)
    tag_counts = Counter()
    for way in ways.values():
        tag_counts.update(k for k in TAGS if k in way.get('tags', {}))
    crossing_nodes = sum('crossing' in node.get('tags', {}) for node in nodes.values())
    signal_nodes = sum(node.get('tags', {}).get('highway') == 'traffic_signals' for node in nodes.values())
    return {'rawHighwayWayRecords': raw_highways, 'uniqueHighwayWayIds': len(ways),
            'duplicateRecords': raw_highways - len(ways), 'uniqueNodes': len(nodes),
            'uniqueRelations': len(relations), 'tagCounts': dict(tag_counts),
            'crossingNodes': crossing_nodes, 'trafficSignalNodes': signal_nodes,
            'sources': per_file}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshots', nargs='*', type=Path)
    args = parser.parse_args()
    snapshots = args.snapshots or sorted(Path('cache/corridor').glob('*.json'))
    snapshots = [path for path in snapshots if not path.name.endswith('.provenance.json')]
    print(json.dumps(audit(snapshots), indent=2, ensure_ascii=False))
