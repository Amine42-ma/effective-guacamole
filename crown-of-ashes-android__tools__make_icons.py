#!/usr/bin/env python3
"""Generate Android launcher icons + splash for Crown of Ashes (pixel-art crown). Requires Pillow."""
import os
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(__file__), '..', 'android-overrides', 'res')
BG = (13, 10, 20, 255)

def crown(size, transparent_bg, safe=1.0):
    S = 64
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0) if transparent_bg else BG)
    d = ImageDraw.Draw(im)
    if not transparent_bg:  # ember glow
        for r, a in [(30, 18), (24, 28), (18, 40)]:
            d.ellipse((32 - r, 36 - r, 32 + r, 36 + r), fill=(255, 140, 40, a))
    gold, dark, light, red = (255, 190, 70, 255), (176, 112, 30, 255), (255, 232, 150, 255), (220, 60, 40, 255)
    # crown body
    d.rectangle((14, 34, 49, 46), fill=gold); d.rectangle((14, 42, 49, 46), fill=dark)
    # points
    for x in (14, 27, 40):
        d.rectangle((x, 20, x + 9, 34), fill=gold); d.rectangle((x + 2, 16, x + 7, 20), fill=gold)
        d.rectangle((x + 3, 12, x + 6, 16), fill=light)
    d.rectangle((14, 34, 49, 36), fill=light)
    # gems + broken shard
    for x, c in ((18, red), (30, (90, 170, 255, 255)), (42, red)): d.rectangle((x, 38, x + 3, 41), fill=c)
    d.polygon([(52, 30), (58, 24), (56, 36)], fill=light)
    im = im.resize((int(size * safe), int(size * safe)), Image.NEAREST)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0) if transparent_bg else BG)
    out.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return out

def round_mask(im):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).ellipse((0, 0, im.width - 1, im.height - 1), fill=255)
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); o.paste(im, (0, 0), m); return o

DENS = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for name, px in DENS.items():
    d = os.path.join(OUT, 'mipmap-' + name); os.makedirs(d, exist_ok=True)
    full = crown(px, False, .92)
    full.save(os.path.join(d, 'ic_launcher.png')); round_mask(full).save(os.path.join(d, 'ic_launcher_round.png'))
    crown(int(px * 108 / 48), True, .60).save(os.path.join(d, 'ic_launcher_foreground.png'))
v = os.path.join(OUT, 'values'); os.makedirs(v, exist_ok=True)
open(os.path.join(v, 'ic_launcher_background.xml'), 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0D0A14</color>\n</resources>\n')
sp = Image.new('RGBA', (1920, 1080), BG); c = crown(420, False, 1.0); sp.paste(c, (750, 330), c)
os.makedirs(os.path.join(OUT, '_splash'), exist_ok=True); sp.convert('RGB').save(os.path.join(OUT, '_splash', 'splash.png'))
crown(1024, False, .92).convert('RGB').save(os.path.join(OUT, '..', 'icon-1024.png'))
print('icons ok')
