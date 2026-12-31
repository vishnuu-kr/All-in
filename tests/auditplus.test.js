import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, move, options, format, setLocale, levelDue } from '../src/game.js'
import { validateGame } from '../src/vault.js'
import { chipText, wholeChips } from '../src/stakes.js'

const start = (mode = 'holdem', stacks = [5, 5, 5]) =>
  createGame({
    players: stacks.map((stack, i) => ({ name: 'Player ' + i, stack })),
    rules: { mode },
    small: 5,
    big: 10,
    chips: [1, 5, 10, 25, 100],
    hands: 3,
  })
for (const mode of ['holdem', 'omaha']) {
  test(mode + ' keeps each remaining seat and both boards in place when mucking', () => {
    let g = move(start(mode), { type: 'match' })
    const width = mode === 'omaha' ? 4 : 2
    const board = 'As Ts Js 8h 9h'.split(' ')
    const hole = 'Ac Ah Ks Kc Kd Kh 5h 6h Qs Qh 3h 3c'.split(' ').slice(0, width * 3)
    const tail = ['2c', null, '8s', '8c', null]
    g.draftCards = [...board, ...hole]
    g = move(g, { type: 'twice' })
    assert.deepEqual(g.draftCards.slice(-5), Array(5).fill(null))
    g.draftCards.splice(-5, 5, ...tail)
    g = move(g, { type: 'muck', i: 1 })
    const expected = [...board, ...hole.slice(0, width), ...hole.slice(width * 2)]
    assert.deepEqual(g.draftCards, [...expected, ...tail])
    validateGame(g)
    assert.deepEqual(move(g, { type: 'twice' }).draftCards, expected)
    validateGame(move(g, { type: 'void' }))
  })
}
test('restores reject contradictory side pots even if chip totals add up', () => {
  let g = start('holdem', [5, 10, 10])
  while (g.phase === 'betting') g = move(g, { type: 'match' })
  const paid = move(g, { type: 'award', winners: [[1], [1]] })
  validateGame(paid)
  paid.pots[1].shares[0].i = 2
  paid.wins = [
    { i: 1, amount: 15 },
    { i: 2, amount: 10 },
  ]
  paid.players[1].stack = 15
  paid.players[2].stack = 10
  assert.throws(() => validateGame(paid))
})
test('free counter permits a grown stack and rejects zero-chip recipients', () => {
  let g = start('counter', [999999999, 999999999])
  assert.equal(g.clock, undefined)
  g = move(g, { type: 'put', i: 0, amount: 1 })
  assert.throws(() => move(g, { type: 'collect', ids: [0, 1] }))
  g = move(g, { type: 'collect', ids: [1] })
  g = move(g, { type: 'put', i: 1, amount: 1000000000 })
  validateGame(g)
  assert.equal(g.players[1].stack, 0)
  assert.equal(move(g, { type: 'return' }).players[1].stack, 1000000000)
})
test('queue then cancel an increase without resuming a paused level', () => {
  let g = move(start(), { type: 'clock' })
  g = move(g, { type: 'clock', advance: true })
  assert.equal(levelDue(g.clock), true)
  g = move(g, { type: 'clock', cancelAdvance: true })
  assert.equal(levelDue(g.clock), false)
  assert.equal(g.clock.paused, 0)
  validateGame(g)
})
test('only accept grouped whole chip numbers from the active locale', () => {
  try {
    for (const locale of ['en-US', 'fr-FR', 'de-DE', 'en-IN']) {
      setLocale(locale)
      assert.equal(chipText(format(1234567)), '1234567')
      for (const invalid of ['1,50', '-5', '1.5', '10 01', '1e3', '1.000,00'])
        assert.equal(wholeChips(chipText(invalid)), false)
    }
  } finally {
    setLocale('en-US')
  }
})
test('PLO uses full blinds only for pre-flop sizing, never for the amount awarded', () => {
  for (const stacks of [
    [100, 100, 3],
    [100, 2, 100],
  ]) {
    let g = start('omaha', stacks)
    assert.equal(options(g).max, 35)
    assert.throws(() => move(g, { type: 'raise', amount: 36 }))
    while (g.street === 0) g = move(g, { type: 'match' })
    const actual = 20 + Math.min(...stacks)
    assert.equal(options(g).max, actual)
    while (g.phase === 'betting') g = move(g, { type: 'match' })
    assert.equal(
      g.pots.reduce((sum, pot) => sum + pot.amount, 0),
      actual,
    )
    validateGame(g)
  }
})
