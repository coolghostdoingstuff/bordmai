import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answerJoke, resultJoke, teller, type Joke, type Mood } from '../src/captions.ts'
import TEXTS from '../src/captions.json' with { type: 'json' }
import type { Held } from '../src/cards.ts'
import { act, newState, stepOf, type Action, type State } from '../src/night.ts'

const EVENING = new Date(2026, 11, 31, 20, 0)
const run = (s: State, ...actions: Action[]) => actions.reduce((x, a) => act(x, a, EVENING), s)
const hand = (s: string): Action => ({ do: 'cards', cards: s.split(' ') as Held[] })
const move = (m: 'draw' | 'stay'): Action => ({ do: 'move', move: m })
const told = (outcome: 'win' | 'tie' | 'lose'): Action => ({ do: 'told', outcome })
const start = () => newState(EVENING)
const answer = (...a: Action[]) => { const s = run(start(), ...a); return answerJoke(s, stepOf(s)) }
const result = (...a: Action[]) => { const s = run(start(), ...a); return resultJoke(s.rounds.at(-1)!, s.rounds.length).mood }
/** The texts that may come for a hand. */
const may = (j: Joke | null) => TEXTS[j!.mood].filter((t) => !j!.not.includes(t))

const at = (n: number): Joke => ({ mood: 'stay', id: `${n} KS 7D`, not: [] })

/** A store as in the browser. */
const box = (text?: string) => {
  let kept = text ?? null
  return () => ({ getItem: () => kept, setItem: (_: string, v: string) => { kept = v } })
}

test('the kind fits the advice', () => {
  assert.equal(answer(hand('8S 2H'))!.mood, 'must_draw')
  assert.equal(answer(hand('KS 3D'))!.mood, 'must_draw', 'below the limit')
  assert.equal(answer(hand('KS 4D'))!.mood, 'better_draw')
  assert.equal(answer(hand('7H 8C'))!.mood, 'better_draw')
  assert.equal(answer(hand('4C 2S'))!.mood, 'stay_close', '54 to 45')
  assert.equal(answer(hand('KS 7D'))!.mood, 'stay')
  assert.equal(answer(hand('9H KH'))!.mood, 'pok')
  assert.equal(answer({ do: 'rules', rules: { mustDrawBelow: 0 } }, hand('8S 2H'))!.mood, 'must_draw', 'clearly right without the rule too')
  assert.equal(answer(), null)
  assert.equal(answer({ do: 'showAdvice', on: false }, hand('KS 7D')), null, 'no advice, no caption')
})

test('against the advice: no text that says the opposite of the chances', () => {
  assert.equal(answer(hand('KS 7D'), move('draw'))!.mood, 'better_draw')
  const stayed = answer(hand('8S 2H'), move('stay'))
  assert.equal(stayed!.mood, 'stay_close')
  assert.equal(may(stayed).length, TEXTS.stay_close.length - 1, 'not "trust me, stay"')
})

test('"blank" only with 0 points', () => {
  assert.equal(may(answer(hand('8S 2H'))).length, TEXTS.must_draw.length)
  assert.equal(may(answer(hand('KS 3D'))).length, TEXTS.must_draw.length - 1)
})

test('after the third card: good from an even chance on, "told you so" and "sorry" only when the app had said draw', () => {
  const good = answer(hand('8S 2H'), hand('8S 2H 7D')), bad = answer(hand('8S 2H'), hand('8S 2H 5D'))
  assert.deepEqual([good!.mood, bad!.mood], ['third_good', 'third_bad'])
  assert.deepEqual([may(good).length, may(bad).length], [TEXTS.third_good.length, TEXTS.third_bad.length - 1], 'no blame for a card the app asked for')
  const own = answer(hand('KS 6D'), move('draw'), hand('KS 6D AH')), worse = answer(hand('KS 7D'), move('draw'), hand('KS 7D 9H'))
  assert.deepEqual([own!.mood, may(own).length], ['third_good', TEXTS.third_good.length - 1])
  assert.deepEqual([worse!.mood, may(worse).length], ['third_bad', TEXTS.third_bad.length - 1], '6 after 7 is no luck')
})

test('results: big from 2 deng on, folded, tie', () => {
  assert.equal(result(hand('KS 7D'), told('win')), 'win')
  assert.equal(result(hand('9H KH'), told('win')), 'win_big')
  assert.equal(result(hand('KS 7D'), told('lose')), 'lose')
  assert.equal(result(hand('KS 7D'), told('lose'), { do: 'dealerDeng', deng: 3 }), 'lose_big')
  assert.equal(result(hand('KS 7D'), told('lose'), { do: 'folded' }), 'fold')
  assert.equal(result(hand('KS 7D'), told('tie')), 'tie')
  assert.equal(result(hand('KS 4D'), { do: 'quit' }), 'lose', "the dealer's pok")
})

test('never the same twice in a row of one kind, and every text comes', () => {
  for (const mood of Object.keys(TEXTS) as Mood[]) {
    const tell = teller(box()), said = Array.from({ length: 200 }, (_, n) => tell({ mood, id: `${n}`, not: [] }))
    assert.ok(said.every((t, n) => t !== said[n - 1]), mood)
    assert.deepEqual(new Set(said), new Set(TEXTS[mood]))
  }
})

test('the same screen keeps its text: drawn again, after a reload, and after steps back into older rounds', () => {
  const store = box()
  const tell = teller(store), said = [1, 2, 3, 4].map((n) => tell(at(n)))
  assert.equal(tell(at(4)), said[3])
  const again = teller(store)
  assert.deepEqual([4, 3, 2, 1].map((n) => again(at(n))), said.toReversed())
  assert.notEqual(again({ ...at(2), id: '2 6H KC' }), said[0], 'another hand after the steps back: not the one just shown')
})

test('a damaged or blocked store never stops the page', () => {
  for (const text of ['{', 'null', '[]', '{"stay":5}', '{"stay":[1,null]}', '{"stay":[["1","gone"]]}'])
    assert.ok(TEXTS.stay.includes(teller(box(text))({ mood: 'stay', id: '1', not: [] })), text)
  const tell = teller(() => { throw new Error('blocked') }), first = tell({ mood: 'win', id: '1', not: [] })
  assert.equal(tell({ mood: 'win', id: '1', not: [] }), first)
})
