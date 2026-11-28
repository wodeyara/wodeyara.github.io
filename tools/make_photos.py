#!/usr/bin/env python3
"""Resize photographs from photos-src/ into photos/.

Put one file per photograph in photos-src/, named by slug: road.jpg, court.tif, ...
Images are never enlarged. Run from anywhere:  python3 tools/make_photos.py
"""
import os
import sys

from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'photos-src')
OUT = os.path.join(ROOT, 'photos')
PRINTS = ['road', 'branches', 'leaves', 'valley', 'tree', 'sculpture', 'court', 'wall', 'doors', 'clouds']
HERO = 'clouds'  # keep in step with HERO in tools/check_site.py
EXTS = ('.jpg', '.jpeg', '.png', '.tif', '.tiff')


def source(slug):
    for name in os.listdir(SRC):
        stem, ext = os.path.splitext(name)
        if stem == slug and ext.lower() in EXTS:
            return os.path.join(SRC, name)
    sys.exit(f'photos-src/{slug}.* not found')


def load(p):
    return ImageOps.exif_transpose(Image.open(p)).convert('RGB')


def long_edge(im, n):
    c = im.copy()
    c.thumbnail((n, n), Image.LANCZOS)
    return c


def by_width(im, w):
    if im.width <= w:
        return im.copy()
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def save(im, name, budget_kb):
    out = os.path.join(OUT, name)
    for q in (84, 80, 76, 72, 68, 64, 60):
        im.save(out, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(out) <= budget_kb * 1024:
            break
    print(f'{name:22} {im.width:>5} x {im.height:<5} {os.path.getsize(out) / 1024:5.0f} KB  q{q}')


os.makedirs(OUT, exist_ok=True)
for slug in PRINTS:
    im = load(source(slug))
    save(long_edge(im, 1600), f'{slug}-1600.jpg', 200)
    save(long_edge(im, 800), f'{slug}-800.jpg', 90)
hero = load(source(HERO))
save(by_width(hero, 2400), f'{HERO}-2400.jpg', 350)
save(by_width(hero, 1400), f'{HERO}-1400.jpg', 160)
save(ImageOps.fit(hero, (1200, 630), Image.LANCZOS, centering=(0.5, 0.45)), 'og.jpg', 200)
save(long_edge(load(os.path.join(ROOT, 'profile.jpg')), 800), 'portrait-800.jpg', 120)
