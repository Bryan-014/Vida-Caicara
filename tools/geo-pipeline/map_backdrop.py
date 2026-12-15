"""Confirmed regional land/sea backdrop from directed OSM coastline context."""
import json
from pathlib import Path
import osmnx as ox
from shapely.geometry import box,Polygon,LineString
from shapely.ops import transform,unary_union
from pyproj import Transformer
from coastal import ocean_polygons
from build_map import geometry_parts,polygon_rings,GLOBAL_ORIGIN
from corridor import ROOT,TAGS,CACHE

def run():
 source=next(p for p in CACHE.glob('coast-context-*.json') if '.provenance.' not in p.name)
 response=json.loads(source.read_text())
 geographic=box(-48.75,-26,-48.20,-25.40)
 projected=box(*transform(Transformer.from_crs(4326,31982,always_xy=True).transform,geographic).bounds)
 gdf=ox.features._create_gdf([response["data"] if "data" in response else response],geographic,{'natural':['coastline']}).to_crs(31982)
 coast=[]
 for geom in gdf.geometry:
  if isinstance(geom,Polygon):coast.append(LineString(geom.exterior.coords))
  else:coast.extend(geometry_parts(geom,(LineString,)))
 ocean=unary_union(ocean_polygons(coast,projected))
 if ocean.is_empty:raise RuntimeError('No verified ocean faces')
 land=projected.difference(ocean)
 data=json.loads((ROOT/'public/maps/sectors/litoral-conectado.json').read_text())
 for label,tolerance in [('far',45),('mid',8),('near',1)]:
  path=ROOT/f'public/maps/atlas/litoral-conectado/{label}.json'
  atlas=json.loads(path.read_text())
  def rings(shape):
   return [polygon_rings(p,*GLOBAL_ORIGIN) for p in geometry_parts(shape.simplify(tolerance,preserve_topology=True),(Polygon,))]
  atlas['cartographicLand']=rings(land)
  atlas['cartographicOcean']=rings(ocean)
  atlas['cartographicBounds']=[round(v,2) for v in [projected.bounds[0]-GLOBAL_ORIGIN[0],projected.bounds[1]-GLOBAL_ORIGIN[1],projected.bounds[2]-GLOBAL_ORIGIN[0],projected.bounds[3]-GLOBAL_ORIGIN[1]]]
  path.write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':')))
 manifest=ROOT/'public/maps/atlas/litoral-conectado/manifest.json';m=json.loads(manifest.read_text())
 for page in m['layers']:page['bytes']=(manifest.parent/page['path']).stat().st_size
 manifest.write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))
 print('ocean km²',ocean.area/1e6,'land km²',land.area/1e6,'backdrop km²',projected.area/1e6,flush=True)
if __name__=='__main__':run()
