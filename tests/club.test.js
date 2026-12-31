import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, move, options, breakDue, levelDue, sum, forcedWinners } from '../src/game.js'
import { validateGame } from '../src/vault.js'
import { resolveCards, cardCount } from '../src/hands.js'

const game = (rules = {}, stacks = [500, 500, 500]) =>
  validateGame(
    createGame({
      rules,
      hands: rules.hands,
      small: 5,
      big: 10,
      players: stacks.map((stack, i) => ({ name: 'Seat ' + i, stack })),
      chips: [1, 5, 10, 25, 100],
    }),
  )
const act = (g, type, props = {}) => validateGame(move(g, { type, ...props }))
const match = (g) => act(g, 'match')
const callDown = (g) => {
  while (g.phase === 'betting') g = match(g)
  return g
}
test('individual antes, BBA priority, side pots and refunds', () => {
  const each = callDown(game({ ante: 'each' }, [1, 100, 100]))
  assert.deepEqual(
    each.pots.map((p) => p.amount),
    [3, 20],
  )
  const bb = game({ ante: 'bb' }, [100, 100, 14])
  assert.deepEqual([bb.players[2].dead, bb.players[2].bet], [4, 10])
  const paid = act(act(bb, 'fold'), 'fold')
  assert.equal(paid.refund.amount, 5)
  assert.equal(paid.wins[0].amount, 14)
  assert.equal(paid.players[2].stack, 19)
  const short = callDown(game({ ante: 'bb' }, [100, 100, 3]))
  assert.deepEqual(
    short.pots.map((p) => p.amount),
    [9, 14],
  )
  const heads = game({ ante: 'bb' }, [100, 100])
  assert.deepEqual(
    heads.players.map((p) => p.paid),
    [5, 20],
  )
  const next = act(act(heads, 'fold'), 'next')
  assert.deepEqual(
    next.players.map((p) => p.paid),
    [20, 5],
  )
})
test('pot limit includes the call, fixed cap and double late bets, live straddle', () => {
  const plo = game({ mode: 'omaha' })
  assert.equal(options(plo).max, 35)
  assert.throws(() => act(plo, 'raise', { amount: 36 }))
  let g = game({ mode: 'limit' })
  for (const amount of [20, 30, 40]) g = act(g, 'raise', { amount })
  assert.equal(options(g).canRaise, false)
  while (g.street < 2) g = match(g)
  assert.deepEqual(options(g), { call: 0, min: 20, max: 20, canRaise: true })
  g = game({ straddle: true })
  assert.equal(g.straddler, 0)
  assert.equal(g.turn, 1)
  assert.equal(options(g).min, 40)
  assert.equal(game({ straddle: true }, [100, 100]).straddler, undefined)
})
test('Omaha needs two hole cards, short deck flush beats boat and ace plays low', () => {
  const pots = [{ eligible: [0, 1] }]
  const hands = (cards, mode = 'short') => resolveCards(pots, cards.split(' '), mode)
  const plo = hands('As Ks Qs Js Ts Ac Ad 9d 8d 9s 8s 7h 6h', 'omaha')
  assert.deepEqual(plo.winners, [[1]])
  assert.equal(plo.hands[1].name, 'Straight flush')
  assert.deepEqual(hands('6s 7s 8s 9h 9d As Ks 9c 8d').winners, [[0]])
  assert.equal(hands('6s 7h 8d 9h Qc As Ks Kd 9c').hands[0].name, 'Straight')
  assert.throws(() => hands('2s 7h 8d 9h Qc As Ks Kd 9c'))
})
test('two runouts share the flop and award each board independently', () => {
  let g = match(match(game({}, [100, 100])))
  g = match(act(g, 'raise', { amount: 90 }))
  assert.equal(g.street, 1)
  g = act(g, 'twice')
  assert.equal(cardCount(g), 11)
  assert.deepEqual(
    g.pots.map((p) => p.amount),
    [100, 100],
  )
  const cards = '2s 3d 7h Ac 9d Ah As Ks Kd Kh Tc'.split(' ')
  assert.throws(() => act(g, 'award', { cards: [...cards.slice(0, -1), 'As'] }))
  g = act(g, 'award', { cards })
  assert.deepEqual(g.showdown.winners, [[0], [1]])
  assert.deepEqual(
    g.players.map((p) => p.stack),
    [100, 100],
  )
})
test('muck retains contributions, locks sole claim, and odd board split conserves every chip', () => {
  let g = callDown(game({}, [5, 5, 5]))
  g = act(g, 'muck', { i: 0 })
  assert.equal(g.pots[0].amount, 15)
  g = act(g, 'twice')
  assert.deepEqual(
    g.pots.map((p) => p.amount),
    [8, 7],
  )
  const paid = act(g, 'award', { winners: [[1], [2]] })
  assert.deepEqual(
    paid.players.map((p) => p.stack),
    [0, 8, 7],
  )
  assert.throws(() => act(act(g, 'muck', { i: 1 }), 'muck', { i: 2 }))
})
test('hand levels honor pauses, breaks, voids and top-up limit', () => {
  let g = game({ hands: 3, breakEvery: 1, rebuys: 1 })
  const end = (g) => act(act(g, 'fold'), 'fold')
  g = act(end(g), 'clock')
  g = act(g, 'next')
  assert.equal(g.clock.left, 2)
  g = act(end(g), 'clock')
  g = act(act(act(g, 'next'), 'void'), 'next')
  assert.equal(g.clock.left, 1)
  g = end(act(end(g), 'next'))
  assert.ok(levelDue(g.clock) && breakDue(g))
  g = act(g, 'break')
  assert.ok(g.breakUntil > Date.now())
  g = act(g, 'rebuy', { i: 0, amount: 1 })
  assert.throws(() => act(g, 'rebuy', { i: 0, amount: 5 }))
  g = act(g, 'next')
  assert.equal(g.big, 20)
  assert.equal(g.breakUntil, undefined)
})
test('chip counter returns, splits, and rejects excess contributions', () => {
  let g = game({ mode: 'counter' })
  assert.throws(() => act(g, 'put', { i: 1, amount: 501 }))
  g = act(g, 'put', { i: 1, amount: 105 })
  assert.equal(act(g, 'return').players[1].stack, 500)
  assert.deepEqual(
    act(g, 'collect', { ids: [0, 2] }).players.map((p) => p.stack),
    [552, 395, 553],
  )
})
test('mixed short stacks across game types and antes preserve pot eligibility and totals', () => {
  let seed = 72
  const rand = (n) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n
  for (let z = 0; z < 480; z++) {
    const mode = ['holdem', 'limit', 'short', 'omaha'][z % 4]
    let g = game(
      {
        mode,
        ante: ['each', 'bb', 'none'][z % 3],
        straddle: ['holdem', 'short'].includes(mode) && z % 5 === 0,
      },
      Array.from({ length: 2 + rand(8) }, () => 1 + rand(55)),
    )
    while (g.phase === 'betting') {
      const o = options(g)
      const r = rand(10)
      g =
        r < 2
          ? act(g, 'fold')
          : r > 6 && o.canRaise
            ? act(g, 'raise', { amount: r === 7 ? o.max : o.min })
            : match(g)
    }
    if (g.phase === 'showdown') {
      if (g.street < 3 && z % 2 === 1) g = act(g, 'twice')
      const winners = []
      for (const p of g.pots) {
        const forced = forcedWinners(p, winners.at(-1))
        winners.push(forced.length ? forced : [p.eligible[0]])
      }
      g = act(g, 'award', { winners })
    }
    assert.equal(sum(g.players, 'buyIn'), sum(g.players, 'stack'))
  }
})
