"""Original, deterministic 256px repeating material textures and facade atlas."""
from pathlib import Path
from PIL import Image, ImageDraw
import random
OUT = Path(__file__).resolve().parents[2] / 'public/textures/art'
OUT.mkdir(parents=True, exist_ok=True)
SIZE = 256
BASE = {
    'plaster': (214, 207, 188), 'brick': (177, 105, 78), 'concrete': (165, 164, 151),
    'ceramic': (169, 93, 68), 'metal': (142, 151, 151), 'wood': (132, 91, 61),
    'asphalt': (91, 96, 92), 'sidewalk': (167, 163, 145), 'grass': (102, 134, 82),
    'dirt': (143, 117, 82), 'sand': (203, 182, 137), 'rock': (130, 134, 125),
}
for name, base in BASE.items():
    rng = random.Random(name)
    image = Image.new('RGB', (SIZE, SIZE), base)
    px = image.load()
    for y in range(SIZE):
        for x in range(SIZE):
            grain = rng.randrange(-13, 14)
            px[x, y] = tuple(max(0, min(255, c + grain)) for c in base)
    draw = ImageDraw.Draw(image)
    if name in ('brick', 'ceramic', 'sidewalk', 'concrete'):
        width, height = {'brick': (64, 24), 'ceramic': (32, 64), 'sidewalk': (64, 64), 'concrete': (128, 128)}[name]
        mortar = tuple(max(0, c - 24) for c in base)
        for y in range(0, SIZE, height):
            draw.line((0, y, SIZE, y), fill=mortar, width=2)
            offset = width // 2 if y // height % 2 else 0
            for x in range(-offset, SIZE + width, width):
                draw.line((x, y, x, y + height), fill=mortar, width=2)
    elif name == 'metal':
        for x in range(0, SIZE, 16):
            draw.line((x, 0, x, SIZE), fill=(105, 116, 117), width=2)
    elif name == 'wood':
        for x in range(0, SIZE, 32):
            draw.line((x, 0, x, SIZE), fill=(91, 62, 43), width=2)
    elif name in ('grass', 'dirt', 'sand', 'rock', 'asphalt', 'plaster'):
        for _ in range(900 if name == 'grass' else 350):
            x, y = rng.randrange(SIZE), rng.randrange(SIZE)
            tone = rng.randrange(-35, 36)
            color = tuple(max(0, min(255, c + tone)) for c in base)
            draw.line((x, y, x + (2 if name == 'grass' else 1), y - (3 if name == 'grass' else 1)), fill=color, width=1)
    image.save(OUT / f'{name}.png', optimize=True)

atlas = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
d = ImageDraw.Draw(atlas)
# Four 128x128 cells: divided window, framed door, storefront, alternate window.
for ox, oy, kind in [(0,0,'window'), (128,0,'door'), (0,128,'shop'), (128,128,'window')]:
    d.rectangle((ox+8,oy+7,ox+119,oy+121), fill='#c9b99a', outline='#62594f', width=4)
    if kind == 'door':
        d.rectangle((ox+29,oy+14,ox+99,oy+125), fill='#78523d', outline='#e7d3a9', width=5)
        d.rectangle((ox+39,oy+25,ox+89,oy+57), fill='#668b91', outline='#3a5356', width=3)
        d.ellipse((ox+82,oy+81,ox+89,oy+88), fill='#d4bc74')
    else:
        d.rectangle((ox+17,oy+18,ox+110,oy+107), fill='#648b94', outline='#ebe1ca', width=6)
        d.line((ox+64,oy+18,ox+64,oy+108), fill='#ece1cb', width=5)
        if kind == 'window': d.line((ox+18,oy+64,ox+110,oy+64), fill='#ece1cb', width=5)
        else: d.rectangle((ox+13,oy+107,ox+114,oy+119), fill='#795f4d')
atlas.save(OUT / 'facades.png', optimize=True)
