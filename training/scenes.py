"""Made-up camera frames: 2 or 3 cards fanned in a hand, or lying open on a table.
make(rng, kind, fonts) gives one 768 x 1024 RGB frame, its marks and its cards.
python scenes.py <out folder> <count> <seed> [photos|played]   writes training frames (jpg) and one labels.json per run;
with "photos" two thirds of the cards come from the owner's deck (deck.py); with "played" a quarter are the real cards out of
photos of a table (real.py, without the held-out ones) and most others are drawn like them (v_deck)."""
import json
import os
import pickle
import sys

import cv2
import numpy as np

from cards import LONG, RANKS, S, SUITS, TRAIN_FONTS, draw_card, glyph, new_deck, v_card, v_deck

W, H = 768, 1024
FOCAL = 900.0
cv2.setNumThreads(1)


def noise(rng, cell, amp):
    """Smooth random field, one value per pixel."""
    small = rng.normal(0, 1, (H // cell + 2, W // cell + 2)).astype(np.float32)
    return cv2.resize(small, (W, H), interpolation=cv2.INTER_CUBIC) * amp


def background(rng, fonts, table):
    base = rng.uniform(30, 215, 3) if rng.random() < 0.5 else rng.uniform([90, 60, 35], [200, 150, 110])
    im = np.empty((H, W, 3), np.float32)
    im[:] = base
    im += noise(rng, int(rng.integers(60, 300)), rng.uniform(4, 25))[..., None]
    kind = rng.integers(5)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    a = rng.uniform(0, np.pi)
    u = xx * np.cos(a) + yy * np.sin(a)
    v = -xx * np.sin(a) + yy * np.cos(a)
    if kind == 0:  # wood
        im += (np.sin(u / rng.uniform(6, 25) + noise(rng, 90, 2.5)) * rng.uniform(3, 14))[..., None]
        im[(v % rng.uniform(120, 300)) < 3] *= 0.6
    elif kind == 1:  # woven mat or checked cloth
        p = rng.uniform(10, 60)
        im += (np.sign(np.sin(u * 6.28 / p)) * rng.uniform(2, 18) + np.sign(np.sin(v * 6.28 / p)) * rng.uniform(2, 18))[..., None] * rng.uniform(0.4, 1, 3)
    elif kind == 2:  # tiles
        p = rng.uniform(120, 380)
        im[((u % p) < 5) | ((v % p) < 5)] *= rng.uniform(0.5, 1.4)
    if kind >= 3 or not table:  # things in the room
        for _ in range(int(rng.integers(3, 16))):
            c = rng.uniform(0, 255, 3).tolist()
            x, y = rng.uniform(0, W), rng.uniform(0, H)
            if rng.random() < 0.5:
                box = cv2.boxPoints(((x, y), tuple(rng.uniform(30, 420, 2).tolist()), rng.uniform(0, 180)))
                cv2.fillPoly(im, [box.astype(np.int32)], c, cv2.LINE_AA)
            else:
                cv2.ellipse(im, (int(x), int(y)), tuple(rng.integers(15, 200, 2).tolist()), rng.uniform(0, 180), 0, 360, c, -1, cv2.LINE_AA)
    if rng.random() < 0.4:  # print that is not a card
        for _ in range(int(rng.integers(2, 14))):
            g = glyph(fonts[rng.integers(len(fonts))], str(rng.choice(RANKS + list("BEHMRST"))))
            h = int(rng.uniform(16, 90))
            g = cv2.resize(g, (max(4, int(h * g.shape[1] / g.shape[0])), h), interpolation=cv2.INTER_AREA)
            x, y = int(rng.uniform(0, W - g.shape[1])), int(rng.uniform(0, H - h))
            if x < 0:
                continue
            al = (g / 255.0)[..., None]
            im[y : y + h, x : x + g.shape[1]] = im[y : y + h, x : x + g.shape[1]] * (1 - al) + rng.uniform(0, 255, 3) * al
    blur = rng.uniform(0, 1.5) if table else rng.uniform(0, 9)
    return cv2.GaussianBlur(im, (0, 0), blur) if blur > 0.4 else im


def rot(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s], [s, c]])


def layout(rng, kind, n, d):
    """For each card, back to front: 2x2 turn and place (mm) of its top left corner frame."""
    out = []
    if kind == "hand":
        step = np.deg2rad(rng.uniform(9, 30 if n == 2 else 24))
        pivot = np.array([rng.normal(0, 8), rng.uniform(25, 85)])
        for i in range(n):
            a = (i - (n - 1) / 2) * step * rng.uniform(0.85, 1.15)
            r = rot(a)
            centre = r @ (-pivot) + pivot + rng.normal(0, 2, 2)
            out.append((r, centre - r @ [d["W"] / 2, d["H"] / 2]))
        if rng.random() < 0.08:  # fanned the other way, corner marks partly hidden
            out.reverse()
    else:
        gap = rng.uniform(-30, 22)
        for i in range(n):
            r = rot(rng.normal(0, 0.1) + (np.pi if rng.random() < 0.15 else 0))
            centre = np.array([(i - (n - 1) / 2) * (d["W"] + gap), 0]) + rng.normal(0, 4, 2)
            out.append((r, centre - r @ [d["W"] / 2, d["H"] / 2]))
        if rng.random() < 0.5:
            out.reverse()
    return out


def view(rng, kind, n):
    """Plane (mm) to pixels."""
    any_way = rng.random()
    if kind == "hand":
        roll = rng.normal(0, 0.25) if any_way < 0.85 else rng.uniform(-np.pi, np.pi)
        tilt, side = np.deg2rad(rng.normal(0, 16)), np.deg2rad(rng.normal(0, 14))
        scale = rng.uniform(2.7, 6.3) if n == 2 else rng.uniform(2.6, 5.4)
    else:
        roll = rng.normal(np.pi if any_way < 0.4 else 0, 0.25) if any_way < 0.8 else rng.uniform(-np.pi, np.pi)
        tilt, side = np.deg2rad(rng.uniform(0, 58)), np.deg2rad(rng.normal(0, 8))
        scale = rng.uniform(2.2, 4.6) if n == 2 else rng.uniform(2.0, 3.7)
    cx, sx, cy, sy = np.cos(tilt), np.sin(tilt), np.cos(side), np.sin(side)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.eye(3)
    rz[:2, :2] = rot(roll)
    r = ry @ rx @ rz
    k = np.array([[FOCAL, 0, W / 2 + rng.normal(0, 45)], [0, FOCAL, H / 2 + rng.normal(0, 70)], [0, 0, 1]])
    return k @ np.column_stack([r[:, 0], r[:, 1], [0, 0, FOCAL / scale]]), scale


def project(h, pts):
    p = np.c_[pts, np.ones(len(pts))] @ h.T
    return p[:, :2] / p[:, 2:]


def finger(im, ids, a, b, r, skin):
    """A rounded limb from a to b, lighter in the middle."""
    a, b = tuple(int(v) for v in a), tuple(int(v) for v in b)
    x0, y0 = max(0, int(min(a[0], b[0]) - r - 4)), max(0, int(min(a[1], b[1]) - r - 4))
    x1, y1 = min(W, int(max(a[0], b[0]) + r + 4)), min(H, int(max(a[1], b[1]) + r + 4))
    if x1 <= x0 or y1 <= y0:
        return
    m = np.zeros((H, W), np.uint8)
    cv2.line(m, a, b, 255, max(2, int(2 * r)), cv2.LINE_AA)
    part = m[y0:y1, x0:x1]
    depth = np.minimum(cv2.distanceTransform((part > 127).astype(np.uint8), cv2.DIST_L2, 3) / r, 1)
    shade = (0.62 + 0.42 * np.sqrt(depth))[..., None]
    al = (part / 255.0)[..., None]
    im[y0:y1, x0:x1] = im[y0:y1, x0:x1] * (1 - al) + np.minimum(shade * skin, 255) * al
    ids[y0:y1, x0:x1][part > 127] = 99


def light(rng, im, ids, shot=None):
    """Evening lamps, shade, shine on the cards, then what the camera adds (by `shot`, new in each frame of a series)."""
    warm = rng.uniform(0, 1)
    im = im * np.array([1 + 0.12 * warm, 1 - 0.06 * warm, 1 - rng.uniform(0.2, 0.55) * warm], np.float32)
    im = im * np.clip(1 + noise(rng, int(rng.integers(250, 700)), rng.uniform(0.03, 0.22)), 0.35, 1.5)[..., None]
    if rng.random() < 0.3:  # shadow of the phone or an arm
        m = np.ones((H, W), np.float32)
        box = cv2.boxPoints(((rng.uniform(0, W), rng.uniform(0, H)), tuple(rng.uniform(150, 700, 2).tolist()), rng.uniform(0, 180)))
        cv2.fillPoly(m, [box.astype(np.int32)], float(rng.uniform(0.45, 0.8)))
        im = im * cv2.GaussianBlur(m, (0, 0), rng.uniform(4, 40))[..., None]
    evening = rng.random() < 0.45
    im = im * (rng.uniform(0.2, 0.6) if evening else rng.uniform(0.45, 1.12))
    if rng.random() < 0.4:  # shine
        m = np.zeros((H, W), np.float32)
        for _ in range(int(rng.integers(1, 3))):
            cv2.ellipse(m, (int(rng.uniform(100, W - 100)), int(rng.uniform(150, H - 150))), (int(rng.uniform(15, 130)), int(rng.uniform(10, 70))), rng.uniform(0, 180), 0, 360, 1.0, -1)
        m = cv2.GaussianBlur(m, (0, 0), rng.uniform(8, 45)) * np.where((ids > 0) & (ids < 99), 1, 0.25)
        im = im + (m * rng.uniform(40, 230))[..., None]
    im = np.clip(im, 0, 255)
    rng = shot or rng
    if rng.random() < 0.6:
        im = cv2.GaussianBlur(im, (0, 0), rng.uniform(0.4, 2.3))
    if rng.random() < 0.3:  # moving hand
        n = int(rng.integers(3, 13))
        k = np.zeros((n, n), np.float32)
        dx, dy = (rot(rng.uniform(0, np.pi)) @ [n / 2, 0]).tolist()
        cv2.line(k, (round(n / 2 - dx), round(n / 2 - dy)), (round(n / 2 + dx), round(n / 2 + dy)), 1.0, 1)
        im = cv2.filter2D(im, -1, k / max(k.sum(), 1))
    c = rng.uniform(0.75, 1.25)
    im = (im - 128) * c + 128 + rng.uniform(-12, 12)
    im = 255 * (np.clip(im, 0, 255) / 255) ** rng.uniform(0.75, 1.3)
    im = im + cv2.resize(rng.normal(0, 1, (H // 2, W // 2, 3)).astype(np.float32), (W, H)) * (rng.uniform(4, 15) if evening else rng.uniform(1, 9))
    im = np.clip(im, 0, 255).astype(np.uint8)
    if rng.random() < 0.5:
        im = cv2.imdecode(cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(35, 90))])[1], 1)
    return im


def make(rng, kind, n, fonts, photos=None, series=0, share=0.65, style=new_deck):
    d = photos[rng.integers(len(photos))] if photos and rng.random() < share else style(rng, fonts)
    im = background(rng, fonts, kind == "table")
    ids = np.zeros((H, W), np.uint8)
    picks = rng.choice(52, n, replace=False)
    cards = [(RANKS[p % 13], SUITS[p // 13]) for p in picks]
    if len(d.get("cards", ())) and len(d["cards"]) < 52:  # a deck of which only some cards were photographed
        cards = [(k[:-1], k[-1]) for k in rng.permutation(list(d["cards"]))[:n].tolist()]
    marks = []
    if n:
        plane, scale = view(rng, kind, n)
        skin = rng.uniform([120, 75, 50], [240, 195, 165])
        places = layout(rng, kind, n, d)
        if kind == "hand" and rng.random() < 0.85:  # palm and fingers behind the cards
            for i in range(4):
                a, b = project(plane, np.array([[rng.uniform(10, 40), 75 + i * 4], [-30 + rng.normal(0, 6), 22 + i * 17]]))
                finger(im, ids, a, b, 8.5 * scale, skin)
            a, b = project(plane, np.array([[0, 60], [25, 190]]))
            finger(im, ids, a, b, 30 * scale, skin)
    for i, (rank, suit) in enumerate(cards):
        tex, where = d["cards"][rank + suit] if "cards" in d else v_card(d, rank, suit, rng) if "v" in d else draw_card(d, rank, suit)
        r, t = places[i]
        m = np.column_stack([r[:, 0], r[:, 1], t])
        h = plane @ np.vstack([m, [0, 0, 1]])
        level = 1 if scale > 4 else 2
        if level == 2:
            tex = cv2.resize(tex, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        th, tw = tex.shape[:2]
        s = S / level
        mask = np.zeros((th, tw), np.uint8)
        c = int(3.2 * s)
        cv2.rectangle(mask, (c, 0), (tw - c, th), 255, -1)
        cv2.rectangle(mask, (0, c), (tw, th - c), 255, -1)
        for x, y in ((c, c), (tw - c, c), (c, th - c), (tw - c, th - c)):
            cv2.circle(mask, (x, y), c, 255, -1)
        hp = h @ np.diag([1 / s, 1 / s, 1])
        al = cv2.warpPerspective(mask, hp, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32) / 255
        px = cv2.warpPerspective(tex.astype(np.float32), hp, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        off = rng.uniform(-1.5, 2.5, 2) * scale
        sh = cv2.warpAffine(cv2.GaussianBlur(al, (0, 0), rng.uniform(0.5, 2.5) * scale), np.array([[1, 0, off[0]], [0, 1, off[1]]]), (W, H))
        im *= (1 - sh * rng.uniform(0.15, 0.6))[..., None]
        im = im * (1 - al[..., None]) + px * al[..., None]
        ids[al > 0.5] = i + 1
        for cx, cy, hw, hh, up in where:
            sgn = -1 if up else 1
            local = np.array([[cx, cy], [cx, cy + sgn * hh], [cx, cy - sgn * hh], [cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]])
            q = project(h, local)
            marks.append(dict(card=i, rank=rank, suit=suit, x=q[0][0], y=q[0][1], up=(q[1] - q[2]).tolist(), box=q[3:7], end=q[1], corners=project(h, np.array([[0, 0], [d["W"], 0], [d["W"], d["H"]], [0, d["H"]]]))))
    if n and kind == "hand":  # thumb in front, sometimes other fingertips over an edge
        lo = 30 if rng.random() < 0.88 else -35
        a, b = project(plane, np.array([[rng.uniform(-60, 60), 110], [rng.normal(0, 14), rng.uniform(lo, 48)]]))
        if rng.random() < 0.9:
            finger(im, ids, a, b, rng.uniform(7.5, 11) * scale, skin)
        if rng.random() < 0.3:  # the third card pushed in or held by the other hand
            a, b = project(plane, np.array([[rng.uniform(40, 110), rng.uniform(-90, 60)], [rng.uniform(14, 42), rng.uniform(-38, 10)]]))
            finger(im, ids, a, b, rng.uniform(7, 10) * scale, skin)
        if rng.random() < 0.3:
            x = rng.choice([-1, 1])
            a, b = project(plane, np.array([[x * 85, rng.uniform(0, 50)], [x * rng.uniform(28, 48), rng.uniform(0, 40)]]))
            finger(im, ids, a, b, 8 * scale, skin)
    elif n and rng.random() < 0.2:
        a, b = rng.uniform(0, W, 2), rng.uniform(0, W, 2)
        finger(im, ids, a + (a - b) * 2, b, 9 * scale, skin)
    if series:  # the same hand in the next frames: a little shake, new blur and noise
        lamp, ims = int(rng.integers(1 << 30)), []
        for _ in range(series):
            m = cv2.getRotationMatrix2D((W / 2, H / 2), rng.normal(0, 0.8), rng.normal(1, 0.01))
            m[:, 2] += rng.normal(0, 7, 2)
            i = cv2.warpAffine(ids, m, (W, H), flags=cv2.INTER_NEAREST)
            ims.append(light(np.random.default_rng(lamp), cv2.warpAffine(im, m, (W, H), borderMode=cv2.BORDER_REPLICATE), i, rng))
        im = ims
    else:
        im = light(rng, im, ids)
    labels = []
    for m in marks:
        seen = lambda poly: float(np.mean([ids[int(p[1]), int(p[0])] == m["card"] + 1 if 0 <= p[0] < W and 0 <= p[1] < H else False for p in poly]))
        tl, tr, br, bl = m["box"]
        if np.dot(m["end"] - m["box"].mean(0), tl + tr - br - bl) < 0:
            tl, tr, br, bl = br, bl, tl, tr  # points down: start at the rank side
        grid = lambda v0, v1: [tl + (tr - tl) * u + (bl - tl) * v for u in np.linspace(0.05, 0.95, 7) for v in np.linspace(v0, v1, 7)]
        up = m["up"]
        labels.append(dict(card=m["card"], rank=RANKS.index(m["rank"]), suit=SUITS.index(m["suit"]), x=round(float(m["x"]), 1), y=round(float(m["y"]), 1),
                           h=round(float(np.hypot(*up)), 1), a=round(float(np.arctan2(up[1], up[0])), 4), rank_seen=round(seen(grid(0.03, 0.57)), 2), suit_seen=round(seen(grid(0.62, 0.97)), 2), corners=m["corners"].round(1).tolist()))
    return im, labels, [r + s for r, s in cards]


def played(rng, fonts):
    """Mostly the deck that is played with, else any deck, half of those with spades and clubs on a long foot."""
    if rng.random() < 0.65:
        return v_deck(rng, fonts)
    d = new_deck(rng, fonts)
    return dict(d, variant=int(rng.integers(6, LONG))) if rng.random() < 0.5 else d


KINDS = [("hand", 2), ("hand", 3), ("table", 2), ("table", 3), ("hand", 0), ("table", 0)]


def readable(labels, n):
    """Every card shows one whole mark: what a person needs to read the hand."""
    return {l["card"] for l in labels if l["rank_seen"] >= 0.9 and l["suit_seen"] >= 0.9} == set(range(n))


if __name__ == "__main__":
    out, count, seed = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    photos = pickle.load(open("data/deck-cards.pkl", "rb")) if "photos" in sys.argv else None
    how = {}
    if "played" in sys.argv:
        from real import real_deck
        photos, how = [real_deck()], dict(share=0.25, style=played)
    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(seed)
    rows = []
    for i in range(count):
        kind, n = KINDS[rng.choice(6, p=[0.44, 0.52, 0, 0, 0.04, 0])]  # the app reads only the own hand
        im, labels, cards = make(rng, kind, n, TRAIN_FONTS, photos, **how)
        name = f"{seed}-{i}.jpg"
        cv2.imwrite(f"{out}/{name}", im[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 92])
        rows.append(dict(file=name, kind=kind, n=n, cards=cards, marks=labels))
        if i % 200 == 199 or i == count - 1:
            json.dump(rows, open(f"{out}/labels-{seed}.json.tmp", "w"))
            os.replace(f"{out}/labels-{seed}.json.tmp", f"{out}/labels-{seed}.json")
