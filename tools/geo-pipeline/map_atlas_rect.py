"""Generate complete rectangular 2D atlas from OSM, separate from playable 3D."""
import json,math
from pathlib import Path
import osmnx as ox
from shapely.geometry import box,Polygon,LineString
from shapely.ops import unary_union,transform
from shapely.validation import make_valid
from pyproj import Transformer
from cartographic_extent import BBOX,TILES,acquire
from corridor import ROOT,TAGS
from coastal import ocean_polygons
from build_map import geometry_parts,polygon_rings,GLOBAL_ORIGIN
from map_atlas import simplify_area
OUT=ROOT/'public/maps/atlas/litoral-conectado'

def run():
 responses=acquire(); project=Transformer.from_crs(4326,31982,always_xy=True).transform
 geographic=box(*BBOX);rectangle=box(*transform(project,geographic).bounds)
 # Retain one full OSM element by identity across tile boundaries.
 elements={}
 for response in responses:
  for e in response['elements']:
   key=(e['type'],e['id'])
   if key not in elements or 'tags' in e:elements[key]=e
 combined={**responses[0],'elements':list(elements.values())}
 gdf=ox.features._create_gdf([combined],geographic,TAGS).to_crs(31982)
 coast=[];roads=[];buildings=[];water=[];vegetation=[];pois=[]
 def local(coords):return [[round(x-GLOBAL_ORIGIN[0],2),round(y-GLOBAL_ORIGIN[1],2)] for x,y in coords]
 for idx,row in gdf.iterrows():
  tags={k:v for k,v in row.items() if k!='geometry' and v is not None and not isinstance(v,(list,dict)) and str(v)!='nan'}
  key=f'{idx[0]}/{idx[1]}'
  geom=make_valid(row.geometry)
  if tags.get('natural')=='coastline':
   if isinstance(geom,Polygon):coast.append(LineString(geom.exterior.coords))
   else:coast.extend(geometry_parts(geom,(LineString,)))
  clipped=geom.intersection(rectangle)
  if clipped.is_empty:continue
  if tags.get('highway'):
   for i,line in enumerate(geometry_parts(clipped,(LineString,))):
    if len(line.coords)<2:continue
    h=str(tags['highway']);trail=h in ('path','footway','track','cycleway','steps')
    roads.append({'id':f'{key}:{i}','centerline':local(line.coords),'width':2 if trail else 6,'kind':'trail' if trail else 'street','highway':h,'name':str(tags.get('name',''))})
  if tags.get('building') and tags['building']!='no':
   for i,p in enumerate(geometry_parts(clipped,(Polygon,))):
    buildings.append({'id':f'{key}:{i}','footprint':local(p.exterior.coords[:-1]),'holes':[local(r.coords[:-1]) for r in p.interiors],'height':6,'buildingType':str(tags['building'])})
  kind=tags.get('water') or tags.get('waterway') or ('natural_water' if tags.get('natural')=='water' else None)
  if kind:
   polys=geometry_parts(clipped,(Polygon,))
   if not polys and tags.get('waterway'):
    polys=geometry_parts(clipped.buffer(2).intersection(rectangle),(Polygon,))
   for i,p in enumerate(polys):water.append({'id':f'{key}:{i}','rings':polygon_rings(p,*GLOBAL_ORIGIN),'kind':str(kind),'name':str(tags.get('name',''))})
  natural=tags.get('landuse') or tags.get('leisure') or (tags.get('natural') if tags.get('natural') not in ('water','coastline') else None)
  if natural:
   for i,p in enumerate(geometry_parts(clipped,(Polygon,))):vegetation.append({'id':f'{key}:{i}','rings':polygon_rings(p,*GLOBAL_ORIGIN),'kind':str(natural)})
  if tags.get('amenity') or tags.get('tourism'):
   p=clipped.representative_point();pois.append({'id':key,'position':local([(p.x,p.y)])[0],'kind':str(tags.get('amenity') or tags.get('tourism')),'name':str(tags.get('name',''))})
 ocean=unary_union(ocean_polygons(coast,rectangle))
 if ocean.is_empty:
  # In a wide rectangle some OSM coastline ways end before the clip edge.
  # Classify 240 m coastal samples by the directed nearest coastline, then polygonize.
  import numpy as np
  import rasterio.features
  from rasterio.transform import from_origin
  from shapely.geometry import Point,shape
  from shapely.strtree import STRtree
  lines=[part for line in coast for part in geometry_parts(line.intersection(rectangle),(LineString,)) if part.length>1]
  if not lines:raise ValueError('No mapped coastline in rectangular extent')
  tree=STRtree(lines);step=240
  x0,y0,x1,y1=rectangle.bounds;cols=math.ceil((x1-x0)/step);rows=math.ceil((y1-y0)/step)
  mask=np.zeros((rows,cols),dtype=np.uint8)
  for r in range(rows):
   y=y1-(r+.5)*step
   for c in range(cols):
    x=x0+(c+.5)*step;point=Point(x,y);line=lines[tree.nearest(point)]
    along=line.project(point);a=line.interpolate(max(0,along-1));b=line.interpolate(min(line.length,along+1));near=line.interpolate(along)
    cross=(b.x-a.x)*(y-near.y)-(b.y-a.y)*(x-near.x)
    if cross<0:mask[r,c]=1
  shapes=rasterio.features.shapes(mask,mask=mask.astype(bool),transform=from_origin(x0,y1,step,step))
  ocean=unary_union([shape(g) for g,value in shapes if value==1]).intersection(rectangle)
  if ocean.is_empty:raise ValueError('Coastline classification produced no sea')
 land=rectangle.difference(ocean)
 original=json.loads((ROOT/'public/maps/sectors/litoral-conectado.json').read_text())
 def shape_rings(shape,tolerance):return [polygon_rings(p,*GLOBAL_ORIGIN) for p in geometry_parts(shape.simplify(tolerance,preserve_topology=True),(Polygon,))]
 layers=[]
 for label,tolerance in [('far',45),('mid',8),('near',1)]:
  page={k:original[k] for k in ('id','regionId','origin','coordinateSystem','unit','bounds','spawn','spawnElevation','coverage','destinations')}
  page['cartographicOcean']=shape_rings(ocean,tolerance);page['cartographicLand']=shape_rings(land,tolerance)
  page['cartographicBounds']=[round(v-o,2) for v,o in zip(rectangle.bounds,(GLOBAL_ORIGIN[0],GLOBAL_ORIGIN[1],GLOBAL_ORIGIN[0],GLOBAL_ORIGIN[1]))]
  page['roads']=[{**r,'centerline':local(LineString([(x+GLOBAL_ORIGIN[0],y+GLOBAL_ORIGIN[1]) for x,y in r['centerline']]).simplify(tolerance).coords)} for r in roads if label!='far' or r['highway'] in ('motorway','trunk','primary','secondary','tertiary')]
  page['water']=[a for w in water if (a:=simplify_area(w,tolerance))]
  page['vegetation']=[a for v in vegetation if (a:=simplify_area(v,tolerance)) and (label!='far' or Polygon(v['rings'][0]).area>150000)]
  page['buildings']=buildings if label=='near' else []
  page['pointsOfInterest']=[] if label=='far' else pois
  path=OUT/f'{label}.json';path.write_text(json.dumps(page,ensure_ascii=False,separators=(',',':')))
  layers.append({'level':label,'path':path.name,'bytes':path.stat().st_size,'counts':{k:len(page[k]) for k in ('roads','water','vegetation','buildings','pointsOfInterest')}})
 (OUT/'manifest.json').write_text(json.dumps({'version':1,'sectorId':original['id'],'layers':layers,'cartographicBounds':page['cartographicBounds'],'areaKm2':rectangle.area/1e6,'source':'OpenStreetMap','sourceBbox':BBOX},ensure_ascii=False,separators=(',',':')))
 print(json.dumps({'areaKm2':rectangle.area/1e6,'oceanKm2':ocean.area/1e6,'landKm2':land.area/1e6,'bounds':page['cartographicBounds'],'layers':layers},ensure_ascii=False),flush=True)
if __name__=='__main__':run()
