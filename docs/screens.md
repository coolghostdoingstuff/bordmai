# Screens: look A, the card with two heads

Chosen by the owner on 31 Dec 2026 ("เอา A แต่ทำสวยกว่านี้อีกหน่อยนะ": A, a little more beautiful). Pictures of the built app, from before the captions and the house rules of 09:47: `docs/screens/sheet.jpg`. The values are the tokens on top of `src/style.css`; this file says what they mean.

One player, cards in one hand, phone in the other, 20 to 50 short rounds in warm evening light. Finished = I knew at a glance whether to draw, and the round is counted.

## Flow
1. **Camera waits.** Two cards seen: the answer comes by itself. One card not sure: four guesses, one tap; "other card" opens the keys.
2. **Answer.** Red = draw, ink = stay. The advice counts as followed; going against it is one tap, below the limit too. Each percentage stands on the choice it belongs to.
   - Draw: showing card 3 counts as drawn. The window grows while a card is in it but not read.
   - Stay: won / tie / lost are already there.
3. **After card 3** or **pok:** the chance, then won / tie / lost.
4. **Result** = saved. The moment lasts 1.8 s; new cards or a tap end it sooner. Lost: 1 is set, 2, 3 or "fold ½" stay there until the next cards.
5. **Back** is top left in every playing state, one step for one tap, also into the last round.

| Taps per round | Camera | By hand |
|---|---|---|
| Stay / draw as advised / pok | 1 / 1 / 1 | 3 / 5 / 3 |
| Against the advice: stay instead of draw | +1 | 4 in all |
| Against the advice: draw instead of stay | +1 | 5 in all, straight to the keys |

- **Keys:** ranks only, no confirm. "Same suit" before the last rank. The slot to fill has a blue ring; a rank already used is yellow. My cards are buttons on every answer: tap the wrong one, tap the right rank.
- **Without a camera** the keys are the first screen, the window for card 3 is a card back to tap, and the lost row stands above the keys.
- **Tonight:** the last 12 rounds, "all" when there are more; "start again" asks once in the same row.

## What the parts mean
- **Colour of the upper half is the answer:** red draw, ink stay, blue won, grey-violet lost, paper tie and card 3, yellow pok (king for 9, queen for 8).
- The two halves meet at a woven band that rises 13 % of the width. Frame, print and light come from the back of a card.
- **Ten pips** on the card 3 screen: one for each 10 % of the chance; all ten, and "100%", only when it is certain.
- **The big words** are SVG text in a box measured for each word (`BOX` in `src/parts.tsx`), so that no Thai mark is cut. A new word needs its own box.
- **The teasing line** is a strip of paper with a small point, as said by someone: over the band, tilted like it. 26 px (28 on a result and after card 3), 22 or more on small phones. The answer and the chance are read first; it never covers them or a button.
- Text 18 px or more (17 in the top row and the quiet row on narrow phones), tap areas 42 px or more.

## Motion, all under 400 ms (`src/Stage.tsx`)
Answer: the halves close and the word is stamped. Card 3: the halves open, the card lands. Result: the card turns over. Next round: it is dealt away. Pages: up and down. A tap during a move ends the move and counts for what lies there now. A step back has no move. With reduced motion nothing moves.

## Sizes
Container queries on `.ph` (iOS 16). Under 800 high: Safari with its bars; under 690: small phones; under 600: an old small iPhone in Safari; under 385 wide: narrow. The word gives way first, then the cards; never the answer, the chance, going against it or back. Wider than 440: the card stays 430 wide.

## Must not happen
Asking for the dealer's cards · money signs · a camera picture saved or sent · advice while a card is unsure · a moment that blocks a tap · a crown or robe that looks like a real or Thai royal one.
