"""Supplement the existing playable corridor from cached Microsoft tiles without touching OSM inputs."""
import argparse
import json
from pathlib import Path
from shapely.geometry import Polygon
from shapely.ops import unary_union
from microsoft_buildings import SOURCE, import_microsoft_buildings

ROOT=Path(__file__).resolve().parents[2]
SOURCE_SECTOR=ROOT/'public/maps/sectors/litoral-conectado.json'
CACHE=ROOT/'cache/sources/microsoft/2026-11-12'

def supplement(source=SOURCE_SECTOR, destination=None, tiles=None):
    data=json.loads(Path(source).read_text())
    tiles=sorted(Path(p) for p in (tiles if tiles is not None else CACHE.glob('Brazil-*.csv.gz')))
    if not tiles: raise FileNotFoundError('No cached Microsoft footprint tiles')
    origin=tuple(data['origin'])
    coverage=unary_union([Polygon([[x+origin[0],y+origin[1]] for x,y in ring[0]],
        [[[x+origin[0],y+origin[1]] for x,y in hole] for hole in ring[1:]]) for ring in data['coverage']])
    osm=[b for b in data['buildings'] if b.get('source')=='OpenStreetMap']
    additions,audit=import_microsoft_buildings(tiles,coverage,origin,data['terrain'],osm)
    ids={b['id'] for b in data['buildings']}
    fresh=[b for b in additions if b['id'] not in ids]
    data['buildings'].extend(fresh)
    audit['source']=SOURCE;audit['addedThisRun']=len(fresh);audit['alreadyPresent']=len(additions)-len(fresh)
    data.setdefault('metadata',{})['corridorBuildingSupplement']=audit
    output=Path(destination or source)
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
    return audit
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--source',type=Path,default=SOURCE_SECTOR);p.add_argument('--output',type=Path);p.add_argument('--tile',action='append',type=Path)
    a=p.parse_args();print(json.dumps(supplement(a.source,a.output,a.tile),ensure_ascii=False))
