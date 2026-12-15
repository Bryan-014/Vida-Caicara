"""Rectangular 2D-only OSM extent; source snapshots stay in cache/corridor."""
from corridor import fetch_region,TAGS
# Widen west into Serra do Mar, east into ocean, north past Paranagua Bay,
# south past Guaratuba. The rectangle covers a 1.5-ish landscape map.
BBOX=(-48.92,-26.12,-48.02,-25.27)
TILES=[(-48.92,-26.12,-48.47,-25.695),(-48.47,-26.12,-48.02,-25.695),(-48.92,-25.695,-48.47,-25.27),(-48.47,-25.695,-48.02,-25.27)]
def acquire():
 return [fetch_region(f'atlas-rect-{i}',bbox,TAGS) for i,bbox in enumerate(TILES)]
if __name__=='__main__':acquire()
