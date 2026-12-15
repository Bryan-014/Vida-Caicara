"""Page 2D details by viewport; keep continuous land/sea in lightweight bases."""
import json,math
from pathlib import Path
from shapely.geometry import Polygon
ROOT=Path(__file__).resolve().parents[2]/'public/maps/atlas/litoral-conectado'
CELL=8000

def feature_point(category,f):
 if category=='buildings':points=f['footprint']
 elif category=='roads':points=f['centerline']
 elif category in ('water','vegetation'):points=f['rings'][0]
 else:return f['position']
 return [sum(p[i] for p in points)/len(points) for i in (0,1)]

def run():
 manifest=json.loads((ROOT/'manifest.json').read_text());manifest['tileMeters']=CELL
 for entry in manifest['layers']:
  level=entry['level'];path=ROOT/entry['path'];atlas=json.loads(path.read_text())
  if level=='far':
   atlas['water']=[w for w in atlas['water'] if w['kind']=='ocean' or Polygon(w['rings'][0]).area>5000]
   atlas['vegetation']=[v for v in atlas['vegetation'] if Polygon(v['rings'][0]).area>150000]
  categories=('roads','water','vegetation','buildings','pointsOfInterest') if level!='far' else ()
  if level!='far':
   tiles={}
   for category in categories:
    for item in atlas[category]:
     x,n=feature_point(category,item);key=(math.floor(x/CELL),math.floor(n/CELL))
     tiles.setdefault(key,{k:[] for k in categories})[category].append(item)
    atlas[category]=[]
   entry['tiles']=[]
   for (x,n),features in sorted(tiles.items()):
    name=f'{level}_{x}_{n}.json';raw=json.dumps(features,ensure_ascii=False,separators=(',',':')).encode();(ROOT/name).write_bytes(raw)
    entry['tiles'].append({'id':f'{x}:{n}','path':name,'bounds':[x*CELL,n*CELL,(x+1)*CELL,(n+1)*CELL],'bytes':len(raw)})
  path.write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':')))
  entry['bytes']=path.stat().st_size
 (ROOT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
 print(json.dumps({'farWater':len(json.loads((ROOT/'far.json').read_text())['water']),'midTiles':len(manifest['layers'][1]['tiles']),'nearTiles':len(manifest['layers'][2]['tiles'])}),flush=True)
if __name__=='__main__':run()
