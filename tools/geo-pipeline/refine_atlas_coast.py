"""Retain exact coastline/island topology in the previously surveyed central area."""
import json
from pathlib import Path
import osmnx as ox
from shapely.geometry import box,Polygon,LineString
from shapely.ops import transform,unary_union
from pyproj import Transformer
from coastal import ocean_polygons
from build_map import geometry_parts,polygon_rings,GLOBAL_ORIGIN
from corridor import ROOT,CACHE
OUT=ROOT/'public/maps/atlas/litoral-conectado'
def run():
 source=next(p for p in CACHE.glob('coast-context-*.json') if '.provenance.' not in p.name)
 response=json.loads(source.read_text());bbox=(-48.75,-26,-48.20,-25.40)
 inner=box(*transform(Transformer.from_crs(4326,31982,always_xy=True).transform,box(*bbox)).bounds)
 gdf=ox.features._create_gdf([response],box(*bbox),{'natural':['coastline']}).to_crs(31982)
 coast=[]
 for geom in gdf.geometry:
  if isinstance(geom,Polygon):coast.append(LineString(geom.exterior.coords))
  else:coast.extend(geometry_parts(geom,(LineString,)))
 precise=unary_union(ocean_polygons(coast,inner))
 if precise.is_empty:raise ValueError('No precise coastal polygon')
 for level,tolerance in [('far',45),('mid',8),('near',1)]:
  path=OUT/f'{level}.json';data=json.loads(path.read_text())
  to_shape=lambda rings:Polygon([(x+GLOBAL_ORIGIN[0],y+GLOBAL_ORIGIN[1]) for x,y in rings[0]], [[(x+GLOBAL_ORIGIN[0],y+GLOBAL_ORIGIN[1]) for x,y in ring] for ring in rings[1:]])
  coarse=unary_union([to_shape(p) for p in data['cartographicOcean']])
  sea=unary_union([coarse.difference(inner),precise]).simplify(tolerance,preserve_topology=True)
  bounds=data['cartographicBounds'];rectangle=box(bounds[0]+GLOBAL_ORIGIN[0],bounds[1]+GLOBAL_ORIGIN[1],bounds[2]+GLOBAL_ORIGIN[0],bounds[3]+GLOBAL_ORIGIN[1])
  land=rectangle.difference(sea)
  rings=lambda shape:[polygon_rings(p,*GLOBAL_ORIGIN) for p in geometry_parts(shape,(Polygon,))]
  data['cartographicOcean']=rings(sea);data['cartographicLand']=rings(land)
  path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 manifest=OUT/'manifest.json';m=json.loads(manifest.read_text())
 for layer in m['layers']:layer['bytes']=(OUT/layer['path']).stat().st_size
 manifest.write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))
 print('precise ocean km²',precise.area/1e6,flush=True)
if __name__=='__main__':run()
