import { dbName, loadTable, writeState, snapshot, restore, validateGame, backup } from './vault'
import { pileFor, addLayer, contribution, rackLayers } from './pile'
import { useRef, useState, useEffect } from 'react'
import { createGame, move, options, sum } from './game'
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

export function useTable(notify, hide, instant = false) {
  const [record, setTable] = useState(() => ({ game: createGame(initial) }))
  const { game, event, undo: past = [], redo: future = [], at, saved = false } = record
  const [ready, setReady] = useState(false)
  const [warning, warn] = useState('')
  const [readOnly, block] = useState(false)
  const revision = useRef(0),
    queue = useRef(Promise.resolve()),
    failed = useRef(false),
    replacing = useRef(false)
  const pending = useRef(null)
  const owner = useRef(false),
    release = useRef(null)
  const session = useRef(0),
    lastAction = useRef(null),
    locked = useRef(false)
  const [transition, setTransition] = useState(null)
  function settle() {
    locked.current = false
    setTransition(null)
  }
  function acquire(steal = false) {
    const boot = async (lock) => {
      if (!lock) {
        block(true)
        setReady(true)
        return
      }
      owner.current = true
      let unlock
      const held = new Promise((resolve) => {
        unlock = resolve
      })
      release.current = unlock
      try {
        const data = await loadTable()
        revision.current = data?.revision || 0
        setTable(data?.game ? { ...data, saved: true } : { game: createGame(initial) })
        failed.current = false
        block(false)
        warn('')
      } catch (e) {
        failed.current = true
        warn('Save unavailable · Keep this tab open')
      }
      setReady(true)
      return held
    }
    if (!navigator.locks) return boot(true)
    navigator.locks.request(dbName, steal ? { steal: true } : { ifAvailable: true }, boot).catch(() => {
      owner.current = false
      settle()
      block(true)
      setReady(true)
    })
  }
  useEffect(() => {
    acquire()
    const resume = (e) => {
      if (e.persisted) location.reload()
    }
    // WebKit can terminate an in-flight transaction on navigation. Write only
    // when a committed action is still waiting for IndexedDB to acknowledge it.
    const checkpoint = () => {
      if (!owner.current || !pending.current || !navigator.locks) return
      try {
        localStorage.setItem(
          dbName + ':pending',
          JSON.stringify({ revision: revision.current, data: pending.current }),
        )
      } catch {}
    }
    const hidden = () => {
      if (document.hidden) checkpoint()
    }
    const leave = (e) => {
      if (e && !e.isTrusted) return
      checkpoint()
      release.current?.()
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', resume)
    return () => {
      leave()
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', resume)
    }
  }, [])
  function persist(data, archive = false) {
    const job = queue.current.then(async () => {
      if (failed.current || !owner.current) return false
      try {
        revision.current = await writeState(revision.current, data, archive)
        if (pending.current === data) pending.current = null
        warn('')
        return true
      } catch (e) {
        failed.current = true
        warn('Not saved · Keep this tab open')
        notify(e.message)
        return false
      }
    })
    queue.current = job
    return job
  }
  function save(next, undo, redo, effect) {
    const data = { game: next, undo, redo, at: Date.now() }
    pending.current = data
    setTable({ ...data, event: effect, saved: true })
    persist(data)
  }
  async function replace(next) {
    if (locked.current || replacing.current || !owner.current) return
    replacing.current = true
    try {
      if (next) validateGame(next)
      const data = { game: next, at: Date.now() }
      const ok = await persist(data, saved)
      if (!ok && (saved || !next)) {
        notify('Could not archive. Your game is still open.')
        return
      }
      pending.current = null
      lastAction.current = null
      session.current++
      setTable(next ? { ...data, saved: true, event: { type: 'deal' } } : { game: createGame(initial) })
      hide(!!next)
      if (next) sound('deal')
    } catch (e) {
      notify(e.message)
    } finally {
      replacing.current = false
    }
  }
  function start(config) {
    try {
      return replace(createGame(config))
    } catch (e) {
      notify(e.message)
    }
  }
  function retry() {
    failed.current = false
    if (!saved) {
      location.reload()
      return
    }
    return persist(pending.current ?? { game, undo: past, redo: future, at: Date.now() })
  }
  function act(action) {
    if (locked.current || !owner.current || replacing.current) return
    try {
      const now = performance.now()
      const betting = game.phase === 'betting' && ['match', 'raise', 'fold'].includes(action.type)
      if (betting && lastAction.current && now - lastAction.current < 220) return
      const p = game.players[game.turn]
      const paid =
        action.type === 'raise' ? action.amount - p.bet : action.type === 'match' ? options(game).call : 0
      const next = move(game, action)
      if (action.type === 'void') {
        save(next, [...past.slice(-24), snapshot(game)], [], { type: 'undo' })
        sound('remove')
        return
      }
      lastAction.current = betting ? now : null
      const type =
        !next.voided && next.phase === 'done' && game.phase !== 'done'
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
          selected: !!action.colors?.length,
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
      if (future.length)
        next.log.push({
          hand: next.hand,
          street: next.street,
          text:
            'Correction · replaced ' +
            future
              .map((f) => f.tail.map((l) => l.text).join(', '))
              .reverse()
              .join(' / ')
              .slice(0, 400),
          at: Date.now(),
        })
      save(next, [...past.slice(-24), snapshot(game)], [], effect)
      sound(cue === 'raise' && arrivals.length === 1 && action.colors?.length ? 'toss' : cue)
    } catch (e) {
      notify(e.message)
    }
  }

  function draftCards(cards) {
    if (locked.current || game.phase !== 'showdown' || !owner.current) return
    save({ ...game, draftCards: cards }, past, future, event)
  }
  const prev = past.length ? restore(past.at(-1), game) : null
  function undo() {
    if (!prev || locked.current || !owner.current) return
    lastAction.current = null
    save(
      prev,
      past.slice(0, -1),
      [...future, { body: snapshot(game).body, tail: game.log.slice(prev.log.length) }],
      { type: 'undo' },
    )
    sound('select')
  }
  function redo() {
    if (!future.length || locked.current || !owner.current) return
    const entry = future.at(-1)
    save(
      { ...entry.body, log: [...game.log, ...entry.tail] },
      [...past, snapshot(game)],
      future.slice(0, -1),
      { type: 'undo' },
    )
    sound('select')
  }
  function bookmark(hand) {
    const marked = game.marked || []
    save(
      { ...game, marked: marked.includes(hand) ? marked.filter((n) => n !== hand) : [...marked, hand] },
      past,
      future,
      event,
    )
  }
  const showing = transition && transition.type !== 'win' ? transition.before : game
  return {
    game: showing,
    instant,
    saved,
    ready,
    at,
    readOnly,
    takeover: () => acquire(true),
    storageWarning: warning,
    backup: () => backup(game),
    retry,
    replace,
    settle,
    session: session.current,
    start,
    draftCards,
    act,
    undo,
    canUndo: !!prev,
    prev,
    redo,
    nextLabel: future.at(-1)?.tail[0]?.text,
    canRedo: !!future.length,
    bookmark,
    checklist(i) {
      if (locked.current || !owner.current) return
      const list = game.checked || []
      const checked = list.includes(i) ? list.filter((n) => n !== i) : [...list, i]
      save({ ...game, checked }, past, future, event)
    },
    event,
    transition,
  }
}
