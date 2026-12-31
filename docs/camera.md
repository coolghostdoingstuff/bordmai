# The camera module

Reads the 2 cards fanned in my hand, then the third one. Files: `public/card-reader/` (served as they are; the build only gives the folder its version, `/card-reader-<version>/`). `src/cardCamera.ts` joins it to the app.

## Interface
Types and every state: `public/card-reader/reader.d.mts`.

```ts
type Reader = typeof import('../public/card-reader/reader.mjs')
const { openCardCamera } = (await import(/* @vite-ignore */ new URL('/card-reader/reader.mjs', location.href).href)) as Reader
// the first time from a tap; <video playsinline muted> in a 3:4 box with object-fit: cover
const camera = openCardCamera(video, { expected: 2, onState })
camera.ask({ expected: 1, exclude: [{ rank: '8', suit: 'S' }, { rank: 'K', suit: 'D' }] }) // the third card
camera.close()
```

| State | Means | The screen may |
|---|---|---|
| `opening` | asking for the camera; with `allowed` it runs and only the nets still load | |
| `searching` | no new card in view; `left` = the sure hand has gone; `small` = cards are there, but too small to be mine | ask for the cards; start the next round |
| `reading` | `cards` so far with outlines, `ms` since the first came into view | show outlines, "1 card seen"; offer the picker after some seconds |
| `unsure` | after 1.5 s; cards that need an answer carry 1 to 4 `candidates` | ask; freeze what is shown, a later state may differ |
| `sure` | the hand, left to right, live outlines; stays until the cards leave | go on |
| `closed` | `why`: refused, none, failed (also: no answer for 5 s, the next opening gets a new worker), ended (in use elsewhere, or the phone took the camera), asked | open the picker |

- `ask(null)` = the camera stays on, nothing is read. `exclude` takes cards known by rank only (`?` or `*` as suit): each stands for one card of that rank, in every picture the same one.
- `light` in every live state = mean brightness, 0 to 255. `known` in every live state = my earlier cards seen in the same picture, for their outlines.
- One camera at a time. Close it when the screen goes; opening again needs no new tap in the same visit (to be tried on an iPhone).
- Vite does not let source files import from `public/`, hence the import by address. Nothing is sent anywhere: only the files of the site itself are fetched.

## In the app (`src/cardCamera.ts`)
- One `<video>` plays from the start of the camera to its end, 2 px large under the screens. It is read, and painted about 30 times a second into a `<canvas>` in each box of the screens. Never a second video on the stream, never one moved or taken out: a phone may then stop the others. Over each box lie the outlines: yellow while being read, paper white when sure, none while the places to hold the cards are shown.
- `unsure` with one open card is frozen until the player answers or the cards are gone. With two open cards the app goes on reading.
- `dark` = no card and a mean brightness under 16 (until 22 again). A guess: made-up hands were still read at 24, no real room was measured.
- `covered` is not trained and never said.
- The keys say why they are there (`NO_CAMERA` in `src/words.ts`). Only a refusal is remembered for the next opening.

## When the picture stops
- `reader.mjs` looks four times a second whether new pictures come. A video at pause is played again at once, one that stands still after 1.5 s (3 s for the first picture). Still nothing 1.5 s later: the old stream is let go and the camera opened again, on the same screen. If only the news of pictures stops while the clock of the video runs, it is opened again once and never closed. Stopped again within 10 s: `failed`, the keys, where "use the camera" tries again. So a reload is never needed.
- Pictures are counted with `requestVideoFrameCallback`, only while the video is not at pause (Chromium also calls it then). Without it the time of the video counts.
- Before 31 Dec, 11:30 every box had its own video. With a browser that stops the other videos of a stream (played by `training/picture-check.mjs`, "strict") the reader's one stood still and the next round never came.

## Cards of others
A card lower than 0.7 of mine is left out (`FAR` in `core.mjs`), as the mean of the last 8 pictures: one picture alone is off by a tenth and more. Mine = my known cards when they are in view, however far away the hand is; else the tallest card in the picture or my last sure hand, whichever is taller, kept until the page is closed.
- Made-up hands, right before and after the rule; size = the drawn height against my tallest card:

| | Before | 0.7 |
|---|---|---|
| the 300 hands below: two / third | 146 of 150 / 150 of 150 | the same |
| one card of three held away, size 0.7 to 1 | 42 of 44 | 42 of 44 |
| the same, size under 0.7 | 11 of 16 | 8 of 16 |
| one of two held away, size 0.7 to 1 / under 0.7 | 34 of 36 / 22 of 24 | 34 of 36 / 16 of 24 |
| tight fans, half of them the other way: two / third | 57 of 60 / 60 of 60 | the same |
| my two with a stranger's card of size 0.3 to 0.75 beside them | 28 of 50 | 45 of 50 |
| that card taken for my third one | 30 of 50 | 4 of 50 |

- Why not 0.75: of the 80 hands with a card of size 0.7 to 1 it read 69 on single pictures and 71 with the mean; no rule and 0.7 with the mean read 76.
- 30 new random rounds in the built app: all pairs and all third cards right, before and after.
- The net guesses a small card too tall: one of 0.6 is read as about 0.73 in the middle case, one of 0.45 as 0.55. So the rule is sure only below about half my size. To be set again with real cards.
- When only small cards are in view, the screen asks to come closer: without it a hand held much further away than the last one would be ignored in silence.
- **Still taken for mine:** cards of others as large as mine, also at the sides (about 9 % of the picture on each) and under the paper, where the player does not see them. Such a card beside my two still stops the reading with "hold still".

## Memory
ONNX Runtime asks for shared memory that may grow to 4 GB, and the browser reserves that much address space at once; an iPhone may refuse. `worker.mjs` lowers the limit to 128 MB when the runtime asks for it; the runtime's files are unchanged. Used: 29 MB after 40 pictures with 1 to 10 marks, 28 MB in Chromium in the app. Nobody has seen the effect on an iPhone.
- How to see it there: the keys come at once with "อ่านไพ่ไม่ได้", `/trial/` says "ระบบอ่านไม่ขึ้น", or the page reloads by itself.
- Then: 64 MB (`MOST = 1024`, tried in Node: runs), and if that is not it, a build of the runtime without threads, which needs no shared memory (a new download, to be decided).

## Numbers, 31 Dec 2026 evening: the first real deck
One photo of ten cards on a table at night (V.G. Gold-111, plastic). `training/real.py` cuts one to three neighbours out of it and turns, blurs, darkens or shrinks them (8 pictures each); `training/causes.mjs` says which step fails. "Held out" = A♥ 9♣ J♥ A♠ 5♠, never trained on as pictures. "Fanned" = the straightened real cards in a made-up hand, light and fingers as in training.

| | Before | After |
|---|---|---|
| Marks found by the finder (3,120) | 100 % | 100 % (not trained again) |
| Marks read right and surely: all / held out | 68.0 % / not split | 98.8 % / 98.0 % |
| A spade read as a club | 29 % of all marks, about 70 % on 2♠ 6♠ A♠ | 1 mark |
| Cut-out hands of 1, 2, 3 cards (144): fully right / sure but wrong | 91 / 26 | 144 / 0 |
| Fanned, held out, 2 cards (60): fully right / sure but wrong | 53.3 % / 4 hands | 88.3 % / 0, the rest asks |
| The same, 3 cards at once (60) | 35.0 % / 4 hands | 88.3 % / 0 |
| The same, the third card (60) | 75.0 % / 5 hands | 100 % / 0 |
| Fanned, all ten cards: 2 / 3 / third | 51.7 / 35.0 / 81.7 % | 95.0 / 95.0 / 98.3 %, 0 wrong |
| Old made-up set, 200 hands (seed 77): 2 / 3 / third | 97 / 92 / 100 % | 96 / 93 / 100 %, 0 wrong |

- **Why it failed:** our drawn spades stood on a short stub, the real ones on a long thin foot like our clubs. The reader had learned "long foot = club" and was sure of it. Not the size of the marks, the red stamp or the glare.
- Changed: `v_deck` in `training/cards.py` draws the deck after the photo, spades and clubs get many foot shapes, and a mark whose suit is hidden is taught as "any suit". Reader trained on for 2,000 steps with 4,800 new and 4,800 old frames, 21 minutes. The nets are as large as before, so the speed is too.
- **What this does not say:** one photo, one light, no real hand, no iPhone video. Its four spades showed the fault, so also the held-out ones are no blind test. 4, 7, 8, 10, Q, K and every diamond of this deck were never seen, only drawn by guess.
- Still weak: a mark half under another card (a 3♥ with half its heart was still read as 3♦ in some pictures), a 5♠ with its top covered (94.6 %), washed-out hearts and small spades in very poor light: the app then asks.

## Numbers, 31 Dec 2026, made-up pictures only (the nets of that morning)
300 hands drawn by our own code with letter shapes the nets never saw (300 = 150 of two, 150 of three), nearly half of them in dark evening light, with fingers, blur, noise and shine. Only hands in which every card shows one whole corner mark. **They say little about real cards:** same drawing code as the training, no real deck, no real camera, no real hand. No iPhone has run it.

| | Fully right | Sure but wrong | Unsure (asks) | Right card among the candidates |
|---|---|---|---|---|
| 2 cards, 150 hands | 97.3 % | 0 | 2.7 % | 3 of 4 |
| 3 cards at once, 150 hands (the app never asks this) | 94.0 % (96.7 % in the run before the change to `cardsFrom`) | 0 | 6.0 % | 9 of 9 |
| the third card, two known, 150 hands | 100 % | 0 | 0 | |

- 0 wrong in 300 hands still allows about 1 in 100. A single picture alone reads the whole hand in 95 to 96 % and has a wrong card in about 1 of 100; the votes over 8 pictures do the rest.
- Outline: corners off by 10 % of a card width in the middle case, 95 % within 20 %. Good for a soft highlight, not for an exact edge.
- Speed on the busy M1 in Chromium, one thread: finder 50 ms + reader 16 ms for 6 marks, 70 to 95 ms per picture with everything, 9 to 13 pictures a second. First sure hand 0.75 s after opening the first time (files on the same Mac), 0.4 s when opened again.
- In the built app (`training/app-check.mjs`, same Mac, files from the same Mac): from the tap to the answer 1.2 to 1.6 s the first time, from opening the app to the answer 1.0 to 1.9 s later; 9 to 10 pictures a second. The way over the air comes on top the first time.
- Whole rounds of random made-up hands in the built app (`training/app-hands.mjs`): the first 30 had all pairs right, but 1 wrong third card and 2 questions. The wrong one and one of the questions came while only my two were held up: a misread corner of a known card passed for the third one. Since then such a mark counts as the known card (`Watch.known`, `cardsFrom`), and 30 fresh rounds were all right. Replayed with 180 hands of two held up and waiting, in 16 pictures each: before 4 false questions and, with cards tapped by rank, 1 false third card; now none. About half of these hands served to find the rule.
- Size: weights 1.4 MB (finder 685 KB, reader 736 KB); ONNX Runtime 14.9 MB, 3.8 MB over the air; all about 16 MB stored, 4.4 MB sent with the compression of `app-check.mjs`.
- Not in the numbers: hands with a covered corner, cards fanned the other way, decks whose marks look different (only a big letter, suit beside the rank, four colours), jokers, card backs, other people's cards in the picture.

## Must be measured with the real deck
1. On the owner's iPhone in Safari, `/trial/` over https: pictures per second (pass 5, stop under 3), time to a steady read, warmth of the phone after 10 minutes.
2. All 52 cards of the deck: the 12 photos of `docs/photos.md`, or a slow clip of cards held as in play, then training goes on with them (`training/README.md`).
3. After that the trial of `docs/system.md` section 5: 100 hands of two, 50 of three, three lights, right or wrong, and 20 hands tapped by hand.
