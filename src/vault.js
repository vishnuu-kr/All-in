import {
  sum,
  validateSettings,
  potShares,
  forcedWinners,
  handLevels,
  validateRules,
  showdownPots,
  move,
  levels,
} from './game.js'
import { contenders, resolveGameCards, sharedCount, cardCount } from './hands.js'

const amount = (n) => Number.isSafeInteger(n) && n >= 0
const check = (ok) => {
  if (!ok) throw Error('Invalid game or inconsistent chip totals.')
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function validateGame(g) {
  validateSettings(g)
  validateRules(g.rules)
  if (g.twice) check(g.twice === true && g.street < 3 && ['showdown', 'done'].includes(g.phase))
  if (g.breakUntil != null) check(amount(g.breakUntil))
  const ps = g.players
  check(Array.isArray(ps) && ps.length >= 2)
  const seat = (i) => amount(i) && i < ps.length
  check(
    [g.dealer, g.sb, g.bb].every(seat) &&
      g.bb !== g.sb &&
      amount(g.hand) &&
      g.hand > 0 &&
      amount(g.street) &&
      g.street <= 3,
  )
  check(
    Array.isArray(g.log) &&
      g.hand <= g.log.length &&
      g.log.every(
        (l) =>
          typeof l.text === 'string' &&
          amount(l.hand) &&
          l.hand <= g.hand &&
          amount(l.street) &&
          l.street <= 3 &&
          (!l.balances || (Array.isArray(l.balances) && l.balances.every(amount))),
      ),
  )
  const names = new Set()
  ps.forEach((p, i) => {
    check(
      typeof p.name === 'string' &&
        p.name.trim() &&
        p.name.length <= 22 &&
        !names.has(p.name.trim().toLowerCase()),
    )
    names.add(p.name.trim().toLowerCase())
    check(p.id == null || p.id === i)
    check(
      [p.stack, p.paid, p.bet, p.buyIn, p.withdrawn ?? 0].every(amount) &&
        amount(p.dead ?? 0) &&
        amount(p.rebuys ?? 0) &&
        p.paid >= p.bet + (p.dead || 0) &&
        typeof p.fold === 'boolean' &&
        (!p.left || p.stack === 0),
    )
    if (p.dead) check(i === g.bb && g.rules?.ante === 'bb' && p.dead <= g.big)
    if (p.mucked) check(!p.fold && g.phase !== 'betting')
    check(p.acted == null || amount(p.acted))
    check(
      (p.action == null || typeof p.action === 'string') &&
        amount(p.avatar) &&
        amount(p.startingStack) &&
        amount(p.handsWon),
    )
  })
  const issued = sum(ps, 'buyIn')
  check(amount(issued) && issued === ps.reduce((s, p) => s + p.stack + p.paid + (p.withdrawn || 0), 0))
  check(
    Array.isArray(g.pots) &&
      Array.isArray(g.wins) &&
      amount(g.price) &&
      amount(g.increment) &&
      g.increment > 0,
  )
  if (g.lastResult != null) check(typeof g.lastResult === 'string')
  if (g.checked) check(Array.isArray(g.checked) && g.checked.every((n) => amount(n) && n < 6))
  if (g.marked) check(Array.isArray(g.marked) && g.marked.every(amount))
  if (g.clock)
    check(
      (g.clock.hands
        ? handLevels.includes(g.clock.hands) && amount(g.clock.left) && g.clock.left <= g.clock.hands
        : levels.includes(g.clock.minutes) && amount(g.clock.deadline)) &&
        amount(g.clock.level) &&
        g.clock.level >= 1 &&
        (g.clock.queued == null || typeof g.clock.queued === 'boolean') &&
        amount(g.clock.paused ?? 0),
    )
  if (g.scheduled != null) {
    check(Array.isArray(g.scheduled))
    const test = { ...g, phase: 'done', scheduled: [] }
    for (const c of g.scheduled) {
      check(['join', 'rebuy', 'away', 'leave'].includes(c.type))
      move(test, c)
    }
    if (g.scheduled.length) move({ ...g, phase: 'done' }, { type: 'applySeats' })
  }
  if (g.pile) check(Array.isArray(g.pile) && g.pile.length <= 55 && g.pile.every((i) => amount(i) && i < 5))
  if (g.refund) check(seat(g.refund.i) && amount(g.refund.amount))
  if (g.rules?.mode === 'counter') {
    check(g.phase === 'counter' && g.turn === -1 && !g.pots.length && !g.wins.length)
    return g
  }
  if (g.phase === 'betting') {
    check(
      seat(g.turn) &&
        !ps[g.turn].fold &&
        ps[g.turn].stack > 0 &&
        ps[g.turn].bet <= g.price &&
        !g.wins.length &&
        !g.pots.length &&
        !g.showdown &&
        !g.voided,
    )
  } else {
    check(['done', 'showdown'].includes(g.phase) && g.turn === -1)
    if (g.voided) {
      check(g.phase === 'done' && !g.wins.length && !g.pots.length && !sum(ps, 'paid'))
      return g
    }
    check(g.pots.length > 0)
    for (const [index, pot] of g.pots.entries()) {
      check(
        amount(pot.amount) &&
          pot.amount > 0 &&
          pot.amount <= issued &&
          Array.isArray(pot.eligible) &&
          pot.eligible.length &&
          new Set(pot.eligible).size === pot.eligible.length &&
          pot.eligible.every((i) => seat(i) && !ps[i].fold && !ps[i].mucked),
      )
      if (g.phase === 'done') {
        check(
          Array.isArray(pot.shares) &&
            pot.shares.length &&
            new Set(pot.shares.map((w) => w.i)).size === pot.shares.length &&
            pot.shares.every((w) => pot.eligible.includes(w.i)),
        )
        const forced = forcedWinners(
          pot,
          g.pots[index - 1]?.shares.map((w) => w.i),
        )
        if (forced.length) check(same([...forced].sort(), pot.shares.map((w) => w.i).sort()))
        check(
          same(
            pot.shares,
            potShares(
              g,
              pot,
              pot.shares.map((w) => w.i),
            ),
          ),
        )
      }
    }
    if (g.phase === 'showdown') {
      check(!g.wins.length && !g.showdown && same(g.pots, showdownPots(g)))
      if (g.draftCards) {
        const cards = g.draftCards
        check(
          Array.isArray(cards) &&
            cards.length === cardCount(g) &&
            cards.every(
              (c) =>
                c === null ||
                (typeof c === 'string' &&
                  (g.rules?.mode !== 'short' || !/[2345]/.test(c)) &&
                  /^[2-9TJQKA][shdc]$/.test(c)),
            ) &&
            new Set(cards.filter(Boolean)).size === cards.filter(Boolean).length,
        )
      }
    } else {
      check(sum(g.pots, 'amount') <= issued)
      check(!sum(ps, 'paid') && g.wins.length && g.wins.every((w) => seat(w.i) && amount(w.amount)))
      const won = new Map()
      for (const pot of g.pots) for (const w of pot.shares) won.set(w.i, (won.get(w.i) || 0) + w.amount)
      check(
        same(
          g.wins,
          [...won].map(([i, amount]) => ({ i, amount })),
        ),
      )
      if (g.showdown) {
        const cards = [...g.showdown.board, ...contenders(g.pots).flatMap((i) => g.showdown.hands[i].hole)]
        if (g.twice) cards.push(...g.showdown.second.board.slice(sharedCount(g)))
        check(
          same(g.showdown, resolveGameCards(g, cards)) &&
            g.pots.every((p, i) =>
              same([...p.shares.map((s) => s.i)].sort(), [...g.showdown.winners[i]].sort()),
            ),
        )
      }
    }
  }
  return g
}
export function importBackup(text) {
  const backup = JSON.parse(text)
  if (backup.format !== 'all-in' || backup.version !== 1) throw Error('Choose a version 1 All In backup.')
  return validateGame(backup.game)
}
export function backup(game) {
  const a = document.createElement('a')
  a.download = 'All-In-hand-' + game.hand + '.json'
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ format: 'all-in', version: 1, game })], { type: 'application/json' }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
const scope = typeof document === 'undefined' ? '' : new URL('.', document.baseURI).pathname
export const dbName = 'all-in-table:' + scope
let db
function connect() {
  return (db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('state')
      req.result.createObjectStore('archives', { autoIncrement: true })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
export async function readState() {
  const d = await connect()
  return request(d.transaction('state').objectStore('state').get('table'))
}
export async function archiveList(remove) {
  const d = await connect()
  const store = d.transaction('archives', remove ? 'readwrite' : 'readonly').objectStore('archives')
  if (remove) await request(store.delete(remove))
  const [keys, all] = await Promise.all([request(store.getAllKeys()), request(store.getAll())])
  return all.map((a, i) => ({ ...a, id: keys[i] })).reverse()
}
// An archive, the revision and the new game succeed or fail together.
export async function writeState(rev, value, archive = false) {
  const d = await connect()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(['state', 'archives'], 'readwrite')
    const store = tx.objectStore('state')
    const get = store.get('table')
    let error
    const stop = (e) => {
      error = e
      tx.abort()
    }
    get.onsuccess = () => {
      const old = get.result
      if ((old?.revision || 0) !== rev) return stop(Error('Another tab saved a newer table.'))
      const put = () => store.put({ ...value, revision: rev + 1 }, 'table')
      if (!archive || !old?.game) return put()
      const archives = tx.objectStore('archives')
      const add = archives.add({ game: old.game, at: old.at })
      add.onsuccess = () => {
        const read = archives.get(add.result)
        read.onsuccess = () => {
          if (!same(read.result?.game, old.game)) return stop(Error('Archive verification failed.'))
          put()
        }
      }
    }
    tx.oncomplete = () => resolve(rev + 1)
    tx.onabort = () => reject(error || tx.error || Error('Could not save'))
  })
}

export async function loadTable() {
  let state = await readState()
  if (!state) {
    const legacy = localStorage.getItem('localTable')
    if (legacy) {
      const { game, prev } = JSON.parse(legacy)
      validateGame(game)
      let undo = []
      try {
        if (prev && validateGame(prev)) undo = [snapshot(prev)]
      } catch {}
      const data = { game, undo, at: Date.now() }
      await writeState(0, data)
      state = await readState()
      check(same(state.game, game))
      localStorage.removeItem('localTable')
    }
  }
  const key = dbName + ':pending'
  let recovery
  try {
    recovery = JSON.parse(localStorage.getItem(key))
  } catch {}
  if (recovery && state?.game && recovery.revision === state.revision) {
    validateGame(recovery.data.game)
    await writeState(state.revision, recovery.data)
    state = await readState()
  }
  if (recovery)
    try {
      localStorage.removeItem(key)
    } catch {}
  if (state?.game) validateGame(state.game)
  return state
}
// Undo snapshots share the immutable prefix of the hand history.
export function snapshot(game) {
  const { log, ...body } = game
  return { body, length: log.length }
}
export function restore(snap, game) {
  return { ...snap.body, log: game.log.slice(0, snap.length) }
}
