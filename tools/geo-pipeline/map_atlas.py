"""Offline 2D atlas, independent of runtime 3D residency."""
import json,math
from pathlib import Path
from shapely.geometry import Polygon,LineString
ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'public/maps/sectors/litoral-conectado.json'
OUT=ROOT/'public/maps/atlas/litoral-conectado'

def simplify_area(area,tolerance):
 try:
  p=Polygon(area['rings'][0],area['rings'][1:]).simplify(tolerance,preserve_topology=True)
  if p.is_empty or not isinstance(p,Polygon):return None
  return {**area,'rings':[[[round(x,2),round(y,2)] for x,y in ring.coords[:-1]] for ring in [p.exterior,*p.interiors]]}
 except (ValueError,IndexError):return None

def run():
 data=json.loads(SRC.read_text());OUT.mkdir(parents=True,exist_ok=True)
 layers=[]
 for label,tolerance in [('far',45),('mid',8),('near',1)]:
  roads=[]
  for r in data['roads']:
   if label=='far' and r.get('highway') not in ('motorway','trunk','primary','secondary','tertiary'):continue
   if label=='mid' and r.get('kind')=='trail':continue
   line=LineString(r['centerline']).simplify(tolerance,preserve_topology=True)
   if len(line.coords)<2:continue
   roads.append({**r,'centerline':[[round(x,2),round(y,2)] for x,y in line.coords]})
  water=[a for w in data['water'] if (a:=simplify_area(w,tolerance))]
  vegetation=[a for v in data['vegetation'] if (a:=simplify_area(v,tolerance)) and (label!='far' or Polygon(v['rings'][0]).area>150000)]
  buildings=[] if label!='near' else data['buildings']
  layer={k:data[k] for k in ('id','regionId','origin','coordinateSystem','unit','bounds','spawn','spawnElevation','coverage','destinations')}
  layer.update(roads=roads,water=water,vegetation=vegetation,buildings=buildings,pointsOfInterest=[] if label=='far' else data['pointsOfInterest'])
  name=f'{label}.json';(OUT/name).write_text(json.dumps(layer,ensure_ascii=False,separators=(',',':')))
  layers.append({'level':label,'path':name,'bytes':(OUT/name).stat().st_size,'counts':{k:len(layer[k]) for k in ('roads','water','vegetation','buildings','pointsOfInterest')}})
 (OUT/'manifest.json').write_text(json.dumps({'version':1,'sectorId':data['id'],'layers':layers},ensure_ascii=False,separators=(',',':')))
 from map_backdrop import run as backdrop
 backdrop()
 print(json.dumps(layers,ensure_ascii=False))
if __name__=='__main__':run()
