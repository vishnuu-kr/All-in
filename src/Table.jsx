import { Hold, useRack, PlaySettings } from './Gestures'
import { pileFor, addLayer, rackHeights } from './pile'
import { Card } from './Cards'
import { Board } from './Board'
import React, { useRef, useState } from 'react'
import {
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
import { format as fmt, options, sum, sizingPot, breakDue } from './game'
import { potArt, rackArt } from './art'
import { useMotion } from './motion'
import { sound, asset } from './sound'
import { chipText, wholeChips } from './stakes'

const short = (n) =>
  n >= 1000000 && n % 1000000 === 0
    ? n / 1000000 + 'M'
    : n >= 1000 && n % 1000 === 0
      ? n / 1000 + 'K'
      : fmt(n)
// The single-chip atlas has four real rim orientations. The base stays put as
// layers leave or land, including when a whole rack is lifted with a swipe.
export function Chip({ i, value, count = 3 }) {
  const text = short(value)
  const texture = rackArt(i)
  return (
    <span
      className={'token liveToken c' + i}
      data-height={count}
      data-color={i}
      style={{ '--skin': 'url("' + texture + '")', '--top': count - 1, '--column': i }}
    >
      {Array.from({ length: count }, (_, j) => (
        <i key={j} className="clay" style={{ '--level': j }}>
          <img
            src={texture}
            alt=""
            draggable={false}
            decoding="sync"
            style={{ objectPosition: (((j * 3 + Math.floor(j / 3) + i * 2) % 4) * 100) / 3 + '% 0' }}
          />
        </i>
      ))}
      <b
        style={{
          fontSize: Math.min(24, 68 / text.length) + 'cqw',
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
  return [g.dealer === i ? 'D' : '', g.sb === i ? 'SB' : g.bb === i ? 'BB' : g.straddler === i ? 'STR' : '']
    .filter(Boolean)
    .join(' · ')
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
  const total = paying ? sum(g.wins, 'amount') : sum(g.players, 'paid')
  const pile = transition ? addLayer(transition.pile, transition.arrivals) : pileFor(g)
  const max = pile.length
  const heights = [0, 0, 0, 0, 0]
  return (
    <button
      id="pot"
      onClick={() => open(g.phase === 'betting' ? 'history' : 'result')}
      aria-label={'Pot ' + fmt(total) + ', view details'}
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
                    src={potArt(i)}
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
                src={potArt(i)}
              />
            )
          })}
        </span>
      )}

      <span className="potLabel">
        <span className="eyebrow">Pot</span>
        <strong key={paying ? 'paying' : 'pot'} style={{ '--digits': fmt(total).length }}>
          {fmt(total)}
        </strong>
      </span>
    </button>
  )
}
function Seat({ g, i, n, open, transition, draft }) {
  const p = g.players[i]
  const { showDepth, handoff, es } = React.useContext(PlaySettings)
  const front = n === 0,
    role = position(g, i),
    win = g.wins.some((w) => w.i === i)
  const acting = g.turn === i
  const remaining =
    front && g.phase === 'showdown' ? g.players.filter((player) => !player.fold && !player.mucked).length : 0
  const stack = win && transition ? p.stack - g.wins.find((w) => w.i === i).amount : p.stack
  const due = acting ? Math.min(p.stack, g.price - p.bet) : 0
  const sizing = acting && wholeChips(draft) && +draft <= stack && +draft > 0
  const decision = sizing ? fmt(Number(draft)) : due ? fmt(due) : es ? 'Gratis' : 'Free'
  const status = p.out
    ? p.left
      ? 'Left'
      : p.away
        ? 'Away'
        : 'Out'
    : p.mucked
      ? 'Mucked'
      : p.fold
        ? 'Folded'
        : win
          ? 'Winner'
          : !p.stack && g.phase !== 'done'
            ? 'All in'
            : g.phase === 'showdown'
              ? 'In showdown'
              : p.bet === 0 && p.action === 'Check'
                ? 'Check'
                : p.bet
                  ? fmt(p.bet) + ' in'
                  : ''
  return (
    <button
      className={
        'seat slot' +
        n +
        (front ? ' front' : '') +
        (p.fold || p.mucked ? ' muted' : '') +
        (win ? ' winner' : '')
      }
      data-seat={i}
      onClick={() => open('players')}
    >
      {front && g.phase === 'showdown' && !transition && (
        <span className="showdownInfo">
          <b>{remaining === 1 ? 'One player left' : remaining + ' players left'}</b>
          <span>
            {remaining === 1
              ? 'Award the pot'
              : g.draftCards?.some(Boolean)
                ? 'Review the entered cards'
                : g.twice
                  ? 'Complete both boards'
                  : [
                      'Deal the flop, turn and river',
                      'Deal the turn and river',
                      'Deal the river',
                      'Compare hands with the board',
                    ][g.street]}
          </span>
        </span>
      )}
      {!p.fold && !p.mucked && (
        <span className={front && !g.showdown ? 'backs watermark' : 'backs'} aria-hidden="true">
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
              {g.rules?.mode === 'omaha' && (
                <>
                  <i />
                  <i />
                </>
              )}
            </>
          )}
        </span>
      )}
      <span className="profile">
        <Face p={p} />
        <span className="seat-copy" style={{ '--length': fmt(p.stack).length }}>
          <b>
            {es && acting && !handoff ? 'Turno de ' : ''}
            {p.name}
            {acting && !handoff && !es ? '’s turn' : ''}
          </b>
          <span>
            {front && <span className="stackLabel">{es ? 'Fichas' : 'Stack'}</span>}
            <span className="balance">{fmt(stack)}</span>
          </span>
          {front && acting && showDepth && (
            <small className="bbDepth">{fmt(Math.round((stack / g.big) * 10) / 10)} BB</small>
          )}
          {front && !acting && status && <span className="status">{status}</span>}
        </span>
        {front && acting && (
          <span className="decision" data-sizing={sizing} style={{ '--digits': decision.length }}>
            <small>
              {es
                ? sizing
                  ? 'Pagas'
                  : due
                    ? 'Igualar'
                    : 'Pasar'
                : sizing
                  ? 'You pay'
                  : due
                    ? 'To call'
                    : 'To check'}
            </small>
            <strong>{decision}</strong>
          </span>
        )}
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
      : before.players[before.turn].name + (paid ? ' · Paid ' + fmt(paid) : '')
  return (
    <div className="announcement cue" role="status">
      {type === 'win' && <Trophy className="victoryCup" aria-hidden="true" />}
      <b>{titles[type].toUpperCase()}</b>
      <span>{detail}</span>
    </div>
  )
}
function Receipt({ g, open }) {
  const avatars = React.useContext(ShowAvatars)
  if (g.voided)
    return (
      <div className="receipt front">
        <h2>Misdeal</h2>
        <p>All chips returned</p>
      </div>
    )
  const w = g.wins[0],
    p = g.players[w.i],
    hand = g.showdown?.hands[w.i]
  if (g.wins.length > 1) {
    const awarded = fmt(sum(g.wins, 'amount'))
    return (
      <div className="receipt front sharedPrize" role="status">
        <Trophy size={35} color="var(--gold)" />
        <div className="receiptName">{g.pots.length > 1 ? 'Pots awarded' : 'Split pot'}</div>
        <button id="pot" onClick={() => open('result')} aria-label={'Awarded ' + awarded + ', view details'}>
          <strong style={{ '--digits': awarded.length }}>{awarded}</strong>
          <span>Chips awarded</span>
        </button>
        <div className="payoutRows">
          {g.wins.map(({ i, amount }) => (
            <button className="winner" key={i} onClick={() => open('result')}>
              <Face p={g.players[i]} />
              <span>
                {g.players[i].name}
                <small>
                  Stack <span className="balance">{fmt(g.players[i].stack)}</span>
                </small>
              </span>
              <b>+{fmt(amount)}</b>
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="receipt front" role="status">
      <div className="laurel">{avatars ? <Face p={p} /> : <Trophy />}</div>
      <div className="receiptName">{p.name} wins</div>
      <button
        id="pot"
        aria-label={'Awarded ' + fmt(w.amount) + ', view details'}
        onClick={() => open('result')}
      >
        <strong style={{ '--digits': fmt(w.amount).length }}>{fmt(w.amount)}</strong>
        <span>Chips awarded</span>
      </button>
      {hand && (
        <>
          <div className="board winningFive" aria-label="Winning five cards">
            {hand.cards.map((card, i) => (
              <span key={card} style={{ '--i': i }}>
                <Card card={card} />
              </span>
            ))}
          </div>
          <div className="roomLabel">{hand.name}</div>
        </>
      )}
      <button className="finalStack" onClick={() => open('players')}>
        New stack <b className="balance">{fmt(p.stack)}</b>
      </button>
    </div>
  )
}
// Keep seats clockwise, filling the six visible places with players still in the hand first.
function visibleSeats(players, anchor) {
  const live = [],
    away = []
  for (let offset = 1; offset < players.length; offset++) {
    const p = players[(anchor + offset) % players.length]
    if (p.fold || p.out || p.mucked) away.push(offset)
    else live.push(offset)
  }
  if (live.length > 5) return [0, live[0], live[1], live[Math.floor(live.length / 2)], ...live.slice(-2)]
  return [0, ...live, ...away.slice(0, 5 - live.length)].sort((a, b) => a - b)
}
export function GameTable({ t, open }) {
  // Only the current hand and seat can own a draft. Keep the table mounted through the flight.
  const { game: g } = t
  const [draft, setDraft] = useState(null)
  React.useEffect(() => {
    setDraft(null)
  }, [g])
  const amount = draft?.game === g ? draft.value : null
  return (
    <>
      <span className="srOnly" role="status">
        {!t.transition && g.phase === 'betting'
          ? g.log.at(-1).text +
            '. ' +
            g.players[g.turn].name +
            ' to act. ' +
            fmt(options(g).call) +
            ' to call.'
          : ''}
      </span>
      <Table t={t} open={open} draft={amount} />
      <Controls
        key={t.session + '-' + g.hand + '-' + g.log.length + '-' + g.turn}
        t={t}
        open={open}
        amount={amount}
        setAmount={(value) => setDraft(value == null ? null : { game: g, value })}
      />
    </>
  )
}
function Table({ t, open, draft }) {
  const { game: g, event } = t
  const count = g.players.length
  const anchor = g.turn >= 0 ? g.turn : (g.wins[0]?.i ?? g.players.findIndex((p) => !p.fold && !p.mucked))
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
  if (g.phase === 'done' && !t.transition)
    return (
      <main className="stage" ref={ref}>
        <Receipt g={g} open={open} />
      </main>
    )
  return (
    <main className="stage" ref={ref}>
      <div className="arena" data-count={offsets.length}>
        <Board key={t.session + '-' + g.hand} g={g} event={event} instant={t.instant} />
        <Pot t={t} open={open} />
        {t.transition && <Announcement key={t.transition.type} tx={t.transition} />}
        {offsets.map((offset, n) => {
          const i = (offset + anchor) % count
          return <Seat key={i} i={i} g={g} n={n} open={open} transition={t.transition} draft={draft} />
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
  // The deadline may cross while the result screen is already visible.
  const [, refresh] = useState(0)
  React.useEffect(() => {
    if (!g.clock || g.clock.hands || g.clock.paused != null || g.clock.queued) return
    const wait = g.clock.deadline - Date.now()
    if (wait < 0) return
    const timeout = setTimeout(() => refresh((n) => n + 1), wait + 30)
    return () => clearTimeout(timeout)
  }, [g.clock])
  const done = g.phase === 'done',
    ready = !g.scheduled?.length && g.players.filter((p) => p.stack > 0 && !p.away && !p.left).length > 1
  const winner = done && g.wins.length === 1 ? g.players[g.wins[0].i] : null
  return (
    <section className={'controls end' + (done ? ' settled' : '')} inert={!!t.transition}>
      {winner && (
        <span className="awardRack" aria-hidden="true">
          {rackHeights(winner).map((count, i) => (
            <Chip key={i} value={g.chips[i]} i={i} count={count} />
          ))}
        </span>
      )}
      {!done && (
        <>
          <div>
            <Trophy />
            <h2>
              {g.twice
                ? 'Showdown · 2 boards'
                : g.pots.length > 1
                  ? 'Showdown · ' + g.pots.length + ' pots'
                  : 'Showdown'}
            </h2>
          </div>
          <small>
            <button className="findWinner" onClick={() => open('cards')}>
              Enter cards to find the winner <ChevronRight size={15} />
            </button>
          </small>
        </>
      )}
      <div className="actions">
        <button disabled={!canUndo} onClick={undo}>
          <Undo2 />
          Undo
        </button>
        {done && <button onClick={() => open('result')}>Results</button>}
        <button
          className="primary"
          onClick={() =>
            done
              ? ready
                ? breakDue(g)
                  ? open('interval')
                  : act({ type: 'next' })
                : open('players')
              : open('result')
          }
        >
          {done
            ? ready
              ? breakDue(g)
                ? 'Break'
                : 'Next hand'
              : g.scheduled?.length
                ? 'Review seats'
                : g.players.some((p) => p.away && !p.left && p.stack)
                  ? 'Review seats'
                  : 'Rebuy'
            : 'Choose winners'}
          <ChevronRight />
        </button>
      </div>
    </section>
  )
}

function Controls({ t, open, amount, setAmount }) {
  const { game: g, act, undo, canUndo } = t
  const { guardAllIn: protect, twoTap, es } = React.useContext(PlaySettings)
  const guardAllIn = protect || twoTap
  const [colors, setColors] = useState([])
  const [counts, setCounts] = useState({})
  const [draftSteps, setDraftSteps] = useState([])
  const [suggested, setSuggested] = useState(false)
  const p = g.players[g.turn]
  // Every control works in chips leaving the stack now. Only the rules engine
  // takes a round total, so convert at the two boundaries, here and in commit.
  const { call, min: minTotal, max: maxTotal, canRaise } = options(g)
  const min = canRaise ? minTotal - p.bet : 0
  const max = p ? maxTotal - p.bet : 0
  const capped = p && max < p.stack
  const caption = (v) =>
    es
      ? {
          Fold: 'Retirarse',
          Call: 'Igualar',
          Check: 'Pasar',
          Raise: 'Subir',
          Bet: 'Apostar',
          'Call all-in': 'Igualar todo',
          'All in': 'Todo',
          Min: 'Mín.',
          Max: 'Máx.',
        }[v] || v
      : v === 'Raise'
        ? 'Raise · pay'
        : v
  const callName = caption(call === p?.stack ? 'Call all-in' : call ? 'Call' : 'Check')
  const verb = g.price ? 'Raise' : 'Bet'
  const editing = amount !== null
  const malformed = editing && amount !== '' && !wholeChips(amount)
  const payment = malformed ? 0 : Number(amount)
  const valid = editing && !malformed && payment >= min && payment <= max
  function commit(chips, selected, origins) {
    act({ type: 'raise', amount: p.bet + chips, colors: selected, origins })
  }
  const allIn = (origins) => {
    if (!canRaise || capped) return
    if (guardAllIn) {
      adjust(max)
      sound('select')
    } else {
      commit(max, [], origins)
      return true
    }
  }
  // The first chip replaces the suggested minimum.
  const chipTotal = (i) => (editing && !suggested ? payment : 0) + g.chips[i]
  const actionName = (n) => (n === p.stack ? 'All in' : verb)
  const actionAmount = (n) => fmt(n)
  const rack = useRack({
    busy: !!t.transition,
    allIn,
    add: addChip,
    preview(i, ready, horizontal) {
      const total = Math.min(max, chipTotal(i))
      if (es)
        return [
          total < min ? 'Borrador ' + fmt(total) : caption(actionName(total)) + ' ' + fmt(total),
          !ready
            ? 'Desliza hacia el bote'
            : total < min
              ? 'Añade ' + fmt(min - total)
              : twoTap || chipTotal(i) > max || (guardAllIn && total === p.stack)
                ? 'Suelta para preparar'
                : 'Suelta para pagar ' + fmt(total),
        ]
      return [
        total < min ? 'Draft ' + fmt(total) : actionName(total) + ' ' + actionAmount(total),
        ready
          ? total < min
            ? 'Add ' + fmt(min - total) + ' more to ' + verb.toLowerCase()
            : capped && chipTotal(i) > max
              ? 'Release to preview ' + fmt(max)
              : total === p.stack
                ? guardAllIn || chipTotal(i) > max
                  ? 'Release to preview all in'
                  : 'Release for all in'
                : twoTap
                  ? 'Release to preview ' + fmt(total)
                  : 'Release to pay ' + fmt(total)
          : horizontal
            ? 'Push left or drag to pot'
            : 'Push up or drag to pot',
      ]
    },
    drop(i, origins) {
      const total = Math.min(max, chipTotal(i))
      if (twoTap || total < min || chipTotal(i) > max || (guardAllIn && total === p.stack)) {
        addChip(null, i)
        return
      }
      commit(total, [i, ...colors], origins)
      return true
    },
  })
  if (g.phase !== 'betting') return <Finish t={t} open={open} />
  const heights = rackHeights(p)
  function adjust(n, suggestion = false) {
    setSuggested(suggestion)
    setDraftSteps([])
    setAmount(n)
    setColors([])
    setCounts({})
  }
  function undoChip() {
    const step = draftSteps.at(-1)
    if (!step) return
    setAmount(step.amount)
    setSuggested(step.suggested)
    setColors(step.colors)
    setCounts(step.counts)
    setDraftSteps(draftSteps.slice(0, -1))
    sound('remove')
  }
  const potAfterCall = sizingPot(g) + call
  const presets = [
    ['Min', min],
    ['½ pot', call + Math.floor(potAfterCall * 0.5)],
    ['¾ pot', call + Math.floor(potAfterCall * 0.75)],
    ['Pot', call + potAfterCall],
  ].filter(([, n], i, all) => n >= min && n <= max && (i === 0 || n !== all[i - 1][1]))
  const minOnly = presets.length === 1
  function reset() {
    adjust(null)
    sound('remove')
  }
  function addChip(el, i) {
    if (el?.disabled || t.transition) return
    if (el && !t.instant && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Peel the upper chip away, then let its rim catch the stack.
      for (const layer of el.querySelectorAll('.clay:last-of-type, .token b')) {
        layer.animate(
          [
            { transform: 'translateY(0)' },
            { transform: 'translateY(-5px) rotate(-4deg)', filter: 'brightness(1.22)', offset: 0.33 },
            { transform: 'translateY(1px)', offset: 0.69 },
            { transform: 'translateY(-1px)', offset: 0.84 },
            { transform: 'translateY(0)' },
          ],
          { duration: 215, easing: 'ease-out' },
        )
      }
    }
    sound('chip' + i)
    setDraftSteps((previous) => [...previous.slice(-99), { amount, colors, counts, suggested }])
    const total = chipTotal(i)
    setSuggested(false)
    setAmount(Math.min(total, max))
    setCounts(total > max ? {} : { ...counts, [i]: (counts[i] || 0) + 1 })
    setColors(total > max ? [] : [...colors.slice(-31), i])
  }
  function submit() {
    if (valid) commit(payment, colors)
    else if (!editing) commit(min)
  }
  const totalVerb = valid ? actionName(payment) : payment < min ? 'Min' : 'Max'
  const totalAmount = valid ? actionAmount(payment) : fmt(payment < min ? min : max)
  return (
    <section
      className={'controls' + (editing ? ' editing' : '') + (!canRaise ? ' matchOnly' : '')}
      inert={!!t.transition}
      aria-label={p.name + '’s turn'}
    >
      <div className="tray">
        <button
          className="side undo"
          aria-label={es ? (editing ? 'Borrar' : 'Deshacer') : editing ? 'Clear bet' : 'Undo'}
          disabled={!editing && !canUndo}
          onClick={editing ? reset : undo}
        >
          {editing ? <RotateCcw /> : <Undo2 />}
          <span>{es ? (editing ? 'Borrar' : 'Deshacer') : editing ? 'Clear' : 'Undo'}</span>
        </button>
        <div className="betContext" aria-live="polite" aria-atomic="true">
          {editing ? (
            valid ? (
              <>
                <b className="paymentSplit">
                  {call ? (
                    <>
                      <span>
                        {es ? 'Igualar' : 'Call'} {fmt(call)}
                      </span>{' '}
                      <span>
                        + {es ? 'subir' : 'raise'} {fmt(payment - call)}
                      </span>
                    </>
                  ) : (
                    (es ? 'Pagar ' : 'Pay ') + fmt(payment)
                  )}
                </b>
                <span className="leftover">
                  {p.bet > 0 ? fmt(p.bet + payment) + ' total · ' : ''}
                  {fmt(p.stack - payment)} {es ? 'restantes' : 'left'}
                </span>
              </>
            ) : (
              <b>
                {malformed
                  ? es
                    ? 'Solo fichas enteras'
                    : 'Use whole chips only'
                  : payment < min
                    ? es
                      ? 'Añade ' + fmt(min - payment)
                      : 'Add ' + fmt(min - payment) + ' to ' + verb.toLowerCase()
                    : es
                      ? 'Máx. ' + fmt(max)
                      : 'Only ' + fmt(max) + ' available'}
              </b>
            )
          ) : !canRaise ? (
            <b>
              {call === p.stack
                ? es
                  ? 'Igualar con todo'
                  : 'Calling uses your full stack'
                : g.players.every((other) => other === p || other.fold || !other.stack)
                  ? es
                    ? 'Los demás van con todo'
                    : 'Everyone else is all in'
                  : g.rules?.mode === 'limit' && g.price >= 4 * g.increment
                    ? es
                      ? 'Límite alcanzado'
                      : 'Round limit reached'
                    : es
                      ? 'Igualar o retirarse'
                      : 'Short all-in · Call or fold'}
            </b>
          ) : p.bet > 0 ? (
            <span>
              {fmt(p.bet)} {es ? 'en juego' : 'already in'}
            </span>
          ) : null}
        </div>
        {canRaise && (
          <div className="chips" data-deep={heights.some((n) => n > 8) || undefined}>
            {g.chips.map((v, i) => (
              <button
                key={v}
                aria-label={'Add ' + fmt(v) + ' chips'}
                title={'Tap to add ' + fmt(v) + ' or push toward the pot to bet'}
                disabled={!canRaise || (editing && !suggested && payment >= max)}
                {...rack(i)}
                data-selected={!!counts[i] || undefined}
              >
                <Chip i={i} value={v} count={heights[i]} />
                {!!counts[i] && (
                  <span key={counts[i]} className="times">
                    ×{counts[i]}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {canRaise && capped ? (
          <button className="side all" onClick={() => adjust(max)}>
            {g.rules.mode === 'limit' ? 'Limit' : 'Pot'}
          </button>
        ) : (
          canRaise && (
            <button
              className="side all"
              aria-label={caption('All in')}
              title={guardAllIn ? 'Prepare an all-in bet' : 'Commit your entire stack immediately'}
              aria-description={
                guardAllIn
                  ? 'Prepare an all-in bet before confirmation'
                  : 'Immediately commits your entire stack'
              }
              onClick={() => allIn()}
            >
              <Zap fill="currentColor" />
              <span>{caption('All in')}</span>
            </button>
          )
        )}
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
          {presets.map(([label, n]) => (
            <button
              key={label}
              type="button"
              aria-label={minOnly ? 'Set minimum payment to ' + fmt(n) : label}
              aria-pressed={payment === n}
              title={label + ' · Pay ' + fmt(n) + (n === p.stack ? ' (all in)' : '')}
              onClick={() => {
                adjust(n, label === 'Min')
                sound('select')
              }}
            >
              {minOnly && fmt(n).length <= 9 ? (payment === n ? 'Min ' : 'Set to ') + fmt(n) : label}
            </button>
          ))}
          {!capped && (
            <div className="swipe" aria-hidden="true" {...rack(null)} data-disabled="false">
              <ChevronsUp size={15} />
              {es ? 'Todo' : minOnly ? 'Swipe all in' : 'All in'}
            </div>
          )}
        </div>
      ) : canRaise && capped ? (
        <div className="swipe capHint">
          {g.rules.mode === 'limit'
            ? es
              ? 'Pago fijo'
              : 'Fixed payment'
            : es
              ? 'Límite del bote'
              : sizingPot(g) > sum(g.players, 'paid')
                ? 'Pot limit (full blinds)'
                : 'Pot limit'}{' '}
          · {fmt(max)}
        </div>
      ) : canRaise ? (
        <div className="swipe" aria-hidden="true" {...rack(null)}>
          <ChevronsUp size={16} />
          <span>
            {es ? (
              guardAllIn ? (
                'Desliza para preparar todo'
              ) : (
                'Desliza para ir con todo'
              )
            ) : (
              <>
                <span className="up">Swipe up</span>
                <span className="left">Swipe left</span> {guardAllIn ? 'to prepare all in' : 'for all in'}
              </>
            )}
          </span>
        </div>
      ) : null}
      {editing ? (
        <div className="actions edit">
          <div className="stepper" data-wide={String(amount).length >= 8 || undefined}>
            <button
              aria-label="Decrease"
              disabled={malformed || payment <= min}
              onClick={() => adjust(Math.min(max, Math.max(min, payment - g.small)))}
            >
              <Minus />
            </button>
            <label>
              {es ? 'Pagas' : 'You pay'}
              <input
                type="text"
                inputMode="numeric"
                aria-label={es ? 'Pagas' : 'You pay'}
                aria-invalid={!valid}
                style={{ '--digits': Math.max(1, String(amount).length) }}
                value={amount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => adjust(chipText(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') reset()
                }}
              />
            </label>
            <button
              aria-label="Increase"
              disabled={malformed || payment >= max}
              onClick={() => adjust(Math.min(max, payment + g.small))}
            >
              <Plus />
            </button>
          </div>
          <Hold
            className="primary"
            disabled={!valid}
            onCommit={submit}
            label={caption(totalVerb) + ' ' + totalAmount}
            amount={totalAmount}
          >
            <ChevronsUp />
            {caption(totalVerb)}
          </Hold>
        </div>
      ) : (
        <div className={canRaise ? 'actions' : 'actions twoChoices'}>
          <Hold className="fold" label={caption('Fold')} onCommit={() => act({ type: 'fold' })}>
            <X />
            {caption('Fold')}
          </Hold>
          <Hold
            className={'call' + (call === p.stack ? ' lastCall' : '')}
            amount={call ? fmt(call) : null}
            label={callName + (call ? ' ' + fmt(call) : '')}
            onCommit={() => act({ type: 'match' })}
          >
            <Check />
            {callName}
          </Hold>
          {canRaise && (
            <Hold
              className="primary"
              amount={actionAmount(min)}
              label={caption(actionName(min)) + ' ' + actionAmount(min)}
              onTap={() => {
                adjust(min, true)
                sound('select')
              }}
              onCommit={submit}
            >
              <ChevronsUp />
              {caption(actionName(min))}
            </Hold>
          )}
        </div>
      )}
    </section>
  )
}
