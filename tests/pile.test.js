import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contribution, addLayer, pileFor } from '../src/pile.js'
import { createGame, move } from '../src/game.js'

const chips = [5, 25, 100, 500, 1000]
const game = () =>
  createGame({
    chips,
    small: 50,
    big: 100,
    players: [
      { name: 'A', stack: 1000 },
      { name: 'B', stack: 1000 },
    ],
  })

test('Existing hands restore the blinds, then retain the tapped colors across reloads', () => {
  const g = game()
  const blinds = pileFor(g)
  assert.deepEqual(blinds, [1, 1, 2])
  const arrival = contribution(650, chips, [2, 3])
  assert.deepEqual(arrival.slice(0, 2), [2, 3])
  assert.equal(
    arrival.reduce((s, i) => s + chips[i], 0),
    650,
  )
  g.pile = addLayer(blinds, arrival)
  assert.deepEqual(pileFor(JSON.parse(JSON.stringify(g))), [...blinds, ...arrival])
})
test('Very large chip piles stay bounded and refresh the top layers', () => {
  let pile = []
  for (let i = 0; i < 500; i++) pile = addLayer(pile, contribution(999999999, chips, [], true))
  assert.equal(pile.length, 55)
  const added = addLayer(pile, [3, 4])
  assert.deepEqual(added.slice(0, 53), pile.slice(0, 53))
  assert.deepEqual(added.slice(-2), [3, 4])
})
test('An award empties the pile and the next hand restarts with only blinds', () => {
  const g = game()
  g.pile = [3, 2, 4, 3, 0]
  const won = move(g, { type: 'fold' })
  assert.deepEqual(pileFor(won), [])
  const next = move(won, { type: 'next' })
  assert.equal(pileFor(next).length, 3)
  assert.deepEqual(pileFor(g), [3, 2, 4, 3, 0])
})
