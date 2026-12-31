"""A clip of one round for the app: 8S 2H in the hand, then the same hand with 5D: third_clip.py out.mjpeg"""
import itertools
import sys
import cv2
import numpy as np
import scenes
from cards import TEST_FONTS, draw_card

hand = [("8", "s"), ("2", "h"), ("5", "d")]
with open(sys.argv[1], "wb") as f:
    for n in (2, 3):
        for seed in itertools.count(20):
            turn = itertools.cycle(hand[:n])
            scenes.draw_card = lambda d, r, s: draw_card(d, *next(turn))
            ims, labels, _ = scenes.make(np.random.default_rng(seed), "hand", n, TEST_FONTS, series=16)
            if scenes.readable(labels, n):
                break
        for im in ims:
            f.write(cv2.imencode(".jpg", im[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes() * 8)
