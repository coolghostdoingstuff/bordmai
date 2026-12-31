"""Cards of the deck that is played with, out of photos of a table. For each photo data/deck-real/<name>.json gives the four corners
of every card by hand, which marks are whole, where to mend what another card hides, and which cards are "held" = never trained on.
python real.py sheet runs/real.jpg            the straightened, mended cards, to look at
python real.py cuts [seed] | node causes.mjs     one to three neighbours cut out of the photo as the app sees them, turned, blurred, darker
python real.py hands <count> <seed> <all|held|new> | node measure.mjs   the same cards fanned in a hand (held = those never trained on; new = the last photo)"""
import glob
import json
import sys

import cv2
import numpy as np

import scenes
from cards import S, TEST_FONTS, V_MARK

W, H = 63.0, 88.5
w, h = round(W * S), round(H * S)


def photos():
    for f in sorted(glob.glob("data/deck-real/*.json")):
        p = json.load(open(f))
        yield cv2.imread(f"data/deck-real/{p['photo']}")[..., ::-1], p["cards"]


def paste(tex, x0, y0, x1, y1, fx=None, fy=None):
    """Mends a place, with soft edges and the brightness of its surroundings."""
    src = tex[::-1, ::-1] if fx is None else np.roll(tex, (round((y0 - fy) * S), round((x0 - fx) * S)), (0, 1))
    m = np.zeros((h, w), np.float32)
    a, b, c, d = (round(v * S) for v in (x0, y0, x1, y1))
    m[b:d, a:c] = 1
    m = np.pad(m, 8, mode="edge")
    m = np.minimum(cv2.GaussianBlur(m, (0, 0), 3)[8:-8, 8:-8] * 2 - 1, 1).clip(0)[..., None]
    paper = lambda t: np.percentile(t[b:d, a:c].reshape(-1, 3), 70, axis=0)
    return tex * (1 - m) + np.clip(src * (paper(tex) / paper(src)), 0, 255) * m


def straight(im, card):
    to = np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32)
    tex = cv2.warpPerspective(im, cv2.getPerspectiveTransform(np.array(card["corners"], np.float32), to), (w, h), flags=cv2.INTER_CUBIC).astype(np.float32)
    for m in card["mend"]:
        tex = paste(tex, *m)
    return tex


def marks_of(name):
    x, y, hw, hh = V_MARK["J" if name[0] == "J" else "A"]
    return [(x, y, hw, hh, True), (W - x, H - y, hw, hh, False)]


def real_deck(which="train", photo=None):
    """A deck for scenes.make with only the cards that were photographed."""
    out = {}
    for i, (im, cards) in enumerate(photos()):
        if photo is not None and i != photo:
            continue
        for k, c in cards.items():
            if which == "all" or bool(c.get("held")) == (which == "held"):
                out[k[:-1].upper() + k[-1]] = (straight(im, c), marks_of(k))
    return dict(W=W, H=H, cards=out)


def cuts(rng):
    """Frames cut straight out of the photo: every group of 1, 2 and 3 neighbours, in 6 ways, 8 frames each."""
    for im, cards in photos():
        order = list(cards)
        mid = {k: np.mean(c["corners"], 0) for k, c in cards.items()}
        rows = {}
        for k in order:
            r = next((q for q in rows if abs(mid[k][1] - q) < 200), mid[k][1])
            rows.setdefault(r, []).append(k)
        for row in rows.values():
            row.sort(key=lambda k: mid[k][0])
            for n in (1, 2, 3):
                for g in (row[i : i + n] for i in range(len(row) - n + 1)):
                    for way in ("plain", "far", "turned", "blurred", "dark", "all"):
                        yield from cut(rng, im, cards, order, g, way)


def cut(rng, im, cards, order, g, way):
    n = len(g)
    m = np.zeros(im.shape[:2], np.uint8)
    for k in order:  # what lies over the group is cut away
        cv2.fillPoly(m, [np.array(cards[k]["corners"], np.int32)], 255 if k in g else 0, cv2.LINE_AA)
    m = cv2.GaussianBlur(cv2.erode(m, np.ones((3, 3), np.uint8)), (0, 0), 0.7)
    pts = np.concatenate([cards[k]["corners"] for k in g])
    c, wide = (pts.min(0) + pts.max(0)) / 2, np.mean([np.linalg.norm(np.subtract(*cards[k]["corners"][:2])) for k in g])
    px = {1: 330, 2: 290, 3: 225}[n] * (rng.uniform(0.6, 0.75) if way == "far" else rng.uniform(0.9, 1.1))
    turn = rng.uniform(15, 40) * rng.choice([-1, 1]) if way in ("turned", "all") else rng.normal(0, 4)
    back = scenes.background(rng, TEST_FONTS, False)
    dark, soft = (rng.uniform(0.25, 0.5) if way in ("dark", "all") else 1), (rng.uniform(1.4, 2.4) if way in ("blurred", "all") else 0)
    for f in range(8):
        a = cv2.getRotationMatrix2D(c.tolist(), turn + rng.normal(0, 0.8), px / wide * rng.normal(1, 0.01))
        a[:, 2] += np.array([scenes.W / 2, scenes.H / 2]) - c + rng.normal(0, 7, 2)
        size = (scenes.W, scenes.H)
        al = cv2.warpAffine(m, a, size)[..., None] / 255.0
        o = back * (1 - al) + cv2.warpAffine(im, a, size, flags=cv2.INTER_AREA) * al
        if soft:
            o = cv2.GaussianBlur(o, (0, 0), soft)
        o = np.clip(o * dark + rng.normal(0, 3 if dark == 1 else 7, o.shape), 0, 255).astype(np.uint8)
        at = lambda p: (np.c_[np.asarray(p, np.float64), np.ones(len(p))] @ a.T)
        marks = []
        for k in g:
            q = cv2.getPerspectiveTransform(np.array([[0, 0], [W, 0], [W, H], [0, H]], np.float32), np.array(cards[k]["corners"], np.float32))
            for (x, y, hw, hh, up), e in zip(marks_of(k), ("tl", "br")):
                if e in cards[k]["seen"]:
                    s = -hh if up else hh
                    p = at(scenes.project(q, np.array([[x, y], [x, y + s], [x, y - s]])))
                    u = p[1] - p[2]
                    marks.append(dict(card=k.upper(), x=p[0][0], y=p[0][1], h=float(np.hypot(*u)), up=float(np.arctan2(u[1], u[0]))))
        yield dict(kind="cut", way=way, n=n, cards=[k.upper() for k in g], corners=[at(cards[k]["corners"]).tolist() for k in g], frame=f, marks=marks, held=[k.upper() for k in g if cards[k].get("held")]), o


def send(head, im):
    sys.stdout.buffer.write((json.dumps(head) + "\n").encode() + im.tobytes())


if __name__ == "__main__":
    what = sys.argv[1]
    if what == "sheet":
        ims = []
        for tex, marks in [v for i, _ in enumerate(photos()) for v in real_deck("all", i)["cards"].values()]:
            t = tex.clip(0, 255).astype(np.uint8)[..., ::-1].copy()
            for x, y, a, b, _ in marks:
                cv2.rectangle(t, (int((x - a) * S), int((y - b) * S)), (int((x + a) * S), int((y + b) * S)), (0, 200, 0), 2)
            ims.append(np.pad(t, ((4, 4), (4, 4), (0, 0))))
        while len(ims) % 5:
            ims.append(np.zeros_like(ims[0]))
        cv2.imwrite(sys.argv[2], np.vstack([np.hstack(ims[i : i + 5]) for i in range(0, len(ims), 5)]))
    elif what == "cuts":
        for head, im in cuts(np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 5)):
            send(head, im)
    else:
        count, rng = int(sys.argv[2]), np.random.default_rng(int(sys.argv[3]))
        deck = real_deck("all", len(list(photos())) - 1) if sys.argv[4] == "new" else real_deck(sys.argv[4])
        for n in (2, 3):
            done = 0
            while done < count and n <= len(deck["cards"]):
                ims, labels, cards = scenes.make(rng, "hand", n, TEST_FONTS, [deck], series=8, share=1)
                if not scenes.readable(labels, n):
                    continue
                corners = [next(l["corners"] for l in labels if l["card"] == i) for i in range(n)]
                for k, im in enumerate(ims):
                    send(dict(kind="real", n=n, cards=cards, corners=corners, frame=k), im)
                done += 1
