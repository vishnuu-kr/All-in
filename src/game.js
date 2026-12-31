import { resolveCards } from './hands.js'
export const streets = ['Pre-flop', 'Flop', 'Turn', 'River']
export const format = (n) => n.toLocaleString('en-US')
export const sum = (players, key) => players.reduce((n, p) => n + p[key], 0)
const active = (p) => !p.fold && p.stack > 0
export const funded = (p) => p.stack > 0 && !p.away && !p.left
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
  g.log.push({
    hand: g.hand,
    street: g.street,
    text,
    at: Date.now(),
    balances: g.players.map((p) => p.stack),
  })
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
export function createGame({ players, small, big, dealer = 0, chips, startingStack, minutes }) {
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
    ...(levels.includes(minutes)
      ? { clock: { minutes, level: 1, deadline: Date.now() + minutes * 60000 } }
      : {}),
    players: players.map(({ name, stack, avatar }, i) => ({
      id: i,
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
export const levels = [5, 10, 15, 20, 30]
export function levelDue(clock, now = Date.now()) {
  return !!clock && (clock.queued || (!('paused' in clock) && clock.deadline <= now))
}
function deal(g) {
  if (!g.voided && levelDue(g.clock)) {
    if (validAmount(g.big * 2)) {
      g.small *= 2
      g.big *= 2
      const { level, minutes } = g.clock
      g.clock = { level: level + 1, minutes, deadline: Date.now() + minutes * 60000 }
    } else delete g.clock
  }
  const ps = g.players
  const count = ps.filter(funded).length
  requireThat(count >= 2, 'Rebuy for at least two players.')
  if (g.hand && !g.voided) {
    // Keep the big blind moving one funded seat at a time across busts and rebuys.
    // This home game keeps both blinds live, with the button on a participating seat.
    const bb = next(ps, g.bb, funded)
    const seats = ps.flatMap((p, i) => (funded(p) ? [i] : []))
    g.dealer = seats[(seats.indexOf(bb) + count - (count === 2 ? 1 : 2)) % count]
  }
  if (g.voided && !funded(ps[g.dealer])) g.dealer = next(ps, g.dealer, funded)
  g.hand++
  g.street = 0
  g.phase = 'betting'
  g.price = g.big
  g.increment = g.big
  delete g.voided
  delete g.board
  delete g.showdown
  delete g.draftCards
  delete g.refund
  delete g.pile
  g.pots = []
  g.wins = []
  for (const p of ps)
    Object.assign(p, { fold: !funded(p), out: !funded(p), bet: 0, paid: 0, acted: null, action: '' })
  g.sb = count === 2 ? g.dealer : next(ps, g.dealer, funded)
  g.bb = next(ps, g.sb, funded)
  log(
    g,
    ps[g.dealer].name +
      ' deals' +
      (g.clock ? ' · Level ' + g.clock.level + ' · ' + format(g.small) + ' / ' + format(g.big) : ''),
  )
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
  const g = { ...structuredClone({ ...state, log: undefined }), log: state.log.slice() }
  const { type, amount } = action
  const ps = g.players

  if (type === 'clock') {
    const c = g.clock
    if (action.minutes === 0) delete g.clock
    else if (levels.includes(action.minutes)) {
      g.clock = {
        minutes: action.minutes,
        level: c?.level || 1,
        deadline: Date.now() + action.minutes * 60000,
      }
    } else {
      requireThat(c)
      if (action.advance) c.queued = true
      else if ('paused' in c) {
        c.deadline = Date.now() + c.paused
        delete c.paused
      } else c.paused = Math.max(0, c.deadline - Date.now())
    }
    log(
      g,
      !g.clock
        ? 'Clock stopped'
        : action.advance
          ? 'Blinds double next hand'
          : g.clock.paused != null
            ? 'Clock paused'
            : 'Clock running · ' + g.clock.minutes + ' min levels',
    )
    return g
  }
  if (type === 'schedule') {
    const changes = g.scheduled || []
    if (action.remove != null) {
      requireThat(Number.isInteger(action.remove) && changes[action.remove])
      changes.splice(action.remove, 1)
    } else {
      const change = action.change
      requireThat(['away', 'leave', 'join', 'rebuy'].includes(change.type))
      if (change.type !== 'join') {
        requireThat(Number.isInteger(change.i) && ps[change.i] && !ps[change.i].left)
        requireThat(
          !changes.some(
            (c) => c.i === change.i && (c.type === change.type || [change.type, c.type].includes('leave')),
          ),
          'Remove the pending change for this player first.',
        )
      }
      if (change.type === 'join')
        requireThat(
          !changes.some((c) => c.name?.toLowerCase() === change.name.trim().toLowerCase()),
          'Already scheduled.',
        )
      move({ ...g, phase: 'done', scheduled: [] }, change)
      changes.push(change)
    }
    g.scheduled = changes
    log(
      g,
      action.remove != null
        ? 'Cancelled a seat change'
        : 'Pending · ' + (action.change.name || ps[action.change.i]?.name) + ' · ' + action.change.type,
    )
    return g
  }
  if (type === 'void' && g.phase !== 'done') {
    for (const p of ps) {
      p.stack += p.paid
      p.paid = p.bet = 0
    }
    g.turn = -1
    g.phase = 'done'
    g.voided = true
    g.pots = []
    g.wins = []
    delete g.refund
    delete g.draftCards
    delete g.pile
    log(g, 'Misdeal · hand voided, all contributions returned')
    return g
  }
  if (g.phase === 'showdown' && type === 'award') {
    if (!action.cards) return award(g, action.winners)
    g.showdown = resolveCards(g.pots, action.cards)
    return award(g, g.showdown.winners)
  }
  if (g.phase === 'done') {
    if (type === 'applySeats') {
      requireThat(g.scheduled?.length)
      const changes = g.scheduled
      delete g.scheduled
      return changes.reduce((state, item) => move(state, item), g)
    }
    requireThat(!g.scheduled?.length, 'Review pending changes in Players first.')
    if (type === 'next') return deal(g)
    if (type === 'join') {
      const name = action.name.trim()
      requireThat(
        name && name.length <= 22 && !ps.some((p) => p.name.toLowerCase() === name.toLowerCase()),
        'Choose a unique name.',
      )
      requireThat(validAmount(amount), 'Enter a valid starting stack.')
      ps.push({
        name,
        stack: amount,
        bet: 0,
        paid: 0,
        startingStack: amount,
        buyIn: amount,
        id: ps.length,
        avatar: ps.length,
        handsWon: 0,
        fold: true,
        acted: null,
        action: '',
      })
      log(g, name + ' joined · ' + format(amount))
      return g
    }
    if (type === 'away' || type === 'leave') {
      const player = ps[action.i]
      requireThat(Number.isInteger(action.i) && player && !player.left)
      if (type === 'leave') {
        player.left = true
        player.withdrawn = player.stack
        player.stack = 0
        player.out = true
        log(g, player.name + ' left with ' + format(player.withdrawn))
      } else {
        player.away = !player.away
        log(g, player.name + (player.away ? ' sits out' : ' returns'))
      }
      return g
    }
    requireThat(type === 'rebuy' && validAmount(amount) && Number.isInteger(action.i) && ps[action.i])
    requireThat(!ps[action.i].left && Number.isSafeInteger(ps[action.i].buyIn + amount))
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
