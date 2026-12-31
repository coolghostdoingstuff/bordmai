| Asset | Where from | Licence |
|---|---|---|
| Card finder and mark reader (`public/card-reader/finder.onnx`, `reader.onnx`) | Trained from zero by `training/train.py`, only on pictures drawn by `training/cards.py` and `training/scenes.py` and, since the evening of 31 Dec 2026, on five cards cut from a photo of the deck that is played with (the photo is not in the repo) | Ours. No foreign weights or pictures |
| ONNX Runtime Web 1.31.1 (`public/card-reader/ort/`), copied unchanged from npm | https://github.com/microsoft/onnxruntime | MIT, `public/card-reader/ort/LICENSE`, goes with the copy (npm carries no licence file: the standard text with the copyright line of its code) |
| IBM Plex Sans Thai, weights 500 and 700, Thai and Latin (`src/fonts/*.woff2`) | npm package `@fontsource/ibm-plex-sans-thai` 6.0.0, files unchanged | SIL Open Font License 1.1, `src/fonts/LICENSE`; the build puts it beside the fonts |
| Cards, suits, court figures J Q K, card back (`src/art.ts`) | drawn for this app as SVG, 31 Dec 2026; no picture or card set from outside was used | ours |
| Print, paper grain, woven band, icons (`src/style.css`, `src/parts.tsx`) | drawn for this app | ours |
| App icon (`public/icons/*.png`) | our king figure on the yellow of the pok screen, taken as a picture from `src/art.ts` | ours |
| Pretend camera picture (`src/fakeReader.ts`, only in `npm run dev`) | drawn for this app | ours |

## Tools for training (not shipped)
PyTorch 2.16.0 (BSD-3-Clause, bundled parts also Apache-2.0, MIT, BSL-1.0, ISC, Zlib) trains the nets. These licences cover the tool; none claims the trained model, so it stays free. No Ultralytics or other AGPL code.

Python (in `training/.venv`): numpy 2.6.0 (BSD-3-Clause and others), opencv-python-headless 5.1.0.95 (Apache-2.0), pillow 13.0.0 (MIT-CMU), onnx 1.24.0 (Apache-2.0), onnxruntime 1.32.0 (MIT), onnxscript 0.7.2 (MIT).
npm (in `training/node_modules`): onnxruntime-web 1.31.1 (MIT), playwright-core 1.65.0 (Apache-2.0).
Letter shapes on the drawn cards, npm `@fontsource/*` 6.0.x: Roboto Condensed, Oswald, Bitter, Rokkitt, Zilla Slab, Playfair Display, Libre Baskerville, Old Standard TT, Arvo, Noto Serif, League Gothic, Crimson Text, Antonio, Josefin Slab, Alfa Slab One, Libre Franklin, Domine (all OFL-1.1), Roboto Slab (Apache-2.0). Pictures made with OFL fonts are not bound by the OFL; the fonts themselves are not shipped.
