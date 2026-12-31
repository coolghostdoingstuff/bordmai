// Taps that were not meant for what lies under the finger now.

/** A tap: when, where, on which screen (a number that grows with each), and on which button. */
export type Tap = { time: number; x: number; y: number; screen: number; button: string }

/** A finger that taps twice does it this fast, and this near. */
const TWICE = 400, NEAR = 24

/** The second half of a double tap, after the first one has changed the screen. The same button again ("back") counts. */
export const doubled = (a: Tap | null, b: Tap) =>
  !!a && a.screen !== b.screen && a.button !== b.button && b.time - a.time < TWICE && Math.hypot(b.x - a.x, b.y - a.y) < NEAR

/** The keys take no taps for so long after they came by themselves: the tap was meant for the screen before. */
export const DEAF = 500
