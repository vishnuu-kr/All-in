import { resolveCards } from './hands.js'
export const streets = ['Pre-flop', 'Flop', 'Turn', 'River']
export const format = (n) => n.toLocaleString('en-US')
export const sum = (players, key) => players.reduce((n, p) => n + p[key], 0)
const active = (p) => !p.fold && p.stack > 0
const funded = (p) => p.stack > 0
function requireThat(ok, message = 'Invalid action') {
  if (!ok) throw new Error(message)
}
export const validAmount = (n) => Number.isSafeInteger(n) && n > 0 && n <= 999999999
function next(players, start, include) {
  for (let j = 1; j <= players.length; j++) {
    const i = (start + j) % players.length
    if (include(players[i])) return i
  }
  return -1
}
function log(g, text) {
  g.log.push({ hand: g.hand, street: g.street, text })
}
function pay(p, n) {
  const amount = Math.min(n, p.stack)
  p.stack -= amount
  p.bet += amount
  p.paid += amount
}
export function validateSettings({ small, big, chips }) {
  requireThat(
    validAmount(small) && validAmount(big) && big > small,
    'Set a big blind higher than the small blind.',
  )
  requireThat(
    Array.isArray(chips) && chips.length === 5 && chips.every(validAmount) && new Set(chips).size === 5,
    'Enter five different positive chip values.',
  )
}
export function createGame({ players, small, big, dealer = 0, chips, startingStack }) {
  validateSettings({ small, big, chips })
  requireThat(
    players.length >= 2 && players.every((p) => validAmount(p.stack)),
    'At least two players with positive starting stacks are needed.',
  )
  requireThat(
    players.every((p) => typeof p.name === 'string' && p.name.trim() && p.name.trim().length <= 22),
    'Enter a name for each seat.',
  )
  requireThat(
    new Set(players.map((p) => p.name.trim().toLowerCase())).size === players.length,
    'Give each player a different name.',
  )
  requireThat(Number.isInteger(dealer) && players[dealer])
  return deal({
    players: players.map(({ name, stack, avatar }, i) => ({
      name: name.trim(),
      stack,
      startingStack: stack,
      buyIn: stack,
      handsWon: 0,
      avatar: Number.isInteger(avatar) ? avatar : i,
    })),
    small,
    big,
    startingStack: validAmount(startingStack) ? startingStack : players[0].stack,
    chips: [...chips].sort((a, b) => a - b),
    dealer,
    hand: 0,
    log: [],
  })
}
function deal(g) {
  const ps = g.players
  const count = ps.filter(funded).length
  requireThat(count >= 2, 'Rebuy for at least two players.')
  if (g.hand) {
    // Keep the big blind moving one funded seat at a time across busts and rebuys.
    // This home game keeps both blinds live, with the button on a participating seat.
    const bb = next(ps, g.bb, funded)
    const seats = ps.flatMap((p, i) => (funded(p) ? [i] : []))
    g.dealer = seats[(seats.indexOf(bb) + count - (count === 2 ? 1 : 2)) % count]
  }
  g.hand++
  g.street = 0
  g.phase = 'betting'
  g.price = g.big
  g.increment = g.big
  delete g.board
  delete g.showdown
  delete g.draftCards
  delete g.refund
  delete g.pile
  g.pots = []
  g.wins = []
  for (const p of ps)
    Object.assign(p, { fold: !p.stack, out: !p.stack, bet: 0, paid: 0, acted: null, action: '' })
  g.sb = count === 2 ? g.dealer : next(ps, g.dealer, funded)
  g.bb = next(ps, g.sb, funded)
  log(g, ps[g.dealer].name + ' deals')
  for (const i of [g.sb, g.bb]) {
    pay(ps[i], i === g.sb ? g.small : g.big)
    log(g, ps[i].name + ' posts ' + (i === g.sb ? 'small' : 'big') + ' blind · ' + format(ps[i].bet))
  }
  return advance(g, g.bb)
}

export function options(g) {
  if (g.phase !== 'betting') return {}
  const p = g.players[g.turn]
  const max = p.bet + p.stack
  const reopened = p.acted === null || g.price - p.acted >= g.increment
  const canRaise = reopened && max > g.price && g.players.some((other, i) => i !== g.turn && active(other))
  return {
    call: Math.min(g.price - p.bet, p.stack),
    min: Math.min(g.price + g.increment, max),
    max,
    canRaise,
  }
}

// Walk through contribution levels, retaining dead money from folded seats.
export function potsFor(ps) {
  const levels = [...new Set(ps.map((p) => p.paid).filter(Boolean))].sort((a, b) => a - b)
  const pots = []
  let prev = 0
  for (const level of levels) {
    const contributors = ps.flatMap((p, i) => (p.paid >= level ? [i] : []))
    const eligible = contributors.filter((i) => !ps[i].fold)
    const amount = (level - prev) * contributors.length
    const last = pots.at(-1)
    if (last && (!eligible.length || last.eligible.join() === eligible.join())) last.amount += amount
    else pots.push({ amount, eligible })
    prev = level
  }
  return pots
}

function finish(g, sole) {
  const ps = g.players
  g.turn = -1
  const [high, second] = [...ps].sort((a, b) => b.paid - a.paid)
  const refund = high.paid - second.paid
  if (refund > 0) {
    high.stack += refund
    high.paid -= refund
    g.refund = { i: ps.indexOf(high), amount: refund }
    log(g, high.name + ' gets ' + format(refund) + ' back uncalled')
  }
  ps.forEach((p) => {
    p.bet = 0
  })
  g.pots = sole >= 0 ? [{ amount: sum(ps, 'paid'), eligible: [sole] }] : potsFor(ps)
  g.phase = 'showdown'
  if (g.pots.every((pot) => pot.eligible.length === 1))
    return award(
      g,
      g.pots.map((pot) => pot.eligible),
    )
  log(g, 'Showdown')
  return g
}
// The same five-card ranking applies to every pot. An earlier winner who
// still qualifies must win again, including any ties that remain eligible.
export function forcedWinners(pot, previous = []) {
  if (pot.eligible.length === 1) return pot.eligible
  return previous.filter((i) => pot.eligible.includes(i))
}

export function potShares(g, pot, ids) {
  const count = g.players.length
  const rank = (i) => (i + count - g.dealer - 1) % count
  const tied = [...ids].sort((a, b) => rank(a) - rank(b))
  return tied.map((i, k) => ({
    i,
    amount: Math.floor(pot.amount / tied.length) + Number(k < pot.amount % tied.length),
  }))
}

function award(g, choices) {
  delete g.draftCards
  requireThat(Array.isArray(choices) && choices.length === g.pots.length)
  const ps = g.players
  g.pots.forEach((pot, j) => {
    const ids = choices[j]
    requireThat(
      Array.isArray(ids) &&
        ids.length &&
        ids.every((i) => pot.eligible.includes(i)) &&
        ids.length === new Set(ids).size,
      'Select a winner for each pot.',
    )
    const forced = forcedWinners(pot, choices[j - 1])
    requireThat(
      !forced.length || (ids.length === forced.length && forced.every((i) => ids.includes(i))),
      'Check the side pot winners against the previous pot.',
    )
    pot.shares = potShares(g, pot, ids)
    pot.shares.forEach(({ i, amount: share }) => {
      ps[i].stack += share
      const win = g.wins.find((w) => w.i === i)
      if (win) win.amount += share
      else g.wins.push({ i, amount: share })
      log(
        g,
        ps[i].name +
          ' wins ' +
          format(share) +
          (j ? ' · side pot ' + j : '') +
          (g.showdown ? ' · ' + g.showdown.hands[i].name : ''),
      )
    })
  })
  for (const { i } of g.wins) ps[i].handsWon = (ps[i].handsWon || 0) + 1
  ps.forEach((p) => {
    p.paid = 0
  })
  g.phase = 'done'
  return g
}
function advance(g, from) {
  const ps = g.players
  const live = ps.filter((p) => !p.fold)
  if (live.length === 1) return finish(g, ps.indexOf(live[0]))
  const remaining = live.filter(active)
  if (remaining.length < 2) {
    const top = live.reduce((n, p) => Math.max(n, p.bet), 0)
    if (!remaining.length || remaining[0].bet >= top) return finish(g, -1)
    g.price = top
  }
  g.turn = next(ps, from, (p) => active(p) && (p.acted === null || p.bet < g.price))
  if (g.turn !== -1) return g
  if (g.street === 3) return finish(g, -1)
  g.street++
  g.price = 0
  g.increment = g.big
  ps.forEach((p) => Object.assign(p, { bet: 0, acted: null, action: '' }))
  log(g, 'Deal the ' + streets[g.street].toLowerCase())
  g.turn = next(ps, g.dealer, active)
  return g
}

export function move(state, action) {
  const g = structuredClone(state)
  const { type, amount } = action
  const ps = g.players
  if (g.phase === 'showdown' && type === 'award') {
    if (!action.cards) return award(g, action.winners)
    g.showdown = resolveCards(g.pots, action.cards)
    return award(g, g.showdown.winners)
  }
  if (g.phase === 'done') {
    if (type === 'next') return deal(g)
    requireThat(type === 'rebuy' && validAmount(amount) && Number.isInteger(action.i) && ps[action.i])
    ps[action.i].stack += amount
    ps[action.i].out = false
    if (ps[action.i].buyIn != null) ps[action.i].buyIn += amount
    log(g, ps[action.i].name + ' adds ' + format(amount))
    return g
  }
  requireThat(g.phase === 'betting')
  const p = ps[g.turn]
  const { call, min, max, canRaise } = options(g)
  if (type === 'fold') {
    p.fold = true
    p.action = 'Fold'
  } else if (type === 'match') {
    pay(p, call)
    p.action = call ? 'Call ' + format(call) : 'Check'
  } else {
    requireThat(
      type === 'raise' && canRaise && Number.isSafeInteger(amount) && amount >= min && amount <= max,
      'Choose a legal bet total.',
    )
    p.action = (g.price ? 'Raise to ' : 'Bet ') + format(amount)
    if (p.bet) p.action += ' · Paid ' + format(amount - p.bet)
    pay(p, amount - p.bet)
    g.increment = Math.max(g.increment, amount - g.price)
    g.price = amount
  }
  p.acted = p.bet
  log(g, p.name + ' · ' + p.action + (p.stack === 0 ? ' · All in' : ''))
  return advance(g, g.turn)
}
