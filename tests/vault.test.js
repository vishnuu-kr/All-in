import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, move, options, sum } from '../src/game.js'
import { validateGame, importBackup, restore, snapshot } from '../src/vault.js'
const fresh = (stacks = [200, 200, 200]) =>
  createGame({
    players: stacks.map((stack, i) => ({ name: 'P' + i, stack })),
    small: 2,
    big: 5,
    chips: [1, 5, 10, 25, 100],
  })
test('migrate and validate snapshots, reject invalid and newer backups', () => {
  const game = fresh()
  const pack = () => JSON.stringify({ game, format: 'all-in', version: 1 })
  assert.deepEqual(importBackup(pack()), game)
  assert.throws(() => importBackup(pack().replace('"version":1', '"version":2')))
  game.players[1].stack++
  assert.throws(() => importBackup(pack()))
  game.players[1].stack--
  game.players[1].name = 'P0'
  assert.throws(() => importBackup(pack()))
})
test('late arrival, exit, return, misdeal and log snapshots preserve balances', () => {
  const game = fresh()
  const start = snapshot(game)
  assert.throws(() => move(game, { type: 'join', name: 'Test', amount: 200 }))
  const voided = move(move(game, { type: 'match' }), { type: 'void' })
  assert.deepEqual(restore(start, voided), game)
  assert.equal(sum(voided.players, 'stack'), 600)
  let g = move(voided, { type: 'join', name: 'Test', amount: 400 })
  g = move(g, { type: 'away', i: 1 })
  g = move(g, { type: 'leave', i: 0 })
  assert.throws(() => move(g, { type: 'rebuy', i: 0, amount: 5 }))
  g = move(g, { type: 'next' })
  validateGame(g)
  assert.deepEqual([g.sb, g.bb], [2, 3])
  assert.equal(g.players[1].paid, 0)
  g = move(g, { type: 'fold' })
  validateGame(g)
  g = move(g, { type: 'away', i: 1 })
  g = move(g, { type: 'next' })
  assert.equal(g.players[1].fold, false)
  validateGame(g)
})
test('real-world 195 + 210 payment reaches 405 and leaves 95', () => {
  let g = fresh([500, 500, 500, 500])
  for (const n of [0, 0, 100, 195, 0, 0, 300])
    g = move(g, n ? { type: 'raise', amount: n } : { type: 'match' })
  assert.equal(options(g).call, 105)
  assert.equal(options(g).min - g.players[g.turn].bet, 210)
  assert.throws(() => move(g, { type: 'raise', amount: 395 }))
  g = move(g, { type: 'raise', amount: 405 })
  assert.equal(g.players[2].stack, 95)
})
test('seeded mixed hands conserve issued chips and produce restorable states', () => {
  let seed = 286
  const roll = (n) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed % n
  }
  for (let h = 0; h < (process.env.LONG_RUN ? 10000 : 180); h++) {
    let g = fresh(Array.from({ length: [2, 3, 6, 10, 23, 50][h % 6] }, () => roll(400) + 1))
    for (let i = 0; g.phase === 'betting'; i++) {
      assert.ok(i < 500)
      const { min, max, canRaise } = options(g)
      const r = roll(10)
      g = move(
        g,
        r < 3
          ? { type: 'fold' }
          : r >= 7 && canRaise
            ? { type: 'raise', amount: r === 9 ? max : min }
            : { type: 'match' },
      )
      validateGame(g)
    }
    if (g.phase === 'showdown') {
      const order = g.players.map((_, i) => roll(6))
      const winners = g.pots.map((p) =>
        p.eligible.filter((i) => order[i] === Math.max(...p.eligible.map((j) => order[j]))),
      )
      g = move(g, { type: 'award', winners })
    }
    validateGame(g)
    assert.equal(sum(g.players, 'stack'), sum(g.players, 'buyIn'))
  }
})
test('seat requests do not change cards or stacks until reviewed', () => {
  let g = fresh()
  const before = g.players
  for (const change of [
    { type: 'join', name: 'Ana', amount: 123 },
    { type: 'away', i: 0 },
    { type: 'rebuy', i: 1, amount: 55 },
  ])
    g = move(g, { type: 'schedule', change })
  validateGame(g)
  assert.deepEqual(g.players, before)
  while (g.phase === 'betting') g = move(g, { type: 'fold' })
  assert.throws(() => move(g, { type: 'next' }))
  g = move(g, { type: 'applySeats' })
  g = move(g, { type: 'next' })
  validateGame(g)
  assert.equal(g.players[0].paid, 0)
  assert.equal(sum(g.players, 'buyIn'), 778)
})
test('clock advances once between hands only', () => {
  let g = move(fresh(), { type: 'clock', minutes: 10 })
  g = move(g, { type: 'clock' })
  assert.ok(g.clock.paused > 0)
  g = move(g, { type: 'clock' })
  g.clock.deadline = 1
  while (g.phase === 'betting') g = move(g, { type: 'fold' })
  assert.equal(g.big, 5)
  g = move(g, { type: 'next' })
  assert.equal(g.big, 10)
  validateGame(g)
})
