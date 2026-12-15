import json
from pathlib import Path
from collections import Counter
from pyproj import Transformer
from shapely.geometry import Point,box
from corridor import REGIONS,ROOT

def count(p):
 d=json.loads(Path(p).read_text());origin=d['origin'];t=Transformer.from_crs(4326,31982,always_xy=True)
 regions=[(identity,box(*t.transform(b[0],b[1]),*t.transform(b[2],b[3]))) for identity,_,b,_ in REGIONS]
 result=Counter()
 for b in d['buildings']:
  p=Point(b['footprint'][0][0]+origin[0],b['footprint'][0][1]+origin[1]);region=next((n for n,rect in regions if rect.covers(p)),'other')
  result[(region,'microsoft' if b.get('source','').startswith('Microsoft') else 'osm')]+=1
 return {r:{k:result[(r,k)] for k in ('osm','microsoft')} for r in [x[0] for x in REGIONS]+['other']}
if __name__=='__main__':
 result={'before':count(ROOT/'public/maps/sectors/litoral-conectado.json'),'after':count('/tmp/litoral-supplemented.json')}
 (ROOT/'docs/benchmarks/phase03-12-2-buildings.json').write_text(json.dumps(result,indent=2))
 print(json.dumps(result,indent=2))
