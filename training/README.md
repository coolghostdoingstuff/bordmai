# Training the card reader

Two small nets instead of one with 52 classes: the **finder** marks every corner mark (place, direction, size) in a 384 x 512 picture; the **reader** cuts each mark upright out of the sharper 768 x 1024 frame and reads 13 ranks and 4 suits. Why: it reads the marks at double sharpness, every picture teaches a rank and a suit instead of one of 52 classes, a turned card is turned upright first, and a new deck mostly needs new reader examples.

```
cd training
uv venv --python 3.14 .venv && uv pip install --python .venv/bin/python -r requirements.txt && npm install
.venv/bin/python scenes.py data/train 3200 21      # made-up frames, about 2 a second per process
.venv/bin/python train.py finder 3000              # then: reader 3000
.venv/bin/python export.py                         # writes public/card-reader/*.onnx
.venv/bin/python series.py 100 77 | node measure.mjs   # held-out hands, with the code that ships
node bench.mjs ../public/card-reader               # speed in Chromium
node serve.mjs                                     # http://127.0.0.1:3300/trial
```

The owner's deck: photos as in `docs/photos.md`, then `deck.py`, look at `runs/deck-*.jpg`, then `scenes.py data/train-photos 3000 31 photos` (train.py picks that folder up) and train on from the last weights: `train.py reader 2000 runs/reader.pt`.

`data/` and `runs/` stay on this Mac.

The trial page with a made-up clip as camera: `series.py 2 9 | clip.py runs/clip.mjpeg`, then `node trial-check.mjs runs/clip.mjpeg <folder for pictures>` and `node first-read.mjs runs/clip.mjpeg`. `third_clip.py` makes one round with a third card.

The weights of 31 Dec 2026: 24,049 frames made, of which the last finder run used 17,820 and the last reader run 13,500; finder 1,800 + 2,500 + 3,000 steps, reader 1,600 + 2,500 steps, about 2.5 hours on the M1. Numbers: `docs/camera.md`.
