import { Hold, useRack } from './Gestures'
import { pileFor, addLayer } from './pile'
import { Card } from './Cards'
import { Board } from './Board'
import React, { useRef, useState } from 'react'
import {
  Coins,
  X,
  Check,
  ChevronsUp,
  Undo2,
  Zap,
  Minus,
  Plus,
  Trophy,
  ChevronRight,
  Users,
  RotateCcw,
} from 'lucide-react'
import { format as fmt, options, sum } from './game'
import { art } from './art'
import { useMotion } from './motion'
import { sound, asset } from './sound'

const short = (n) =>
  n >= 1000000 && n % 1000000 === 0
    ? n / 1000000 + 'M'
    : n >= 1000 && n % 1000 === 0
      ? n / 1000 + 'K'
      : fmt(n)
export function Chip({ i, value, count = 3 }) {
  const text = short(value)
  return (
    <span className={'token c' + i} style={{ '--mirror': 'url("' + art(i, count) + '")' }}>
      <img draggable="false" alt="" src={art(i, count)} />
      <b
        style={{
          fontSize: Math.min(24, 68 / text.length) + 'cqw',
          top: '33.4cqw',
        }}
      >
        {text}
      </b>
    </span>
  )
}
export const ShowAvatars = React.createContext(true)
export function Face({ p }) {
  if (!React.useContext(ShowAvatars)) return null
  return <img className="face" alt="" src={asset('/face' + (p.avatar % 9) + '.webp')} draggable="false" />
}
export function position(g, i) {
  return [g.dealer === i ? 'D' : '', g.sb === i ? 'SB' : g.bb === i ? 'BB' : ''].filter(Boolean).join(' · ')
}
// Each new chip lands on an existing column. Favor the high stack at the back.
const columns = [
  [0, -0.09],
  [-0.52, 0.26],
  [0.52, 0.26],
  [-1.03, -0.07],
  [1.03, -0.07],
]
const order = [0, 1, 2, 0, 3, 4, 0, 1, 2, 0, 3, 4]
function Pot({ t, open }) {
  const { game: g, transition } = t
  const paying = transition?.type === 'win'
  const done = g.phase === 'done'
  const total = paying
    ? sum(transition.before.players, 'paid')
    : done
      ? sum(g.wins, 'amount')
      : sum(g.players, 'paid')
  const pile = transition ? addLayer(transition.pile, transition.arrivals) : pileFor(g)
  const max = pile.length
  const heights = [0, 0, 0, 0, 0]
  return (
    <button
      id="pot"
      onClick={() => open(g.phase === 'betting' ? 'history' : 'result')}
      aria-label={(done && !paying ? 'Awarded ' : 'Pot ') + fmt(total) + ', view details'}
    >
      {max > 0 && (
        <span className="pile" aria-hidden="true">
          <span className="pool" />
          {!paying && (
            <span className="tableMirror">
              {pile.slice(0, 6).map((i, n) => {
                const [x, y] = columns[order[n]]
                if (n === 3) return null
                return (
                  <img
                    key={n}
                    data-base={n}
                    alt=""
                    src={art(i, 1, true)}
                    style={{
                      left: (x + (max === 2 ? 0.25 : 0)) * 100 + 50 + '%',
                      top: 'calc(50% + var(--size) * (' + y + ' + var(--base) + .44))',
                    }}
                  />
                )
              })}
            </span>
          )}
          {pile.map((i, n) => {
            const col = order[n % order.length]
            const [x, y] = columns[col]
            const layer = heights[col]++
            return (
              <img
                key={n}
                className="puck"
                data-color={i}
                data-layer={layer}
                style={{
                  left: (x + (max === 2 ? 0.25 : 0)) * 100 + 50 + '%',
                  top: 'calc(50% + var(--size) * (' + y + ' + var(--base) - ' + layer + ' * var(--rise)))',
                  zIndex: (y > 0 ? 30 : 1) + layer,
                  transform:
                    'translateX(' +
                    (layer ? (((n * 7) % 5) - 2) * 0.42 : 0) +
                    '%) rotate(' +
                    (((n * 11) % 5) - 2) * 0.48 +
                    'deg)',
                }}
                alt=""
                draggable="false"
                src={art(i, 1, true)}
              />
            )
          })}
        </span>
      )}
      {done && !paying && (
        <span className="medal" aria-hidden="true">
          <Trophy strokeWidth={1.65} />
        </span>
      )}
      <span className="potLabel">
        <span className="eyebrow">{done && !paying ? 'Awarded' : 'Pot'}</span>
        <strong key={paying ? 'paying' : 'pot'} style={{ '--digits': fmt(total).length }}>
          {fmt(total)}
        </strong>
      </span>
    </button>
  )
}
function Seat({ g, i, n, open, transition }) {
  const p = g.players[i]
  const front = n === 0,
    role = position(g, i),
    win = g.wins.some((w) => w.i === i)
  const acting = g.turn === i
  const stack = win && transition ? transition.before.players[i].stack : p.stack
  const due = acting ? Math.min(p.stack, g.price - p.bet) : 0
  const status = acting
    ? due
      ? due === p.stack
        ? 'All-in call'
        : fmt(due) + ' to call'
      : 'Free to check'
    : p.out
      ? 'Out'
      : p.fold
        ? 'Folded'
        : win
          ? 'Winner'
          : !p.stack && g.phase !== 'done'
            ? 'All in'
            : p.bet === 0 && p.action === 'Check'
              ? 'Check'
              : p.bet
                ? '+' + fmt(p.bet)
                : ''
  return (
    <button
      className={
        'seat slot' + n + (front ? ' front' : '') + (p.fold ? ' muted' : '') + (win ? ' winner' : '')
      }
      data-seat={i}
      onClick={() => open('players')}
    >
      {!p.fold && (
        <span className="backs" aria-hidden="true">
          {front && g.showdown ? (
            g.showdown.hands[i].hole.map((card) => (
              <i key={card}>
                <Card card={card} lit={g.showdown.hands[i].cards.includes(card)} />
              </i>
            ))
          ) : (
            <>
              <i />
              <i />
            </>
          )}
        </span>
      )}
      <span className="profile">
        <Face p={p} />
        <span className="seat-copy" style={{ '--length': fmt(p.stack).length }}>
          <b>
            {p.name}
            {acting ? '’s turn' : ''}
          </b>
          <span>
            {front && <Coins />}
            <span className="balance">{fmt(stack)}</span>
          </span>
          {front && status && (
            <span className={'status' + (acting && due === p.stack ? ' atRisk' : '')}>{status}</span>
          )}
        </span>
        {role && <em className={'badge ' + (g.dealer === i ? 'dealer' : '')}>{role}</em>}
      </span>
      {!front && status && <span className={'status ' + (p.bet && !p.fold ? 'posted' : '')}>{status}</span>}
    </button>
  )
}
function Announcement({ tx }) {
  const { before, after, type, paid } = tx
  const titles = {
    check: 'Check',
    fold: 'Fold',
    raise: before.price ? 'Raise' : 'Bet',
    call: 'Call',
    all: 'All in',
    win: after.wins.length > 1 ? (after.pots.length > 1 ? 'Winners' : 'Split pot') : 'Winner',
  }
  const detail =
    type === 'win'
      ? after.wins.map((w) => after.players[w.i].name + ' +' + fmt(w.amount)).join(' · ')
      : before.players[before.turn].name +
        (paid
          ? ' · ' +
            (type === 'raise' && before.price
              ? 'to ' + fmt(before.players[before.turn].bet + paid)
              : fmt(paid))
          : '')
  return (
    <div className="announcement cue" role="status">
      {type === 'win' && <Trophy className="victoryCup" aria-hidden="true" />}
      <b>{titles[type].toUpperCase()}</b>
      <span>{detail}</span>
    </div>
  )
}
// Keep seats clockwise, filling the six visible places with players still in the hand first.
function visibleSeats(players, anchor) {
  const live = [],
    away = []
  for (let offset = 1; offset < players.length; offset++) {
    const p = players[(anchor + offset) % players.length]
    if (p.fold || p.out) away.push(offset)
    else live.push(offset)
  }
  if (live.length > 5) return [0, live[0], live[1], live[Math.floor(live.length / 2)], ...live.slice(-2)]
  return [0, ...live, ...away.slice(0, 5 - live.length)].sort((a, b) => a - b)
}
export function Table({ t, open }) {
  const { game: g, event } = t
  const count = g.players.length
  const anchor = g.turn >= 0 ? g.turn : (g.wins[0]?.i ?? g.players.findIndex((p) => !p.fold))
  const offsets = count > 6 ? visibleSeats(g.players, anchor) : Array.from({ length: count }, (_, i) => i)
  if (count > 6 && g.wins.length > 1) {
    const recipients = g.wins.map(({ i }) => (count + i - anchor) % count)
    for (const offset of recipients.slice(0, 6)) {
      if (!offsets.includes(offset)) {
        const replace = offsets.findIndex((n) => !recipients.slice(0, 6).includes(n))
        if (replace !== -1) offsets[replace] = offset
      }
    }
  }
  const ref = useRef()
  useMotion(ref, event, g, t.transition)
  return (
    <main className="stage" ref={ref}>
      <div className="arena" data-count={offsets.length}>
        <Board key={t.session + '-' + g.hand} g={g} event={event} instant={t.instant} />
        <Pot t={t} open={open} />
        {t.transition && <Announcement key={t.transition.type} tx={t.transition} />}
        {offsets.map((offset, n) => {
          const i = (offset + anchor) % count
          return <Seat key={i} i={i} g={g} n={n} open={open} transition={t.transition} />
        })}
        {count > 6 && (
          <button className="more" onClick={() => open('players')}>
            <Users size={15} /> +{count - 6} more
          </button>
        )}
      </div>
    </main>
  )
}
function Finish({ t, open }) {
  const { game: g, canUndo, undo, act } = t
  const done = g.phase === 'done',
    winner = g.wins[0],
    ready = g.players.filter((p) => p.stack > 0).length > 1
  return (
    <section className="controls end" inert={!!t.transition}>
      <div>
        <Trophy />
        <h2>
          {done
            ? g.wins.length > 1
              ? g.pots.length > 1
                ? 'Pots awarded'
                : 'Pot split'
              : g.players[winner.i].name + ' wins ' + fmt(winner.amount)
            : 'Showdown'}
        </h2>
      </div>
      <small>
        {done ? (
          g.showdown ? (
            g.showdown.hands[winner.i].name + ' · ' + (g.pots.length > 1 ? 'Main pot' : 'Best hand')
          ) : (
            'Hand #' + g.hand + ' complete'
          )
        ) : (
          <button className="findWinner" onClick={() => open('cards')}>
            Enter cards to find the winner <ChevronRight size={15} />
          </button>
        )}
      </small>
      <div className="actions">
        <button disabled={!canUndo} onClick={undo}>
          <Undo2 />
          Undo
        </button>
        {done && <button onClick={() => open('result')}>Results</button>}
        <button
          className="primary"
          onClick={() => (done ? (ready ? act({ type: 'next' }) : open('players')) : open('result'))}
        >
          {done ? (ready ? 'Next hand' : 'Rebuy') : 'Choose winners'}
          <ChevronRight />
        </button>
      </div>
    </section>
  )
}

export function Controls({ t, open }) {
  const { game: g, act, undo, canUndo } = t
  const [amount, setAmount] = useState(null)
  const [colors, setColors] = useState([])
  const [counts, setCounts] = useState({})
  const [draftSteps, setDraftSteps] = useState([])
  const p = g.players[g.turn]
  const { call, min, max, canRaise } = options(g)
  const verb = g.price ? 'Raise' : 'Bet'
  const editing = amount !== null
  const valid = Number.isSafeInteger(+amount) && +amount >= min && +amount <= max
  const allIn = (origins) =>
    act(canRaise ? { type: 'raise', amount: max, origins } : { type: 'match', origins })
  const allAllowed = canRaise || call === p?.stack
  const target = (i) => Math.min(max, (editing ? +amount : g.price) + g.chips[i])
  const rack = useRack({
    busy: !!t.transition,
    allIn,
    add: addChip,
    preview(i, ready, horizontal) {
      const total = target(i)
      const label = total === max ? 'All in' : verb + ' to'
      return [
        label + ' ' + fmt(total),
        ready
          ? total < min
            ? 'Add to draft · Min ' + fmt(min)
            : total === max
              ? 'Release for all in'
              : 'Release to bet'
          : horizontal
            ? 'Push left or drag to pot'
            : 'Push up or drag to pot',
      ]
    },
    drop(i, origins) {
      const total = target(i)
      if (total < min) {
        addChip(null, i)
        return
      }
      act({ type: 'raise', amount: total, colors: [i, ...colors], origins })
    },
  })
  if (g.phase !== 'betting') return <Finish t={t} open={open} />
  function adjust(n) {
    setDraftSteps([])
    setAmount(n)
    setColors([])
    setCounts({})
  }
  function undoChip() {
    const step = draftSteps.at(-1)
    if (!step) return
    setAmount(step.amount)
    setColors(step.colors)
    setCounts(step.counts)
    setDraftSteps(draftSteps.slice(0, -1))
    sound('remove')
  }
  const potAfterCall = sum(g.players, 'paid') + call
  const presets = [
    ['Min', min],
    ['½ pot', g.price + Math.floor(potAfterCall * 0.5)],
    ['¾ pot', g.price + Math.floor(potAfterCall * 0.75)],
    ['Pot', g.price + potAfterCall],
  ]
  function reset() {
    adjust(null)
    sound('remove')
  }
  function addChip(el, i) {
    if (el?.disabled || t.transition) return
    if (el && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.querySelector('.token').animate(
        [{ scale: '1' }, { scale: '.935', filter: 'brightness(1.26)' }, { scale: '1' }],
        { duration: 225, easing: 'ease-out' },
      )
    }
    sound('chip' + i)
    setDraftSteps((previous) => [...previous.slice(-99), { amount, colors, counts }])
    const total = (editing ? +amount : g.price) + g.chips[i]
    setAmount(Math.min(total, max))
    setCounts(total > max ? {} : { ...counts, [i]: (counts[i] || 0) + 1 })
    setColors(total > max ? [] : [...colors.slice(-31), i])
  }
  function submit() {
    if (valid) act({ type: 'raise', amount: +amount, colors })
    else if (!editing) act({ type: 'raise', amount: min })
  }
  const totalVerb = valid ? (+amount === max ? 'All in' : verb) : +amount < min ? 'Min' : 'Max'
  const totalAmount = fmt(valid ? +amount : +amount < min ? min : max)
  return (
    <section
      className={'controls' + (editing ? ' editing' : '')}
      inert={!!t.transition}
      aria-label={p.name + '’s turn'}
    >
      <div className="tray">
        <button
          className="side undo"
          aria-label={editing ? 'Clear bet' : 'Undo'}
          disabled={!editing && !canUndo}
          onClick={editing ? reset : undo}
        >
          {editing ? <RotateCcw /> : <Undo2 />}
          <span>{editing ? 'Clear' : 'Undo'}</span>
        </button>
        <div className="chips">
          {canRaise && !editing && (
            <span aria-hidden="true" className="pushHint">
              <ChevronsUp size={14} />
              Push a chip to bet
            </span>
          )}
          {g.chips.map((v, i) => (
            <button
              key={v}
              aria-label={'Add ' + fmt(v) + ' chips'}
              title={'Tap to add ' + fmt(v) + ' or push toward the pot to bet'}
              disabled={!canRaise || (editing && +amount === max)}
              {...rack(i)}
              data-selected={!!counts[i] || undefined}
            >
              <Chip i={i} value={v} count={[5, 7, 5, 6, 8][i]} />
              {!!counts[i] && (
                <span key={counts[i]} className="times">
                  ×{counts[i]}
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          className="side all"
          aria-label="All in"
          disabled={!canRaise && call < p.stack}
          onClick={() => allIn()}
        >
          <Zap fill="currentColor" />
          <span>All in</span>
        </button>
      </div>
      {editing ? (
        <div className="betTools" aria-label="Bet shortcuts">
          <button
            type="button"
            onClick={undoChip}
            aria-label="Remove last chip"
            disabled={!draftSteps.length}
          >
            <Undo2 size={17} />
          </button>
          {presets.map(([label, n]) => {
            const value = Math.min(max, Math.max(min, n))
            return (
              <button
                key={label}
                type="button"
                title={label + ' · ' + fmt(value)}
                onClick={() => {
                  adjust(value)
                  sound('select')
                }}
              >
                {label}
              </button>
            )
          })}
          <div className="swipe" aria-hidden="true" {...rack(null)} data-disabled="false">
            <ChevronsUp size={15} />
            All in
          </div>
        </div>
      ) : (
        <div
          className="swipe"
          aria-hidden="true"
          {...(allAllowed ? rack(null) : {})}
          data-disabled={!allAllowed}
        >
          <i />
          <ChevronsUp size={16} />
          <span>
            {allAllowed ? (
              <>
                <span className="up">Swipe up</span>
                <span className="left">Swipe left</span> for all in
              </>
            ) : (
              'Hold an action'
            )}
          </span>
          <i />
        </div>
      )}
      {editing ? (
        <div className="actions edit">
          <div className="stepper">
            <button aria-label="Decrease" onClick={() => adjust(Math.max(min, +amount - g.small))}>
              <Minus />
            </button>
            <label>
              {verb} to
              <input
                type="text"
                inputMode="numeric"
                aria-label="Bet total"
                value={amount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => adjust(e.target.value.replace(/\D/g, '').slice(0, 12))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') reset()
                }}
              />
            </label>
            <button aria-label="Increase" onClick={() => adjust(Math.min(max, +amount + g.small))}>
              <Plus />
            </button>
          </div>
          <Hold
            className="primary"
            disabled={!valid}
            onCommit={submit}
            label={totalVerb + ' ' + totalAmount}
            amount={totalAmount}
            remaining={valid ? fmt(max - Number(amount)) : null}
          >
            <ChevronsUp />
            {totalVerb}
          </Hold>
        </div>
      ) : (
        <div className={canRaise ? 'actions' : 'actions twoChoices'}>
          <Hold className="fold" label="Fold" onCommit={() => act({ type: 'fold' })}>
            <X />
            Fold
          </Hold>
          <Hold
            className={'call' + (call === p.stack ? ' lastCall' : '')}
            amount={call ? fmt(call) : null}
            label={call ? 'Call ' + fmt(call) : 'Check'}
            onCommit={() => act({ type: 'match' })}
          >
            <Check />
            {call ? 'Call' : 'Check'}
          </Hold>
          {canRaise && (
            <Hold
              className="primary"
              amount={fmt(min)}
              label={verb}
              onTap={() => {
                adjust(min)
                sound('select')
              }}
              onCommit={submit}
            >
              <ChevronsUp />
              {min === max ? 'All in' : verb}
            </Hold>
          )}
        </div>
      )}
    </section>
  )
}
