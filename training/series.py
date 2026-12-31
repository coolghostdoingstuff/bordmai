"""Held-out hands for measure.mjs: letter shapes never trained on, 8 frames per hand, raw to stdout.
python series.py <hands of 2 and of 3> <seed>    each frame: one line of JSON, then 768*1024*3 bytes RGB"""
import json
import sys

import numpy as np

from cards import TEST_FONTS
from scenes import KINDS, make, readable

count, seed = int(sys.argv[1]), int(sys.argv[2])
rng = np.random.default_rng(seed)
for kind, n in KINDS[:2]:
    done = 0
    while done < count:
        ims, labels, cards = make(rng, kind, n, TEST_FONTS, series=8)
        if not readable(labels, n):
            continue
        corners = [next(l["corners"] for l in labels if l["card"] == i) for i in range(n)]
        for k, im in enumerate(ims):
            sys.stdout.buffer.write((json.dumps(dict(kind=kind, n=n, cards=cards, corners=corners, frame=k)) + "\n").encode() + im.tobytes())
        done += 1
