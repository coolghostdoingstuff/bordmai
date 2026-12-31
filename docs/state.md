# State, 31 Dec 2026, branch `camera`

Works: whole rounds in look A with the shorter flow (`docs/screens.md`), picked by hand by rank; tonight; house rules; from the Home Screen and without a connection. The camera reads my two cards and the third one, and the answer comes by itself (`src/cardCamera.ts`). **Tried with made-up pictures in Chromium; on the owner's iPhone the camera opens (31 Dec), but hung at the next round: changed since, not tried there again. The real deck hardly read at first (spades taken for clubs); the reader was trained on after one photo of it, evening of 31 Dec: numbers in `docs/camera.md`, not yet tried in play.** The first visit begins with "tap to open the camera"; after that the camera opens with the app.

The dealer's cards are not known and never entered (owner, 31 Dec). Saved data that is damaged or from an older version always opens; damaged rounds are left out.

## The round (`src/night.ts`)
- The advice counts as followed. `play.move` holds only what the player chose against it (or chose at all, when the advice is off). What was done is read from the cards at the end: two = stayed, three = drew.
- A result saves the round at the tap and empties the hand; the 1.8 s moment is only a picture (`App.tsx`). A reload in that moment loses nothing.
- `play.advice` keeps what the app had said when the third card came: "same suit" pressed only then may change the advice for the two, not what was followed.
- Back goes one step: third card, own choice, hand, last round. By hand the first card stays in its slot; the next step back takes it out, and only the one after that opens the last round.
- **Taps not meant** (`src/taps.ts`): the second half of a double tap (within 400 ms and 24 px, on another button of another screen) does not count; the keys are deaf for 500 ms after they came by themselves at the end of the 1.2 s. A tap elsewhere, or the same button again, always counts.
- "Dealer's pok / fold" is one button: lost 1, neither for nor against the advice; "fold ½" is one more tap on the lost screen. It offers only what the house rules allow: no fold below the draw limit, no "pok" where a dealer's pok does not end the round.

## The teasing line (`src/captions.ts`, texts in `src/captions.json`)
- One on every answer and result (owner, 31 Dec, as from a friend at the table). It is a strip laid over the woven band; on a pok across the robe of the king or queen, after card 3 under the chance. It moves nothing, takes no tap, and comes after the answer for a screen reader.
- **Which kind:** `must_draw` below the limit, or when drawing is better by 20 points or more. `better_draw` for other draws, also my own against the advice. `stay_close` when the chances are 10 points or less apart, and for staying against the advice. After card 3 "good" = 50 % or more and no worse than the two cards. "Big" = 2 deng or more. Another multiple tapped on a lost round changes the kind.
- **Three texts have a condition** (top of the file): "blank" only with 0 points, "trust me, stay" only when the app says stay, "told you" and "sorry" only when it had said draw.
- Random, never the same twice in a row of one kind. The last 8 of each kind are kept with their hand and round (`bordmai.captions` in the browser's store), so a reload, a step back or a sleeping camera brings the same text.
- No text for: advice off, before the choice. New texts: 28 characters fit at 360 px in one line; `test/flows.mjs` measures every one it meets.

## The house rules (`src/rules.ts`, owner, 31 Dec 09:47)
- Two cards with 0 to 3 points must draw, 4 to 7 may choose, 8 and 9 are a pok. Multiple = how many cards share one number, or else one suit, all cards of the hand: two cards 2, three cards 3, never more. Two of three alike count nothing. No other hands: three of one number, a row, J Q K are only their points.
- A hand is a pok or its points; the higher multiple decides equal points. A pok beats every other hand.
- Fixed now: the multiples. Still settings: forced draw, equal points, folding, the dealer's pok, when the dealer is taken to draw.
- Advice under these rules: 4 always draws; 5 draws, but stays when both cards are of one suit; 6 and 7 stay.
- Checked with a second, separately written count of every deal: all 169 kinds of two cards, 60 hands of three.
- Rounds saved by older versions open: the score stays as told, the hand itself is worked out again by these rules.

## Cards by rank only (`src/cards.ts`)
- `7?` = suit not told, and not all of one suit; `7*` = all cards of the hand share a suit, not known which. "Same suit" before the last rank makes the second kind. If it is not pressed, the hand counts as not of one suit.
- Points and multiples come out right from that.
- **The chance** is the plain mean over every real hand the ranks can be, all equally likely, each counted exactly as before (`realHands`, `odds`). That is what a player knows who has seen only the ranks. For two cards it makes no difference: suits matter only by being the same or not, so all real hands have the same chance. For three they differ a little, by which cards the dealer cannot have. Tested against the mean of all hands, one by one.
- A card read by the camera and one tapped can stand in one hand; the read one keeps its suit. Two tapped as one suit and a third one read: the app asks once whether it is the same suit (`askSuit`).

## For the camera: `src/reader.ts`
The screens know only this file. A real reader is an object with the type `Reader`, made in `src/main.tsx`: the real one is `src/cardCamera.ts`, below what any reader has to do.

| | What it has to do |
|---|---|
| `state()` `subscribe()` | The state now, the same object until it changes, and a call at each change. |
| `off` | Not running. The screens show "the camera sleeps" with a button. |
| `asking` | Only while the browser's question for the camera is open. The screens say "press allow". |
| `opening` | The rest of the time from `start()` until the first picture has been looked at: allowed already, the camera opens, the reader loads. |
| `refused` | No camera or not allowed. The keys open by themselves; "use the camera" there calls `start()` again. `why` = the small words there: `refused` (not allowed), `none`, `failed` (the reader does not run, or files not there after 15 s), `ended` (in use elsewhere). Also when the phone takes the camera away while the page is shown (the track ends or goes mute: a call, another app): let go of everything and report `refused`, never the last picture as `sure`. |
| `stop()` | Ends a start still under way too: a picture or a reader that arrives after it is closed at once and the state stays `off`. Else the camera opens on a hidden page. A `start()` after it begins anew. |
| `searching` | No card in the picture. `dark` = too dark to tell, `small` = only cards too small to be mine (the screen asks to come closer); then nobody takes the cards for gone. |
| `reading` | Something is there, not all read. `cards` = those already sure, `covered` = a finger on a corner. For card 3 this makes the window grow. |
| `unsure` | One card is not sure: `cards` = the sure ones, `candidates` = up to four guesses, best first (one alone is filled up from `guesses`). It stays until `look()` is called or the cards are gone, so that nothing changes under the finger. |
| `sure` | All cards that were asked for, and only the new ones. |
| `look({ want, known })` | `want` 2 with nothing known, or 3 with my two cards. Leave out the known ones (`newOnes`, it also copes with tapped cards). More new cards in view than wanted: go on reading. `null` = keep the picture, read nothing. The state goes to `searching` or stays; it never carries an old `sure` over as a new one. |
| `show(box)` | Puts the live picture into the box, filling it, and marks the cards it sees (paper white, 7 px; yellow while being read). Two boxes at once happen during a move. The real camera paints all of them from its one `<video>` (`docs/camera.md`). |

- **The old hand is not read again.** `pass()` sits between reader and screens: after a result or a step back it lets nothing through until no card was seen for 1 s, or only other cards are seen. The reader need not care.
- `useReader.ts` opens the camera when the app opens, closes it when the page is hidden, and lets it sleep after 2 minutes in which nothing changes and no card is seen, all are read (`sure`), or the screen asks for none (`idle` in `reader.ts`). It does not sleep while it opens or reads for a screen, or a guess waits for a tap.
- Try it: `npm run dev`, then `/?camera=fake` (deals by itself) or `/?camera=manual` and in the console `fake.see('7H', '8C')`, `fake.clear()`, `fake.set({ at: 'refused' })`. The built app does not contain it.
- **When the camera runs:** never before the first tap; from then on it opens with the app (`bordmai.camera` in the browser's store: `yes`, or `no` after a refusal, then the keys come first). Off on a hidden page and under the keys, tonight and the rules; back by itself if it ran before. No https, no camera, refused, files failed or not there after 15 s, taken away by the phone: the keys, and "use the camera" there tries again.
- **Its files** (16 MB stored, 4.4 MB sent) are fetched when the camera is opened, not at the first visit. Once it has read a picture, `src/sw.js` keeps them for use without a connection. The build puts them into `/card-reader-<version>/`, so an old module never meets new weights; someone who uses the camera gets a new reader together with the new app, all or nothing. The page does not reload for a new version while the camera opens.
- A third card of the same rank as one tapped by rank is a new card only when both are in the picture. Held up alone it is taken for the known one: hold up all three, or tap it.
- **Browser checks, run by hand** after `npm run build`: `training/app-check.mjs` (rounds with the camera, sheets, hidden page, no connection, refused, files stuck, new version), `training/picture-check.mjs` (5 rounds each way: the live picture keeps moving, one video plays, it comes back when it stops), `training/app-hands.mjs` (random hands), `test/flows.mjs` (by hand).

## Home Screen
- `src/sw.js` keeps all our files, and only those. It looks for a new version at each opening and each time the app comes back from the background; the page opens again with it as soon as no hand is in play (`src/useUpdate.ts`), also not with one card tapped, at a result, or on the pages for tonight and the rules. With a camera this means a new start of it, and maybe the browser's question again. The version before stays stored for a page still open. A phone that has the build before this one needs one more opening for the change.
- The clock on an iPhone is always white over the page, so a card with a light upper half begins below it. In Safari there is no such strip.
- The screen stays on until 10 minutes after the last tap or card, where the browser allows it (iOS 16.4 and later).

## Not there
- "A finger covers the corner" (not trained, never shown); sound; being the dealer oneself; stakes other than 1 point; old nights (only tonight is kept).

## To decide or to try
- **The next round on the iPhone:** the hang of 31 Dec was never seen in Safari's engine here, so the cause is likely, not proved. If it still hangs, look next at the camera being opened anew after every hand from the keys.
- **Hardly tried on a real iPhone:** only the first opening of the camera; the rest in Chromium only, at 402 x 874, 402 x 740, 360 x 640 and 375 x 553. To look at first: the two halves and the band, the grain, the big words, the Home Screen edges, the screen staying on, the first opening without a connection.
- Advice picks the better chance to win. By expected points it would differ on some close hands, such as a pair of twos.
- The chances take the dealer to draw on 0 to 4 points (house rule page). A real dealer chooses freely.
- With "the dealer's pok ends the round" on, the chance leaves dealer poks out from my choice on (Eri, 31 Dec); when I hold a pok, or with the rule off, they count.
- With the advice off, no chance is shown before the choice; after it, it is.
