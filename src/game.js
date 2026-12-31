import { resolveGameCards, carryCards } from './hands.js'
export const streets = ['Pre-flop', 'Flop', 'Turn', 'River']
const formats = new Map(['en-US', 'en-IN', 'de-DE', 'fr-FR'].map((key) => [key, new Intl.NumberFormat(key)]))
let numbers = formats.get('en-US')
export function setLocale(locale) {
  numbers = formats.get(locale) || formats.get('en-US')
}
export const currentLocale = () => numbers.resolvedOptions().locale
export const format = (n) => (typeof n === 'number' ? numbers.format(n) : String(n))
export const modes = {
  holdem: 'No-limit Hold’em',
  omaha: 'Pot-limit Omaha',
  short: 'Short deck',
  limit: 'Fixed limit',
  counter: 'Chip counter',
}
export function validateRules(r = {}) {
  requireThat(
    typeof r === 'object' &&
      r !== null &&
      !Array.isArray(r) &&
      (r.mode == null || typeof r.mode === 'string') &&
      Object.hasOwn(modes, r.mode ?? 'holdem') &&
      (r.straddle == null || typeof r.straddle === 'boolean') &&
      ['none', 'each', 'bb'].includes(r.ante ?? 'none') &&
      [0, 1, 2, 3, 5].includes(r.breakEvery ?? 0) &&
      [0, 1, 2, 3].includes(r.rebuys ?? 0) &&
      (!r.straddle || ['short', 'holdem'].includes(r.mode ?? 'holdem')),
    'Check the table rules.',
  )
}
export const anteSize = (g) =>
  g.rules?.ante === 'each' ? Math.max(1, Math.floor(g.big / 10)) : g.rules?.ante === 'bb' ? g.big : 0
export const handLevels = [3, 5, 10, 20]
export const breakDue = (g) =>
  validAmount(g.big * 2) &&
  !g.voided &&
  levelDue(g.clock) &&
  g.rules?.breakEvery > 0 &&
  g.clock.level % g.rules.breakEvery === 0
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
    ...(g.phase === 'counter' ? { counter: true } : {}),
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
export function createGame({
  players,
  small,
  big,
  dealer = 0,
  chips,
  startingStack,
  minutes,
  rules = {},
  hands,
}) {
  validateRules(rules)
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
  if (rules.mode === 'counter') {
    hands = minutes = 0
  }
  return deal({
    rules: { ...rules },
    ...(handLevels.includes(hands)
      ? { clock: { hands, level: 1, left: hands } }
      : levels.includes(minutes)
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
  return (
    !!clock &&
    (clock.queued || (!('paused' in clock) && (clock.hands ? clock.left === 0 : clock.deadline <= now)))
  )
}
function deal(g) {
  if (!g.voided && levelDue(g.clock)) {
    if (validAmount(g.big * 2)) {
      g.small *= 2
      g.big *= 2
      const { level, minutes } = g.clock
      g.clock = g.clock.hands
        ? { level: level + 1, hands: g.clock.hands, left: g.clock.hands }
        : { level: level + 1, minutes, deadline: Date.now() + minutes * 60000 }
    } else delete g.clock
  }
  if (g.clock?.hands && !g.voided && g.clock.paused == null) g.clock.left--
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
  delete g.checked
  delete g.breakUntil
  delete g.straddler
  delete g.twice
  delete g.voided
  delete g.board
  delete g.showdown
  delete g.draftCards
  delete g.refund
  delete g.pile
  g.pots = []
  g.wins = []
  for (const p of ps)
    Object.assign(p, {
      dead: 0,
      mucked: false,
      fold: !funded(p),
      out: !funded(p),
      bet: 0,
      paid: 0,
      acted: null,
      action: '',
    })
  g.sb = count === 2 ? g.dealer : next(ps, g.dealer, funded)
  g.bb = next(ps, g.sb, funded)
  if (g.rules?.mode === 'counter') {
    g.phase = 'counter'
    g.turn = -1
    g.price = 0
    log(g, 'Chip counter opened')
    return g
  }
  log(
    g,
    ps[g.dealer].name +
      ' deals' +
      (g.clock ? ' · Level ' + g.clock.level + ' · ' + format(g.small) + ' / ' + format(g.big) : ''),
  )
  if (g.rules?.ante === 'each') {
    for (const p of ps)
      if (!p.fold) {
        pay(p, anteSize(g))
        p.bet = 0
      }
    log(g, 'Each seat antes up to ' + format(anteSize(g)))
  }
  for (const i of [g.sb, g.bb]) {
    pay(ps[i], i === g.sb ? g.small : g.big)
    log(g, ps[i].name + ' posts ' + (i === g.sb ? 'small' : 'big') + ' blind · ' + format(ps[i].bet))
  }
  if (g.rules?.ante === 'bb') {
    const p = ps[g.bb]
    p.dead = Math.min(p.stack, g.big)
    p.paid += p.dead
    p.stack -= p.dead
    log(g, p.name + ' posts big blind ante · ' + format(p.dead))
  }
  if (count >= 3 && g.rules?.straddle) {
    const i = next(ps, g.bb, (p) => !p.fold)
    if (ps[i].stack >= 2 * g.big) {
      g.straddler = i
      g.price = g.increment = 2 * g.big
      pay(ps[i], g.price)
      log(g, ps[i].name + ' straddles · ' + format(g.price))
    }
  }
  return advance(g, g.straddler ?? g.bb)
}

// A short blind still counts in full for PLO sizing before the flop (TDA 56B).
// The missing chips never enter the ledger, pot display or payouts.
export function sizingPot(g) {
  const paid = sum(g.players, 'paid')
  if (g.rules?.mode !== 'omaha' || g.street !== 0) return paid
  return paid + Math.max(0, g.small - g.players[g.sb].bet) + Math.max(0, g.big - g.players[g.bb].bet)
}
export function options(g) {
  if (g.phase !== 'betting') return {}
  const p = g.players[g.turn]
  let max = p.bet + p.stack
  const call = Math.min(g.price - p.bet, p.stack)
  if (g.rules?.mode === 'omaha') max = Math.min(max, p.bet + call + sizingPot(g) + call)
  if (g.rules?.mode === 'limit') max = Math.min(max, g.price + g.increment, g.increment * 4)
  const reopened = p.acted === null || g.price - p.acted >= g.increment
  const canRaise = reopened && max > g.price && g.players.some((other, i) => i !== g.turn && active(other))
  return {
    call,
    min: Math.min(g.price + g.increment, max),
    max,
    canRaise,
  }
}

// Walk through contribution levels, retaining dead money from folded seats.
const livePaid = (p) => p.paid - (p.dead || 0)
export function potsFor(ps) {
  const levels = [...new Set(ps.map(livePaid).filter(Boolean))].sort((a, b) => a - b)
  const pots = []
  let prev = 0
  for (const level of levels) {
    const contributors = ps.flatMap((p, i) => (livePaid(p) >= level ? [i] : []))
    const eligible = contributors.filter((i) => !ps[i].fold)
    const amount = (level - prev) * contributors.length
    const last = pots.at(-1)
    if (last && (!eligible.length || last.eligible.join() === eligible.join())) last.amount += amount
    else pots.push({ amount, eligible })
    prev = level
  }
  if (pots.length) pots[0].amount += ps.reduce((n, p) => n + (p.dead || 0), 0)
  return pots
}
export function showdownPots(g) {
  const pots = potsFor(g.players)
  for (const pot of pots) pot.eligible = pot.eligible.filter((i) => !g.players[i].mucked)
  if (!g.twice) return pots
  return [1, 2].flatMap((run) =>
    pots
      .map(({ amount, eligible }, number) => ({
        run,
        number,
        amount: run === 1 ? Math.ceil(amount / 2) : Math.floor(amount / 2),
        eligible,
      }))
      .filter((p) => p.amount),
  )
}
export const potName = (pot, i) =>
  (pot.run ? 'Board ' + pot.run + ' · ' : '') +
  ((pot.number ?? i) ? 'Side pot ' + (pot.number ?? i) : 'Main pot')
export const canMuck = (g, i) =>
  g.phase === 'showdown' &&
  g.pots.some((p) => p.eligible.includes(i)) &&
  g.pots.every((p) => p.eligible.some((j) => j !== i))

function finish(g, sole) {
  const ps = g.players
  g.turn = -1
  const [high, second] = [...ps].sort((a, b) => livePaid(b) - livePaid(a))
  const refund = livePaid(high) - livePaid(second)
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
  if (pot.run && pot.number === 0) return []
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
          (pot.run ? ' · ' + potName(pot, j) : j ? ' · side pot ' + j : '') +
          (g.showdown ? ' · ' + (pot.run === 2 ? g.showdown.second : g.showdown).hands[i].name : ''),
      )
    })
  })
  for (const { i } of g.wins) ps[i].handsWon = (ps[i].handsWon || 0) + 1
  ps.forEach((p) => {
    p.dead = 0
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
  g.increment = g.rules?.mode === 'limit' && g.street >= 2 ? 2 * g.big : g.big
  ps.forEach((p) => Object.assign(p, { bet: 0, acted: null, action: '' }))
  log(g, 'Deal the ' + streets[g.street].toLowerCase())
  g.turn = next(ps, g.dealer, active)
  return g
}

export function move(state, action) {
  const g = { ...structuredClone({ ...state, log: undefined }), log: state.log.slice() }
  const { type, amount } = action
  const ps = g.players

  if (g.phase === 'counter') {
    const p = ps[action.i],
      total = sum(ps, 'paid')
    if (type === 'put') {
      requireThat(
        Number.isInteger(action.i) && p && Number.isSafeInteger(amount) && amount > 0 && amount <= p.stack,
        'Check your stack.',
      )
      pay(p, amount)
      p.bet = 0
      log(g, p.name + ' puts in ' + format(amount))
    } else {
      requireThat(total > 0)
      const start = g.log.length
      if (type === 'collect') {
        const ids = action.ids
        requireThat(
          Array.isArray(ids) &&
            ids.length &&
            new Set(ids).size === ids.length &&
            ids.every((i) => Number.isInteger(i) && ps[i]),
        )
        requireThat(ids.length <= total, 'Choose at most one recipient per chip.')
        for (const { i, amount } of potShares(g, { amount: total }, ids)) {
          ps[i].stack += amount
          ps[i].handsWon++
          log(g, ps[i].name + ' collects ' + format(amount))
        }
      } else {
        requireThat(type === 'return')
        for (const player of ps) player.stack += player.paid
        log(g, 'Returned contributions')
      }
      g.lastResult = g.log
        .slice(start)
        .map((row) => row.text)
        .join(' · ')
      for (const player of ps) player.paid = 0
      g.hand++
      log(g, 'New pot')
    }
    return g
  }
  if (g.phase === 'showdown' && ['twice', 'muck'].includes(type)) {
    if (type === 'twice') {
      requireThat(g.street < 3)
      g.twice = !g.twice
      log(g, g.twice ? 'Run twice' : 'Run once')
    } else {
      requireThat(canMuck(g, action.i), 'Keep a winner for every pot.')
      ps[action.i].mucked = true
      log(g, ps[action.i].name + ' mucks')
    }
    g.pots = showdownPots(g)
    if (state.draftCards) g.draftCards = carryCards(state, g)
    return g
  }
  if (type === 'break') {
    requireThat(g.phase === 'done' && breakDue(g) && !g.breakUntil)
    g.breakUntil = Date.now() + 300000
    log(g, 'Five-minute break')
    return g
  }
  if (type === 'clock') {
    const c = g.clock
    delete g.breakUntil
    if (handLevels.includes(action.hands))
      g.clock = { hands: action.hands, left: action.hands - Number(g.phase !== 'done'), level: c?.level || 1 }
    else if (action.minutes === 0) delete g.clock
    else if (levels.includes(action.minutes)) {
      g.clock = {
        minutes: action.minutes,
        level: c?.level || 1,
        deadline: Date.now() + action.minutes * 60000,
      }
    } else {
      requireThat(c)
      if (action.cancelAdvance) {
        requireThat(c.queued)
        delete c.queued
      } else if (action.advance) {
        requireThat(validAmount(g.big * 2), 'Maximum blind reached.')
        c.queued = true
      } else if ('paused' in c) {
        if (!c.hands) c.deadline = Date.now() + c.paused
        delete c.paused
      } else c.paused = c.hands ? 0 : Math.max(0, c.deadline - Date.now())
    }
    log(
      g,
      !g.clock
        ? 'Clock stopped'
        : action.cancelAdvance
          ? 'Manual level increase cancelled'
          : action.advance
            ? 'Blinds double next hand'
            : g.clock.paused != null
              ? 'Clock paused'
              : g.clock.hands
                ? 'Level every ' + g.clock.hands + ' hands'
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
      p.dead = p.paid = p.bet = 0
    }
    g.turn = -1
    g.phase = 'done'
    g.voided = true
    g.pots = []
    g.wins = []
    delete g.refund
    delete g.twice
    delete g.draftCards
    delete g.pile
    log(g, 'Misdeal · hand voided, all contributions returned')
    return g
  }
  if (g.phase === 'showdown' && type === 'award') {
    if (!action.cards) return award(g, action.winners)
    g.showdown = resolveGameCards(g, action.cards)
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
    const rebuys = ps[action.i].rebuys || 0
    requireThat(!g.rules?.rebuys || rebuys < g.rules.rebuys, 'This player has used all top-ups.')
    ps[action.i].rebuys = rebuys + 1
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
