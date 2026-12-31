import assert from 'node:assert/strict'
import { test } from 'node:test'
import { doubled, type Tap } from '../src/taps.ts'

const first: Tap = { time: 1000, x: 100, y: 500, screen: 1, button: 'K' }
const then = (change: Partial<Tap>) => doubled(first, { time: 1300, x: 104, y: 497, screen: 2, button: 'won', ...change })

test('the second half of a double tap does not count on the screen the first one opened', () => assert.ok(then({})))

test('a fast player loses no tap: elsewhere, later, on the same screen, or the same button again', () => {
  assert.ok(!doubled(null, first))
  for (const change of [{ x: 130 }, { time: 1400 }, { screen: 1 }, { button: 'K' }]) assert.ok(!then(change), JSON.stringify(change))
})
