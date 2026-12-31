"""Draws cards in the common French style. All shapes come from this file; letters come from free fonts (docs/assets.md).
A deck is a dict of numbers picked at random, so no two made-up decks look the same. Units are millimetres."""
import functools
import glob
import os

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
SUITS = "shdc"
S = 8  # texture pixels per millimetre
HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = sorted(
    f for f in glob.glob(f"{HERE}/node_modules/@fontsource/*/files/*latin-*-normal.woff2")
    if "latin-ext" not in f and f.split("-")[-2] in ("400", "500", "600", "700", "900")
)
# Letter shapes never seen in training, for the measurement.
HELD_OUT = ("zilla-slab", "libre-baskerville", "antonio", "noto-serif")
TRAIN_FONTS = [f for f in FONTS if not any(h in f for h in HELD_OUT)]
TEST_FONTS = [f for f in FONTS if any(h in f for h in HELD_OUT)]

# The deck that is played with (V.G. Gold-111), measured from a photo: middle and half size (mm) of rank + suit; the J sits further out.
V_MARK = {"A": (8.2, 14.1, 3.0, 9.1), "J": (6.6, 14.1, 3.0, 9.1)}


@functools.lru_cache(maxsize=4096)
def glyph(font, text):
    """Tight mask of the text at a large size."""
    f = ImageFont.truetype(font, 160)
    l, t, r, b = f.getbbox(text)
    im = Image.new("L", (r - l + 8, b - t + 8), 0)
    ImageDraw.Draw(im).text((4 - l, 4 - t), text, font=f, fill=255)
    a = np.asarray(im)
    ys, xs = np.where(a > 40)
    return a[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


@functools.lru_cache(maxsize=512)
def suit_mask(suit, v):
    """Tight mask of a suit sign, v = shape variant 0..5; from 6 on (to LONG) spades and clubs stand on a long thin foot, as on most real decks."""
    n = 192
    m = np.zeros((n, n), np.uint8)
    k = (v % 3 - 1) * 0.06
    long = np.random.default_rng(v) if v > 5 else None
    P = lambda pts: np.array([[(x + 1) * n / 2, (y + 1) * n / 2] for x, y in pts], np.int32)
    disc = lambda x, y, r: cv2.circle(m, tuple(P([(x, y)])[0].tolist()), int(r * n / 2), 255, -1)
    t = np.linspace(0, 1, 24)
    curve = lambda a, b, c: [((1 - s) ** 2 * a[0] + 2 * s * (1 - s) * b[0] + s * s * c[0], (1 - s) ** 2 * a[1] + 2 * s * (1 - s) * b[1] + s * s * c[1]) for s in t]
    if suit == "d":
        w, c = 0.74 + k, 0.36 + 0.05 * (v % 2)
        pts = [(0, -0.98), (w, 0), (0, 0.98), (-w, 0)]
        out = []
        for i in range(4):
            a, b = pts[i], pts[(i + 1) % 4]
            out += curve(a, ((a[0] + b[0]) * (c + 0.1), (a[1] + b[1]) * (c + 0.1)), b)
        cv2.fillPoly(m, [P(out)], 255)
    elif suit in "hs":
        r = 0.47 + k / 2
        disc(-0.46, -0.42, r)
        disc(0.46, -0.42, r)
        half = curve((0.46 + r * 0.98, -0.32), (0.62 + k, 0.3), (0, 0.95))
        cv2.fillPoly(m, [P([(0, -0.35)] + half + [(-x, y) for x, y in half[::-1]])], 255)
        if suit == "s":
            m = cv2.flip(m, 0)
            m = np.roll(m, -int(n * 0.03), 0)
            foot = curve((0.06, 0.2), (0.08, 0.8), (0.34 + k, 0.97))
            if long:
                ys = np.where(m.any(1))[0]
                body = cv2.resize(m[ys[0] : ys[-1] + 1], (n, int(n * long.uniform(0.7, 0.86))), interpolation=cv2.INTER_AREA)
                m[:] = 0
                m[2 : 2 + len(body)] = np.where(body > 127, 255, 0)
                foot = curve((long.uniform(0.03, 0.09), 0.1), (long.uniform(0.04, 0.14), 0.7), (long.uniform(0.14, 0.34), 0.97))
            cv2.fillPoly(m, [P(foot + [(-x, y) for x, y in foot[::-1]])], 255)
    else:
        r = 0.43 + k / 2
        disc(0, -0.5, r)
        disc(-0.5, 0.2, r)
        disc(0.5, 0.2, r)
        disc(0, 0.0, 0.25)
        foot = curve((0.06, 0.0), (0.08, 0.8), (0.34 + k, 0.97))
        if long:
            foot = curve((long.uniform(0.03, 0.09), 0.0), (long.uniform(0.04, 0.14), 0.7), (long.uniform(0.14, 0.34), 0.97))
        cv2.fillPoly(m, [P(foot + [(-x, y) for x, y in foot[::-1]])], 255)
    ys, xs = np.where(m)
    return m[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]

LONG = 30


def new_deck(rng, fonts):
    big = rng.random() < 0.35  # large marks, common on plastic decks
    rh = rng.uniform(9.5, 15) if big else rng.uniform(6.2, 9.5)
    red = np.array([rng.uniform(165, 225), rng.uniform(10, 50), rng.uniform(15, 60)])
    dark = rng.uniform(8, 45)
    return dict(
        W=rng.choice([63.0, 63.0, 57.5]), H=88.5, font=fonts[rng.integers(len(fonts))],
        rh=rh, rw=rh * rng.uniform(0.5, 0.85), sh=rh * rng.uniform(0.5, 0.85), gap=rng.uniform(0.6, 2.2),
        cx=rng.uniform(4.3, 5.8) + (rh - 7) * 0.32, top=rng.uniform(3.0, 5.5), weight=int(rng.integers(-1, 3)),
        red=red, black=np.array([dark, dark, dark * rng.uniform(1, 1.3)]), paper=rng.uniform([238, 236, 226], [255, 254, 250]),
        four=rng.random() < 0.15, variant=int(rng.integers(6)), pip=rng.uniform(11, 17), face=int(rng.integers(1 << 30)), frame=rng.random() < 0.7,
    )


def paint(tex, mask, cx, cy, h, w, color, flip=False):
    """Puts a tight mask, sized h x w mm, with its centre at cx, cy."""
    m = cv2.resize(mask, (max(2, round(w * S)), max(2, round(h * S))), interpolation=cv2.INTER_AREA)
    if flip:
        m = m[::-1]
    y, x = round(cy * S) - m.shape[0] // 2, round(cx * S) - m.shape[1] // 2
    y0, x0 = max(0, y), max(0, x)
    m = m[y0 - y : tex.shape[0] - y, x0 - x : tex.shape[1] - x]
    if not m.size:
        return
    a = (m / 255.0)[..., None].astype(np.float32)
    part = tex[y0 : y0 + m.shape[0], x0 : x0 + m.shape[1]]
    part[:] = part * (1 - a) + np.asarray(color, np.float32) * a


PIPS = {  # x, y as parts of the pip field
    "A": [(1, 0.5)], "2": [(1, 0), (1, 1)], "3": [(1, 0), (1, 0.5), (1, 1)], "4": [(0, 0), (2, 0), (0, 1), (2, 1)],
    "5": [(0, 0), (2, 0), (1, 0.5), (0, 1), (2, 1)], "6": [(0, 0), (2, 0), (0, 0.5), (2, 0.5), (0, 1), (2, 1)],
    "7": [(0, 0), (2, 0), (1, 0.25), (0, 0.5), (2, 0.5), (0, 1), (2, 1)],
    "8": [(0, 0), (2, 0), (1, 0.25), (0, 0.5), (2, 0.5), (1, 0.75), (0, 1), (2, 1)],
    "9": [(0, 0), (2, 0), (0, 1 / 3), (2, 1 / 3), (1, 0.5), (0, 2 / 3), (2, 2 / 3), (0, 1), (2, 1)],
    "10": [(0, 0), (2, 0), (1, 1 / 6), (0, 1 / 3), (2, 1 / 3), (0, 2 / 3), (2, 2 / 3), (1, 5 / 6), (0, 1), (2, 1)],
}


def court(tex, d, rank, suit, edge=0.2, top=0.12):
    """A made-up court picture: coloured shapes, the same turned upside down. Not a copy of any real deck."""
    r = np.random.default_rng((d["face"], RANKS.index(rank), SUITS.index(suit)))
    W, H = d["W"], d["H"]
    x0, y0 = W * edge, H * top
    w, h = round((W - 2 * x0) * S), round((H / 2 - y0) * S)
    p = np.full((h, w, 3), d["paper"], np.float32)
    colors = [d["red"], d["black"], (235, 190, 40), (40, 70, 150), (245, 225, 200), d["paper"]]
    for _ in range(26):
        c = tuple(float(v) for v in colors[r.integers(len(colors))])
        q = (r.uniform(0, 1, (r.integers(3, 6), 2)) * 0.45 + r.uniform(-0.1, 0.65, 2)) * (w, h)
        if r.random() < 0.5:
            cv2.fillPoly(p, [q.astype(np.int32)], c, cv2.LINE_AA)
        else:
            cv2.polylines(p, [q.astype(np.int32)], bool(r.random() < 0.5), c, int(r.integers(2, 12)), cv2.LINE_AA)
    cv2.circle(p, (w // 2, int(h * 0.38)), int(h * 0.2), (245, 225, 205), -1, cv2.LINE_AA)
    cv2.circle(p, (w // 2, int(h * 0.38)), int(h * 0.2), tuple(float(v) for v in d["black"]), 3, cv2.LINE_AA)
    a, b = round(y0 * S), round(x0 * S)
    tex[a : a + h, b : b + w] = p
    paint(tex, suit_mask(suit, d["variant"]), W * 0.27, H * 0.2, 9, 8.5, d["red"] if suit in "hd" else d["black"])
    full = tex[::-1, ::-1].copy()
    tex[tex.shape[0] // 2 :] = full[tex.shape[0] // 2 :]
    if d["frame"]:
        cv2.rectangle(tex, (b, a), (b + w, tex.shape[0] - a), (40, 60, 130), 3, cv2.LINE_AA)


def draw_card(d, rank, suit):
    """Texture (RGB float) and its marks: centre x, y, half width, half height (mm), pointing up (True) or down."""
    W, H = d["W"], d["H"]
    tex = np.empty((round(H * S), round(W * S), 3), np.float32)
    tex[:] = d["paper"]
    color = d["red"] if suit in "hd" else d["black"]
    pip = suit_mask(suit, d["variant"])
    if rank in "JQK":
        court(tex, d, rank, suit)
    else:
        size = d["pip"] * (2.0 if rank == "A" else 1)
        for col, row in PIPS[rank]:
            y = H * 0.19 + row * H * 0.62
            paint(tex, pip, W * (0.3 + 0.2 * col), y, size * 1.05, size * 0.95, color, row > 0.5)
    g = glyph(d["font"], rank)
    if d["weight"]:
        k = np.ones((abs(d["weight"]) * 2 + 1,) * 2, np.uint8)
        g = cv2.dilate(np.pad(g, 6), k) if d["weight"] > 0 else cv2.erode(np.pad(g, 6), k)
        g = g[max(0, 6 - d["weight"]) : -max(1, 6 - d["weight"]), max(0, 6 - d["weight"]) : -max(1, 6 - d["weight"])]
    natural = g.shape[1] / g.shape[0]
    rw = min(d["rw"] * (1.25 if rank == "10" else 1), max(natural * d["rh"], d["rw"] * 0.7))
    sh, rh, cx, top = d["sh"], d["rh"], d["cx"], d["top"]
    cx = max(cx, rw / 2 + 1.2)
    total = rh + d["gap"] + sh
    for x in [cx, W - cx] if d["four"] else [cx]:
        pad = tex[: round((top + total + 0.6) * S), round((x - rw / 2 - 0.8) * S) : round((x + rw / 2 + 0.8) * S)]
        pad[:] = d["paper"]
        pad = tex[::-1, ::-1][: round((top + total + 0.6) * S), round((x - rw / 2 - 0.8) * S) : round((x + rw / 2 + 0.8) * S)]
        pad[:] = d["paper"]
        for t in (tex, tex[::-1, ::-1]):
            paint(t, g, x, top + rh / 2, rh, rw, color)
            paint(t, pip, x, top + rh + d["gap"] + sh / 2, sh, sh * 0.95, color)
    hw, hh, cy = max(rw, sh * 0.95) / 2, total / 2, top + total / 2
    marks = [(cx, cy, hw, hh, True), (W - cx, H - cy, hw, hh, False)]
    if d["four"]:
        marks += [(W - cx, cy, hw, hh, True), (cx, H - cy, hw, hh, False)]
    return tex, marks


# ---- the deck that is played with, drawn after a photo of it: thin letters of even width, the A, J, Q, K on slabs, a small suit with
# a gap under it, big pips close beside, a small red stamp under one of the two marks, speckled ink, glare. Letters: our own strokes.
def arc(cx, cy, rx, ry, a, b):
    return [(cx + rx * np.cos(t), cy + ry * np.sin(t)) for t in np.radians(np.linspace(a, b, 24))]


STROKES = {  # lines in a box of 1 x 1
    "A": [[(0.14, 0.95), (0.5, 0.05), (0.86, 0.95)], [(0.28, 0.66), (0.72, 0.66)], [(0, 0.95), (0.32, 0.95)], [(0.68, 0.95), (1, 0.95)]],
    "2": [arc(0.5, 0.31, 0.44, 0.27, -170, 20) + [(0.06, 0.94), (0.96, 0.94), (0.97, 0.86)]],
    "3": [[(0.08, 0.18), (0.08, 0.06), (0.92, 0.06), (0.42, 0.42)] + arc(0.46, 0.68, 0.48, 0.27, -90, 155)],
    "4": [[(0.72, 0.96), (0.72, 0.05), (0.04, 0.7), (1, 0.7)]],
    "5": [[(0.88, 0.05), (0.16, 0.05), (0.12, 0.45)] + arc(0.46, 0.67, 0.48, 0.28, -130, 150)],
    "6": [arc(0.5, 0.68, 0.44, 0.27, 0, 360), arc(0.55, 0.6, 0.5, 0.55, 170, 305)],
    "7": [[(0.05, 0.2), (0.05, 0.06), (0.95, 0.06), (0.4, 0.96)]],
    "8": [arc(0.5, 0.26, 0.37, 0.21, 0, 360), arc(0.5, 0.71, 0.45, 0.24, 0, 360)],
    "9": [arc(0.5, 0.32, 0.44, 0.27, 0, 360), arc(0.45, 0.4, 0.5, 0.55, -10, 125)],
    "10": [[(0.02, 0.18), (0.15, 0.05), (0.15, 0.95)], arc(0.68, 0.5, 0.29, 0.45, 0, 360)],
    "J": [[(0.3, 0.05), (1, 0.05)], [(0.7, 0.05), (0.7, 0.68)] + arc(0.37, 0.7, 0.33, 0.25, 0, 175)],
    "Q": [arc(0.5, 0.48, 0.44, 0.43, 0, 360), [(0.5, 0.7), (0.95, 0.97)]],
    "K": [[(0.2, 0.05), (0.2, 0.95)], [(0.85, 0.05), (0.22, 0.6)], [(0.42, 0.42), (0.85, 0.95)], [(0.02, 0.05), (0.38, 0.05)], [(0.02, 0.95), (0.38, 0.95)], [(0.66, 0.05), (1, 0.05)], [(0.68, 0.95), (1, 0.95)]],
}


def v_deck(rng, fonts):
    d = new_deck(rng, fonts)
    slab = [f for f in fonts if any(n in f for n in ("slab", "courier", "typewriter", "mono"))] or fonts
    rh = rng.uniform(7.8, 9.4)
    d.update(W=63.0, v=True, font=slab[rng.integers(len(slab))] if rng.random() < 0.25 else None, stroke=rng.uniform(0.8, 1.35), rh=rh, rw=rng.uniform(5.0, 6.4),
             sh=rng.uniform(5.8, 7.0), gap=rng.uniform(2.0, 3.4), cx=rng.uniform(7.6, 8.8), top=rng.uniform(4.2, 5.8), four=False, variant=int(rng.integers(6, LONG)),
             pip=rng.uniform(12.5, 15), stamp=rng.uniform(0.4, 1), speck=rng.uniform(0, 0.3) if rng.random() < 0.8 else 0, paper=rng.uniform([222, 228, 222], [246, 250, 248]))
    return d


def v_card(d, rank, suit, rng):
    W, H = d["W"], d["H"]
    ink = np.zeros((round(H * S), round(W * S), 3), np.float32)
    ink[:] = d["paper"]
    color, sign = d["red"] if suit in "hd" else d["black"], suit_mask(suit, d["variant"])
    cx = d["cx"] - (1.6 if rank in "JQK" else 0)
    if rank in "JQK":
        court(ink, dict(d, frame=True), rank, suit, 0.165, 0.1)
    else:
        for col, row in PIPS[rank]:
            big = rng.uniform(2, 2.8) if rank == "A" and suit == "s" else 1.08 if rank == "A" else 1
            paint(ink, sign, W * (0.29 + 0.21 * col), H * 0.19 + row * H * 0.62, d["pip"] * big, d["pip"] * big * (0.95 if suit == "c" else 0.85), color, row > 0.5)
    if d["font"]:
        g = glyph(d["font"], rank)
    else:
        w, h, t = d["rw"] * 24, d["rh"] * 24, d["stroke"] * 24
        g = np.zeros((round(h), round(w)), np.uint8)
        for l in STROKES[rank]:
            p = np.array([(t / 2 + x * (w - t), t / 2 + (y - 0.05) / 0.9 * (h - t)) for x, y in l])
            cv2.polylines(g, [p.astype(np.int32)], False, 255, round(t), cv2.LINE_AA)
    rh, sh, top = d["rh"], d["sh"], d["top"]
    rw = d["rw"] * (1.2 if rank == "10" else 1)
    stamp = rng.random() < d["stamp"]
    ends = [stamp and rng.random() < 0.6]
    ends.append(stamp and not ends[0])
    for t, stamped in zip((ink, ink[::-1, ::-1]), ends):
        paint(t, g, cx, top + rh / 2, rh, rw, color)
        paint(t, sign, cx, top + rh + d["gap"] + sh / 2, sh, sh * 0.88, color)
        if stamped:
            s = np.zeros((96, 100), np.uint8)
            cv2.rectangle(s, (3, 3), (96, 92), 150, 4)
            cv2.polylines(s, [(rng.uniform(0.15, 0.85, (14, 2)) * (100, 96)).astype(np.int32)], False, 190, 7, cv2.LINE_AA)
            s = np.maximum(s, cv2.resize(suit_mask("h", 0), (100, 96)) // 2)
            paint(t, s, cx + rng.uniform(1, 2.5), top + rh + d["gap"] + sh + rng.uniform(2.2, 3.4), 3.6, 3.8, (190, 45, 50))
    if d["speck"]:  # the ink is worn, or shines in grains
        n = cv2.GaussianBlur(rng.normal(0, 1, ink.shape[:2]).astype(np.float32), (0, 0), rng.uniform(0.8, 1.8))
        a = np.clip((n - np.quantile(n[::4, ::4], 1 - d["speck"])) / n.std() * 2, 0, 1)[..., None] * rng.uniform(0.4, 1)
        ink = ink * (1 - a) + np.asarray(d["paper"], np.float32) * a
    if rng.random() < 0.35:  # glare that washes the marks out
        f = cv2.resize(rng.uniform(-0.4, 1, (3, 2)).astype(np.float32), ink.shape[1::-1], interpolation=cv2.INTER_CUBIC).clip(0, 1)[..., None] * rng.uniform(0.3, 0.75)
        ink = ink * (1 - f) + 245 * f
    ink = ink + cv2.resize(rng.normal(0, rng.uniform(0, 7), (ink.shape[0] // 3, ink.shape[1] // 3)).astype(np.float32), ink.shape[1::-1])[..., None]
    total = rh + d["gap"] + sh
    hw = max(rw, sh * 0.88) / 2
    return ink, [(cx, top + total / 2, hw, total / 2, True), (W - cx, H - top - total / 2, hw, total / 2, False)]


if __name__ == "__main__":
    import sys
    rng = np.random.default_rng(3)
    rows = []
    for i in range(6):
        d = v_deck(rng, FONTS) if i % 3 else new_deck(rng, FONTS)
        d["W"] = 63.0
        rows.append(np.hstack([np.pad((v_card(d, RANKS[(i * 8 + j) % 13], SUITS[(i + j) % 4], rng) if i % 3 else draw_card(d, RANKS[rng.integers(13)], SUITS[rng.integers(4)]))[0], ((9, 9), (9, 9), (0, 0)))[::2, ::2] for j in range(8)]))
    cv2.imwrite(sys.argv[1], np.vstack(rows)[..., ::-1])
