"""Export shared-grid terrain, coastline masks and category pages for the corridor."""
import json, math
from datetime import datetime, timezone
import osmnx as ox
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import transform, unary_union
from shapely import affinity, make_valid
from corridor import ROOT, REGIONS, TAGS
from build_map import GLOBAL_ORIGIN, DEM_PATH, geometry_parts, polygon_rings, building_record, has_value
from coastal import ocean_polygons
from elevation import build_terrain_grid, terrain_elevation_at
from streaming import generate


def export(responses, output_root=ROOT):
    output_root.mkdir(parents=True, exist_ok=True)
    project=Transformer.from_crs(4326,31982,always_xy=True).transform
    region_polygons=[transform(project,box(*bbox)) for _,_,bbox,_ in REGIONS]
    boundary=unary_union(region_polygons)
    origin=GLOBAL_ORIGIN
    # One lattice, aligned to the historical world origin; 32 cells = 960 m.
    minx,miny,maxx,maxy=boundary.bounds
    minx=origin[0]+math.floor((minx-origin[0])/960)*960
    miny=origin[1]+math.floor((miny-origin[1])/960)*960
    maxx=origin[0]+math.ceil((maxx-origin[0])/960)*960
    maxy=origin[1]+math.ceil((maxy-origin[1])/960)*960
    rectangle=box(minx,miny,maxx,maxy)
    terrain=build_terrain_grid(DEM_PATH,rectangle,origin,resolution_m=30)
    print(f'DEM shared grid: {terrain["cols"]} x {terrain["rows"]}',flush=True)
    elements={}
    for response in responses:
        for item in response['elements']:
            key=(item['type'],item['id'])
            if key not in elements or 'tags' in item:elements[key]=item
    combined={**responses[0],'elements':list(elements.values())}
    # OSMnx builds complete ways/multipolygon relations from retained node refs.
    all_bounds=box(-48.75,-26,-48.20,-25.40)
    features=ox.features._create_gdf([combined],all_bounds,TAGS).to_crs(31982)
    roads=[];buildings=[];vegetation=[];water=[];pois=[];coast=[]
    for idx,row in features.iterrows():
        tags={k:v for k,v in row.items() if k!='geometry' and has_value(v)}
        identity=f'{idx[0]}/{idx[1]}'
        geom=make_valid(row.geometry)
        if tags.get('natural')=='coastline':
            # OSMnx converts closed coastline ways (islands) into polygons.
            if isinstance(geom,Polygon):coast.append(LineString(geom.exterior.coords))
            else:coast.extend(geometry_parts(geom,(LineString,)))
            continue
        geom=geom.intersection(boundary)
        if geom.is_empty:continue
        if tags.get('building') and tags['building']!='no':
            for i,p in enumerate(geometry_parts(geom,(Polygon,))):buildings.append(building_record(identity,i,p,tags,terrain,origin))
        if tags.get('highway'):
            for i,line in enumerate(geometry_parts(geom,(LineString,))):
                highway=str(tags['highway']);trail=highway in ('path','footway','track','cycleway','steps')
                try:width=float(str(tags.get('width',2 if trail else 6)).replace(' m',''))
                except (ValueError,TypeError):width=2 if trail else 6
                roads.append({'id':f'{identity}:{i}','centerline':[[round(x-origin[0],3),round(y-origin[1],3)] for x,y in line.coords],
                    'kind':'trail' if trail else 'street','width':max(1,min(30,width)),'highway':highway,
                    'name':str(tags.get('name','')),'surface':str(tags.get('surface','')),
                    **{dst:str(tags[src]) for src,dst in [('bridge','bridge'),('bridge:structure','bridgeStructure'),('level','level'),('tunnel','tunnel'),('ele','ele'),('incline','incline'),('lanes','lanes')] if src in tags},
                    **{dst:str(tags[src]) for src,dst in [('sidewalk','sidewalk'),('sidewalk:left','sidewalkLeft'),('sidewalk:right','sidewalkRight'),('service','service'),('cycleway','cycleway'),('shoulder','shoulder'),('smoothness','smoothness'),('turn:lanes','turnLanes'),('junction','junction'),('crossing','crossing'),('lit','lit'),('width','widthTag'),('maxspeed','maxspeed')] if src in tags},
                    **({'oneway':str(tags['oneway']).lower() in ('yes','true','1','-1')} if 'oneway' in tags else {}),
                    **({'layer':int(tags['layer'])} if str(tags.get('layer','')).lstrip('-').isdigit() else {}),
                    'osmId':str(idx[1])})
        kind=tags.get('water') or tags.get('waterway') or ('natural_water' if tags.get('natural')=='water' else None)
        if kind:
            polys=geometry_parts(geom,(Polygon,));width=None
            if not polys and tags.get('waterway'):
                try:width=float(str(tags.get('width',4)).replace(' m',''))
                except (ValueError,TypeError):width=4
                polys=geometry_parts(geom.buffer(max(1,width)/2).intersection(boundary),(Polygon,))
            for i,p in enumerate(polys):water.append({'id':f'{identity}:{i}','kind':str(kind),'name':str(tags.get('name','')),'rings':polygon_rings(p,*origin),'widthMeters':width,'widthSource':'osm:width' if tags.get('width') else 'visual-estimate-4m' if width else None})
        nature=tags.get('leisure') or tags.get('landuse') or (tags.get('natural') if tags.get('natural')!='water' else None)
        if nature:
            for i,p in enumerate(geometry_parts(geom,(Polygon,))):vegetation.append({'id':f'{identity}:{i}','kind':str(nature),'rings':polygon_rings(p,*origin)})
        if tags.get('amenity') or tags.get('tourism'):
            p=geom.representative_point();pois.append({'id':identity,'position':[round(p.x-origin[0],3),round(p.y-origin[1],3)],'kind':str(tags.get('amenity') or tags.get('tourism')),'name':str(tags.get('name',''))})
    # Polygonize once on a rectangle reached by the context coastline; then clip.
    ocean=unary_union(ocean_polygons(coast,rectangle)).intersection(boundary)
    if ocean.is_empty:raise ValueError('Coastline did not produce an ocean mask; refusing altitude fallback')
    for i,p in enumerate(geometry_parts(ocean,(Polygon,))):water.append({'id':f'ocean:{i}','kind':'ocean','name':'Oceano Atlântico / estuários','elevation':0,'rings':polygon_rings(p,*origin)})
    # Preserve the full connected-sector supplemental footprint set when updating
    # only OSM-derived attributes. The expanded Matinhos set is merely a fallback.
    legacy_path=ROOT/'public/maps/sectors/litoral-conectado.json'
    if not legacy_path.exists():legacy_path=ROOT/'public/maps/sectors/matinhos-urbano-expandido.json'
    legacy=json.loads(legacy_path.read_text())
    buildings.extend(b for b in legacy['buildings'] if b.get('source','').startswith('Microsoft'))
    local=lambda p:[round(p[0]-origin[0],3),round(p[1]-origin[1],3)]
    destinations=[]
    for (id_,name,_,anchor),region in zip(REGIONS,region_polygons):
        target=Point(*project(*anchor))
        candidates=[p for r in roads for p in r['centerline'] if region.covers(Point(p[0]+origin[0],p[1]+origin[1])) and not ocean.covers(Point(p[0]+origin[0],p[1]+origin[1]))]
        if not candidates:raise ValueError(f'No mapped land destination in {id_}')
        spawn=min(candidates,key=lambda p:math.hypot(p[0]+origin[0]-target.x,p[1]+origin[1]-target.y))
        destinations.append({'id':id_,'name':name,'position':spawn,'elevation':terrain_elevation_at(terrain,*spawn)})
    spawn=next(d for d in destinations if d['id']=='matinhos')['position']
    stamp=datetime.now(timezone.utc).isoformat()
    data={'id':'litoral-conectado','regionId':'litoral-parana','origin':list(origin),'coordinateSystem':'EPSG:31982','unit':'meters',
        'bounds':{'west':-48.66,'south':-25.94,'east':-48.26,'north':-25.48,'width':maxx-minx,'height':maxy-miny,'minEast':minx-origin[0],'maxEast':maxx-origin[0],'minNorth':miny-origin[1],'maxNorth':maxy-origin[1]},
        'coverage':[polygon_rings(p,*origin) for p in geometry_parts(boundary,(Polygon,))],
        'destinations':destinations,'spawn':spawn,'spawnElevation':terrain_elevation_at(terrain,*spawn),'terrain':terrain,
        'buildings':buildings,'roads':roads,'vegetation':vegetation,'water':water,'pointsOfInterest':pois,
        'metadata':{'source':'OpenStreetMap / Copernicus GLO-30 / Microsoft footprints (Matinhos)','attribution':'© OpenStreetMap contributors; Copernicus DEM; Microsoft Global ML Building Footprints','license':'ODbL-1.0; Copernicus DEM license; CDLA-Permissive-2.0','retrievedAt':stamp,'osmSnapshots':[r.get('osm3s',{}) for r in responses],'playableAreaKm2':boundary.area/1e6}}
    output=output_root/'public/maps/sectors/litoral-conectado.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False))
    dest=output_root/'public/maps/streaming/litoral-conectado'
    manifest=generate(output,dest)
    # Derived per-sector DEM blocks: source samples are copied, never independently warped.
    pages=[];sectors=[]
    for r in range(0,terrain['rows']-1,32):
        for c in range(0,terrain['cols']-1,32):
            x=terrain['minEast']+c*30;n=terrain['maxNorth']-r*30
            rect=box(x,n-960,x+960,n)
            absolute=affinity.translate(rect,xoff=origin[0],yoff=origin[1])
            if not boundary.intersects(absolute):continue
            block={**terrain,'cols':33,'rows':33,'minEast':x,'maxEast':x+960,'minNorth':n-960,'maxNorth':n,'elevationMeters':[terrain['elevationMeters'][rr*terrain['cols']+cc] for rr in range(r,r+33) for cc in range(c,c+33)]}
            block['minElevation']=min(block['elevationMeters']);block['maxElevation']=max(block['elevationMeters'])
            # Remove land triangles only by vector ocean mask. No synthetic seabed.
            sea=ocean.intersection(absolute)
            block['oceanMask']=[polygon_rings(p,*origin) for p in geometry_parts(sea,(Polygon,))]
            id_=f'dem_{c}_{r}';path=id_+'.json';raw=json.dumps(block,separators=(',',':')).encode();(dest/path).write_bytes(raw)
            pages.append({'id':id_,'path':path,'bytes':len(raw),'bounds':[x,n-960,x+960,n],'col':c,'row':r})
    # Coarse overview retains the same lattice (every fourth source sample).
    base=json.loads((dest/'base.json').read_text());factor=4
    coarse={**terrain,'cols':(terrain['cols']-1)//factor+1,'rows':(terrain['rows']-1)//factor+1,'spacingX':120,'spacingY':120,'resolutionMeters':120,
        'elevationMeters':[terrain['elevationMeters'][r*terrain['cols']+c] for r in range(0,terrain['rows'],factor) for c in range(0,terrain['cols'],factor)]}
    base['terrain']=coarse
    raw=json.dumps(base,ensure_ascii=False,separators=(',',':')).encode();(dest/'base.json').write_bytes(raw)
    import hashlib
    manifest['base'].update(bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest());manifest['terrainPages']=pages
    # 9.6 km sectors group shared DEM cells; neighborhood is derived from touching grid edges.
    groups={}
    for page in pages:groups.setdefault((page['col']//320,page['row']//320),[]).append(page)
    for (x,y),group in sorted(groups.items()):
        b=[min(p['bounds'][0] for p in group),min(p['bounds'][1] for p in group),max(p['bounds'][2] for p in group),max(p['bounds'][3] for p in group)]
        center=Point(origin[0]+(b[0]+b[2])/2,origin[1]+(b[1]+b[3])/2)
        region=min(zip(REGIONS,region_polygons),key=lambda a:a[1].distance(center))[0][0]
        sectors.append({'id':f'{x}:{y}','regionId':region,'bounds':b,'terrainPages':[p['id'] for p in group],
            'resources':[p['id'] for p in manifest['resources'] if box(*p['bounds']).intersects(box(*b))],
            'neighbors':[f'{xx}:{yy}' for xx,yy in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)) if (xx,yy) in groups]})
    manifest['sectors']=sectors;manifest['playableAreaKm2']=boundary.area/1e6;manifest['destinations']=destinations
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
    audit={'generatedAt':stamp,'areaKm2':boundary.area/1e6,'gridSpacingMeters':30,'blockCells':32,'regions':destinations,'sectors':len(sectors),'terrainPages':len(pages),'resources':len(manifest['resources']),'counts':{k:len(data[k]) for k in ('buildings','roads','vegetation','water','pointsOfInterest')},'oceanKm2':ocean.area/1e6,'oceanPolygons':len(geometry_parts(ocean,(Polygon,))),'sourcePreserved':True}
    audit_path=output_root/'docs/benchmarks/phase04-corridor-import.json'
    audit_path.parent.mkdir(parents=True, exist_ok=True)
    audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2))
    if output_root == ROOT:
        from clip_dem import run as clip_dem
        clip_dem()
    print(json.dumps(audit,ensure_ascii=False),flush=True)
