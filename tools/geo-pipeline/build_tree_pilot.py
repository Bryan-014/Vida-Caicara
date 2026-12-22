"""Rebuild deterministic tree pilot pages for the three published sectors."""
import argparse
from pathlib import Path
import subprocess
import tempfile

from attach_tree_pilot import attach

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SECTORS = ('matinhos-praia-central', 'matinhos-urbano-expandido', 'litoral-conectado')


def build(sector_id: str):
    source = ROOT / 'public/maps/sectors' / f'{sector_id}.json'
    destination = ROOT / 'public/maps/streaming' / sector_id
    with tempfile.TemporaryDirectory() as directory:
        prepared = Path(directory) / 'trees.json'
        subprocess.run([str(ROOT / 'node_modules/.bin/vite-node'),
                        str(ROOT / 'tools/geo-pipeline/prepare_trees.ts'),
                        str(source), str(prepared)], cwd=ROOT, check=True)
        return attach(source, destination, prepared)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sectors', nargs='*', default=DEFAULT_SECTORS)
    args = parser.parse_args()
    for sector in args.sectors:
        print(f'{sector}: {build(sector)} prepared trees')
