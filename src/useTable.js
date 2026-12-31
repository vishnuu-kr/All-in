import { pileFor, addLayer, contribution, rackLayers } from './pile'
import { useRef, useState } from 'react'
import { createGame, move, options, sum, validateSettings } from './game'
import { sound } from './sound'

export const initial = {
  small: 50,
  big: 100,
  chips: [5, 25, 100, 500, 1000],
  dealer: 3,
  players: ['Alex', 'Mia', 'Leo', 'Sophie', 'Jake', 'Zoe'].map((name, i) => ({
    name,
    stack: 10000,
    avatar: [0, 3, 2, 1, 4, 5][i],
  })),
}
function restorable(g) {
  try {
    if (!g || !Array.isArray(g.players) || g.players.length < 2) return false
    validateSettings(g)
    const seat = (i) => Number.isInteger(i) && !!g.players[i]
    const amount = (n) => Number.isSafeInteger(n) && n >= 0
    if (![g.dealer, g.sb, g.bb].every(seat) || !amount(g.hand) || !amount(g.street) || g.street > 3)
      return false
    if (!g.players.every((p) => typeof p.name === 'string' && [p.stack, p.paid, p.bet].every(amount)))
      return false
    if (!Array.isArray(g.log) || !Array.isArray(g.wins) || !Array.isArray(g.pots)) return false
    if (g.phase === 'betting') return seat(g.turn) && amount(g.price) && amount(g.increment)
    if (
      !g.pots.length ||
      !g.pots.every((p) => amount(p.amount) && p.eligible.length && p.eligible.every(seat))
    )
      return false
    return (
      g.phase === 'showdown' ||
      (g.phase === 'done' && g.wins.length > 0 && g.wins.every((w) => seat(w.i) && amount(w.amount)))
    )
  } catch {
    return false
  }
}
function load() {
  try {
    const raw = localStorage.getItem('localTable')
    if (raw == null) return { game: createGame(initial) }
    const { game, prev } = JSON.parse(raw)
    if (restorable(game)) return { game, prev: restorable(prev) ? prev : null, saved: true }
  } catch {}
  return { game: createGame(initial), storageWarning: 'Couldn’t load the saved table' }
}

export function useTable(notify, hide, instant = false) {
  const [{ game, prev, event, saved = false, storageWarning }, setTable] = useState(load)
  const lastAction = useRef(null)
  const locked = useRef(false)
  const [transition, setTransition] = useState(null)
  function settle() {
    locked.current = false
    setTransition(null)
  }
  const session = useRef(0)
  function save(next, previous, effect) {
    let warning
    try {
      localStorage.setItem('localTable', JSON.stringify({ game: next, prev: previous }))
    } catch {
      warning = 'Not saved · Keep this tab open'
      notify('Storage unavailable. Keep this tab open to keep playing.')
    }
    setTable({ game: next, prev: previous, event: effect, saved: true, storageWarning: warning })
  }
  function start(config) {
    if (locked.current) return
    try {
      lastAction.current = null
      const next = createGame(config)
      session.current++
      save(next, null, { type: 'deal' })
      hide()
      sound('deal')
    } catch (e) {
      notify(e.message)
    }
  }
  function act(action) {
    if (locked.current) return
    try {
      const now = performance.now()
      if (game.phase === 'betting' && lastAction.current && now - lastAction.current < 220) return
      const p = game.players[game.turn]
      const paid =
        action.type === 'raise' ? action.amount - p.bet : action.type === 'match' ? options(game).call : 0
      const next = move(game, action)
      lastAction.current = game.phase === 'betting' ? now : null
      const type =
        next.phase === 'done' && game.phase !== 'done'
          ? 'win'
          : paid === p?.stack
            ? 'all'
            : action.type === 'match'
              ? paid
                ? 'call'
                : 'check'
              : action.type === 'next'
                ? 'deal'
                : action.type
      const pile = pileFor(game)
      const arrivals =
        type === 'all' ? rackLayers(p).reverse() : paid ? contribution(paid, game.chips, action.colors) : []
      if (next.phase === 'done') next.pile = []
      else if (next.hand === game.hand) {
        // If uncalled chips were returned, rebuild only the settled pot.
        if (sum(next.players, 'paid') !== sum(game.players, 'paid') + paid) delete next.pile
        else next.pile = addLayer(pile, arrivals)
      }
      const effect = { type, paid }
      let cue = type
      if (
        (paid || ['win', 'check', 'fold'].includes(type)) &&
        !instant &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches &&
        Element.prototype.animate
      ) {
        locked.current = true
        const tx = {
          before: game,
          after: next,
          pile,
          arrivals,
          type,
          paid,
          settle,
          interrupt: settle,
          origins: action.origins,
        }
        // The last fold has two beats, but is still just one undoable action.
        if (type === 'win' && action.type === 'fold') {
          cue = 'fold'
          setTransition({
            ...tx,
            type: cue,
            settle() {
              sound('win')
              setTransition(tx)
            },
          })
        } else setTransition(tx)
      }
      // Persist once on commitment. Presentation may finish later or the tab may close mid-flight.
      save(next, game, effect)
      sound(cue)
    } catch (e) {
      notify(e.message)
    }
  }
  function draftCards(cards) {
    if (locked.current || game.phase !== 'showdown') return
    save({ ...game, draftCards: cards }, prev, event)
  }
  function undo() {
    if (!prev || locked.current) return
    lastAction.current = null
    save(prev, null, { type: 'undo' })
    sound('select')
  }
  const showing = transition && transition.type !== 'win' ? transition.before : game
  return {
    game: showing,
    instant,
    saved,
    storageWarning,
    settle,
    session: session.current,
    start,
    draftCards,
    act,
    undo,
    canUndo: !!prev,
    event,
    transition,
  }
}
