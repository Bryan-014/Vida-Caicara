"""Clip only coastal/coverage-edge DEM triangles against vector land masks.
Interpolated shoreline vertices remain on the original DEM triangle. No seabed.
"""
import json
from pathlib import Path
from shapely.geometry import Polygon, box
from shapely.ops import unary_union, triangulate
from shapely.prepared import prep
ROOT=Path(__file__).resolve().parents[2]

def clip_surface(t,land):
    bounds=box(t['minEast'],t['minNorth'],t['maxEast'],t['maxNorth'])
    local=land.intersection(bounds)
    if local.covers(bounds):return None
    if local.is_empty:return []
    prepared=prep(local);output=[]
    cols=t['cols'];values=t['elevationMeters']
    for r in range(t['rows']-1):
        for c in range(cols-1):
            x=t['minEast']+c*t['spacingX'];n=t['maxNorth']-r*t['spacingY'];sx=t['spacingX'];sy=t['spacingY']
            a=(x,n,values[r*cols+c]);b=(x,n-sy,values[(r+1)*cols+c]);d=(x+sx,n,values[r*cols+c+1]);cc=(x+sx,n-sy,values[(r+1)*cols+c+1])
            for verts in ((a,b,d),(b,cc,d)):
                triangle=Polygon([(v[0],v[1]) for v in verts])
                if not prepared.intersects(triangle):continue
                if prepared.covers(triangle):parts=[triangle]
                else:
                    cut=local.intersection(triangle)
                    parts=[p for p in triangulate(cut) if cut.covers(p.representative_point()) and cut.covers(p)]
                for p in parts:
                    points=list(p.exterior.coords)[:3]
                    # Consistent upward winding in X,Y,-north, matching the original DEM.
                    if (points[1][0]-points[0][0])*(points[2][1]-points[0][1])-(points[1][1]-points[0][1])*(points[2][0]-points[0][0])<0:points.reverse()
                    aa,bb,dd=verts
                    denom=(bb[1]-dd[1])*(aa[0]-dd[0])+(dd[0]-bb[0])*(aa[1]-dd[1])
                    for xx,nn in points:
                        u=((bb[1]-dd[1])*(xx-dd[0])+(dd[0]-bb[0])*(nn-dd[1]))/denom
                        v=((dd[1]-aa[1])*(xx-dd[0])+(aa[0]-dd[0])*(nn-dd[1]))/denom
                        output.extend([round(xx,5),round(u*aa[2]+v*bb[2]+(1-u-v)*dd[2],5),round(-nn,5)])
    return output

def run():
    root=ROOT/'public/maps/streaming/litoral-conectado'
    manifest=json.loads((root/'manifest.json').read_text());base=json.loads((root/'base.json').read_text())
    poly=lambda rings:Polygon(rings[0],rings[1:])
    land=unary_union([poly(r) for r in base['coverage']]).difference(unary_union([poly(w['rings']) for w in base['water'] if w['kind']=='ocean']))
    count=0
    for p in manifest['terrainPages']:
        path=root/p['path'];t=json.loads(path.read_text())
        positions=clip_surface(t,land)
        if positions is not None:t['surfacePositions']=positions;count+=1
        raw=json.dumps(t,separators=(',',':')).encode();path.write_bytes(raw);p['bytes']=len(raw)
    (root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
    print(f'{count} coastal/coverage blocks clipped against vector masks',flush=True)
if __name__=='__main__':run()
