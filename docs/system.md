# cards: system design, Pok Deng with real cards and the camera

> **Scope since 31 Dec 2026 (owner), replaces the shared table.** The app looks at my hand only, on one phone: what I got, draw or not, did I beat the dealer, tonight's statistics; going against the advice is one tap. Dropped: tables, QR, seats, names, the dealer's phone, the iPad view, server state, Redis, polling, being the dealer. Nothing is sent anywhere.
> - **Round:** my two cards, advice with my chance to win, third card if drawn, then won / tie / lost by tap (when lost, the dealer's multiple can be tapped), then the result. The dealer's cards are not known and never entered. A dealer's pok before my choice is one tap.
> - **Still valid below:** section 2 for HR 1, 3, 8, 9, 13; "pok beats every hand that is not a pok"; part A (card reading), B, and section 5 (camera trial). HR 6 is now "the dealer is taken to draw with 0 to 3, 4 or 5 points", default 4, and only feeds the chances. HR 4 and 5 are fixed since 31 Dec, 09:47 (owner): the multiple is the number of cards when all share one number or one suit, 3 at most; no three of a kind, straights or three faces as hands of their own. HR 2, 7, 10, 11 are gone; HR 12 is 1 point.
> - **Not valid:** sections 1, 3 C to E, 4, steps 2 to 5 of section 6. Advice: the exact chance to beat the dealer, all unseen cards equally likely; when the dealer's pok ends the round (HR 3) and I hold no pok, dealer poks are left out, because the round would be over already; the better chance wins, a tie means stay; below the limit the house rule says draw.
> - **Built as** a static site with Vite and React instead of Next.js: there is no server part left.

31 Dec 2026 · planner · job `jobs/cards/cards-261231-1.md` · design only · facts from `reports/cards-facts-2026-12-31.md` (its UNSURE lines stay UNSURE).
Owner (31 Dec, corrected 02:52): the dealer is a person, all cards are real; the app reads, counts and gives a hint, the player decides. Designed for 2 to 8 phones, the dealer's included.
Marks: **HR n** = a house rule decides (section 2) · **[P]** = the planner's own decision · **LOOK UP** = not in the facts file.

In short: one web page per phone; the table state lives on the server; rules are one pure module with settings; cards are read on the phone; the hint is worked out on the phone from what that phone may show; tapping a card is always there as correction and fallback.

## 1. One round

| # | State | Who acts | Camera | Phones show | May go wrong |
|---|---|---|---|---|---|
| 0 | Table open | Dealer opens a table, picks rules; players scan the QR, type a name | off | Dealer: QR, seats, rules. Player: seat, rules in short | Phone joins twice: same seat key, same seat. Late joiner waits a round |
| 1 | Deal | Dealer deals two cards each, taps "Dealt" (stake: HR 12) | off | "Pick up your cards" | Seat is away: dealer marks "sits out" |
| 2 | Read two | All players and the dealer, at once | on: looks for exactly 2 cards, then stops | Own: two cards, points, "Right" or tap a card to correct. Others: "has cards" | Wrong or missing read, no camera permission: picker. Card already at another seat: 3A |
| 3 | Pok check | App | off | Player pok 8 or 9: opens to all at once, seat is done (HR 2). Dealer pok: when all hands are confirmed, all open, go to 7, nobody draws (HR 3) | A player decides too early: choices unlock when the dealer's two cards are confirmed [P] |
| 4 | Decide | Each seat without pok (order: HR 10) | off | Below the limit: only "Draw" (HR 1). Else Draw / Stay / Fold (HR 9) and the **hint** (HR 14). Others: "drew / stays / folded" | No answer: after a timer the dealer may set "stay" [P]. Wrong tap: undo until the card is dealt |
| 5 | Third card | Dealer deals to the seats on the "wants a card" list; they read again | on: looks for 3 cards | Own: three cards, points, name of a special hand. Others: "3 cards" | Only the old two shown: app waits for the third |
| 6 | Dealer's turn | Dealer | on if the dealer draws | Dealer: who holds 2 or 3 cards (counts only); "Open these seats first" (HR 7); Draw / Stay with the dealer's own hint (HR 6). A called seat may get "Fight / Fold" (HR 9) | Dealer forgets a seat: "Open all" always ends the round |
| 7 | Open and compare | App (rules engine) | off | All: every hand still in, the dealer's hand, win / lose / tie, the multiple (HR 4, 5, 8) | Real cards differ from the app: dealer can "fix a hand" before points count [P] |
| 8 | Points, next round | Dealer taps "Next round" | off | Scoreboard, who deals next (HR 11) | Phone dropped: it comes back into the same state (3D) |

## 2. House rules as settings

The two rule sources in the facts file (A = Wikipedia, B = a casino page) disagree on multiples and on the dealer's draw, so both are settings.

| HR | Setting | Default | Other choices | Basis |
|---|---|---|---|---|
| 1 | Forced draw | below 4 must draw | off, another limit | owner's words; no forced draw in A or B |
| 2 | Player pok | opens at once, no draw, beats every hand that is not a pok; pok 9 beats pok 8 | opens with the rest | A and B; "9 beats 8" only in B (UNSURE) |
| 3 | Dealer pok | round stops, all compare with two cards | players may still draw | common as far as I know |
| 4 | Multiples (deng), two cards | same suit or pair ×2, also on a pok | off | A |
| 5 | Three-card hands | three of a kind ×5 > straight flush ×5 > straight ×3 > three face cards ×3 > points; three of one suit ×3 | set B: straight and flush ×2, three of a kind and straight flush ×3 | A (its order is not consistent; straight values from memory, UNSURE) |
| 6 | Dealer's draw | dealer chooses freely | fixed: draws on 0 to 4 (B) | A |
| 7 | Dealer opens some seats first | allowed: open and settle chosen seats, then draw | all open together | common as far as I know |
| 8 | Same hand and points | the higher multiple wins; equal: no points move | always a tie | A and B |
| 9 | Fold | after two cards, at 4 or more; costs half the stake; hand stays hidden | off; fight or fold when the dealer calls | guess; the owner named fold, no source has it |
| 10 | Order of deciding | all seats at once; third cards dealt in seat order | one seat at a time | guess; real play goes seat by seat |
| 11 | Dealer change | stays until handed on | every N rounds; a pok takes the deal | guess |
| 12 | Stake | 1 point per seat per round, times the winner's multiple | each player picks 1 to 5 before the deal | guess |
| 13 | Hints | on, draw or stay only | off for the table | owner (hint), Eri (switch) |

Fixed (A and B agree): ace 1, ten and faces 0, points = last digit of the sum; one draw at most; a pok cannot draw. One deck of 52, no jokers.

## 3. Parts

| Part | Does | Simplest way that works (chosen) | Alternative | Why |
|---|---|---|---|---|
| A. Card reading | camera frames in; cards (rank, suit, how sure) out | On the phone, in a Safari tab: rear camera through `getUserMedia` (HTTPS, started by a tap); a small detector for the **corner marks**, 52 classes, in ONNX Runtime Web on WASM, one worker kept alive. A card counts when seen in about 5 of the last 8 frames | A still picture sent to a vision model on a server | Pictures stay on the phone, no cost per read. WebGPU is in Safari 26, but ONNX Runtime on it is UNSURE, so WASM. Speed and accuracy are unknown: trial first (section 5) |
| B. Rules engine | settings + hands in; hand name, points, multiple, allowed buttons, results out | One TypeScript module without input or output, with a table of test hands; the server judges, the phone uses the same module to show "3 points, must draw" at once | A rule script the owner edits | A new house rule = one setting and its tests |
| C. Hint | "draw" or "stay" with a few words of reason, on the own phone only, for players and dealer alike | One function `hint(ownView, settings)` that runs **on the phone**. `ownView` is what the server already sends that phone: own cards, cards open to all. First version: of the cards this seat has not seen, how many raise the points, lower them, or lose a ×2: "4 points: 19 of 50 cards help, 16 hurt: draw" | Worked out on the server, fenced off from the full table | Hidden hands never reach the phone, so the hint cannot use them; a test with two tables that differ only in hidden hands expects the same hint. The later algorithm replaces the body of this one function. No hint on a forced draw or a pok |
| D. Table state | one truth for seats, round state, hands, points | One Next.js app on Vercel: `POST action` (checked by B, one atomic update), `GET view` (filtered per seat); the state is one JSON record in a small Redis store; phones ask every 2 s in a round, every 5 s between rounds, not while hidden | Vercel WebSockets: on all plans since Oct 2026, but closed after 300 s on Hobby, and Redis is still needed | "Drops and comes back" is free: the phone asks again. 8 phones = about 14,400 requests an hour; Hobby allows 1,000,000 a month (about 69 hours); over the limit the site pauses for 30 days, so a table ends itself after 30 minutes without a move [P]. Free limits of the store: LOOK UP |
| E. Screens | join, lobby, read, decide with hint, wait, dealer's turn, result, scoreboard, rules | Pages of the same app, one address for the whole round, Thai text, big buttons, screen kept awake (LOOK UP) | A separate static page | One repo, one Vercel project. The designer's sheet rules here |

A. Card reading, the hard points:
- **Fanned cards.** Every card in a fan shows at least one corner, so the reader looks for corners, not whole cards. Two corners of one card count once; upside-down corners must read too (6 and 9).
- **The model: we train our own** [P]. The ready ones are AGPL or state no licence, the picture sets are unclear or non-commercial, and the best documented one reports recall 0.847, "not casino accuracy". Our pictures: the owner photographs each of the 52 house cards; a script pastes them into thousands of made-up fans over home backgrounds, with light, blur and glare changed. The training tool must leave the model ours (LOOK UP; many YOLO tools are AGPL). A new deck needs new photos and a new run.
- **Wrong and missing reads.** A read never counts before "Right" is tapped. Tap a card for a 13 × 4 picker; "add card" when one is missing. No steady read after 5 s: the picker opens by itself.
- **Same card twice.** The server keeps the cards claimed this round. The later seat is asked to check; if it confirms, the earlier seat is asked too. Nobody is told which seat [P].
- **Light.** Evening ceiling light, glare on plastic cards and finger shadows are the normal case: a frame guide and hints ("closer", "less glare"). Torch from a web page: LOOK UP.
- **Safari tab, not Home Screen** [P]. A Home Screen page may not keep the camera permission (WebKit bug 280394, open); a changing address may drop it (UNSURE).
- **Holding.** Rear camera, phone over the fan, only while reading. The phone on a stand with the camera left on ("video call") is tried in the same trial [P].

D. Keys: joining gives the phone a random seat key, kept on the phone; the same key returns the same seat. Key lost: the dealer shows a QR for that seat. Tables have a random code and end after 12 hours at the latest. No accounts; a nickname is the only personal detail.

## 4. What others see, and when

| Moment | Others see | Never |
|---|---|---|
| Before opening | name, "has cards / drew / stays / folded", number of cards | cards, points, anyone's hint |
| Pok | that hand, at once (HR 2) | |
| Dealer opens some seats | those hands, the dealer's hand, their results | the other seats' hands |
| Open all | every hand still in, results, points | folded hands (HR 9) |

The server knows all hands, because it judges; each phone gets only its own view. Pictures never leave the phone. Cheating: a player could "correct" a read to a card they do not hold, but the real cards land on the table at the end. So only two cheap things: the same-card check, and a small "typed by hand" mark on an opened hand [P].

## 5. The riskiest assumption and its trial

Assumption (Eri's guess, made sharper): **a phone browser reads two or three fanned cards of the house deck, in evening home light, right and faster than tapping them in.** Two App Store apps claim it on the phone (their own claims); nothing was found for a browser. The rest is ordinary work.

Trial, one page without table or rules, in two parts [P]:
- **Speed, some hours:** a detector of the planned size with untrained weights, on the owner's iPhone in Safari. No licence question; it shows at once whether the browser is fast enough.
- **Accuracy, 1 to 2 days:** our own model. The owner deals 100 hands of two cards and 50 of three from the house deck, in three lights (ceiling light at night, a lamp from the side, daylight), and taps right or wrong after each read. The page also times 20 hands typed with the picker, so the camera is judged against the real alternative. About 40 minutes of the owner's time, the 52 photos included.

| | Pass | Stop |
|---|---|---|
| Frames read per second on the owner's iPhone | 5 or more | under 3 |
| Two-card hands fully right, no correction | 90 % or more | under 75 % |
| Three-card hands fully right | 85 % or more | under 65 % |
| A wrong card shown as sure | 3 % of cards or less | over 8 % |
| Time from cards in view to a steady read | half within 2 s, 95 % within 5 s | half over 4 s |

Between pass and stop: one round of tuning with more photos, then the same trial again. Stop after that: the first version is played by tapping, and question 3 decides what follows.

## 6. Build order

| Step | What | The owner can try | Seat · model · effort | After |
|---|---|---|---|---|
| 0 | Camera trial: speed page, picture maker, own model, accuracy page | the speed number, then 150 hands on the iPhone | worker · Opus 5.6 · high (no test catches a wrong model choice) | repo on Vercel |
| 1 | Rules engine with the settings of section 2, the first hint, tables of test hands | a page: type a hand, see points, multiple, winner, hint | worker · Sonnet 5.6 · medium (contained, tests catch mistakes) | repo; beside 0 |
| 2 | Table by tapping: QR join, seats, round states, own views, hint, result, scoreboard | a whole round at home, cards tapped in | worker · Opus 5.6 · medium · tester · Sonnet 5.6 · medium (four windows) · checker · Opus 5.6 · medium | 1 |
| 3 | Camera in the table; the picker stays as correction | the same round, read by camera | worker · Opus 5.6 · medium | 0 passed, 2 |
| 4 | Rules screen, "open these seats first", fold choices, dealer change, hints off | change rules at the table | worker · Sonnet 5.6 · medium | 2 |
| 5 | Drop and return, same card twice, screen awake, sounds, Thai text | an evening of real play | worker · Sonnet 5.6 · medium · helper full run · tester · checker | 3, 4 |

Should the version without the camera come first? **The trial first, the tap table second, the camera third** [P]. The trial is small and decides the shape of the product. The tap table is no detour: its picker is the correction the camera needs anyway, and it already meets "a round runs through on the phones" if the camera fails. Before step 0: this file and the designer's sheet go to the owner, then the planner writes the task plan for the new repo. Later: the real hint algorithm, other games.

Owner's part: open the repo and the Vercel project (Hobby is for personal use without money, which fits) and add the free store to it.

## 7. Questions for the owner

1. How are multiples counted at your home? a) home style: pair or same suit ×2; three of one suit, straight, three face cards ×3; three of a kind, straight flush ×5. b) casino style: straight and flush ×2; three of a kind and straight flush ×3. Default: a.
2. Fold: a) no fold; b) fold after two cards, lose half; c) fight or fold when the dealer calls. Default: b, with a switch to turn it off.
3. If the camera trial stops: a) play by tapping, camera later; b) send pictures to an AI service on a server (pictures leave the phone, each read costs money). Default: a.
4. For a first quick measurement only, may a ready model with an AGPL licence run on your phone? It never goes into the app. a) no, our own model from the start (1 to 2 days later); b) yes. Default: a.
5. Points per round: a) every round is worth 1 point, times the multiple; b) each player picks 1 to 5 before the deal. Default: a.

Planner's own decisions: every **[P]**, the "guess" defaults of section 2, the hint on the phone and its first version, polling with Redis, corner reading on the phone with our own model, the numbers of section 5, the order of section 6. Not decided here: the screens (designer). The job file was not changed (brief: only this file).
