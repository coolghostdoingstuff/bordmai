"""Owner's photos (docs/photos.md) to card textures for scenes.py.
python deck.py            reads data/deck/<light>-<suit>.jpg|heic, writes data/deck-cards.pkl and a contact sheet to look at
python deck.py --try      the same on made-up photos, to see that the cutting works"""
import glob
import os
import pickle
import subprocess
import sys
import tempfile

import cv2
import numpy as np

from cards import RANKS, S, TRAIN_FONTS, draw_card, new_deck

W, H = 63.0, 88.5


def read(path):
    if path.lower().endswith((".heic", ".heif")):
        with tempfile.TemporaryDirectory() as t:
            subprocess.run(["sips", "-s", "format", "jpeg", path, "--out", f"{t}/a.jpg"], check=True, capture_output=True)
            return cv2.imread(f"{t}/a.jpg")[..., ::-1]
    return cv2.imread(path)[..., ::-1]


def corners(c):
    """Four corners of a rounded card: where lines through the middle of its sides meet. Top left first, clockwise."""
    box = cv2.boxPoints(cv2.minAreaRect(c))
    pts = c[:, 0].astype(np.float32)
    lines = []
    for i in range(4):
        a, b = box[i], box[(i + 1) % 4]
        d = (b - a) / np.linalg.norm(b - a)
        t = (pts - a) @ d / np.linalg.norm(b - a)
        off = np.abs((pts - a) @ [-d[1], d[0]])
        near = pts[(t > 0.12) & (t < 0.88) & (off < 0.06 * np.linalg.norm(b - a) + 6)]
        vx, vy, x, y = cv2.fitLine(near, cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
        lines.append((x, y, vx, vy))
    out = []
    for i in range(4):
        (x1, y1, a1, b1), (x2, y2, a2, b2) = lines[i - 1], lines[i]
        t = np.linalg.solve([[a1, -a2], [b1, -b2]], [x2 - x1, y2 - y1])[0]
        out.append((x1 + a1 * t, y1 + b1 * t))
    p = np.array(out, np.float32)
    p = p[np.argsort(p[:, 1])]
    top, low = p[:2][np.argsort(p[:2, 0])], p[2:][np.argsort(p[2:, 0])]
    return np.array([top[0], top[1], low[1], low[0]], np.float32)


def cut(im):
    """The 13 cards of a photo, left to right, straightened."""
    v = cv2.GaussianBlur(im.min(2), (0, 0), 2)
    m = cv2.threshold(v, 0, 255, cv2.THRESH_OTSU)[1]
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    cs = [c for c in cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0] if cv2.contourArea(c) > im.shape[1] ** 2 / 4000]
    cs = sorted(cs, key=cv2.contourArea)[-13:]
    if len(cs) < 13:
        raise SystemExit(f"found {len(cs)} cards, not 13: cards must not touch, the cloth must be dark")
    cs.sort(key=lambda c: c[:, 0, 0].mean())
    w, h = round(W * S), round(H * S)
    to = np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32)
    return [cv2.warpPerspective(im, cv2.getPerspectiveTransform(corners(c), to), (w, h), flags=cv2.INTER_CUBIC) for c in cs]


def mark_box(tex):
    """Rank and suit in the top left corner: x0, y0, x1, y1 in mm."""
    e = 1.2
    part = tex[int(e * S) : int(38 * S), int(e * S) : int(17 * S)].astype(np.float32)
    ink = (np.abs(part - np.percentile(part.reshape(-1, 3), 85, axis=0)).max(2) > 70).astype(np.uint8)
    st = cv2.connectedComponentsWithStats(ink)[2]
    b = [(e + x / S, e + y / S, e + (x + w) / S, e + (y + h) / S) for x, y, w, h, a in st[1:] if a > 1.2 * S * S]
    if not b:
        return None
    join = lambda p, q: (min(p[0], q[0]), min(p[1], q[1]), max(p[2], q[2]), max(p[3], q[3]))
    rank = min(b, key=lambda q: q[0] + q[1])
    for q in b:  # the 1 and the 0 of a ten
        if q[1] < rank[3] - 2 and q[3] > rank[1] + 2 and q[0] < rank[2] + 1.5:
            rank = join(rank, q)
    mid = (rank[0] + rank[2]) / 2
    below = [q for q in b if q[1] >= rank[3] - 0.6 and q[0] < mid < q[2]]
    return join(rank, min(below, key=lambda q: q[1])) if below else None


def deck_of(photos):
    """photos: {suit: image} of one light."""
    cards, boxes = {}, {}
    for suit, im in photos.items():
        for rank, tex in zip(RANKS, cut(im)):
            cards[rank + suit] = tex
            boxes[rank + suit] = mark_box(tex)
    good = np.array([b for b in boxes.values() if b])
    if len(good) < len(boxes) * 0.7:
        raise SystemExit("corner marks not found")
    y0, y1 = np.median(good[:, 1]), np.median(good[:, 3])
    out = {}
    for k, tex in cards.items():
        b = boxes[k] or np.median(good, 0)
        cx, hw = (b[0] + b[2]) / 2, (b[2] - b[0]) / 2
        cy, hh = (y0 + y1) / 2, (y1 - y0) / 2
        out[k] = (tex.astype(np.float32), [(cx, cy, hw, hh, True), (W - cx, H - cy, hw, hh, False)])
    return dict(W=W, H=H, cards=out)


def sheet(deck, path):
    ims = []
    for tex, ((cx, cy, hw, hh, _), _) in deck["cards"].values():
        t = np.clip(tex[: 36 * S, : 24 * S], 0, 255).astype(np.uint8)[..., ::-1].copy()
        cv2.rectangle(t, (int((cx - hw) * S), int((cy - hh) * S)), (int((cx + hw) * S), int((cy + hh) * S)), (0, 200, 0), 2)
        ims.append(cv2.resize(t, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA))
    cv2.imwrite(path, np.vstack([np.hstack(ims[i : i + 13]) for i in range(0, len(ims), 13)]))


def made_up_photo(rng, d, suit):
    im = np.full((3024, 4032, 3), (38, 42, 60), np.float32)
    for i, r in enumerate(RANKS):
        t = draw_card(d, r, suit)[0]
        k = 255 / t.shape[1]
        a = rng.normal(0, 0.02)
        m = np.array([[k * np.cos(a), -k * np.sin(a), 90 + i * 298], [k * np.sin(a), k * np.cos(a), 1300 + rng.normal(0, 8)]])
        al = cv2.warpAffine(np.full(t.shape[:2], 255, np.uint8), m, (4032, 3024))[..., None] / 255.0
        im = im * (1 - al) + cv2.warpAffine(cv2.GaussianBlur(t, (0, 0), 1.2), m, (4032, 3024)) * al
    im = im.astype(np.float32)
    q = np.array([[60, 30], [3980, 0], [4032, 3024], [0, 2990]], np.float32)
    im = cv2.warpPerspective(im, cv2.getPerspectiveTransform(np.array([[0, 0], [4032, 0], [4032, 3024], [0, 3024]], np.float32), q), (4032, 3024))
    im = im * np.linspace(1, 0.6, 4032, dtype=np.float32)[None, :, None] * np.array((1, 0.93, 0.75), np.float32)
    return np.clip(im + cv2.randn(np.empty_like(im), 0, 4), 0, 255).astype(np.uint8)


if __name__ == "__main__":
    if "--try" in sys.argv:
        rng = np.random.default_rng(4)
        d = new_deck(rng, TRAIN_FONTS)
        d.update(W=63.0, four=False)
        deck = deck_of({s: made_up_photo(rng, d, s) for s in "sh"})
        sheet(deck, "runs/deck-try.jpg")
        off = [np.abs(np.array(deck["cards"][r + s][1][0][:2]) - draw_card(d, r, s)[1][0][:2]).max() for s in "sh" for r in RANKS]
        print(f"mark place off by {np.median(off):.2f} mm, worst {max(off):.2f} mm")
    else:
        lights = {}
        for f in sorted(glob.glob("data/deck/*-[shdc].*")):
            light, suit = os.path.splitext(os.path.basename(f))[0].rsplit("-", 1)
            lights.setdefault(light, {})[suit] = read(f)
        decks = [deck_of(p) for p in lights.values() if len(p) == 4]
        for i, d in enumerate(decks):
            sheet(d, f"runs/deck-{i}.jpg")
        pickle.dump(decks, open("data/deck-cards.pkl", "wb"))
        print(len(decks), "sets; look at runs/deck-*.jpg: the green box must hold rank and suit")
