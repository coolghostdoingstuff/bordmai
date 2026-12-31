"""python train.py finder|reader <steps> [start.pt]     writes runs/<net>.pt and runs/log/<net>.txt
Reads data/train (scenes.py). The last tenth of the frames is kept aside to see that it learns."""
import glob
import json
import os
import random
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch
import torch.nn.functional as F

from models import READ_H, READ_W, Finder, Reader

cv2.setNumThreads(1)
torch.set_num_threads(2)
DEV = "mps" if torch.backends.mps.is_available() else "cpu"
FILL = 0.72  # part of the crop height the mark takes; reader.mjs uses the same number
SIDE = 256
NEW = "data/train-played"  # scenes.py ... played


def load(dirs):
    rows = []
    for d in dirs:
        for f in sorted(glob.glob(f"{d}/labels-*.json")):
            rows += [dict(r, file=f"{d}/{r['file']}") for r in json.load(open(f))]
        if d == NEW and os.path.exists(d):  # as many of the older frames as there are new ones
            new = [r for r in rows if r["file"].startswith(d + "/")]
            old = [r for r in rows if not r["file"].startswith(d + "/")]
            rows = random.Random(2).sample(old, min(len(old), len(new))) + new
    random.Random(1).shuffle(rows)
    k = len(rows) // 10
    return rows[k:], rows[:k]


# ---- finder

def corners_of(m):
    """Card corners at half size, starting at the corner the mark sits in; None for frames made before they were kept."""
    if "corners" not in m:
        return None
    c = np.array(m["corners"], np.float32) / 2
    side = np.array([-np.sin(m["a"]), np.cos(m["a"])])
    up = np.array([np.cos(m["a"]), np.sin(m["a"])])
    first = (c[0] + c[1] - c[2] - c[3]) @ up > 0  # else the mark is the one turned upside down
    c = c if first else np.roll(c, -2, 0)
    return c if (c[1] - c[0]) @ side > 0 else None


def finder_item(row, rng):
    im = cv2.imread(row["file"], cv2.IMREAD_REDUCED_COLOR_2)[..., ::-1]
    marks = [(m["x"] / 2, m["y"] / 2, m["a"], m["h"] / 2, m["rank_seen"] >= 0.85 and m["suit_seen"] >= 0.6, m["rank_seen"] > 0.3 or m["suit_seen"] > 0.5, corners_of(m)) for m in row["marks"]]
    q = rng.integers(4) if rng.random() < 0.25 else 0
    for _ in range(q):  # quarter turns
        h = im.shape[0]
        im = np.rot90(im, -1)
        marks = [(h - y, x, a + np.pi / 2, s, ok, part, None if c is None else np.stack([h - c[:, 1], c[:, 0]], 1)) for x, y, a, s, ok, part, c in marks]
    # crop, mostly around a mark
    h, w = im.shape[:2]
    cx, cy = (rng.uniform(0, w), rng.uniform(0, h))
    if marks and rng.random() < 0.85:
        m = marks[rng.integers(len(marks))]
        cx, cy = m[0] + rng.uniform(-95, 95), m[1] + rng.uniform(-95, 95)
    x0, y0 = int(np.clip(cx - SIDE / 2, 0, w - SIDE)), int(np.clip(cy - SIDE / 2, 0, h - SIDE))
    im = im[y0 : y0 + SIDE, x0 : x0 + SIDE]
    n = SIDE // 4
    heat, mask, reg, on = np.zeros((n, n), np.float32), np.ones((n, n), np.float32), np.zeros((13, n, n), np.float32), np.zeros((2, n, n), np.float32)
    yy, xx = np.mgrid[0:n, 0:n] + 0.5
    for x, y, a, s, ok, part, c in marks:
        x, y = (x - x0) / 4, (y - y0) / 4
        d2 = (xx - x) ** 2 + (yy - y) ** 2
        if not (0 <= x < n and 0 <= y < n):
            continue
        if not ok:
            if part:
                mask[d2 < 9] = 0
            continue
        sig = max(0.8, s / 4 / 6)
        g = np.exp(-d2 / (2 * sig * sig))
        ci, cj = int(y), int(x)
        g[ci, cj] = 1
        near = (np.abs(yy - 0.5 - ci) <= 1) & (np.abs(xx - 0.5 - cj) <= 1) & (g > heat)
        heat = np.maximum(heat, g)
        for k, v in enumerate((x - xx, y - yy, np.cos(a), np.sin(a), np.log(s / 32))):
            reg[k][near] = v[near] if isinstance(v, np.ndarray) else v
        on[0][near] = 1
        on[1][near] = c is not None
        if c is not None:
            for k, (u, v) in enumerate(c):
                reg[5 + 2 * k][near] = ((u - x0 - xx * 4) / 64)[near]
                reg[6 + 2 * k][near] = ((v - y0 - yy * 4) / 64)[near]
    return im.transpose(2, 0, 1).copy(), heat.astype(np.float32), mask, reg, on


def finder_loss(out, heat, mask, reg, on):
    p = out[:, 0].sigmoid().clamp(1e-4, 1 - 1e-4)
    pos = heat == 1
    n = pos.sum().clamp(min=1)
    l_pos = -((1 - p) ** 2 * p.log())[pos].sum()
    l_neg = -((1 - heat) ** 4 * p ** 2 * (1 - p).log() * mask * (~pos)).sum()
    e = (out[:, 1:] - reg).abs() * torch.cat([on[:, :1].expand(-1, 5, -1, -1), on[:, 1:].expand(-1, 8, -1, -1)], 1)
    l_reg = (e[:, :2].sum() * 0.5 + e[:, 2:4].sum() + e[:, 4].sum() * 2) / on[:, 0].sum().clamp(min=1) + e[:, 5:].sum() * 0.25 / on[:, 1].sum().clamp(min=1)
    return (l_pos + l_neg) / n + l_reg


def finder_check(net, rows):
    """Marks found within a third of their height, and false finds, at score 0.3."""
    rng = np.random.default_rng(0)
    hit = total = wrong = 0
    ang, off = [], []
    for i in range(0, min(len(rows), 320), 32):
        items = [finder_item(r, rng) for r in rows[i : i + 32]]
        with torch.no_grad():
            out = net(torch.from_numpy(np.stack([t[0] for t in items])).to(DEV).float())
            p = out[:, 0].sigmoid()
            peak = (p == F.max_pool2d(p[:, None], 5, 1, 2)[:, 0]) & (p > 0.3)
        peak, out = peak.cpu().numpy(), out.cpu().numpy()
        for b, (_, heat, mask, reg, on) in enumerate(items):
            t = np.argwhere(heat == 1)
            f = np.argwhere(peak[b])
            total += len(t)
            for y, x in t:
                d = np.abs(f - (y, x)).max(1) if len(f) else np.array([99])
                if d.min() <= 2:
                    hit += 1
                    v = out[b, 3:5][:, f[d.argmin()][0], f[d.argmin()][1]]
                    r = reg[2:4, y, x]
                    if on[1, y, x]:
                        p = out[b, 6:, f[d.argmin()][0], f[d.argmin()][1]] + np.tile((f[d.argmin()] - (y, x))[::-1] / 16, 4)
                        off.append(np.hypot(*(p - reg[5:, y, x]).reshape(4, 2).T).mean() / np.hypot(*(reg[7:9, y, x] - reg[5:7, y, x])))
                    ang.append(np.degrees(np.abs(np.angle(complex(*v) / complex(*r)))))
            for y, x in f:
                if mask[y, x] and (not len(t) or np.abs(t - (y, x)).max(1).min() > 2):
                    wrong += 1
    return f"found {hit / total:.3f} of {total}, false {wrong}, angle error median {np.median(ang):.1f} p95 {np.percentile(ang, 95):.1f} deg, card corners off by {np.median(off or [9]):.3f} of its width, p95 {np.percentile(off or [9], 95):.3f}"


# ---- reader

STORE_W, STORE_H, DENS, MARGIN = 84, 140, 1.25, 1.4


def crop(im, x, y, a, h, w=STORE_W, ht=STORE_H, dens=DENS):
    """Upright cut around a mark; `a` is the direction the mark points up."""
    s = FILL * READ_H * dens / h
    c, n = -np.sin(a), np.cos(a)  # picture x axis of the mark = up turned by +90 degrees
    big = 2 if s < 1 else 1
    s *= big
    m = np.array([[c * s, n * s, 0], [-np.cos(a) * s, -np.sin(a) * s, 0]])
    m[:, 2] = [w * big / 2, ht * big / 2] - m[:, :2] @ [x, y]
    out = cv2.warpAffine(im, m, (w * big, ht * big), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return cv2.resize(out, (w, ht), interpolation=cv2.INTER_AREA) if big == 2 else out


def crops_of(row):
    rng = np.random.default_rng(abs(hash(row["file"])) % (1 << 31))
    im = cv2.imread(row["file"])[..., ::-1]
    out = []
    seen = [m for m in row["marks"] if m["rank_seen"] >= 0.85 and m["suit_seen"] >= 0.6]
    for m in row["marks"]:
        if m in seen:
            out.append((crop(im, m["x"], m["y"], m["a"], m["h"]), m["rank"], m["suit"]))
        elif m["rank_seen"] < 0.3:
            out.append((crop(im, m["x"], m["y"], m["a"], m["h"]), 13, 0))
        elif m["rank_seen"] >= 0.85:  # the suit is hidden: 4 = any suit, so that it is never read as a sure one
            out.append((crop(im, m["x"], m["y"], m["a"], m["h"]), m["rank"], 4))
    for m in seen[:1]:  # something else on or near the cards
        d, t = m["h"] * rng.uniform(0.9, 4), rng.uniform(-np.pi, np.pi)
        x, y = m["x"] + d * np.cos(t), m["y"] + d * np.sin(t)
        if all(np.hypot(x - o["x"], y - o["y"]) > 0.7 * o["h"] for o in row["marks"]):
            out.append((crop(im, x, y, rng.uniform(-np.pi, np.pi), m["h"] * rng.uniform(0.6, 1.5)), 13, 0))
    return out


def crop_store(rows, name):
    """Crops of all rows, kept on disk so that they do not fill the memory."""
    raw, lab = f"data/{name}.bin", f"data/{name}.npy"
    if not os.path.exists(lab):
        labels = []
        with ThreadPoolExecutor(3) as ex, open(raw, "wb") as f:
            for i in range(0, len(rows), 300):
                for cs in ex.map(crops_of, rows[i : i + 300]):
                    for im, r, q in cs:
                        f.write(im.tobytes())
                        labels.append((r, q))
        np.save(lab, np.array(labels))
    t = np.load(lab)
    return np.memmap(raw, np.uint8, "r", shape=(len(t), STORE_H, STORE_W, 3)), t[:, 0], t[:, 1]


def reader_batch(x, train):
    """Cuts the final crop out of the stored one, moved about as much as the finder is off."""
    n = len(x)
    if train:
        a = torch.randn(n) * 0.10
        s = torch.exp(torch.randn(n) * 0.09)
        t = torch.randn(n, 2) * 0.05
    else:
        a, s, t = torch.zeros(n), torch.ones(n), torch.zeros(n, 2)
    kx, ky = READ_W * DENS / STORE_W, READ_H * DENS / STORE_H
    asp = STORE_H / STORE_W
    c, d = torch.cos(a) * s, torch.sin(a) * s
    rh = READ_H / READ_W
    # unit of both axes = half the stored width
    m = torch.stack([torch.stack([c * kx, -d * kx * rh, t[:, 0]], 1), torch.stack([d * kx / asp, c * ky, t[:, 1]], 1)], 1)
    g = F.affine_grid(m, (n, 3, READ_H, READ_W), align_corners=False).to(DEV)
    x = F.grid_sample(x.to(DEV).float(), g, padding_mode="border", align_corners=False)
    if train:
        x = x * torch.empty(n, 3, 1, 1, device=DEV).uniform_(0.8, 1.2) * torch.empty(n, 1, 1, 1, device=DEV).uniform_(0.6, 1.25)
        x = x + torch.empty(n, 1, 1, 1, device=DEV).uniform_(-15, 15)
        soft = F.avg_pool2d(x, 3, 1, 1)
        k = torch.rand(n, 1, 1, 1, device=DEV) * 1.4 - 0.4
        x = x + (soft - x) * k.clamp(min=0)
        x = (x + torch.randn_like(x) * torch.rand(n, 1, 1, 1, device=DEV) * 10).clamp(0, 255)
    return x


# ---- loop

def main():
    what, steps = sys.argv[1], int(sys.argv[2])
    rows, val = load(["data/train"] + [d for d in ("data/train-photos", NEW) if os.path.exists(d)])
    net = (Finder() if what == "finder" else Reader()).to(DEV)
    if len(sys.argv) > 3:
        old, new = torch.load(sys.argv[3], map_location=DEV), net.state_dict()
        for k, v in old.items():  # a finder from before the card corners fits into the first outputs
            new[k] = v if v.shape == new[k].shape else torch.cat([v, new[k][len(v) :]])
        net.load_state_dict(new)
    batch, lr = (32, 3e-3) if what == "finder" else (256, 3e-3)
    opt = torch.optim.AdamW(net.parameters(), lr=lr, weight_decay=0.02)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, lr, total_steps=steps, pct_start=0.08)
    log = open(f"runs/log/{what}.txt", "a")
    say = lambda s: (print(s, flush=True), log.write(s + "\n"), log.flush())
    say(f"--- {what}: {len(rows)} frames, {steps} steps, {DEV}")
    rng = np.random.default_rng(int(time.time()))
    if what == "reader":
        X, R, Q = crop_store(rows, "crops-train")
        VX, VR, VQ = crop_store(val, "crops-val")
        say(f"{len(X)} crops, {len(VX)} kept aside")
    pool = ThreadPoolExecutor(3)
    shaped = [r for r in rows if r["marks"] and "corners" in r["marks"][0]] or rows  # frames that also teach the card's outline
    start, run = time.time(), []
    ahead = []
    for step in range(1, steps + 1):
        if what == "finder":
            while len(ahead) < batch * 3:
                ahead.append(pool.submit(finder_item, (lambda l: l[rng.integers(len(l))])(shaped if rng.random() < 0.65 else rows), np.random.default_rng(rng.integers(1 << 40))))
            items = [f.result() for f in ahead[:batch]]
            ahead = ahead[batch:]
            x, *t = [torch.from_numpy(np.stack(v)).to(DEV) for v in zip(*items)]
            x = x.float() * torch.empty(batch, 3, 1, 1, device=DEV).uniform_(0.8, 1.2) * torch.empty(batch, 1, 1, 1, device=DEV).uniform_(0.7, 1.2)
            loss = finder_loss(net(x.clamp(0, 255)), *t)
        else:
            i = np.sort(rng.integers(0, len(X), batch))
            r, q = torch.from_numpy(R[i].astype(np.int64)), torch.from_numpy(Q[i].astype(np.int64))
            x = torch.from_numpy(X[i]).permute(0, 3, 1, 2)
            turned = torch.rand(batch) < 0.03  # upside down is not a mark
            x[turned] = x[turned].flip(2, 3)
            r[turned] = 13
            out = net(reader_batch(x, True))
            r, q = r.to(DEV), q.to(DEV)
            real = r < 13
            q = torch.where((q == 4)[:, None], 0.25, F.one_hot(q % 4, 4) * 0.97 + 0.0075)
            loss = F.cross_entropy(out[:, :14], r, label_smoothing=0.03) + (F.cross_entropy(out[:, 14:], q, reduction="none") * real).sum() / real.sum()
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 5)
        opt.step()
        sched.step()
        if step % 20 == 0:
            run.append(loss.item())
        if step % (250 if what == "finder" else 500) == 0 or step == steps:
            net.eval()
            if what == "finder":
                note = finder_check(net, val)
            else:
                with torch.no_grad():
                    o = torch.cat([net(reader_batch(torch.from_numpy(VX[i : i + 256]).permute(0, 3, 1, 2), False)).cpu() for i in range(0, len(VX), 256)]).numpy()
                pr, real = o[:, :14].argmax(1), VR < 13
                note = f"rank {np.mean((pr == VR)[real]):.4f} suit {np.mean((o[:, 14:].argmax(1) == VQ)[real & (VQ < 4)]):.4f} not-a-mark {np.mean((pr == 13)[~real]):.3f}"
            net.train()
            torch.save(net.state_dict(), f"runs/{what}.pt")
            say(f"{step} {time.time() - start:.0f}s loss {np.mean(run[-10:]):.3f} {note}")


if __name__ == "__main__":
    main()
