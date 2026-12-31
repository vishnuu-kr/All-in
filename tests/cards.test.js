import test from 'node:test'
import assert from 'node:assert/strict'
import { bestHand, resolveCards, categories } from '../src/hands.js'
import { createGame, move } from '../src/game.js'

test('Every category, including a wheel, two sets, and a six-card flush', () => {
  const samples = [
    'As Kd 9c 7d 5s 4h 2d',
    'As Ad 9c 7d 5s 4h 2d',
    'As Ad 9c 9d 5s 5h 2d',
    'As Ad Ac 9d 5s 4h 2d',
    'As 2s 3c 4d 5s 9h Jd',
    'As Js 9s 7s 5s 4s 2d',
    'As Ad Ac 9d 9s 9h 2d',
    'As Ad Ac Ah 9s 9h 2d',
    'As 2s 3s 4s 5s 9h 2d',
    'As Ks Qs Js Ts 9h 2d',
  ].map((text) => bestHand(text.split(' ')))
  assert.deepEqual(
    samples.map((hand) => hand.name),
    categories,
  )
  assert.deepEqual(samples[4].score, [4, 5, 4, 3, 2, 14])
  assert.deepEqual(samples[6].score, [6, 14, 9])
  assert.deepEqual(samples[5].score, [5, 14, 11, 9, 7, 5])
})
test('Board plays, kickers, and invalid decks', () => {
  const pots = [{ eligible: [0, 2] }]
  const resolve = (text) => resolveCards(pots, text.split(' ')).winners
  assert.deepEqual(resolve('As Ks Qs Js Ts 4s 7h 4d 7d'), [[0, 2]])
  assert.deepEqual(resolve('Kh Kd 8s 5c 2h Ah Qd As Jc'), [[0]])
  assert.throws(() => resolve('Kh Kd 8s 5c 2h Ah Qd As Qd'))
  assert.throws(() => resolve('Kh Kd 8s 5c 2h Ah Qd As Xd'))
  assert.throws(() => resolve('Kh Kd 8s 5c 2h Ah Qd'))
})
test('Card awards use each side pot eligibility, pay ties and reset for the next deal', () => {
  let game = createGame({
    players: [100, 300, 300].map((stack, i) => ({ name: 'Seat ' + i, stack })),
    small: 5,
    big: 10,
    chips: [1, 5, 10, 25, 50],
  })
  game = move(game, { type: 'raise', amount: 100 })
  game = move(game, { type: 'raise', amount: 300 })
  game = move(game, { type: 'match' })
  const cards = 'Kh Kd 8s 5c 2h Kc Qd As Jc Ac Jh'.split(' ')
  const result = move(game, { type: 'award', cards })
  assert.deepEqual(result.showdown.winners, [[0], [1, 2]])
  assert.deepEqual(
    result.players.map((p) => p.stack),
    [300, 200, 200],
  )
  assert.equal(move(result, { type: 'next' }).showdown, undefined)
  assert.equal(game.phase, 'showdown')
})
