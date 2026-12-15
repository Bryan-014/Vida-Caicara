"""Import the connected coastal corridor without changing historical source sectors.

Raw regional Overpass responses are cached verbatim. All regions use one UTM
origin, one 30 m DEM lattice and one coastline reconstruction before paging.
"""
import argparse
import hashlib
import json
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[2]
REGIONS = [
 ('guaratuba','Guaratuba',(-48.66,-25.94,-48.53,-25.81),(-48.574,-25.882)),
 ('matinhos','Matinhos',(-48.60,-25.85,-48.46,-25.70),(-48.537,-25.819)),
 ('pontal-do-parana','Pontal do Paraná',(-48.52,-25.74,-48.34,-25.54),(-48.426,-25.675)),
 ('paranagua','Paranaguá',(-48.61,-25.62,-48.43,-25.48),(-48.51,-25.519)),
 ('ilha-do-mel','Ilha do Mel',(-48.40,-25.60,-48.26,-25.48),(-48.318,-25.572)),
]
TAGS = {'building':True,'highway':True,'natural':['coastline','wood','water','wetland','beach','scrub'],
        'water':True,'waterway':['river','canal','stream'],'landuse':['forest','grass','meadow','recreation_ground'],
        'leisure':['park','garden','pitch'],'amenity':True,'tourism':True}
ENDPOINTS=['https://ovp.dresel.systems/api-sa/interpreter','https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter']
CACHE=ROOT/'cache/corridor'

def fetch_region(identity,bbox,tags):
    CACHE.mkdir(parents=True,exist_ok=True)
    west,south,east,north=bbox
    clauses=[]
    for key,values in tags.items():
        filter_=f'["{key}"]' if values is True else f'["{key}"~"^({"|".join(values)})$"]'
        clauses.append(f'nwr{filter_}({south},{west},{north},{east});')
    query='[out:json][timeout:180];('+''.join(clauses)+');out body;>;out skel qt;'
    path=CACHE/f'{identity}-{hashlib.sha256(query.encode()).hexdigest()[:12]}.json'
    if path.exists():
        print(f'{identity}: cached {path.stat().st_size} bytes',flush=True)
        return json.loads(path.read_text())
    errors=[]
    for endpoint in ENDPOINTS:
        try:
            print(f'{identity}: requesting {endpoint}',flush=True)
            response=requests.post(endpoint,data={'data':query},timeout=210,headers={'User-Agent':'CaicaraLifeGeoPipeline/0.4'})
            response.raise_for_status()
            data=response.json()
            if data.get('remark') or not data.get('elements'):raise ValueError(data.get('remark','Empty Overpass extract'))
            path.write_bytes(response.content)
            (path.with_suffix('.provenance.json')).write_text(json.dumps({'endpoint':endpoint,'query':query,'sha256':hashlib.sha256(response.content).hexdigest(),'snapshot':data.get('osm3s')},indent=2))
            print(f'{identity}: saved {len(data["elements"])} elements, {len(response.content)} bytes',flush=True)
            return data
        except (requests.RequestException,ValueError) as error:errors.append(str(error));print(str(error),flush=True)
    raise RuntimeError('; '.join(errors))

def acquire():
    responses=[fetch_region(id_,bbox,TAGS) for id_,_,bbox,_ in REGIONS]
    # Complete coast context, including islands and both bay entrances. Never infer sea from DEM values.
    responses.append(fetch_region('coast-context',(-48.75,-26.0,-48.20,-25.40),{'natural':['coastline']}))
    return responses

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch-only',action='store_true')
    args=parser.parse_args()
    responses=acquire()
    if not args.fetch_only:
        from corridor_export import export
        export(responses)
