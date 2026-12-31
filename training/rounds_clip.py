"""A clip of two rounds as an upright phone camera gives it (9:16), for app-check.mjs: rounds_clip.py out.mjpeg [preview.jpg]
no card, 8S 2H, the same with 5D, no card, 4C 2S, no card. About 30 pictures a second, 26 s, then Chromium starts it again.
The seeds were chosen for calm pictures, not at random. Beside it out-hand.mjpeg: only the first hand, to measure the time."""
import itertools
import sys
import cv2
import numpy as np
import scenes
from cards import TEST_FONTS, draw_card, new_deck



def floor():
    """A quiet room in lamp light, out of focus."""
    im = np.full((1024, 768, 3), (122, 82, 54), np.float32)
    for (x, y), r, colour in (((130, 90), 150, (232, 184, 116)), ((600, 150), 170, (96, 66, 62)), ((90, 640), 130, (150, 104, 66)), ((700, 720), 190, (62, 70, 70)), ((420, 980), 200, (92, 58, 40))):
        cv2.circle(im, (x, y), r, colour, -1)
    return cv2.GaussianBlur(im, (0, 0), 45)


deck, room = new_deck(np.random.default_rng(4), TEST_FONTS), floor()
scenes.new_deck = lambda rng, fonts: deck
scenes.background = lambda rng, fonts, table: room.copy()
PARTS = [([], 3, 1), ([("8", "s"), ("2", "h")], 6, 41), ([("8", "s"), ("2", "h"), ("5", "d")], 7, 29), ([], 3, 2), ([("4", "c"), ("2", "s")], 5, 83), ([], 2, 3)]


def part(hand, seconds, seed):
    n = len(hand)
    for seed in itertools.count(seed):
        turn = itertools.cycle(hand)
        scenes.draw_card = lambda d, r, s: draw_card(d, *next(turn))
        ims, labels, _ = scenes.make(np.random.default_rng(seed), "hand", n, TEST_FONTS, series=int(seconds * 6))
        if scenes.readable(labels, n) and ims[0].mean() > 70:
            return seed, ims


def upright(im):
    """The 3:4 picture in the middle of a 9:16 one; above and below only blur."""
    big = cv2.copyMakeBorder(im, 171, 171, 0, 0, cv2.BORDER_REFLECT)
    soft = cv2.GaussianBlur(big, (0, 0), 24)
    soft[171:-171] = im
    return soft


if __name__ == "__main__":
    first = []
    with open(sys.argv[1], "wb") as f:
        for hand, seconds, seed in PARTS:
            seed, ims = part(hand, seconds, seed)
            print(hand, "seed", seed, "brightness", round(float(np.mean(ims))), flush=True)
            first.append(cv2.resize(upright(ims[0]), None, fx=0.4, fy=0.4))
            film = b"".join(cv2.imencode(".jpg", upright(im)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes() * 5 for im in ims)
            f.write(film)
            if len(first) == 2:
                with open(sys.argv[1].replace(".mjpeg", "-hand.mjpeg"), "wb") as g:
                    g.write(film)
    if len(sys.argv) > 2:
        cv2.imwrite(sys.argv[2], np.hstack(first)[..., ::-1])
