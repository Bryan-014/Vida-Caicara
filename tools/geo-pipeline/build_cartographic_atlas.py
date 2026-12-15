"""Regenerate the independent rectangular 2D atlas from cached/public OSM.

Order matters: detail paging happens after geographic extraction, then the
persistent generalized coverage is installed under the detail tiles.
"""
from map_atlas_rect import run as extract
from tile_map_atlas import run as tile
from refine_atlas_coast import run as refine
from persist_atlas_base import run as persist
if __name__=='__main__':
 extract();tile();refine();persist()
