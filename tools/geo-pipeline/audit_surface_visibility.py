"""CPU visibility diagnostics; coarse DSM line of sight is not visual acceptance."""
import json
import math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def main():
    folder=ROOT/'public/maps/streaming/litoral-conectado'
    base=json.loads((folder/'base.json').read_text());m=json.loads((folder/'manifest.json').read_text())
    t=base['terrain']; destinations=m['destinations']
    def sample(x,n):
        col=max(0,min(t['cols']-1,(x-t['minEast'])/t['spacingX']))
        row=max(0,min(t['rows']-1,(t['maxNorth']-n)/t['spacingY']))
        c,r=int(col),int(row);c1=min(c+1,t['cols']-1);r1=min(r+1,t['rows']-1)
        e=t['elevationMeters']; at=lambda a,b:e[b*t['cols']+a]
        return (at(c,r)*(1-col+c)+at(c1,r)*(col-c))*(1-row+r)+(at(c,r1)*(1-col+c)+at(c1,r1)*(col-c))*(row-r)
    def sight(start,end,agl):
        x,n=start;ex,en=end;distance=math.hypot(ex-x,en-n);steps=max(2,math.ceil(distance/100))
        eye=sample(x,n)+agl;target=sample(ex,en)+10
        excess=max(sample(x+(ex-x)*i/steps,n+(en-n)*i/steps)-(eye+(target-eye)*i/steps) for i in range(1,steps))
        return {'distanceMeters':round(distance),'maxDSMAboveRayMeters':round(excess,1),'potentiallyOccluded':excess>0}
    rows=[];origin=base['spawn']
    for d in destinations:
        p=d['position'];row={'name':d['name'],'position':p,'fromMatinhos':{},'equivalentSouthView':{}}
        for agl in (2,100,500,1000,3000,5500):
            row['fromMatinhos'][str(agl)]=sight(origin,p,agl)
            row['equivalentSouthView'][str(agl)]=sight([p[0],p[1]-5000],p,agl)
        row['buildingPagesWithin2km']=sum(r['category']=='buildings' and math.hypot((r['bounds'][0]+r['bounds'][2])/2-p[0],(r['bounds'][1]+r['bounds'][3])/2-p[1])<2000 for r in m['resources'])
        rows.append(row)
    result={'method':'Coarse DSM bilinear ray samples each 100m, eye AGL, target 10m AGL; no earth curvature, no GPU/frustum test. Equivalent views 5km south of each target.','technicalFinding':'Regional panorama previously had only elevation colors. Raster manifest absent for litoral-conectado; detailed urban HLOD limited to local streaming. New cover adds footprint-derived regional occupation without expanding detail loading.','rows':rows}
    (ROOT/'docs/benchmarks/phase03-12-1-visibility.json').write_text(json.dumps(result,indent=2,ensure_ascii=False))
    for row in rows:print(row['name'],row['fromMatinhos']['2'],row['buildingPagesWithin2km'])
if __name__=='__main__':main()
