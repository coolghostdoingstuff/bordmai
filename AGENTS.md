# bordmai (บอดมั้ย)

Pok Deng at home with real cards, for one player on one phone: what did I get, draw or not, did I beat the dealer, how is tonight going. A person deals. Points only, never money.

Scope since 31 Dec 2026: my own hand only. No tables, no other players' phones, no server. Design: the top of `docs/system.md` and `docs/screens.md`; what is left: `docs/state.md`.

## Rules
- Everything runs in the page. Nothing is sent anywhere: no server, no accounts, no tracking. Camera pictures never leave the phone.
- The dealer's cards are not known: no screen asks for them. The advice uses only my cards, open cards and the house rules, never earlier rounds.
- The player can always go against the advice with one tap; the app remembers it as an override.
- House rules are settings with defaults, not fixed code. The rules engine (`src/rules.ts`) is pure, with a table of test hands.
- Tapping cards always works as fallback for the camera. A camera comes in only through the interface in `src/reader.ts`.
- Screen text is Thai and short. Code, comments, docs and commits are English.
- No secrets in the repo. Never print or read `.env*`.
- Card pictures, fonts and trained weights: only what we made ourselves, or a licence that allows this use, written down in `docs/assets.md`.
- `vercel.json` keeps `sin1`. The site is static files, so no function runs today.
- Work on a branch. Push, merge and release only as the owner allows.

## Code
Vite, React, TypeScript; a static site. `npm run dev` (127.0.0.1), `npm run check` (types, lint, tests, build).

| File | What |
|---|---|
| `src/rules.ts` | hands, multiples, result by the house rules |
| `src/advice.ts` | exact chance to win, draw or stay |
| `src/night.ts` | the round's steps, tonight's rounds, statistics, undo, saving |
| `src/captions.ts`, `captions.json` | the teasing line on answers and results: which kind fits, which text; the texts |
| `src/cards.ts` | the deck, and cards tapped by rank without a suit |
| `src/reader.ts`, `useReader.ts` | the place for the camera: what a reader has to do, and the gate against reading an old hand again |
| `src/cardCamera.ts`, `public/card-reader/` | the real camera behind that interface; how it reads: `docs/camera.md` |
| `src/fakeReader.ts` | a pretend camera for `npm run dev`: `/?camera=fake` or `/?camera=manual` |
| `src/App.tsx` | which screen is there, and what a tap or a read card does |
| `src/Screens.tsx`, `Pick.tsx`, `Tonight.tsx`, `Rules.tsx`, `parts.tsx`, `art.ts`, `words.ts` | the screens and what they are made of; `art.ts` draws the cards |
| `src/Stage.tsx`, `style.css` | the moves; the look |
| `src/taps.ts` | which taps do not count: half a double tap, just after a change by itself |
| `src/sw.js`, `useUpdate.ts`, `vite.config.ts`, `public/` | without a connection, new versions, Home Screen |
| `test/flows.mjs` | the flows only a browser can show; by hand, how is at its top |
