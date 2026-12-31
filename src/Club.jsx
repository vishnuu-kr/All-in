import React, { useState, useEffect } from 'react'
import {
  Shuffle,
  Check,
  Clock3,
  Layers,
  Undo2,
  ChevronRight,
  Timer,
  RotateCw,
  Scan,
  ShieldCheck,
  Coins,
} from 'lucide-react'
import { format as fmt, modes, streets, sum, handLevels, levels, anteSize, canMuck, potShares } from './game'
import { sound } from './sound'
import { Chip } from './Table'
import { LevelTime } from './Session'
import { chipText, wholeChips } from './stakes'

const descriptions = {
  holdem: 'Two private cards. Play any five of seven. Raise up to your whole stack.',
  omaha:
    'Four private cards. Use exactly two with three from the board. Pay up to the call plus the pot after calling. Before the flop, count both blinds in full for bet sizing.',
  limit:
    'Two private cards. Bet one big blind pre-flop and on the flop, two on the turn and river. Four units maximum per round. Short all-ins must add up to a full unit to reopen raising.',
  short:
    '36 cards, six through ace. A flush beats a full house. Straights beat trips. A-6-7-8-9 is low. Two blinds.',
  counter:
    'Use your own rules. Move chips into the pot and pick who collects. Tied winners share equally. Odd chips go clockwise after the dealer. No automatic blinds or turns.',
}
const modeOf = (g) => g.rules?.mode || 'holdem'
export function Selector({ label, value, items, choose }) {
  return (
    <label className="clubSelect">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => {
          choose(e.target.value)
          sound('select')
        }}
      >
        {items.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
export function RulesForm({ config, set, big, draw }) {
  const mode = config.mode || 'holdem'
  const update = (next) => set({ ...config, ...next })
  const ante = anteSize({ rules: config, big })
  return (
    <details className="clubFold ruleForm">
      <summary>
        <Layers size={17} />
        Game rules <strong>{modes[mode]}</strong>
      </summary>
      <div className="clubModes">
        {Object.entries(modes).map(([id, title], i) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => {
              set(
                id === 'counter'
                  ? { mode: id }
                  : { ...config, mode: id, straddle: ['holdem', 'short'].includes(id) && !!config.straddle },
              )
              sound('flip')
            }}
          >
            <span>{['♠', '♦', '♥', '♣', '◉'][i]}</span>
            {title}
          </button>
        ))}
      </div>
      <p>{descriptions[mode]}</p>
      {mode !== 'counter' && (
        <>
          <Selector
            label="Ante"
            value={config.ante || 'none'}
            items={[
              ['none', 'Off'],
              ['each', 'Each seat'],
              ['bb', 'Big blind'],
            ]}
            choose={(ante) => update({ ante })}
          />
          {ante > 0 && (
            <p>
              {config.ante === 'each'
                ? 'Each seat posts up to ' +
                  fmt(ante) +
                  ' before blinds. The ante counts toward pot eligibility.'
                : 'The big blind pays the live blind first, then up to ' +
                  fmt(ante) +
                  ' extra for the main pot. This extra never counts toward a call.'}
            </p>
          )}
          {['holdem', 'short'].includes(mode) && (
            <Selector
              label="Live straddle"
              value={Number(!!config.straddle)}
              items={[
                [0, 'Off'],
                [1, '2 × big blind'],
              ]}
              choose={(v) => update({ straddle: !!+v })}
            />
          )}
          {config.straddle && (
            <p>
              With three or more seats, the player after the big blind posts double if covered and acts last
              pre-flop.
            </p>
          )}
          <Selector
            label="Blind levels"
            value={config.hands ? 'h' + config.hands : config.minutes || 0}
            items={[
              [0, 'Fixed'],
              ...handLevels.map((n) => ['h' + n, n + ' hands']),
              ...levels.map((n) => [n, n + ' minutes']),
            ]}
            choose={(v) =>
              update({
                hands: v.startsWith('h') ? +v.slice(1) : 0,
                minutes: +v || 0,
                breakEvery: v === '0' ? 0 : config.breakEvery,
              })
            }
          />
          {!!(config.hands || config.minutes) && (
            <Selector
              label="5 min break"
              value={config.breakEvery || 0}
              items={[
                [0, 'Off'],
                ...[1, 2, 3, 5].map((n) => [n, 'Every ' + n + ' level' + (n === 1 ? '' : 's')]),
              ]}
              choose={(v) => update({ breakEvery: +v })}
            />
          )}
          <Selector
            label="Top-ups per seat"
            value={config.rebuys || 0}
            items={[
              [0, 'Unlimited'],
              [1, 'One'],
              [2, 'Two'],
              [3, 'Three'],
            ]}
            choose={(v) => update({ rebuys: +v })}
          />
          <button
            type="button"
            className="clubLine"
            onClick={() => {
              draw()
              sound('deal')
            }}
          >
            <Shuffle size={17} />
            Draw seats &amp; dealer
          </button>
        </>
      )}
    </details>
  )
}
export function ShowdownTools({ t, reset }) {
  const g = t.game
  return (
    <details className="clubFold">
      <summary>
        <Layers size={17} />
        {g.twice ? 'Two boards' : g.street < 3 ? 'Run twice or muck' : 'Muck a hand'}
      </summary>
      {g.street < 3 && (
        <>
          <p>
            With everyone’s agreement, deal the remaining cards twice. Each pot splits across boards. The
            first gets any odd chip.
          </p>
          <button
            className="clubLine"
            aria-pressed={!!g.twice}
            onClick={() => {
              reset()
              t.act({ type: 'twice' })
            }}
          >
            {g.twice ? 'Return to one board' : 'Run twice'}
          </button>
        </>
      )}
      <p>
        Mucking removes that hand from every pot. Other players’ cards stay in place. Recheck your winner
        picks after a change.
      </p>
      {g.players.map((p, i) =>
        canMuck(g, i) ? (
          <button
            className="clubLine"
            key={i}
            onClick={() => {
              reset()
              t.act({ type: 'muck', i })
            }}
          >
            Muck {p.name}
            <ChevronRight size={16} />
          </button>
        ) : p.mucked ? (
          <p key={i}>{p.name} mucked</p>
        ) : null,
      )}
    </details>
  )
}
function useSeconds(end) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    tick(Date.now())
    if (end <= Date.now()) return
    const timer = setInterval(() => {
      tick(Date.now())
      if (Date.now() >= end) clearInterval(timer)
    }, 500)
    return () => clearInterval(timer)
  }, [end])
  return Math.max(0, Math.ceil((end - now) / 1000))
}
export function Shot({ seconds, mode }) {
  const [end, reset] = useState(() => Date.now() + seconds * 1000)
  const left = useSeconds(end)
  useEffect(() => {
    if (!left) {
      sound('time')
      if (
        !document.hidden &&
        !document.querySelector('[data-haptics=false]') &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        navigator.vibrate?.([12, 60, 12])
    }
  }, [left])
  return (
    <button
      aria-label={'Restart shot clock, ' + left + ' seconds left'}
      className="shot"
      data-low={left <= 5}
      onClick={() => {
        reset(Date.now() + seconds * 1000)
        sound('select')
      }}
    >
      {{ omaha: 'PLO', limit: 'Limit', short: '6+' }[mode] || <Timer size={13} />} {left}s
    </button>
  )
}
export function IntervalPanel({ t, hide }) {
  const g = t.game,
    left = useSeconds(g.breakUntil || 0)
  return (
    <div className="clubPanel">
      <Clock3 />
      <h2>
        {!g.breakUntil
          ? 'Break due'
          : left
            ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
            : 'Break over'}
      </h2>
      <p>
        Next deal · Level {g.clock.level + 1} · {fmt(g.small * 2)} / {fmt(g.big * 2)}
      </p>
      {!g.breakUntil && (
        <button className="primary wide" onClick={() => t.act({ type: 'break' })}>
          Start 5 min break
        </button>
      )}
      <button
        className="secondary wide"
        onClick={() => {
          t.act({ type: 'next' })
          hide()
        }}
      >
        {!g.breakUntil ? 'Skip break' : left ? 'End break' : 'Resume'} &amp; deal
      </button>
    </div>
  )
}
export function PublicBoard({ g }) {
  const counter = g.phase === 'counter'
  return (
    <section className="clubBoard">
      <span className="roomLabel">
        <ShieldCheck size={15} /> {modes[modeOf(g)]} · #{g.hand}
      </span>
      <strong>{fmt(g.phase === 'done' ? sum(g.wins, 'amount') : sum(g.players, 'paid'))}</strong>
      <p>
        {g.phase === 'done'
          ? 'Awarded'
          : counter
            ? 'In the pot'
            : (g.phase === 'showdown' ? 'Showdown' : streets[g.street]) +
              ' · ' +
              fmt(g.small) +
              ' / ' +
              fmt(g.big)}{' '}
        {g.clock && (
          <>
            {' '}
            · <LevelTime clock={g.clock} />
          </>
        )}
      </p>
      <div className="publicGrid">
        {g.players.map(
          (p, i) =>
            !p.left && (
              <div key={i} data-current={g.turn === i}>
                <small>
                  Seat {i + 1}
                  {g.turn === i ? ' · Turn' : !counter && i === g.dealer ? ' · D' : ''}
                </small>
                <b>{fmt(p.stack)}</b>
                <span>
                  {p.away
                    ? 'Away'
                    : g.phase === 'done'
                      ? 'Stack'
                      : p.fold
                        ? 'Folded'
                        : !counter && !p.stack
                          ? 'All in'
                          : fmt(p.paid) + ' in'}
                </span>
              </div>
            ),
        )}
      </div>
    </section>
  )
}
export function HostTools({ t, prefs, change, flip, open }) {
  const g = t.game,
    mode = modeOf(g)
  const checked = g.checked || []
  const [finish, ask] = useState(false)
  const [suggest, show] = useState(false)
  const counter = mode === 'counter'
  return (
    <>
      <div className="clubHero">
        <span className="roomLabel">
          Hand #{g.hand} · {g.players.filter((p) => !p.left).length} seats
        </span>
        <h3>{modes[mode]}</h3>
        <p>{descriptions[mode]}</p>
        {!!anteSize(g) && (
          <small>
            Ante · {fmt(anteSize(g))} {g.rules.ante === 'each' ? 'each' : 'from BB'}{' '}
          </small>
        )}
        {g.rules?.straddle && <small> · Live straddle</small>}
        {!!g.rules?.rebuys && <small> · {g.rules.rebuys} top-ups per seat</small>}
      </div>
      <button className="clubLine" onClick={() => open('public')}>
        <Scan size={18} />
        Public board
        <ChevronRight size={16} />
      </button>
      {!counter && (
        <>
          <button className="clubLine" onClick={flip}>
            <RotateCw size={18} />
            Flip table 180°
          </button>
          <Selector
            label="Phone position"
            value={prefs.fixed ? 'fixed' : 'pass'}
            items={[
              ['pass', 'Pass around'],
              ['fixed', 'Two sides'],
            ]}
            choose={(v) => change('fixed', v === 'fixed')}
          />
          {prefs.fixed && (
            <p>
              The second half of seats face the opposite edge. The table turns after chips land. Flip manually
              to swap sides.
            </p>
          )}
          <Selector
            label="Shot clock"
            value={prefs.shot || 0}
            items={[
              [0, 'Off'],
              [15, '15 seconds'],
              [30, '30 seconds'],
              [60, '60 seconds'],
            ]}
            choose={(v) => change('shot', +v)}
          />
          {!!prefs.shot && (
            <p>Tap the countdown to restart. Time is a reminder only. Opening a menu resets it.</p>
          )}
          <details className="clubFold">
            <summary>Dealer checklist</summary>
            {[
              'Check the dealer and posts',
              'Deal ' + (mode === 'omaha' ? 'four' : 'two') + ' cards per seat',
              'Burn one and deal the flop',
              'Burn one and deal the turn',
              'Burn one and deal the river',
              'Confirm every pot before payout',
            ].map((line, i) => (
              <button
                key={i}
                aria-pressed={checked.includes(i)}
                className="clubLine"
                onClick={() => {
                  t.checklist(i)
                  sound('select')
                }}
              >
                <Check size={16} />
                {line}
              </button>
            ))}
          </details>
          <button className="clubLine" onClick={() => show(!suggest)}>
            <Coins size={18} />
            Color up chips
          </button>
          {suggest && (
            <p>
              {g.chips
                .filter(
                  (n) =>
                    n < g.small &&
                    g.small % n === 0 &&
                    g.big % n === 0 &&
                    (!anteSize(g) || anteSize(g) % n === 0),
                )
                .map((n) => 'Trade ' + fmt(g.small / n) + ' × ' + fmt(n) + ' for ' + fmt(g.small) + '. ')
                .join('') || 'Keep the current denominations for change.'}{' '}
              This is a suggestion. It keeps your shortcuts and balances intact.
            </p>
          )}
        </>
      )}
      <details className="clubFold">
        <summary>Session summary</summary>
        <p>
          {fmt(sum(g.players, 'buyIn'))} issued · {fmt(sum(g.players, 'paid'))} in play. Net counts completed
          pots and includes returned stacks.
        </p>
        {g.players.map((p, i) => {
          const net = p.stack + p.paid + (p.withdrawn || 0) - p.buyIn
          return (
            <div className="splitLine" key={i}>
              {p.name} · {p.handsWon} won{' '}
              <b>
                {net > 0 ? '+' : ''}
                {fmt(net)}
              </b>
            </div>
          )
        })}
        <button className="clubLine" onClick={t.backup}>
          Save backup
        </button>
        {g.phase === 'done' || (counter && !sum(g.players, 'paid')) ? (
          <button className="secondary wide" onClick={() => (finish ? t.replace(null) : ask(true))}>
            {finish ? 'Confirm archive & close' : 'Finish session'}
          </button>
        ) : (
          <p>Finish this pot to close the session.</p>
        )}
      </details>
    </>
  )
}
export function Counter({ t }) {
  const g = t.game,
    total = sum(g.players, 'paid')
  const [seat, pick] = useState(0),
    [amount, write] = useState(''),
    [ids, choose] = useState([])
  const p = g.players[seat]
  const valid = wholeChips(amount) && +amount > 0 && +amount <= p.stack
  const shares = potShares(g, { amount: total }, ids)
  useEffect(() => {
    choose([])
    write('')
  }, [g.hand, g.log.length])
  const last = g.lastResult && !total ? g.lastResult : g.log.at(-1).text
  return (
    <section className="counterPage">
      <div className="clubHero" key={g.log.length}>
        <span className="roomLabel">Pot #{g.hand}</span>
        <strong>{fmt(total)}</strong>
        <small role="status">{last}</small>
      </div>
      <div className="counterList">
        {g.players.map((player, i) => (
          <button
            className="clubLine"
            key={i}
            aria-pressed={i === seat}
            onClick={() => {
              pick(i)
              write('')
              sound('select')
            }}
          >
            <span>{player.name}</span>
            <small>{fmt(player.paid)} in</small>
            <b>{fmt(player.stack)}</b>
          </button>
        ))}
      </div>
      <div className="counterPad">
        <div className="counterPayee">
          {p.name}
          <span>Available · {fmt(p.stack)}</span>
        </div>
        <div className="counterRack">
          {g.chips.map((value, i) => (
            <button
              key={i}
              aria-label={'Add ' + fmt(value) + ' chips'}
              onClick={() => {
                write(String(Math.min(p.stack, (wholeChips(amount) ? +amount : 0) + value)))
                sound('chip' + i)
              }}
            >
              <Chip value={value} i={i} />
            </button>
          ))}
        </div>
        <div className="duoButtons">
          <input
            aria-invalid={!!amount && !valid}
            aria-label="Contribution"
            placeholder="Amount"
            inputMode="numeric"
            value={amount}
            onFocus={(e) => e.target.select()}
            onChange={(e) => write(chipText(e.target.value))}
          />
          <button
            className="primary"
            disabled={!valid}
            onClick={() => {
              t.act({ type: 'put', i: seat, amount: +amount })
              write('')
            }}
          >
            Put in {amount && wholeChips(amount) && fmt(+amount)}
          </button>
        </div>
        {amount && !valid && (
          <p role="alert">
            {wholeChips(amount) && +amount > p.stack
              ? 'Available · ' + fmt(p.stack)
              : 'Enter a positive whole amount.'}
          </p>
        )}
        <div className="duoButtons">
          <button disabled={!t.canUndo} onClick={t.undo}>
            <Undo2 size={16} />
            Undo
          </button>
          <button disabled={!total} onClick={() => t.act({ type: 'return' })}>
            Return all
          </button>
        </div>
        {total > 0 && (
          <details className="clubFold">
            <summary>Award or split pot</summary>
            <p>Choose one or more players to share {fmt(total)}.</p>
            {g.players.map((player, i) => (
              <button
                className="clubLine"
                key={i}
                disabled={!ids.includes(i) && ids.length >= total}
                aria-pressed={ids.includes(i)}
                onClick={() => choose(ids.includes(i) ? ids.filter((n) => n !== i) : [...ids, i])}
              >
                {player.name}
                {ids.includes(i) && (
                  <b className="mint">
                    +{fmt(shares.find((x) => x.i === i).amount)} <Check size={16} />
                  </b>
                )}
              </button>
            ))}
            <button
              className="primary wide"
              disabled={!ids.length || ids.length > total}
              onClick={() => {
                t.act({ type: 'collect', ids })
                choose([])
                write('')
              }}
            >
              Award {fmt(total)}
            </button>
          </details>
        )}
      </div>
    </section>
  )
}
