export type Rank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";
export type Suit = "S" | "H" | "D" | "C";
export type Card = { rank: Rank; suit: Suit };

/** Places are 0..1 of the picture that is read: the upright 3:4 middle of the video.
 *  Show the video in a 3:4 box with `object-fit: cover` and they fit without any sums. */
export type Point = [x: number, y: number];
export type SeenCard = Card & {
  /** 0..1. In a sure hand every card has 0.8 or more. */
  sure: number;
  /** Middle of the corner mark that was read. */
  x: number;
  y: number;
  /** The whole card, also where other cards or fingers cover it: top left, top right, bottom right, bottom left, as seen from the read mark. */
  outline: [Point, Point, Point, Point];
};
export type UnsureCard = SeenCard & { /** Only on cards that need an answer: 1 to 4 cards, likeliest first. */ candidates?: Card[] };

/** What is asked: `expected` new cards; `exclude` = cards already known, skipped when seen;
 *  with "?" or "*" as suit one is known by rank only and stands for any one card of that rank.
 *  My first two cards: { expected: 2 }. The third card: { expected: 1, exclude: my two }. */
export type Question = { expected: number; exclude?: { rank: Rank; suit: Suit | "?" | "*" }[] };

/** Cards from `exclude` seen in this picture, for their outlines. */
type Live = { known: SeenCard[]; /** 0..255, how bright the picture is. */ light: number; /** Milliseconds from picture to answer. */ pictureMs: number };

export type State =
  /** `allowed` = the camera runs, only the nets are still loading. */
  | { kind: "opening"; allowed: boolean }
  /** No new card in view. `left` = a sure hand was there and has gone, until the next card comes.
   *  `small` = there are cards, but clearly smaller than mine: somebody else's, or mine held too far away. */
  | ({ kind: "searching"; left: boolean; small: boolean } & Live)
  /** 0 to `expected` cards so far, left to right. `ms` since the first card came into view. */
  | ({ kind: "reading"; cards: SeenCard[]; ms: number } & Live)
  /** All cards in view for 1.5 s and at least one not sure: ask the player. It may still turn into "sure" by itself, so freeze it once shown. */
  | ({ kind: "unsure"; cards: UnsureCard[]; ms: number } & Live)
  /** The hand, left to right. It stays, with live outlines, until the cards leave, another sure hand comes or `ask` is called. `ms` = how long the read took. */
  | ({ kind: "sure"; cards: SeenCard[]; ms: number } & Live)
  /** The end; no more states follow. refused = no permission, none = no camera, failed = nets or video did not start or no longer answer, also after playing again and one new opening of the camera, ended = the camera is in use elsewhere, or the phone took it away while the page is shown, asked = close(). */
  | { kind: "closed"; why: "refused" | "none" | "failed" | "ended" | "asked" };

/** Opens the rear camera into `video` (needs https or localhost; the first time from a tap) and reads until `close`.
 *  `onState` is called for every picture, about 5 to 14 times a second. */
export function openCardCamera(video: HTMLVideoElement, options: Question & { onState(state: State): void }): {
  /** A new question; reading starts afresh, the camera stays on. null = read nothing until the next question. */
  ask(question: Question | null): void;
  close(): void;
};
/** Loads the nets early (about 5 MB over the air). Optional. */
export function warmUp(): Promise<void>;
