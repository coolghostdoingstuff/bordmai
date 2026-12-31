"""Random rounds for app-hands.mjs, one clip each: my two cards for 4 s, then the third beside them for 5 s.
hands_clips.py <folder> <rounds> <seed>    Letter shapes never trained on, light and holding by chance, nothing picked out but poks."""
import itertools
import json
import os
import sys
import cv2
import numpy as np
from cards import RANKS, SUITS, TEST_FONTS, draw_card
import scenes

folder, count, seed = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
os.makedirs(folder, exist_ok=True)
rng, rounds = np.random.default_rng(seed), []
points = lambda hand: sum(min(RANKS.index(r) + 1, 10) for r, _ in hand) % 10
while len(rounds) < count:
    hand = [(RANKS[p % 13], SUITS[p // 13]) for p in rng.choice(52, 3, replace=False)]
    if points(hand[:2]) > 7:
        continue
    name, light = f"{len(rounds):02}.mjpeg", []
    with open(f"{folder}/{name}", "wb") as f:
        for n, pictures in ((2, 16), (3, 20)):
            while True:
                turn = itertools.cycle(hand[:n])
                scenes.draw_card = lambda d, r, s: draw_card(d, *next(turn))
                ims, labels, _ = scenes.make(rng, "hand", n, TEST_FONTS, series=pictures)
                if scenes.readable(labels, n):
                    break
            light.append(round(float(np.mean(ims))))
            for im in ims:
                f.write(cv2.imencode(".jpg", im[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes() * 7)
    rounds.append(dict(file=name, cards=[r + s.upper() for r, s in hand], light=light))
    json.dump(rounds, open(f"{folder}/rounds.json", "w"))
