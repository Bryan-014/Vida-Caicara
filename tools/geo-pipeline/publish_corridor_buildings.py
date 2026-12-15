"""Publish new building pages while preserving terrain, coast, hydrology and other pages."""
import json,shutil,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
DEST=ROOT/'public/maps/streaming/litoral-conectado'
NEW=Path('/tmp/litoral-streaming-new')
old=json.loads((DEST/'manifest.json').read_text())
new=json.loads((NEW/'manifest.json').read_text())
old_buildings={r['path'] for r in old['resources'] if r['category']=='buildings'}
resources=[r for r in old['resources'] if r['category']!='buildings']+[r for r in new['resources'] if r['category']=='buildings']
for r in new['resources']:
 if r['category']=='buildings':shutil.copy2(NEW/r['path'],DEST/r['path'])
old['resources']=resources
old['sourceSha256']=new['sourceSha256']
for sector in old['sectors']:
 b=sector['bounds']
 sector['resources']=[r['id'] for r in resources if not (r['bounds'][2]<b[0] or r['bounds'][0]>b[2] or r['bounds'][3]<b[1] or r['bounds'][1]>b[3])]
(DEST/'manifest.json').write_text(json.dumps(old,ensure_ascii=False,separators=(',',':')))
for path in old_buildings-{r['path'] for r in resources}: (DEST/path).unlink()
print(len([r for r in resources if r['category']=='buildings']))
