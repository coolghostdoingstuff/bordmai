"""Contact sheet of made-up frames with their marks: python look.py <folder> <out.jpg>"""
import glob, json, sys
import cv2
import numpy as np
from cards import RANKS, SUITS
rows = json.load(open(sorted(glob.glob(f"{sys.argv[1]}/labels*.json"))[0]))[:18]
ims = []
for r in rows:
    im = cv2.imread(f"{sys.argv[1]}/{r['file']}")
    for m in r["marks"]:
        ok = m["rank_seen"] >= 0.85 and m["suit_seen"] >= 0.6
        p = np.array([m["x"], m["y"]])
        u = np.array([np.cos(m["a"]), np.sin(m["a"])]) * m["h"] / 2
        cv2.arrowedLine(im, tuple((p - u).astype(int).tolist()), tuple((p + u).astype(int).tolist()), (0, 220, 0) if ok else (0, 0, 255), 3)
        if ok:
            cv2.putText(im, RANKS[m["rank"]] + SUITS[m["suit"]], tuple((p + [12, 0]).astype(int).tolist()), 0, 1, (255, 0, 200), 3)
    ims.append(cv2.resize(im, (320, 427), interpolation=cv2.INTER_AREA))
cv2.imwrite(sys.argv[2], np.vstack([np.hstack(ims[i : i + 6]) for i in range(0, len(ims) - 5, 6)]))
