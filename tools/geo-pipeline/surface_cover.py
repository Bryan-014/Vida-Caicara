"""Offline land albedo masks, local EPSG:31982. No original file is modified."""
import hashlib
import json
from pathlib import Path
import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from shapely.geometry import Polygon, LineString, mapping
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
PALETTE = {'unknown': '#a5aa8c', 'grass': '#8eaa73', 'dirt': '#aa9270',
           'sand': '#d8c59a', 'wet_sand': '#aaa183', 'rock': '#93958b',
           'forest': '#62836a', 'restinga': '#9eae7b', 'mangrove': '#708d78', 'wetland': '#708d78',
           'urban': '#b4aa98', 'paved': '#858984'}

def classify(kind):
    return {'grass':'grass', 'meadow':'grass', 'park':'grass', 'forest':'forest',
            'wood':'forest', 'beach':'sand', 'sand':'sand', 'scrub':'restinga',
            'mangrove':'mangrove', 'wetland':'wetland', 'bare_rock':'rock', 'scree':'rock',
            'residential':'urban', 'industrial':'urban', 'commercial':'urban',
            'brownfield':'dirt', 'construction':'dirt'}.get(kind, 'unknown')

def polygon(rings):
    p = Polygon(rings[0], rings[1:])
    return p if p.is_valid else p.buffer(0)

def color(name):
    h = PALETTE[name].lstrip('#')
    return tuple(int(h[i:i+2],16) for i in (0,2,4))

def collect(sector_id):
    sources=[]
    def read(p):
        raw=p.read_bytes(); sources.append({'path':str(p.relative_to(ROOT)), 'sha256':hashlib.sha256(raw).hexdigest()})
        return json.loads(raw)
    folder=ROOT/'public/maps/streaming'/sector_id
    manifest=read(folder/'manifest.json'); base=read(folder/manifest['base']['path'])
    vegetation={}; buildings={}; roads={}
    if sector_id=='litoral-conectado':
        atlas=read(ROOT/'public/maps/atlas/litoral-conectado/far.json')
        vegetation.update({a['id']:a for a in atlas['vegetation']})
    for resource in manifest['resources']:
        category=resource['category']
        target={'vegetation':vegetation, 'buildings':buildings, 'roads':roads}.get(category)
        if target is not None:
            target.update({a['id']:a for a in read(folder/resource['path'])['features']})
    t=base['terrain']; bounds=[t[k] for k in ('minEast','minNorth','maxEast','maxNorth')]
    items=[]; counts={}
    for a in sorted(vegetation.values(),key=lambda a:a['id']):
        c=classify(a['kind']); counts[a['kind']]=counts.get(a['kind'],0)+1
        if c!='unknown': items.append((polygon(a['rings']),c))
    # Urban occupancy is a generalized visual estimate from actual footprints, not land-use truth.
    for b in sorted(buildings.values(),key=lambda b:b['id']):
        items.append((polygon([b['footprint'],*b.get('holes',[])]).buffer(12), 'urban'))
    for r in sorted(roads.values(),key=lambda r:r['id']):
        if len(r['centerline'])<2: continue
        surface=r.get('surface','')
        c='dirt' if surface in ('dirt','earth','ground','unpaved','sand','gravel') or r['kind']=='trail' else 'paved'
        items.append((LineString(r['centerline']).buffer(max(1,r.get('width',5))/2),c))
    seas=[polygon(a['rings']) for a in base['water'] if a['kind']=='ocean']
    if seas:
        shore=unary_union(seas).boundary.buffer(12)
        for a in sorted(vegetation.values(),key=lambda a:a['id']):
            if a['kind']=='beach': items.append((polygon(a['rings']).intersection(shore),'wet_sand'))
    return base, bounds, [(g,c) for g,c in items if not g.is_empty], sources, counts

def render(items,bounds,size):
    output=np.empty((size,size,3),dtype=np.uint8)
    shapes=[(mapping(g),color(c)) for g,c in items]
    for channel in range(3):
        output[:,:,channel]=rasterize([(g,c[channel]) for g,c in shapes],out_shape=(size,size),transform=from_bounds(*bounds,size,size),fill=color('unknown')[channel],dtype='uint8') if shapes else color('unknown')[channel]
    return output

def generate(sector_id):
    base,bounds,items,sources,counts=collect(sector_id)
    out=ROOT/'public/maps/surfaces'/sector_id;out.mkdir(parents=True,exist_ok=True)
    resolutions=(1024,2048,4096) if sector_id=='litoral-conectado' else (512,1024,2048)
    images={}
    for size in resolutions:
        pixels=render(items,bounds,size)
        with rasterio.open(out/f'{size}.png','w',driver='PNG',width=size,height=size,count=3,dtype='uint8',zlevel=9) as image:image.write(pixels.transpose(2,0,1))
        images[str(size)]=f'{size}.png'
    manifest={'version':1,'sectorId':sector_id,'crs':'EPSG:31982','origin':base['origin'],'bounds':bounds,'images':images,'palette':PALETTE,'sourceKinds':counts,'sources':sources,
              'license':'OSM contributors ODbL; Microsoft footprints CDLA Permissive 2.0; palette/procedural detail authored in project',
              'estimates':['12m footprint buffer for urban occupancy','scrub rendered as restinga-like vegetation, not confirmed habitat','wet sand within 12m of mapped marine boundary; no tides','unclassified ground neutral; wetland has a wet-vegetation palette and is not confirmed mangrove']}
    (out/'manifest.json').write_text(json.dumps(manifest,sort_keys=True,separators=(',',':')))
    print(sector_id,len(items),'features',resolutions)

if __name__=='__main__':
    for sector in ('matinhos-praia-central','matinhos-urbano-expandido','litoral-conectado'):generate(sector)
