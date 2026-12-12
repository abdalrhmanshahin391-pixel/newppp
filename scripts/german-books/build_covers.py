"""Draws the German shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of the
English starter covers (a picture filling the cover, a dark box near the foot with the title in
white capitals and the author under it). The pictures are drawn here from simple shapes (sky,
hills, forest, water, a few motifs), so every cover is original artwork with no outside source.

Run from the repository root:  python3 scripts/german-books/build_covers.py
Needs Pillow with WebP support and the Liberation fonts.
"""

import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "german-books" / "books.json"
OUT = ROOT / "public" / "book-covers"
W, H = 600, 900
BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


# ---- layers --------------------------------------------------------------------------------

def sky(img, top, bottom, horizon=1.0):
    d = ImageDraw.Draw(img)
    top, bottom = rgb(top), rgb(bottom)
    for y in range(H):
        t = min(1.0, y / (H * horizon))
        d.line([(0, y), (W, y)], fill=mix(top, bottom, t))


def glow(img, x, y, r, color, strength=0.55):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = rgb(color)
    for i in range(30, 0, -1):
        rr = r * (1 + i * 0.12)
        a = int(255 * strength * (1 - i / 30) ** 2 * 0.25)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=c + (a,))
    d.ellipse([x - r, y - r, x + r, y + r], fill=c + (255,))
    img.alpha_composite(layer)


def stars(img, rnd, n=120, ymax=0.5):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H * ymax)
        s = rnd.choice([1, 1, 1, 1.5, 2])
        a = rnd.randint(120, 255)
        d.ellipse([x - s, y - s, x + s, y + s], fill=(255, 255, 240, a))


def mountains(img, rnd, base, height, color, jag=14, alpha=255):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    pts, x = [(0, H)], 0
    y = base - rnd.uniform(0, height)
    while x <= W + 40:
        pts.append((x, y))
        x += rnd.uniform(25, 70)
        y = min(base, max(base - height, y + rnd.uniform(-height * 0.5, height * 0.5)))
        if rnd.random() < 0.25:
            y = base - height * rnd.uniform(0.7, 1.0)
    pts.append((W, H))
    d.polygon(pts, fill=rgb(color) + (alpha,))
    img.alpha_composite(layer)


def hills(img, base, amp, color, phase=0.0, freq=1.3, alpha=255):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    pts = [(0, H)]
    for x in range(0, W + 10, 10):
        pts.append((x, base + amp * math.sin(x / W * math.pi * freq + phase)))
    pts.append((W, H))
    d.polygon(pts, fill=rgb(color) + (alpha,))
    img.alpha_composite(layer)


def forest(img, rnd, base, color, n=34, hmin=60, hmax=150, alpha=255):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = rgb(color) + (alpha,)
    for _ in range(n):
        x = rnd.uniform(-20, W + 20)
        h = rnd.uniform(hmin, hmax)
        w = h * 0.32
        y = base + rnd.uniform(-10, 10)
        for k in range(4):
            top = y - h + k * h * 0.18
            ww = w * (0.45 + k * 0.22)
            d.polygon([(x, top), (x - ww, top + h * 0.38), (x + ww, top + h * 0.38)], fill=c)
        d.rectangle([x - 3, y - h * 0.1, x + 3, y + 8], fill=c)
        d.rectangle([x - w, y, x + w, H], fill=c) if False else None
    d.rectangle([0, base + 4, W, H], fill=c)
    img.alpha_composite(layer)


def water(img, rnd, top, color, light):
    d = ImageDraw.Draw(img)
    c, l = rgb(color), rgb(light)
    d.rectangle([0, top, W, H], fill=c + (255,))
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for _ in range(140):
        y = rnd.uniform(top + 4, H)
        x = rnd.uniform(-40, W)
        ln = rnd.uniform(20, 90) * (0.4 + (y - top) / (H - top))
        ld.line([(x, y), (x + ln, y)], fill=l + (rnd.randint(40, 110),), width=2)
    img.alpha_composite(layer)


def reflection(img, x, top, width, color):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = rgb(color)
    for i in range(18):
        y = top + 8 + i * 12
        w = width * (1 - i / 22)
        d.line([(x - w / 2, y), (x + w / 2, y)], fill=c + (int(170 * (1 - i / 18)),), width=3)
    img.alpha_composite(layer)


def fog(img, rnd, y0, y1, color="#ffffff", strength=120, bands=7):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(bands):
        y = rnd.uniform(y0, y1)
        d.ellipse([rnd.uniform(-300, 100), y - 30, rnd.uniform(400, 900), y + 30],
                  fill=rgb(color) + (strength,))
    layer = layer.filter(ImageFilter.GaussianBlur(28))
    img.alpha_composite(layer)


def snow(img, rnd, n=260):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y, s = rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(1, 3)
        d.ellipse([x - s, y - s, x + s, y + s], fill=(255, 255, 255, rnd.randint(140, 230)))


def city(img, rnd, base, color, lights, n=16, hmin=80, hmax=220, spires=()):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c, lc = rgb(color) + (255,), rgb(lights)
    x = -10
    while x < W:
        w = rnd.uniform(30, 70)
        h = rnd.uniform(hmin, hmax)
        d.rectangle([x, base - h, x + w, H], fill=c)
        if rnd.random() < 0.5:
            d.polygon([(x, base - h), (x + w / 2, base - h - w * 0.6), (x + w, base - h)], fill=c)
        for wy in range(int(base - h + 12), int(base) - 8, 16):
            for wx in range(int(x + 6), int(x + w) - 8, 12):
                if rnd.random() < 0.35:
                    d.rectangle([wx, wy, wx + 5, wy + 8], fill=lc + (rnd.randint(150, 255),))
        x += w + rnd.uniform(-4, 6)
    for sx, sh, sw in spires:
        d.rectangle([sx - sw / 2, base - sh * 0.62, sx + sw / 2, H], fill=c)
        d.polygon([(sx - sw / 2, base - sh * 0.62), (sx, base - sh), (sx + sw / 2, base - sh * 0.62)], fill=c)
    img.alpha_composite(layer)


def shape(img, draw_fn, color, alpha=255, blur=0):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(layer), rgb(color) + (alpha,))
    if blur:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    img.alpha_composite(layer)


# ---- motifs (silhouettes) ------------------------------------------------------------------

def m_house(d, c, x=300, base=620, s=1.0, window="#ffcc66"):
    w, h = 260 * s, 120 * s
    d.rectangle([x - w / 2, base - h, x + w / 2, base], fill=c)
    d.polygon([(x - w / 2 - 50 * s, base - h + 25 * s), (x, base - h - 150 * s), (x + w / 2 + 50 * s, base - h + 25 * s)], fill=c)
    wc = rgb(window) + (255,)
    for dx in (-70, 0, 70):
        d.rectangle([x + dx * s - 14 * s, base - h + 30 * s, x + dx * s + 14 * s, base - h + 64 * s], fill=wc)


def m_tower_house(d, c, x=300, base=640, s=1.0, window="#ffd27a"):
    d.rectangle([x - 110 * s, base - 200 * s, x + 110 * s, base], fill=c)
    d.polygon([(x - 140 * s, base - 200 * s), (x, base - 330 * s), (x + 140 * s, base - 200 * s)], fill=c)
    d.rectangle([x + 60 * s, base - 300 * s, x + 110 * s, base - 150 * s], fill=c)
    d.polygon([(x + 50 * s, base - 300 * s), (x + 85 * s, base - 380 * s), (x + 120 * s, base - 300 * s)], fill=c)
    wc = rgb(window) + (255,)
    d.rectangle([x - 70 * s, base - 150 * s, x - 40 * s, base - 105 * s], fill=wc)
    d.rectangle([x + 70 * s, base - 275 * s, x + 100 * s, base - 245 * s], fill=wc)


def m_lighthouse(d, c, x=420, base=640, s=1.0):
    d.polygon([(x - 34 * s, base), (x - 20 * s, base - 250 * s), (x + 20 * s, base - 250 * s), (x + 34 * s, base)], fill=c)
    d.rectangle([x - 28 * s, base - 290 * s, x + 28 * s, base - 250 * s], fill=c)
    d.polygon([(x - 32 * s, base - 290 * s), (x, base - 325 * s), (x + 32 * s, base - 290 * s)], fill=c)
    d.ellipse([x - 140 * s, base - 30 * s, x + 160 * s, base + 40 * s], fill=c)


def m_cat(d, c, x=300, base=600, s=1.0):
    d.ellipse([x - 70 * s, base - 120 * s, x + 70 * s, base], fill=c)
    d.ellipse([x - 48 * s, base - 200 * s, x + 48 * s, base - 105 * s], fill=c)
    d.polygon([(x - 46 * s, base - 170 * s), (x - 40 * s, base - 235 * s), (x - 8 * s, base - 195 * s)], fill=c)
    d.polygon([(x + 46 * s, base - 170 * s), (x + 40 * s, base - 235 * s), (x + 8 * s, base - 195 * s)], fill=c)
    d.arc([x + 30 * s, base - 110 * s, x + 150 * s, base + 10 * s], 200, 340, fill=c, width=int(16 * s))


def m_cup(d, c, x=300, base=600, s=1.0):
    d.ellipse([x - 150 * s, base - 20 * s, x + 150 * s, base + 30 * s], fill=c)
    d.polygon([(x - 90 * s, base - 170 * s), (x + 90 * s, base - 170 * s), (x + 70 * s, base), (x - 70 * s, base)], fill=c)
    d.arc([x + 60 * s, base - 150 * s, x + 140 * s, base - 60 * s], 270, 90, fill=c, width=int(18 * s))


def m_steam(d, c, x=300, top=380):
    for k in (-30, 0, 30):
        pts = [(x + k + 14 * math.sin(i / 6), top + 50 - i * 3) for i in range(0, 40)]
        d.line(pts, fill=c, width=6)


def m_key(d, c, x=300, y=470, s=1.0):
    d.ellipse([x - 120 * s, y - 60 * s, x, y + 60 * s], fill=c)
    d.rectangle([x - 20 * s, y - 14 * s, x + 170 * s, y + 14 * s], fill=c)
    d.rectangle([x + 110 * s, y + 10 * s, x + 130 * s, y + 55 * s], fill=c)
    d.rectangle([x + 145 * s, y + 10 * s, x + 165 * s, y + 42 * s], fill=c)


def m_train(d, c, base=600, window="#ffe9a8"):
    d.rounded_rectangle([40, base - 110, 640, base], radius=30, fill=c)
    d.polygon([(-20, base - 60), (40, base - 110), (40, base)], fill=c)
    wc = rgb(window) + (255,)
    for wx in range(80, 600, 60):
        d.rectangle([wx, base - 85, wx + 40, base - 55], fill=wc)
    d.line([(0, base + 12), (W, base + 12)], fill=c, width=5)


def m_dragon(d, c, x=320, y=330, s=1.0):
    d.ellipse([x - 90 * s, y - 30 * s, x + 90 * s, y + 40 * s], fill=c)
    d.polygon([(x - 30 * s, y - 10 * s), (x - 220 * s, y - 150 * s), (x - 150 * s, y - 40 * s), (x - 210 * s, y - 30 * s), (x - 60 * s, y + 20 * s)], fill=c)
    d.polygon([(x + 20 * s, y - 10 * s), (x + 200 * s, y - 170 * s), (x + 150 * s, y - 50 * s), (x + 230 * s, y - 50 * s), (x + 60 * s, y + 20 * s)], fill=c)
    d.polygon([(x + 80 * s, y), (x + 160 * s, y - 50 * s), (x + 190 * s, y - 40 * s), (x + 150 * s, y - 10 * s), (x + 90 * s, y + 25 * s)], fill=c)
    d.polygon([(x - 80 * s, y + 10 * s), (x - 200 * s, y + 60 * s), (x - 250 * s, y + 40 * s), (x - 90 * s, y + 35 * s)], fill=c)


def m_robot(d, c, x=300, base=640, s=1.0, eye="#7fd4ff"):
    d.rounded_rectangle([x - 70 * s, base - 300 * s, x + 70 * s, base - 120 * s], radius=int(20 * s), fill=c)
    d.rounded_rectangle([x - 50 * s, base - 400 * s, x + 50 * s, base - 310 * s], radius=int(18 * s), fill=c)
    d.line([(x, base - 400 * s), (x, base - 440 * s)], fill=c, width=int(6 * s))
    d.ellipse([x - 10 * s, base - 455 * s, x + 10 * s, base - 435 * s], fill=c)
    d.rectangle([x - 60 * s, base - 120 * s, x - 25 * s, base], fill=c)
    d.rectangle([x + 25 * s, base - 120 * s, x + 60 * s, base], fill=c)
    d.rectangle([x - 110 * s, base - 290 * s, x - 78 * s, base - 160 * s], fill=c)
    d.rectangle([x + 78 * s, base - 290 * s, x + 110 * s, base - 160 * s], fill=c)
    ec = rgb(eye) + (255,)
    d.ellipse([x - 32 * s, base - 372 * s, x - 10 * s, base - 350 * s], fill=ec)
    d.ellipse([x + 10 * s, base - 372 * s, x + 32 * s, base - 350 * s], fill=ec)


def m_girl(d, c, x=200, base=650, s=1.0):
    d.ellipse([x - 16 * s, base - 140 * s, x + 16 * s, base - 108 * s], fill=c)
    d.polygon([(x - 12 * s, base - 108 * s), (x + 12 * s, base - 108 * s), (x + 36 * s, base - 30 * s), (x - 36 * s, base - 30 * s)], fill=c)
    d.rectangle([x - 14 * s, base - 30 * s, x - 6 * s, base], fill=c)
    d.rectangle([x + 6 * s, base - 30 * s, x + 14 * s, base], fill=c)


def m_frame(d, c, x=300, y=420, w=260, h=330, inner="#5b6f7a"):
    d.rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], fill=c)
    d.rectangle([x - w / 2 + 22, y - h / 2 + 22, x + w / 2 - 22, y + h / 2 - 22], fill=rgb(inner) + (255,))


def m_envelope(d, c, x=300, y=470, w=320, h=210, line="#c9a46b"):
    d.rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], fill=c)
    lc = rgb(line) + (255,)
    d.line([(x - w / 2, y - h / 2), (x, y + 10), (x + w / 2, y - h / 2)], fill=lc, width=5)
    d.ellipse([x - 22, y - 12, x + 22, y + 32], fill=(150, 30, 40, 255))


def m_ship(d, c, x=300, base=620, s=1.0):
    d.polygon([(x - 160 * s, base - 40 * s), (x + 160 * s, base - 40 * s), (x + 120 * s, base), (x - 120 * s, base)], fill=c)
    d.rectangle([x - 6 * s, base - 300 * s, x + 6 * s, base - 40 * s], fill=c)
    d.polygon([(x - 130 * s, base - 70 * s), (x - 10 * s, base - 280 * s), (x - 10 * s, base - 70 * s)], fill=c)
    d.polygon([(x + 10 * s, base - 70 * s), (x + 10 * s, base - 260 * s), (x + 110 * s, base - 70 * s)], fill=c)


def m_spires(d, c, base=640):
    for sx in (250, 350):
        d.rectangle([sx - 30, base - 380, sx + 30, base], fill=c)
        d.polygon([(sx - 32, base - 380), (sx, base - 520), (sx + 32, base - 380)], fill=c)
    d.rectangle([180, base - 200, 420, base], fill=c)


def m_beetle(d, c, x=300, y=460, s=1.0):
    d.ellipse([x - 90 * s, y - 130 * s, x + 90 * s, y + 130 * s], fill=c)
    d.ellipse([x - 50 * s, y - 185 * s, x + 50 * s, y - 105 * s], fill=c)
    for k in (-1, 1):
        for j, dy in enumerate((-70, 0, 70)):
            d.line([(x + k * 70 * s, y + dy * s), (x + k * 150 * s, y + (dy - 40 + j * 20) * s), (x + k * 190 * s, y + (dy + 20) * s)], fill=c, width=int(9 * s))
        d.line([(x + k * 20 * s, y - 180 * s), (x + k * 80 * s, y - 260 * s)], fill=c, width=int(7 * s))


def m_skull_book(d, c, x=300, y=470):
    d.polygon([(x - 180, y - 120), (x, y - 90), (x + 180, y - 120), (x + 180, y + 120), (x, y + 150), (x - 180, y + 120)], fill=c)


def m_fox(d, c, x=300, base=620, s=1.0):
    d.ellipse([x - 90 * s, base - 110 * s, x + 70 * s, base - 20 * s], fill=c)
    d.polygon([(x + 40 * s, base - 100 * s), (x + 130 * s, base - 150 * s), (x + 170 * s, base - 120 * s), (x + 80 * s, base - 70 * s)], fill=c)
    d.polygon([(x + 110 * s, base - 145 * s), (x + 115 * s, base - 190 * s), (x + 140 * s, base - 150 * s)], fill=c)
    d.polygon([(x - 80 * s, base - 70 * s), (x - 200 * s, base - 130 * s), (x - 170 * s, base - 50 * s)], fill=c)
    for lx in (-60, -30, 20, 45):
        d.rectangle([x + lx * s, base - 40 * s, x + (lx + 12) * s, base], fill=c)


def m_crow(d, c, x=330, y=260, s=1.0):
    d.ellipse([x - 50 * s, y - 25 * s, x + 50 * s, y + 25 * s], fill=c)
    d.ellipse([x + 30 * s, y - 45 * s, x + 70 * s, y - 5 * s], fill=c)
    d.polygon([(x + 65 * s, y - 30 * s), (x + 100 * s, y - 22 * s), (x + 65 * s, y - 15 * s)], fill=c)
    d.polygon([(x - 45 * s, y - 5 * s), (x - 110 * s, y + 10 * s), (x - 45 * s, y + 18 * s)], fill=c)


def m_branch(d, c):
    d.line([(-10, 330), (230, 290), (420, 300), (620, 250)], fill=c, width=16)
    d.line([(230, 290), (300, 220)], fill=c, width=9)


def m_piper(d, c, x=180, base=650, s=1.0):
    d.ellipse([x - 18 * s, base - 200 * s, x + 18 * s, base - 164 * s], fill=c)
    d.polygon([(x - 40 * s, base - 215 * s), (x + 30 * s, base - 225 * s), (x + 10 * s, base - 195 * s)], fill=c)
    d.polygon([(x - 20 * s, base - 165 * s), (x + 20 * s, base - 165 * s), (x + 55 * s, base - 30 * s), (x - 55 * s, base - 30 * s)], fill=c)
    d.line([(x + 10 * s, base - 160 * s), (x + 95 * s, base - 140 * s)], fill=c, width=int(6 * s))
    d.rectangle([x - 22 * s, base - 30 * s, x - 10 * s, base], fill=c)
    d.rectangle([x + 10 * s, base - 30 * s, x + 22 * s, base], fill=c)


def m_rats(d, c, rnd, n=14, base=660):
    for _ in range(n):
        x = rnd.uniform(230, 560)
        y = base - rnd.uniform(0, 30)
        d.ellipse([x - 16, y - 10, x + 16, y + 10], fill=c)
        d.ellipse([x + 10, y - 12, x + 24, y], fill=c)
        d.line([(x - 16, y), (x - 40, y + 6)], fill=c, width=2)


def m_figure_hat(d, c, x=300, base=650, s=1.0):
    d.ellipse([x - 20 * s, base - 250 * s, x + 20 * s, base - 210 * s], fill=c)
    d.rectangle([x - 45 * s, base - 262 * s, x + 45 * s, base - 252 * s], fill=c)
    d.rectangle([x - 25 * s, base - 300 * s, x + 25 * s, base - 255 * s], fill=c)
    d.polygon([(x - 30 * s, base - 210 * s), (x + 30 * s, base - 210 * s), (x + 60 * s, base), (x - 60 * s, base)], fill=c)
    d.rectangle([x - 80 * s, base - 130 * s, x - 40 * s, base - 70 * s], fill=c)


def m_poodle_fire(d, c):
    d.polygon([(220, 650), (300, 330), (380, 650)], fill=c)


def m_lantern_clock(d, c, x=300, y=430):
    d.polygon([(x - 120, y - 110), (x, y - 210), (x + 120, y - 110)], fill=c)
    d.rectangle([x - 100, y - 110, x + 100, y + 120], fill=c)
    d.line([(x - 40, y + 120), (x - 40, y + 230)], fill=c, width=4)
    d.line([(x + 40, y + 120), (x + 40, y + 260)], fill=c, width=4)
    d.ellipse([x - 55, y + 220, x - 25, y + 250], fill=c)
    d.ellipse([x + 25, y + 250, x + 55, y + 280], fill=c)


# ---- one picture per book ---------------------------------------------------------------------

def scene(slug, rnd):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    s = slug.removeprefix("de-")
    if s == "mein-neues-leben-in-berlin":
        sky(img, "#f7b267", "#f4845f")
        glow(img, 430, 330, 60, "#fff1c1")
        city(img, rnd, 640, "#3d2c4a", "#ffd88a", hmin=60, hmax=180, spires=((300, 430, 26),))
        shape(img, lambda d, c: (d.ellipse([268, 330, 332, 394], fill=c)), "#3d2c4a")
        hills(img, 700, 8, "#2a1f36")
    elif s == "die-katze-von-frau-weber":
        sky(img, "#a7d3f0", "#e8f4f8")
        glow(img, 470, 150, 45, "#fff8d6")
        hills(img, 560, 25, "#7fb069", freq=1.1)
        shape(img, lambda d, c: d.rectangle([270, 160, 300, 640], fill=c), "#5b3a29")
        shape(img, lambda d, c: (d.ellipse([140, 90, 430, 330], fill=c), d.ellipse([200, 180, 470, 380], fill=c)), "#3f7d3a")
        shape(img, lambda d, c: m_cat(d, c, 330, 300, 0.55), "#f8f8f8")
        shape(img, lambda d, c: d.polygon([(330 - 26, 300 - 95), (330 - 22, 300 - 130), (330 - 4, 300 - 108)], fill=c), "#111111")
        hills(img, 650, 10, "#5c8f4a")
    elif s == "das-cafe-an-der-ecke":
        sky(img, "#2b2d42", "#8d99ae")
        shape(img, lambda d, c: d.rectangle([60, 120, 540, 640], fill=c), "#d9a86c")
        shape(img, lambda d, c: d.rectangle([90, 150, 510, 600], fill=c), "#3a2e2a")
        shape(img, lambda d, c: [d.line([(x, 150), (x, 600)], fill=c, width=8) for x in (230, 370)], "#d9a86c")
        glow(img, 300, 250, 18, "#ffd27a", 0.8)
        shape(img, lambda d, c: m_cup(d, c, 300, 560, 0.9), "#f2e9e4")
        shape(img, lambda d, c: m_steam(d, c, 300, 390), "#f2e9e4", 170)
        for _ in range(90):
            x, y = rnd.uniform(0, W), rnd.uniform(0, 700)
            shape(img, lambda d, c, x=x, y=y: d.line([(x, y), (x - 4, y + 18)], fill=c, width=2), "#c9d6ea", 110)
    elif s == "ein-wochenende-in-muenchen":
        sky(img, "#7ec8e3", "#d6f0ff")
        mountains(img, rnd, 520, 230, "#9fb8d0")
        mountains(img, rnd, 520, 120, "#e9f1f7", alpha=160)
        city(img, rnd, 680, "#6b3e26", "#ffe3a3", hmin=60, hmax=140)
        shape(img, lambda d, c: [(d.rectangle([sx - 30, 300, sx + 30, 700], fill=c), d.ellipse([sx - 34, 250, sx + 34, 330], fill=c)) for sx in (250, 350)], "#5a311d")
        shape(img, lambda d, c: [d.ellipse([sx - 12, 225, sx + 12, 260], fill=c) for sx in (250, 350)], "#3f7d5a")
    elif s == "der-verlorene-schluessel":
        sky(img, "#264653", "#2a9d8f")
        glow(img, 300, 470, 120, "#e9c46a", 0.4)
        shape(img, lambda d, c: m_key(d, c, 270, 470, 1.1), "#f4a261")
        shape(img, lambda d, c: m_crow(d, c, 400, 260, 1.2), "#9be564")
        shape(img, lambda d, c: d.polygon([(400 + 65 * 1.2, 260 - 30 * 1.2), (400 + 100 * 1.2, 260 - 22 * 1.2), (400 + 65 * 1.2, 260 - 15 * 1.2)], fill=c), "#f4d35e")
    elif s == "briefe-aus-wien":
        sky(img, "#f6e7d8", "#e8cfc0")
        city(img, rnd, 700, "#c7a68d", "#fff3d6", hmin=120, hmax=260, spires=((300, 600, 40),))
        shape(img, lambda d, c: m_envelope(d, c, 300, 470, 340, 220), "#fffaf2")
        shape(img, lambda d, c: [d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=c) for x, y in ((120, 140), (480, 220), (90, 330), (520, 120))], "#c0392b", 200)
    elif s == "rotkaeppchen-und-andere-maerchen":
        sky(img, "#1b4332", "#40916c")
        forest(img, rnd, 520, "#081c15", n=30, hmin=220, hmax=420)
        shape(img, lambda d, c: d.polygon([(260, 700), (300, 560), (340, 700)], fill=c), "#d00000")
        shape(img, lambda d, c: d.ellipse([284, 540, 316, 572], fill=c), "#f1c27d")
        shape(img, lambda d, c: d.polygon([(278, 560), (300, 520), (322, 560)], fill=c), "#d00000")
        shape(img, lambda d, c: (d.ellipse([400, 600, 520, 660], fill=c), d.polygon([(500, 610), (560, 560), (560, 620)], fill=c), d.polygon([(410, 625), (340, 600), (360, 650)], fill=c)), "#2b2b2b")
        glow(img, 545, 588, 4, "#ffe066", 0.9)
    elif s == "schneewittchen-und-andere-maerchen":
        sky(img, "#22223b", "#4a4e69")
        stars(img, rnd, 80, 0.4)
        snow(img, rnd, 200)
        hills(img, 640, 20, "#f2e9e4")
        glow(img, 300, 450, 120, "#c9184a", 0.25)
        shape(img, lambda d, c: d.ellipse([200, 330, 400, 540], fill=c), "#c9184a")
        shape(img, lambda d, c: (d.line([(300, 340), (310, 290)], fill=c, width=10), d.ellipse([310, 285, 370, 315], fill=(46, 125, 50, 255))), "#5b3a29")
        shape(img, lambda d, c: d.ellipse([235, 370, 275, 420], fill=c), "#ffffff", 120)
    elif s == "das-geheimnis-im-zug":
        sky(img, "#0d1b2a", "#415a77")
        stars(img, rnd, 60, 0.35)
        glow(img, 470, 160, 36, "#e0e1dd")
        mountains(img, rnd, 560, 120, "#1b263b")
        shape(img, lambda d, c: m_train(d, c, 640), "#9d0208")
        shape(img, lambda d, c: m_figure_hat(d, c, 210, 585, 0.3), "#1b1b1b")
    elif s == "lara-und-der-drache":
        sky(img, "#ff9f1c", "#ffbf69")
        mountains(img, rnd, 600, 330, "#7d4f50")
        mountains(img, rnd, 650, 160, "#4a2c2a")
        shape(img, lambda d, c: m_dragon(d, c, 340, 300, 0.9), "#2d6a4f")
        shape(img, lambda d, c: m_girl(d, c, 160, 660, 0.8), "#1b1b1b")
        fog(img, rnd, 230, 300, "#ffffff", 90, 4)
    elif s == "die-insel-im-nebel":
        sky(img, "#adb5bd", "#dee2e6")
        water(img, rnd, 560, "#5c677d", "#c5cbd3")
        shape(img, lambda d, c: d.ellipse([280, 520, 620, 600], fill=c), "#6c757d")
        shape(img, lambda d, c: m_lighthouse(d, c, 450, 560, 0.9), "#495057")
        shape(img, lambda d, c: (d.polygon([(120, 650), (220, 650), (200, 672), (140, 672)], fill=c)), "#343a40")
        fog(img, rnd, 380, 600, "#ffffff", 170, 9)
    elif s == "der-roboter-der-traeumen-wollte":
        sky(img, "#03045e", "#0077b6")
        stars(img, rnd, 100, 0.5)
        glow(img, 300, 200, 50, "#caf0f8", 0.5)
        water(img, rnd, 600, "#023e8a", "#90e0ef")
        hills(img, 690, 10, "#e9d8a6")
        shape(img, lambda d, c: m_robot(d, c, 300, 700, 0.9), "#adb5bd")
    elif s == "fabeln-und-weisheiten":
        sky(img, "#fefae0", "#e9edc9")
        glow(img, 430, 170, 55, "#ffffff")
        hills(img, 600, 25, "#ccd5ae", freq=1.6)
        shape(img, m_branch, "#6b4f3a")
        shape(img, lambda d, c: m_crow(d, c, 300, 245, 1.0), "#1b1b1b")
        shape(img, lambda d, c: d.rectangle([370, 230, 392, 248], fill=c), "#f6bd60")
        shape(img, lambda d, c: m_fox(d, c, 280, 680, 1.0), "#bc6c25")
    elif s == "das-haus-am-see":
        sky(img, "#10002b", "#3c096c")
        stars(img, rnd, 120, 0.45)
        glow(img, 430, 180, 40, "#e0aaff", 0.5)
        forest(img, rnd, 520, "#0b0014", n=40, hmin=90, hmax=200)
        shape(img, lambda d, c: m_tower_house(d, c, 300, 520, 0.8), "#0b0014")
        water(img, rnd, 540, "#240046", "#9d4edd")
        reflection(img, 430, 540, 90, "#e0aaff")
    elif s == "nachts-im-schwarzwald":
        sky(img, "#001219", "#0a3d3f")
        stars(img, rnd, 80, 0.35)
        forest(img, rnd, 560, "#001219", n=46, hmin=160, hmax=380)
        shape(img, lambda d, c: m_house(d, c, 300, 680, 0.9, "#ffb703"), "#02090c")
        glow(img, 300, 650, 10, "#ffb703", 0.7)
        fog(img, rnd, 560, 720, "#94d2bd", 70, 5)
        shape(img, lambda d, c: [d.ellipse([x - 16, 160 - 16, x + 16, 160 + 16], fill=c) for x in (265, 300, 335)], "#d62828")
        shape(img, lambda d, c: d.ellipse([240, 170, 360, 200], fill=c), "#111111")
    elif s == "mord-im-museum":
        sky(img, "#212529", "#343a40")
        glow(img, 300, 140, 30, "#fff3bf", 0.35)
        shape(img, lambda d, c: d.polygon([(220, 140), (380, 140), (480, 760), (120, 760)], fill=c), "#fff3bf", 40, 20)
        shape(img, lambda d, c: m_frame(d, c, 300, 420, 280, 360, "#adb5bd"), "#b08d57")
        fog(img, rnd, 380, 520, "#f8f9fa", 150, 5)
        shape(img, lambda d, c: (d.polygon([(250, 520), (360, 520), (330, 470), (290, 460)], fill=c), m_figure_hat(d, c, 300, 520, 0.22)), "#495057")
    elif s == "der-schatz-der-hanse":
        sky(img, "#bc6c25", "#fefae0")
        water(img, rnd, 620, "#283618", "#dda15e")
        shape(img, lambda d, c: m_spires(d, c, 620), "#6f1d1b")
        shape(img, lambda d, c: m_ship(d, c, 460, 690, 0.55), "#432818")
        glow(img, 120, 210, 40, "#fff1c1", 0.5)
    elif s == "der-rattenfaenger-von-hameln-und-andere-sagen":
        sky(img, "#ffb4a2", "#e5989b")
        city(img, rnd, 600, "#6d6875", "#ffe5d9", hmin=110, hmax=220, spires=((470, 420, 30),))
        hills(img, 650, 8, "#4a4453")
        shape(img, lambda d, c: m_piper(d, c, 160, 680, 1.4), "#2b2d42")
        shape(img, lambda d, c: (d.ellipse([140, 365, 190, 385], fill=(230, 57, 70, 255))), "#2b2d42")
        shape(img, lambda d, c: m_rats(d, c, rnd, 16, 690), "#2b2d42")
    elif s == "die-verwandlung-nacherzaehlt":
        sky(img, "#d4a373", "#faedcd")
        shape(img, lambda d, c: (d.rectangle([380, 110, 540, 330], fill=c), d.line([(460, 110), (460, 330)], fill=(212, 163, 115, 255), width=8)), "#a3b18a")
        shape(img, lambda d, c: d.rectangle([0, 620, W, H], fill=c), "#6b4f3a")
        shape(img, lambda d, c: m_beetle(d, c, 280, 450, 1.05), "#3d2b1f")
        glow(img, 340, 420, 14, "#bc4749", 0.3)
    elif s == "faust-nacherzaehlt":
        sky(img, "#1a0f0f", "#5c0a0a")
        glow(img, 300, 560, 110, "#ff6d00", 0.55)
        shape(img, lambda d, c: [d.polygon([(x, 700), (x + 30, 430 + (x % 70)), (x + 60, 700)], fill=c) for x in range(150, 420, 45)], "#ff9e00", 210, 3)
        shape(img, lambda d, c: m_lantern_clock(d, c, 300, 260) if False else d.rectangle([0, 690, W, H], fill=c), "#120808")
        shape(img, lambda d, c: (d.ellipse([255, 170, 345, 260], fill=c), d.polygon([(240, 200), (250, 120), (285, 180)], fill=c), d.polygon([(360, 200), (350, 120), (315, 180)], fill=c), d.polygon([(255, 240), (345, 240), (300, 320)], fill=c)), "#0a0505")
        stars(img, rnd, 40, 0.25)
    else:
        sky(img, "#333333", "#777777")
    return img


def finish(img, rnd):
    # Grain and a soft vignette, so the flat shapes read more like a painted picture.
    noise = Image.effect_noise((W, H), 22).convert("L")
    grain = Image.merge("RGBA", (noise, noise, noise, Image.new("L", (W, H), 22)))
    img.alpha_composite(grain)
    vignette = Image.new("L", (W, H), 0)
    vd = ImageDraw.Draw(vignette)
    for i in range(60):
        a = int(160 * (i / 60) ** 2)
        vd.rectangle([i * 3, i * 4, W - i * 3, H - i * 4], outline=255 - a)
    vignette = vignette.filter(ImageFilter.GaussianBlur(40))
    dark = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    img.paste(dark, (0, 0), Image.eval(vignette, lambda v: int(v * 0.45)))
    return img


def wrap(draw, text, font, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if draw.textlength(trial, font=font) <= width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def title_box(img, title, author):
    d = ImageDraw.Draw(img)
    box_w = W - 44
    size = 48
    while True:
        font = ImageFont.truetype(BOLD, size)
        lines = wrap(d, title.upper(), font, box_w - 50)
        if len(lines) <= 3 or size <= 30:
            break
        size -= 2
    afont = ImageFont.truetype(BOLD, 22)
    line_h = int(size * 1.08)
    box_h = 46 + line_h * len(lines) + 22 + 30
    top = H - 22 - box_h
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(overlay).rectangle([22, top, W - 22, H - 22], fill=(20, 16, 14, 215))
    img.alpha_composite(overlay)
    d = ImageDraw.Draw(img)
    y = top + 26
    for line in lines:
        d.text((W / 2, y), line, font=font, fill=(255, 255, 255), anchor="ma")
        y += line_h
    d.text((W / 2, y + 14), author.upper(), font=afont, fill=(255, 255, 255), anchor="ma")


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    for book in data["books"]:
        rnd = random.Random(book["slug"])
        Image.effect_noise  # noqa: B018 (Pillow feature check)
        img = scene(book["slug"], rnd)
        img = finish(img, rnd)
        title_box(img, book["title"], book["author"])
        img.convert("RGB").save(OUT / f"{book['slug']}.webp", "WEBP", quality=82, method=6)
        print(book["slug"])


if __name__ == "__main__":
    main()
