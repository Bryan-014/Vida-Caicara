"""Audit real OSM regional bounds without claiming downloaded world coverage.
Usage: python territory_plan.py docs/benchmarks/phase04-region-probe.json OUTPUT
The plan is not a runtime manifest. Municipal bounding boxes include inland areas;
selecting a final coastal corridor still requires coastline/land polygons and costs.
"""
import argparse
import json
import math
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import Polygon


def plan(probe):
    elements = next(item['data']['elements'] for item in probe if item.get('data', {}).get('elements'))
    records = [e for e in elements if e['tags'].get('admin_level') == '8' or e['tags'].get('place') == 'island']
    transformer = Transformer.from_crs('EPSG:4326','EPSG:31982',always_xy=True)
    west=min(e['bounds']['minlon'] for e in records)
    east=max(e['bounds']['maxlon'] for e in records)
    south=min(e['bounds']['minlat'] for e in records)
    north=max(e['bounds']['maxlat'] for e in records)
    polygon=Polygon([transformer.transform(x,y) for x,y in [(west,south),(east,south),(east,north),(west,north)]])
    x0,n0,x1,n1=polygon.bounds
    return {'status':'planning-only-not-playable','crs':'EPSG:31982','globalOrigin':[746096.464,7141176.729],
            'source':'OpenStreetMap / Overpass','license':'ODbL-1.0','attribution':'© OpenStreetMap contributors',
            'bbox':[west,south,east,north],'envelopeAreaKm2':polygon.area/1e6,
            'projectedBounds':[x0,n0,x1,n1],
            'upperBound800mCells':math.ceil((x1-x0)/800)*math.ceil((n1-n0)/800),
            'dem30mSamplesEstimate':math.ceil((x1-x0)/30)*math.ceil((n1-n0)/30),
            'regions':[{'name':e['tags']['name'],'osmType':e['type'],'osmId':e['id'],'bounds':e['bounds'],
                        'coverage':'only-existing-Matinhos-extracts' if e['tags']['name']=='Matinhos' else 'not-imported'} for e in records],
            'decision':'Do not publish this whole administrative envelope as playable coverage. Audit a coastal corridor and tiled DEM before expansion.'}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('probe',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args()
    result=plan(json.loads(args.probe.read_text()))
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print(json.dumps({k:result[k] for k in ['bbox','envelopeAreaKm2','upperBound800mCells','dem30mSamplesEstimate']}))
