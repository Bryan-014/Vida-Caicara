"""Keep generalized geographic features beneath viewport detail at every zoom."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]/'public/maps/atlas/litoral-conectado'
def run():
 manifest=json.loads((ROOT/'manifest.json').read_text())
 far=json.loads((ROOT/'far.json').read_text())
 # Generalized land cover and water must survive missing/delayed detail pages.
 for level in ('mid','near'):
  path=ROOT/f'{level}.json';data=json.loads(path.read_text())
  for category in ('vegetation','water'):
   data[category]=far[category]
  path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 for layer in manifest['layers']:layer['bytes']=(ROOT/layer['path']).stat().st_size
 (ROOT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
 print({level:{k:len(json.loads((ROOT/f'{level}.json').read_text())[k]) for k in ('vegetation','water')} for level in ('far','mid','near')})
if __name__=='__main__':run()
