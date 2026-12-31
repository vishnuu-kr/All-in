import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, move, options, sum } from '../src/game.js'
import { stakesFor, suggestChips, depths } from '../src/stakes.js'
const game = (...stacks) =>
  createGame({
    players: stacks.map((stack, i) => ({ stack, name: 'p' + i })),
    small: 5,
    big: 10,
    chips: [1, 5, 10, 25, 100],
  })
const act = (g, ...steps) =>
  steps.reduce((s, a) => move(s, typeof a === 'number' ? { type: 'raise', amount: a } : { type: a }), g)
const match = 'match',
  fold = 'fold'
test('automatic levels and chip values cover the blinds at every stack size', () => {
  assert.deepEqual(stakesFor(10000), { small: 50, big: 100, chips: [5, 25, 100, 500, 1000] })
  assert.deepEqual(stakesFor(1000), { small: 5, big: 10, chips: [1, 5, 10, 50, 100] })
  assert.equal(stakesFor(1000, 50).big, 20)
  assert.equal(stakesFor(1000, 200).big, 5)
  for (const depth of depths) {
    let previous = 0
    for (let size = 1; size < 1000000000; size = Math.ceil(size * 1.03)) {
      const { small, big, chips } = stakesFor(size, depth)
      assert.ok(big >= previous && small > 0 && small < big)
      previous = big
      assert.equal(chips.length, 5)
      assert.ok(chips.every((v, i) => Number.isInteger(v) && v > (chips[i - 1] || 0) && v <= 999999999))
      assert.equal(small % chips[0], 0)
      assert.equal(big % chips[0], 0)
    }
  }
  assert.equal(suggestChips(100, 100), null)
  assert.deepEqual(suggestChips(13, 27), [1, 13, 27, 135, 270])
  assert.equal(suggestChips(1, 999999999).length, 5)
})
test('big blind moves to the next funded seat when the small blind busts and returns', () => {
  const first = act(game(100, 5, 100, 100), fold, fold)
  const won = move(first, { type: 'award', winners: [[2]] })
  const next = act(won, 'next')
  assert.deepEqual([next.dealer, next.sb, next.bb], [0, 2, 3])
  const again = act(next, fold, fold)
  const rebought = move(again, { type: 'rebuy', i: 1, amount: 20 })
  assert.equal(rebought.players[1].out, false)
  assert.equal(rebought.players[1].startingStack, 5)
  assert.equal(act(rebought, 'next').bb, 0)
})
test('blind option and postflop order', () => {
  const g = game(100, 100, 100, 100)
  assert.equal(g.turn, 3)
  const bb = act(g, match, match, match)
  assert.equal(bb.turn, 2)
  assert.equal(options(bb).call, 0)
  const flop = act(bb, match)
  assert.deepEqual([flop.street, flop.turn, options(flop).min], [1, 1, 10])
  assert.equal(g.players[3].paid, 0)
  assert.throws(() => act(flop, 5))
  assert.equal(options(act(flop, 24)).min, 48)
})
test('heads up button, folds and rotation', () => {
  const g = game(100, 100)
  assert.deepEqual([g.dealer, g.turn, g.sb, g.bb], [0, 0, 0, 1])
  assert.equal(act(g, match, match).turn, 1)
  const won = act(g, fold)
  assert.deepEqual(
    won.players.map((p) => p.stack),
    [95, 105],
  )
  const next = act(won, 'next')
  assert.deepEqual([next.dealer, next.turn, next.sb, next.bb], [1, 1, 1, 0])
})
test('short all-ins only reopen cumulatively', () => {
  const g = game(35, 40, 100, 100)
  const a = act(g, 25, 35, match, match)
  assert.equal(options(a).canRaise, false)
  assert.throws(() => act(a, 50))
  const b = act(g, 25, 35, 40, match)
  assert.equal(options(b).canRaise, true)
  assert.equal(options(b).min, 55)
})
test('uncalled excess returns, distinct eligibility and manual split', () => {
  const g = act(game(30, 65, 100, 200), 200, match, match, match)
  assert.equal(g.phase, 'showdown')
  assert.deepEqual(g.pots, [
    { amount: 120, eligible: [0, 1, 2, 3] },
    { amount: 105, eligible: [1, 2, 3] },
    { amount: 70, eligible: [2, 3] },
  ])
  assert.equal(g.players[3].stack, 100)
  assert.throws(() => move(g, { type: 'award', winners: [[0], [0], [3]] }))
  assert.deepEqual(g.refund, { i: 3, amount: 100 })
  assert.throws(() => move(g, { type: 'award', winners: [[0], [1, 2], [3]] }), /side pot/)
  assert.throws(() => move(g, { type: 'award', winners: [[2, 3], [2], [2]] }), /side pot/)
  const won = move(g, { type: 'award', winners: [[0], [1, 2], [2]] })
  assert.deepEqual(
    won.players.map((p) => p.stack),
    [120, 53, 122, 100],
  )
  assert.deepEqual(won.pots[1].shares, [
    { i: 1, amount: 53 },
    { i: 2, amount: 52 },
  ])
  assert.equal(act(won, 'next').refund, undefined)
})
test('folded money counts and odd chip passes left of button', () => {
  let g = act(game(100, 100, 100), match, fold, match)
  g = act(g, ...Array(6).fill(match))
  assert.deepEqual(g.pots, [{ amount: 25, eligible: [0, 2] }])
  const won = move(g, { type: 'award', winners: [[0, 2]] })
  assert.deepEqual(
    won.players.map((p) => p.stack),
    [102, 95, 103],
  )
})
test('short blinds cannot force a dry side pot', () => {
  const g = game(100, 7)
  assert.deepEqual([options(g).call, options(g).canRaise], [2, false])
  const won = move(act(g, match), { type: 'award', winners: [[0]] })
  assert.throws(() => act(won, 'next'))
  assert.equal(act(move(won, { type: 'rebuy', i: 1, amount: 50 }), 'next').hand, 2)
})
test('no fixed seat cap', () => {
  const g = game(...Array(150).fill(100))
  assert.equal(act(g, ...Array(150).fill(match)).street, 1)
})
test('random legal betting sequences preserve every chip', () => {
  let seed = 23
  const rand = (n) => {
    seed = (seed * 16807) % 2147483647
    return seed % n
  }
  for (let run = 0; run < 400; run++) {
    let g = game(...Array.from({ length: rand(11) + 2 }, () => rand(300) + 1))
    const total = sum(g.players, 'paid') + sum(g.players, 'stack')
    for (let n = 0; g.phase !== 'done'; n++) {
      assert.ok(n < 400)
      if (g.phase === 'showdown') {
        const strength = g.players.map(() => rand(8))
        const winners = g.pots.map(({ eligible }) => {
          const best = Math.max(...eligible.map((i) => strength[i]))
          return eligible.filter((i) => strength[i] === best)
        })
        g = move(g, { type: 'award', winners })
      } else {
        const { canRaise, min, max } = options(g)
        const r = rand(10)
        g = act(g, r < 2 ? fold : canRaise && r < 5 ? (r === 2 ? max : min) : match)
      }
      assert.equal(sum(g.players, 'paid') + sum(g.players, 'stack'), total)
      assert.ok(g.players.every((p) => p.stack >= 0))
    }
  }
})
