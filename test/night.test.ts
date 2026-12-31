import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guesses, type Held } from '../src/cards.ts'
import type { Outcome } from '../src/rules.ts'
import { act, canFold, dealerDengs, load, newState, nightOf, save, stats, stepOf, type Action, type State } from '../src/night.ts'

const EVENING = new Date(2026, 11, 31, 20, 0)
const cards = (s: string) => s.split(' ') as Held[]
const run = (s: State, ...actions: Action[]) => actions.reduce((x, a) => act(x, a, EVENING), s)
const start = () => newState(EVENING)
const hand = (s: string): Action => ({ do: 'cards', cards: cards(s) })
const told = (outcome: Outcome): Action => ({ do: 'told', outcome })
const DRAW: Action = { do: 'move', move: 'draw' }
const STAY: Action = { do: 'move', move: 'stay' }
const QUIT: Action = { do: 'quit' }
const UNDO: Action = { do: 'undo' }

test('advice counts as followed: a round is read, drawn or stayed, told, and the next one begins by itself', () => {
  let s = start()
  const go = (a: Action, step: string) => { s = run(s, a); assert.equal(stepOf(s), step) }
  assert.equal(stepOf(s), 'read')
  go(hand('KS 2D'), 'draw')
  go(hand('KS 2D 6H'), 'third')
  go(told('win'), 'read')
  go(hand('KS 7D'), 'stay')
  go(told('lose'), 'read')
  assert.deepEqual(s.rounds.map((r) => [r.score, r.move, r.advice]), [[1, 'draw', 'draw'], [-1, 'stay', 'stay']])
})

test('going against the advice is one step in both directions, below the limit too', () => {
  const below = run(start(), hand('KS 2D'), STAY), over = run(start(), hand('KS 7D'), DRAW)
  assert.deepEqual([stepOf(below), stepOf(over)], ['stay', 'draw'])
  assert.deepEqual([stepOf(run(below, DRAW)), run(below, DRAW).play.move], ['draw', null])
  const s = run(below, told('win'), hand('KS 7D'), DRAW, hand('KS 7D 5H'), told('lose'))
  assert.deepEqual(s.rounds.map((r) => [r.move, r.advice]), [['stay', 'draw'], ['draw', 'stay']])
  // By hand the third card comes without the red screen between.
  assert.equal(run(start(), hand('KS 7D'), hand('KS 7D 5H'), told('lose')).rounds[0]!.move, 'draw')
})

test('a pok needs no choice, and a win with it counts its multiple', () => {
  let s = run(start(), hand('9H KH'))
  assert.equal(stepOf(s), 'pok')
  s = run(s, told('win'))
  assert.deepEqual([s.rounds[0]!.score, s.rounds[0]!.move, s.rounds[0]!.advice], [2, null, null])
})

test('a win counts my multiple, a loss one until the dealer\'s multiple is tapped, which the next hand closes', () => {
  const s = run(start(), hand('5C 2C'), told('win'), hand('KS 7D'), told('lose'))
  assert.deepEqual(s.rounds.map((r) => r.score), [2, -1])
  assert.deepEqual(run(s, { do: 'dealerDeng', deng: 3 }).rounds.map((r) => r.score), [2, -3])
  assert.deepEqual(run(s, hand('KS 7D'), { do: 'dealerDeng', deng: 3 }).rounds.map((r) => r.score), [2, -1])
  assert.deepEqual(run(start(), hand('5C 2C'), told('win'), { do: 'dealerDeng', deng: 3 }).rounds[0]!.score, 2)
})

test('correcting one of two cards asks again; of three it does not', () => {
  assert.equal(stepOf(run(start(), hand('KS 2D'), STAY, hand('KS 3D'))), 'draw')
  assert.equal(stepOf(run(start(), hand('KS 2D'), hand('KS 2D 6H'), hand('KS 7D 6H'))), 'third')
})

test('the dealer\'s pok or a fold before I drew is a lost round that counts neither for nor against the advice', () => {
  const pok = run(start(), hand('KS 5D'), QUIT)
  assert.deepEqual([pok.rounds[0]!.score, pok.rounds[0]!.dealerPok, stepOf(pok)], [-1, true, 'read'])
  const fold = run(pok, { do: 'folded' })
  assert.deepEqual([fold.rounds[0]!.score, run(fold, { do: 'dealerDeng', deng: 2 }).rounds[0]!.score], [-0.5, -2])
  // Tapped lost after the advice, then folded.
  const after = run(start(), hand('KS 7D'), told('lose'), { do: 'folded' })
  for (const s of [pok, fold, after]) assert.deepEqual([stats(s.rounds).followed.count, stats(s.rounds).overrode.count], [0, 0])
  assert.equal(stats(run(after, { do: 'dealerDeng', deng: 1 }).rounds).followed.count, 1)
  // Where a dealer's pok does not end the round, the same button can only mean a fold.
  assert.equal(run(start(), { do: 'rules', rules: { dealerPok: 'playersDraw' } }, hand('KS 5D'), QUIT).rounds[0]!.score, -0.5)
})

test('folding is for two cards the house rule does not force to draw', () => {
  const { rules } = start(), can = (s: string) => canFold(cards(s), rules)
  assert.deepEqual([can('KS 4D'), can('KS 3D'), can('9S KD'), can('KS 4D 2D'), canFold(cards('KS 4D'), { ...rules, fold: false })], [true, false, false, false, false])
})

// Followed: stay on 7 (won), draw on 2 (lost). Overrode: stay on 2 (won), draw on 7 (lost). Then a pok, and a fold.
const evening = () => run(start(),
  hand('KS 7D'), told('win'),
  hand('KS 2D'), hand('KS 2D AH'), told('lose'),
  hand('KS 2D'), STAY, told('win'),
  hand('KS 7D'), DRAW, hand('KS 7D 5H'), told('lose'),
  hand('9H KH'), told('tie'),
  hand('KS 5D'), QUIT, { do: 'folded' })

test('tonight in numbers', () => {
  const t = stats(evening().rounds)
  assert.deepEqual([t.count, t.win, t.tie, t.lose, t.score, t.poks], [6, 2, 1, 3, -0.5, 1])
  assert.deepEqual([t.followed.count, t.followed.win, t.followed.score], [2, 1, 0])
  assert.deepEqual([t.overrode.count, t.overrode.win, t.overrode.score], [2, 1, 0])
  assert.deepEqual(t.best!.cards, cards('9H KH'))
})

test('undo goes back one step at a time, through the round and into the last ones', () => {
  let s = run(evening(), hand('KS 7D'), DRAW, hand('KS 7D 5H'))
  const steps: [string, string, number][] = []
  while (s.rounds.length > 3 || s.play.cards.length) {
    s = run(s, UNDO)
    steps.push([stepOf(s), s.play.cards.join(' '), s.rounds.length])
  }
  assert.deepEqual(steps, [
    ['draw', 'KS 7D', 6], ['stay', 'KS 7D', 6], ['read', '', 6],
    ['draw', 'KS 5D', 5], ['read', '', 5],
    ['pok', '9H KH', 4], ['read', '', 4],
    ['third', 'KS 7D 5H', 3], ['draw', 'KS 7D', 3], ['stay', 'KS 7D', 3], ['read', '', 3],
  ])
})

test('undo has no empty steps: a followed round, and one that was corrected', () => {
  const s = run(start(), hand('KS 2D'), hand('KS 2D 6H'), told('win'))
  assert.deepEqual([stepOf(run(s, UNDO)), stepOf(run(s, UNDO, UNDO)), stepOf(run(s, UNDO, UNDO, UNDO))], ['third', 'draw', 'read'])
  const stayed = run(start(), hand('KS 7D'), told('win'), UNDO)
  assert.deepEqual([stepOf(stayed), stepOf(run(stayed, UNDO))], ['stay', 'read'])
})

test('undo takes the round out of every number', () => {
  const s = evening()
  assert.deepEqual(stats(run(s, UNDO, UNDO, UNDO, UNDO).rounds), stats(s.rounds.slice(0, -2)))
})

test('undo with nothing to undo', () => assert.deepEqual(run(start(), UNDO), start()))

test('advice off: both ways are equal and not counted, only the house rule speaks and counts', () => {
  const off = run(start(), { do: 'showAdvice', on: false }, hand('KS 7D'))
  assert.equal(stepOf(off), 'choose')
  assert.deepEqual([stepOf(run(off, STAY)), stepOf(run(off, DRAW)), stepOf(run(off, STAY, UNDO))], ['stay', 'draw', 'choose'])
  const s = run(off, STAY, told('win'), hand('KS 2D'))
  assert.equal(stepOf(s), 'draw')
  assert.deepEqual(run(s, STAY, told('win')).rounds.map((r) => r.advice), [null, 'draw'])
})

test('tonight runs from noon to noon', () => {
  assert.equal(nightOf(new Date(2026, 11, 31, 12, 0)), '2026-12-31')
  assert.equal(nightOf(new Date(2027, 0, 1, 11, 59)), '2026-12-31')
  assert.equal(nightOf(new Date(2027, 0, 1, 12, 0)), '2027-1-1')
})

test('at noon the rounds go, a hand in play stays', () => {
  const s = run(evening(), hand('3S 4S'))
  const early = act(s, { do: 'wake' }, new Date(2027, 0, 1, 2, 0)), noon = act(s, { do: 'wake' }, new Date(2027, 0, 1, 12, 0))
  assert.equal(early.rounds.length, 6)
  assert.deepEqual([noon.rounds.length, noon.play.cards], [0, cards('3S 4S')])
  assert.equal(stepOf(act(evening(), { do: 'wake' }, new Date(2027, 0, 1, 12, 0))), 'read')
})

test('starting again clears tonight and keeps the rules', () => {
  const s = run(evening(), { do: 'rules', rules: { mustDrawBelow: 5 } }, { do: 'restart' })
  assert.deepEqual([s.rounds.length, s.rules.mustDrawBelow, stepOf(s)], [0, 5, 'read'])
})

test('the dealer\'s multiple tapped after noon, for a round that has gone, changes nothing', () => {
  const s = run(start(), hand('KS 7D'), told('lose'))
  const noon = act(s, { do: 'dealerDeng', deng: 2 }, new Date(2027, 0, 1, 12, 0))
  assert.deepEqual([noon.rounds, stepOf(noon)], [[], 'read'])
})

const dengs = (s: State) => dealerDengs(s.rounds.at(-1)!)

test('the multiples offered after a loss are those the dealer can have', () => {
  const pok = run(start(), hand('KS 7D'), QUIT)
  assert.deepEqual([pok.rounds[0]!.outcome, pok.rounds[0]!.score, pok.rounds[0]!.advice], ['lose', -1, null])
  assert.deepEqual(dengs(pok), [1, 2])
  assert.deepEqual(dengs(run(start(), hand('8S KD'), told('lose'))), [1, 2])
  const lost = run(start(), hand('KS 7D'), told('lose'))
  assert.deepEqual(dengs(lost), [1, 2, 3])
})

const saved = (text: string) => load(() => ({ getItem: () => text }), EVENING)

test('what is saved comes back the same, in the middle of a round and at a result', () => {
  for (const s of [run(evening(), hand('KS 7D'), DRAW), evening(), run(start(), hand('7* 8*'), told('win'), hand('7? 7?'), QUIT), run(start(), hand('KS 7? 7?'))]) {
    let box = ''
    save(() => ({ setItem: (_, v) => void (box = v) }), s)
    assert.deepEqual(saved(box), s)
  }
})

for (const text of ['{"night"', '', 'null', '5', '{}', '[]', '{"rounds":[null],"showResult":true}', '{"play":{"cards":["7H"]}}', '{"play":{"cards":["7H","99"],"move":null}}', '{"play":{"cards":["7*","7*"],"move":null}}', '{"play":{"cards":["0?","7?"],"move":null}}'])
  test(`damaged saved data opens as a new night: ${text || 'empty'}`, () => assert.deepEqual(saved(text), newState(EVENING)))

test('a damaged round goes, the sound ones and the rules stay, and its result is not shown', () => {
  const s = run(evening(), { do: 'rules', rules: { mustDrawBelow: 5 } })
  const broken = { ...s.rounds.at(-1)!, score: null }
  const back = saved(JSON.stringify({ ...s, rules: { ...s.rules, dealerDrawsTo: 9, fold: 'x' }, rounds: [...s.rounds.slice(0, -1), broken] }))
  assert.deepEqual([back.rounds, back.rules, stepOf(back)], [s.rounds.slice(0, -1), s.rules, 'read'])
})

test('rounds saved by the version with the dealer\'s cards open and count', () => {
  const s = run(evening(), UNDO, UNDO)
  const old = s.rounds.map((r) => ({ ...r, dealerPok: undefined, dealer: ['QS', '4D', '2C'] }))
  const back = saved(JSON.stringify({ ...s, rounds: old, showResult: false, play: { cards: ['KS', '7D'], move: 'stay', dealer: ['QS', '4D'] } }))
  assert.deepEqual(back.rounds, s.rounds)
  assert.deepEqual([stepOf(back), back.play], ['stay', { cards: ['KS', '7D'], move: 'stay' }])
  // The hand of a round whose result was on the screen is over.
  const shown = saved(JSON.stringify({ ...s, rounds: old, showResult: true, play: { cards: ['KS', '5D'], move: null } }))
  assert.deepEqual([shown.rounds, stepOf(shown)], [s.rounds, 'read'])
})

test('rounds and rules saved when there were special hands open; the score stays as it was told, the hand counts by the rules of today', () => {
  const s = run(start(), hand('9S JD'), told('tie'))
  const old = { cards: cards('7H 7S 7D'), hand: { kind: 'trips', points: 1, deng: 5, strength: 575 }, outcome: 'win', score: 5, folded: false, move: 'draw', advice: 'draw' }
  const back = saved(JSON.stringify({ ...s, rules: { ...s.rules, twoCardDeng: false, threeCards: 'low', mustDrawBelow: 5 }, rounds: [old, ...s.rounds] }))
  assert.deepEqual(back.rounds.map((r) => [r.hand.kind, r.hand.deng, r.score]), [['points', 3, 5], ['pok', 1, 0]])
  assert.deepEqual(back.rules, { ...s.rules, mustDrawBelow: 5 })
  assert.deepEqual(stats(back.rounds).best!.cards, cards('9S JD'), 'the pok is the best hand, whatever was saved')
})

const blocked = () => { throw new Error('SecurityError') }

test('blocked storage: the page opens and goes on', () => {
  assert.deepEqual(load(blocked, EVENING), newState(EVENING))
  assert.doesNotThrow(() => save(blocked, start()))
})

test('guesses start with the read card and leave out cards already held', () => {
  assert.deepEqual(guesses('3C', []), ['3C', '8C', '3S', '9C'])
  assert.deepEqual(guesses('3C', ['8C']), ['3C', '3S', '9C'])
})

test('told at the third card that the suits are the same: the advice that was shown still counts', () => {
  const s = run(start(), hand('5? K?'))
  assert.equal(stepOf(s), 'draw')
  const three = run(s, hand('5* K* 2*'))
  const { followed, overrode } = stats(run(three, told('win')).rounds)
  assert.deepEqual([followed.count, overrode.count], [1, 0])
  // Also after a reload, and after a step back into the round.
  assert.deepEqual(saved(JSON.stringify(three)).play, three.play)
  assert.equal(run(three, told('win'), UNDO, told('lose')).rounds[0]!.advice, 'draw')
})
