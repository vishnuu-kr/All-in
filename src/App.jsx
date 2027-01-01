import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  Users,
  History,
  Ellipsis,
  X,
  ChevronRight,
  BookOpen,
  Trash2,
  Check,
  Coins,
  Minus,
  Layers,
  House,
  ChartNoAxesColumn,
  Settings2,
  Timer,
  Undo2,
  Archive,
  Settings,
  GraduationCap,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { format as fmt, streets, validAmount, forcedWinners, potShares, options } from './game'
import { stakesFor, suggestChips, chipText, wholeChips } from './stakes'
import { GameTable, Chip, Face, position, ShowAvatars } from './Table'
import { PlaySettings } from './Gestures'
import { initial, useTable } from './useTable'
import { asset, audible, setAudio, prime, sound } from './sound'
import './tokens.css'
import './style.css'
import './studio.css'
import './interaction.css'
import { CardPicker, CardReport, Guide, Ranks } from './Cards'
import { Lobby, usePrefs, usePage, useAwake } from './Lobby'
import './room.css'
import { Vault, Host, Practice, Corrections, LevelTime, ClockPanel } from './Session'
import { useOffline } from './offline'
import { Counter, HostTools, PublicBoard, IntervalPanel, RulesForm, ShowdownTools, Shot } from './Club'
import { setLocale, modes, potName as potTitle } from './game'
import './finish.css'
import './club.css'
import './duo.css'
import './home.css'

const validField = (v) => wholeChips(v) && validAmount(+v)
function NumberField({ value, onChange, ...attrs }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      value={value}
      aria-invalid={!validField(value)}
      {...attrs}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(chipText(e.target.value))}
    />
  )
}
function Setup({ t, prefs, change }) {
  const [config, setConfig] = useState({})
  function draw() {
    const list = [...players]
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
    setPlayers(list)
    setDealer(0)
  }
  const [templates, update] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('allInLineups')) || []
    } catch {
      return []
    }
  })
  const [title, setTitle] = useState('')
  const [notice, tell] = useState('')
  function store(next) {
    try {
      localStorage.setItem('allInLineups', JSON.stringify(next))
      update(next)
      tell('Lineups saved on this device.')
    } catch {
      tell('Could not save this lineup.')
    }
  }
  function reorder(i, d) {
    const list = players.slice(),
      person = list[dealer]
    list.splice(i + d, 0, ...list.splice(i, 1))
    setPlayers(list)
    setDealer(list.indexOf(person))
  }
  function apply(item) {
    setConfig(item.config || {})
    setStack(item.stack)
    setBlinds({ small: item.small, big: item.big })
    setCustomChips(item.chips)
    setPlayers(item.players)
    setDealer(item.dealer)
    sound('select')
    tell('Loaded ' + item.title)
  }
  const [stack, setStack] = useState(t.game.startingStack || 10000)
  const [blinds, setBlinds] = useState(null)
  const [customChips, setCustomChips] = useState(null)
  const suggested = stakesFor(validField(stack) ? +stack : 0, prefs.depth)
  const { small, big } = blinds || suggested
  const automaticChips =
    !validField(small) || !validField(big) ? null : blinds ? suggestChips(+small, +big) : suggested.chips
  const chips = customChips || automaticChips || suggested.chips
  const invalidChip = (i) => !validField(chips[i]) || chips.some((n, j) => j !== i && +n === +chips[i])
  const stakeProblem = !validField(stack)
    ? 'Enter a starting stack of 1 to 999,999,999 whole chips.'
    : !automaticChips
      ? 'Use positive blinds with the big blind higher than the small blind.'
      : chips.some((_, i) => invalidChip(i))
        ? 'Choose five different positive whole chip values.'
        : ''
  const roster = t.game.players.filter((p) => !p.left)
  const [players, setPlayers] = useState(() =>
    (roster.length >= 2 ? roster : t.game.players).map((p) => ({
      ...p,
      stack: p.startingStack ?? stack,
      custom: p.startingStack != null && p.startingStack !== stack,
    })),
  )
  const [dealer, setDealer] = useState(
    roster.length >= 2 ? Math.max(0, roster.indexOf(t.game.players[t.game.dealer])) : t.game.dealer || 0,
  )
  const names = new Set()
  const duplicate = new Set()
  players.forEach((p) => {
    const key = p.name.trim().toLowerCase()
    if (names.has(key)) duplicate.add(key)
    names.add(key)
  })
  const invalidName = (p) => !p.name.trim() || duplicate.has(p.name.trim().toLowerCase())
  const badSeat = players.findIndex((p) => invalidName(p) || !validField(p.stack))
  const problem =
    stakeProblem ||
    (badSeat < 0
      ? ''
      : 'Seat ' +
        (badSeat + 1) +
        (invalidName(players[badSeat]) ? ' needs a unique name.' : ' needs a positive whole stack.'))
  const adding = useRef(false)
  const lastRow = useRef()
  useEffect(() => {
    if (adding.current) lastRow.current?.scrollIntoView({ block: 'nearest' })
    adding.current = false
  }, [players.length])
  function patch(i, field, value) {
    setPlayers(
      players.map((p, j) =>
        j === i ? { ...p, [field]: value, custom: field === 'stack' ? +value !== +stack : p.custom } : p,
      ),
    )
  }
  function updateStack(value) {
    setStack(value)
    setPlayers(players.map((p) => (p.custom ? p : { ...p, stack: value })))
  }
  function auto() {
    setBlinds(null)
    setCustomChips(null)
    sound('select')
  }
  function remove(i) {
    setPlayers(players.filter((_, j) => i !== j))
    setDealer(dealer === i ? 0 : dealer > i ? dealer - 1 : dealer)
  }
  function add() {
    adding.current = true
    const used = new Set(players.map((p) => p.name.trim().toLowerCase()))
    let n = players.length + 1
    while (used.has('player ' + n)) n++
    setPlayers([...players, { name: 'Player ' + n, stack, avatar: n - 1 }])
  }
  function submit(e) {
    e.preventDefault()
    if (problem) return
    t.start({
      rules: config,
      minutes: config.minutes,
      hands: config.hands,
      startingStack: +stack,
      small: +small,
      big: +big,
      chips: chips.map(Number),
      dealer,
      players: players.map((p) => ({ ...p, stack: +p.stack })),
    })
  }
  return (
    <form
      onSubmit={submit}
      className="setupForm"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          e.target.blur()
        }
      }}
    >
      <details className="lineups">
        <summary>Saved lineups {templates.length ? '· ' + templates.length : ''}</summary>
        {templates.map((item) => (
          <div className="splitLine" key={item.title}>
            <button type="button" onClick={() => apply(item)}>
              {item.title} · {item.players.length}
            </button>
            <button
              type="button"
              aria-label={'Delete ' + item.title}
              onClick={() => store(templates.filter((a) => a !== item))}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <div className="duoButtons">
          <input
            placeholder="Lineup name"
            aria-label="Lineup name"
            maxLength={28}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button
            type="button"
            disabled={!!problem || !title.trim()}
            onClick={() => {
              store([
                ...templates.filter((a) => a.title !== title.trim()),
                {
                  config,
                  title: title.trim(),
                  stack,
                  small,
                  big,
                  chips,
                  dealer,
                  players: players.map(({ name, stack, avatar, custom }) => ({
                    name,
                    stack,
                    avatar,
                    custom,
                  })),
                },
              ])
              setTitle('')
            }}
          >
            {templates.some((a) => a.title === title.trim()) ? 'Update' : 'Save'}
          </button>
        </div>
        <small role="status">{notice}</small>
      </details>
      <RulesForm
        config={config}
        set={(v) => {
          if (v.mode === 'counter') setBlinds(null)
          setConfig(v)
        }}
        big={Number(big) || 0}
        draw={draw}
      />
      <div className="stakeHead">
        <label htmlFor="startingStack" className="roomLabel">
          Starting stack
        </label>
        {t.saved && (
          <button
            type="button"
            onClick={() => {
              setConfig({
                ...t.game.rules,
                hands: t.game.clock?.hands || 0,
                minutes: t.game.clock?.minutes || 0,
              })
              setBlinds({ small: t.game.small, big: t.game.big })
              setCustomChips(t.game.chips)
              updateStack(t.game.startingStack || 10000)
              sound('select')
            }}
          >
            Last stakes
          </button>
        )}
      </div>
      <div className="stackField">
        <Coins size={22} />
        <NumberField id="startingStack" value={stack} onChange={updateStack} />
        <span>
          {config.mode === 'counter'
            ? 'chips'
            : automaticChips && validField(stack)
              ? fmt(Math.round((+stack / +big) * 10) / 10) + ' BB'
              : '—'}
        </span>
      </div>
      <div className="blindPresets" role="group" aria-label="Stack presets">
        {[500, 1000, 5000, 10000].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={+stack === n}
            onClick={() => {
              updateStack(n)
              sound('select')
            }}
          >
            {fmt(n)}
          </button>
        ))}
      </div>
      <div className="stakeHead">
        <div className="roomLabel">{config.mode === 'counter' ? 'Chip shortcuts' : 'Blinds & chips'}</div>
        {blinds || customChips ? (
          <button type="button" onClick={auto}>
            Custom · Reset
          </button>
        ) : (
          <small>{config.mode === 'counter' ? 'Auto' : 'Auto · ' + prefs.depth + ' BB target'}</small>
        )}
      </div>
      {config.mode !== 'counter' && (
        <div className="fields">
          <label>
            Small blind
            <NumberField value={small} onChange={(small) => setBlinds({ small, big })} />
          </label>
          <label>
            Big blind
            <NumberField
              value={big}
              aria-invalid={!validField(big) || +big <= +small}
              onChange={(big) => setBlinds({ small, big })}
            />
          </label>
        </div>
      )}
      <details
        className="chipEditor"
        onToggle={(e) => {
          if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'nearest' })
        }}
      >
        <summary aria-label="Chip values">
          <span className="previewRack">
            {chips.map((n, i) => (
              <Chip key={i} value={validField(n) ? +n : '–'} i={i} count={3} />
            ))}
          </span>
          <span className="editChips">
            Edit chips <ChevronRight size={14} />
          </span>
        </summary>
        <div className="denoms">
          {chips.map((v, i) => (
            <label key={i}>
              <NumberField
                aria-label={'Chip ' + (i + 1)}
                aria-invalid={invalidChip(i)}
                value={v}
                onChange={(n) => setCustomChips(chips.map((c, j) => (j === i ? n : c)))}
              />
            </label>
          ))}
        </div>
        <small>
          Chips are sorted from low to high when you start.{' '}
          {automaticChips && (+small % Math.min(...chips) || +big % Math.min(...chips))
            ? 'Use the number pad for exact change.'
            : ''}
        </small>
      </details>
      {config.mode !== 'counter' && !problem && +stack <= +big && (
        <div className="setupError">The starting stack is at most one big blind.</div>
      )}
      <button
        type="button"
        role="switch"
        aria-label="Show avatars"
        aria-checked={prefs.avatars}
        className="pref setupSwitch"
        onClick={() => {
          change('avatars')
          sound('select')
        }}
      >
        <span>Show avatars</span>
        <i />
      </button>
      <div className="listTitle">
        <h3>Players · {players.length}</h3>
        <div>
          <button
            type="button"
            className="icon"
            disabled={players.length === 2}
            onClick={() => remove(players.length - 1)}
            aria-label="Remove last player"
          >
            <Minus />
          </button>
          <button type="button" className="icon" onClick={add} aria-label="Add player">
            <Plus />
          </button>
        </div>
      </div>
      <p>
        {config.mode === 'counter'
          ? 'Pick D for odd-chip order. Edit each stack separately.'
          : 'Seat clockwise. Tap D to choose the dealer. Each stack can be edited separately.'}
      </p>
      {validField(stack) && players.some((p) => p.custom) && (
        <button
          type="button"
          className="syncStacks"
          onClick={() => setPlayers(players.map((p) => ({ ...p, stack, custom: false })))}
        >
          Reset individual stacks to {fmt(+stack)}
        </button>
      )}
      <details className="lineups">
        <summary>Seat order &amp; dealer</summary>
        <div className="duoButtons">
          <button type="button" onClick={() => setDealer(Math.floor(Math.random() * players.length))}>
            Random dealer
          </button>
          <button type="button" onClick={() => setDealer((dealer + 1) % players.length)}>
            Rotate
          </button>
        </div>
        {players.map((p, i) => (
          <div className="splitLine" key={i}>
            <b>
              {i + 1}. {p.name} {i === dealer ? '· D' : ''}
            </b>
            <div className="duoButtons">
              <button
                type="button"
                aria-label={'Move ' + p.name + ' up'}
                disabled={!i}
                onClick={() => reorder(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={'Move ' + p.name + ' down'}
                disabled={i === players.length - 1}
                onClick={() => reorder(i, 1)}
              >
                ↓
              </button>
            </div>
          </div>
        ))}
      </details>
      {players.map((p, i) => (
        <div className="setupRow" key={i} ref={i === players.length - 1 ? lastRow : null}>
          {prefs.avatars && (
            <button
              type="button"
              aria-label={'Change avatar for seat ' + (i + 1)}
              onClick={() => patch(i, 'avatar', (p.avatar + 1) % 9)}
            >
              <Face p={p} />
            </button>
          )}
          <input
            aria-label={'Player ' + (i + 1)}
            aria-invalid={invalidName(p)}
            maxLength="22"
            placeholder={'Player ' + (i + 1)}
            value={p.name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => patch(i, 'name', e.target.value)}
          />
          <NumberField
            aria-label={'Stack ' + (i + 1)}
            value={p.stack}
            onChange={(n) => patch(i, 'stack', n)}
          />
          <button
            type="button"
            className={'dChoice ' + (dealer === i ? 'chosen' : '')}
            aria-pressed={dealer === i}
            onClick={() => setDealer(i)}
            aria-label={'Make ' + p.name + ' dealer'}
          >
            D
          </button>
          <button
            type="button"
            disabled={players.length < 3}
            onClick={() => remove(i)}
            aria-label={'Remove ' + p.name}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button type="button" className="plain add" onClick={add}>
        <Plus size={16} /> Add player
      </button>
      <footer>
        {t.saved && !problem && <small>Your current game will be archived.</small>}
        {problem && (
          <div role="alert" className="setupError">
            <button
              type="button"
              onClick={(e) => {
                const field = e.currentTarget.form.querySelector('input[aria-invalid="true"]')
                if (!field) return
                const editor = field.closest('details')
                if (editor) editor.open = true
                field.focus()
                field.scrollIntoView({ block: 'center' })
              }}
            >
              {problem} <u>Fix</u>
            </button>
          </div>
        )}
        <button className="primary" disabled={!!problem}>
          Start game <ChevronRight size={18} />
        </button>
      </footer>
    </form>
  )
}

function Players({ t }) {
  const g = t.game
  const { call } = options(g)
  const acting = useRef()
  useEffect(() => {
    const frame = requestAnimationFrame(() => acting.current?.scrollIntoView({ block: 'center' }))
    return () => cancelAnimationFrame(frame)
  }, [g.turn])
  function status(p, i) {
    if (p.left) return 'Left · ' + fmt(p.withdrawn) + ' taken'
    if (p.away) return 'Sitting out'
    if (g.phase === 'done') return p.stack ? 'Ready' : 'Out'
    if (p.out) return 'Out'
    if (p.fold) return 'Folded'
    if (!p.stack) return 'All in'
    if (i === g.turn) return call ? fmt(call) + ' to call' : 'Can check'
    if (g.phase === 'showdown') return 'Showdown'
    return p.action === 'Check' ? 'Checked' : 'In hand'
  }
  const [id, setId] = useState(-1),
    [amount, setAmount] = useState(10000)
  return (
    <>
      <Host t={t} />
      {g.players.map((p, i) => (
        <React.Fragment key={i}>
          <div className="row playerRow" data-acting={i === g.turn} ref={i === g.turn ? acting : null}>
            <Face p={p} />
            <div>
              <b>
                {i + 1} · {p.name}
              </b>{' '}
              <small className="seatRole">{position(g, i)}</small>
              <br />
              <small>
                {p.mucked && g.phase === 'showdown' ? 'Mucked' : status(p, i)}
                {!!g.rules?.rebuys && ' · Top-ups ' + (p.rebuys || 0) + '/' + g.rules.rebuys}
                {p.paid > 0 && (
                  <span className="paidDetail">
                    {p.bet > 0 && p.paid !== p.bet && fmt(p.bet) + ' this round · '}
                    {fmt(p.paid)} in pot
                  </span>
                )}
              </small>
            </div>
            <b className="push">{fmt(p.stack)}</b>
            {g.phase === 'done' &&
              !p.left &&
              (!g.rules?.rebuys || (p.rebuys || 0) < g.rules.rebuys) &&
              !g.scheduled?.length && (
                <button
                  aria-label={'Rebuy for ' + p.name}
                  onClick={() => {
                    setAmount(p.startingStack || g.startingStack || p.buyIn || 10000)
                    setId(id === i ? -1 : i)
                  }}
                  className="icon"
                >
                  <Plus />
                </button>
              )}
          </div>
          {id === i && (
            <div className="fields rebuyFields">
              <NumberField aria-label="Rebuy amount" value={amount} onChange={setAmount} />
              <button
                className="secondary"
                disabled={!validField(amount)}
                onClick={() => {
                  t.act({ type: 'rebuy', i, amount: +amount })
                  setId(-1)
                }}
              >
                Add chips
              </button>
              <small>
                {validField(amount)
                  ? p.name + ' · ' + fmt(p.stack) + ' → ' + fmt(p.stack + Number(amount)) + ' chips'
                  : 'Enter 1 to 999,999,999 whole chips.'}
              </small>
            </div>
          )}
        </React.Fragment>
      ))}
      <p>
        {g.phase === 'done'
          ? 'Add chips between hands. Top-ups are recorded separately from winnings.'
          : 'Stacks exclude chips in the pot. Review scheduled seat changes before the next deal.'}
      </p>
    </>
  )
}
function Results({ t, hide, enterCards }) {
  const [automatic, setAutomatic] = useState(enterCards || !!t.game.draftCards)
  const g = t.game
  const [picks, setPicks] = useState([])
  function pickWinner(j, i) {
    // Only later side pots on this same board depend on the edited choice.
    const run = g.pots[j].run
    setPicks(
      g.pots.map((pot, n) => {
        if (n === j) return selected[n].includes(i) ? selected[n].filter((k) => k !== i) : [...selected[n], i]
        return n > j && pot.run === run ? [] : picks[n]
      }),
    )
    sound('select')
  }
  const selected = []
  const automaticPots = g.pots.map((pot, j) => {
    const forced = forcedWinners(pot, selected[j - 1])
    selected.push(forced.length ? forced : picks[j] || [])
    return !!forced.length
  })
  const missing = selected.findIndex((ids) => !ids.length)
  const potName = (j) => potTitle(g.pots[j], j)
  const refund = g.refund && (
    <p className="refund">
      {fmt(g.refund.amount)} uncalled chips returned to {g.players[g.refund.i].name}.
    </p>
  )
  if (g.phase === 'done')
    return (
      <>
        <div className="roomLabel">
          Hand #{g.hand} · {g.voided ? 'Misdeal' : 'Chips awarded'}
        </div>
        {refund}
        {g.wins.map(({ i, amount }) => (
          <div className="row" key={i}>
            <Face p={g.players[i]} />
            <div>
              {g.players[i].name}
              <small style={{ display: 'block' }}>Stack {fmt(g.players[i].stack)}</small>
            </div>
            <b className="push mint">+{fmt(amount)}</b>
          </div>
        ))}
        {g.voided && <p>Misdeal · all contributions returned.</p>}
        {!g.showdown &&
          g.pots.map(
            (pot, j) =>
              pot.shares && (
                <section className="potSummary" key={j}>
                  <h3>
                    {potName(j)} · {fmt(pot.amount)}
                  </h3>
                  <small>Eligible · {pot.eligible.map((i) => g.players[i].name).join(', ')}</small>
                  <Odd game={g} pot={pot} shares={pot.shares} />
                  {pot.shares.map(({ i, amount }) => (
                    <div key={i}>
                      {g.players[i].name} · {fmt(amount)}
                    </div>
                  ))}
                </section>
              ),
          )}
        {g.showdown && <CardReport game={g} report={g.showdown} />}
        <button className="primary wide" onClick={hide}>
          Done
        </button>
      </>
    )
  return (
    <>
      <div className="guideTabs">
        <button aria-pressed={!automatic} onClick={() => setAutomatic(false)}>
          Choose manually
        </button>
        <button aria-pressed={automatic} onClick={() => setAutomatic(true)}>
          Enter cards
        </button>
      </div>
      {!automatic && <ShowdownTools t={t} reset={() => setPicks([])} />}
      {automatic ? (
        <CardPicker t={t} hide={hide} />
      ) : (
        <>
          {refund}
          <p>
            {g.twice
              ? 'Choose a winner for each board.'
              : 'Select the strongest hand' + (g.pots.length > 1 ? ' in the main pot first' : '') + '.'}{' '}
            Tap every tied player to split.
          </p>
          {g.pots.map((pot, j) => {
            const shares = potShares(g, pot, selected[j])
            const locked = automaticPots[j]
            return (
              <section className="potSummary" key={j}>
                <h3>
                  {potName(j)} · {fmt(pot.amount)}
                </h3>
                <Odd game={g} pot={pot} shares={shares} />
                {locked && (
                  <small>
                    {pot.eligible.length === 1
                      ? 'Only eligible player'
                      : 'Same winning hand as the previous pot'}
                  </small>
                )}
                {g.pots.some((earlier, n) => n < j && earlier.run === pot.run && !selected[n].length) &&
                !locked ? (
                  <small>Choose the previous pot first.</small>
                ) : (
                  (locked ? selected[j] : pot.eligible).map((i) => (
                    <button
                      key={i}
                      className={'row pick ' + (selected[j].includes(i) ? 'picked' : '')}
                      aria-pressed={selected[j].includes(i)}
                      disabled={locked}
                      onClick={() => pickWinner(j, i)}
                    >
                      <Face p={g.players[i]} />
                      <span>{g.players[i].name}</span>
                      {selected[j].includes(i) && (
                        <b className="push">
                          +{fmt(shares.find((s) => s.i === i).amount)} <Check size={16} />
                        </b>
                      )}
                    </button>
                  ))
                )}
              </section>
            )
          })}
          <footer>
            {g.pots.length > 1 && missing >= 0 && (
              <small>Choose winners for {potName(missing).toLowerCase()}</small>
            )}
            <button
              disabled={missing >= 0}
              className="primary"
              onClick={() => {
                t.act({ type: 'award', winners: selected })
                hide()
              }}
            >
              Award chips
            </button>
          </footer>
        </>
      )}
    </>
  )
}
function Odd({ game, pot, shares }) {
  const count = pot.amount % shares.length
  return count ? (
    <p>
      Odd chip{count > 1 ? 's' : ''} to{' '}
      {shares
        .slice(0, count)
        .map((s) => game.players[s.i].name)
        .join(', ')}{' '}
      · first tied seats left of the dealer.
    </p>
  ) : null
}
function Dialog({ title, hide, children }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={hide}
      onClick={(e) => {
        if (e.target === ref.current) hide()
      }}
    >
      <div className="sheet">
        <div className="dialogTitle">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={hide}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function App() {
  const [page, go] = usePage()
  const [prefs, change] = usePrefs()
  setLocale(prefs.locale)
  const [manual, turn] = useState(false)
  const [prompt, setPrompt] = useState(null)
  useEffect(() => {
    const ready = (e) => {
      e.preventDefault()
      setPrompt(e)
    }
    window.addEventListener('beforeinstallprompt', ready)
    return () => window.removeEventListener('beforeinstallprompt', ready)
  }, [])
  const install = prompt
    ? async () => {
        await prompt.prompt()
        setPrompt(null)
      }
    : null
  const [panel, open] = useState('')
  const [enabled, setEnabled] = useState(audible)
  const [toast, setToast] = useState('')
  const timer = useRef()
  const hide = () => open('')
  function notify(text) {
    clearTimeout(timer.current)
    setToast(text)
    timer.current = setTimeout(() => setToast(''), 2600)
  }
  const t = useTable(
    notify,
    (playing) => {
      hide()
      go(playing ? 'table' : 'home')
    },
    prefs.instant,
  )
  t.offline = useOffline()
  const toggle = () => {
    setAudio(!enabled)
    setEnabled(!enabled)
  }
  const play = () => {
    if (t.saved) go('table')
    else t.start({ ...initial, ...stakesFor(initial.players[0].stack, prefs.depth) })
  }
  const visit = (target) => {
    hide()
    go(target)
  }
  useAwake(prefs.awake && page === 'table', notify)
  useEffect(() => {
    hide()
    if (page !== 'table' && t.transition) t.settle()
  }, [page])
  useEffect(() => {
    const page = document.querySelector('.lobbyPage')
    if (page) page.scrollTop = 0
  }, [page])
  const g = t.game
  useEffect(() => turn(false), [t.session])
  const counter = g.phase === 'counter'
  const mode = g.rules?.mode || 'holdem'
  const rematch = g.players.filter((p) => !p.left)
  const face = t.transition?.before || g
  const seated = face.players.filter((p) => !p.left)
  const live = seated.filter((p) => !p.fold && !p.mucked && !p.out)
  const reversed = !!prefs.fixed && face.turn >= Math.ceil(face.players.length / 2)
  const flipped = page === 'table' && t.saved && !counter && manual !== reversed
  const titles = {
    host: 'Table tools',
    public: 'Public board',
    interval: 'Break',
    clock: 'Blind clock',
    vault: 'Games & backups',
    fix: 'Correct a hand',
    practice: 'Practice',
    rematch: 'Rematch',
    ranks: 'Hand rankings',
    setup: 'New game',
    players: 'Players',
    history: 'Hand history',
    menu: 'Table menu',
    rules: 'How to play',
    cards: 'Choose winners',
    result: g.phase === 'done' ? 'Hand results' : 'Choose winners',
  }
  const menu = (Icon, title, p) => (
    <button className="row pick" onClick={() => open(p)}>
      <Icon size={19} />
      {title}
      <ChevronRight className="push" size={18} />
    </button>
  )
  const message = toast && (
    <div className="toast" role="status">
      {toast}
    </div>
  )
  if (!t.ready)
    return (
      <div className="splash">
        <img src={asset('/launch.webp')} width="1024" height="1024" alt="Opening All In" />
      </div>
    )
  if (t.readOnly)
    return (
      <div className="splash">
        <img className="lockIcon" src={asset('/mark.png')} alt="All In" />
        <h2>Table open in another tab</h2>
        <p>Switch here to continue with the latest saved game.</p>
        <button className="primary" onClick={t.takeover}>
          Take over here
        </button>
      </div>
    )
  return (
    <ShowAvatars.Provider value={prefs.avatars}>
      <div
        data-flip={flipped}
        data-large={!!prefs.large}
        data-left={!!prefs.left}
        data-avatars={prefs.avatars}
        data-handoff={!!prefs.handoff && g.phase === 'betting'}
        data-quiet={!!prefs.quiet}
        data-four={!!prefs.four}
        data-contrast={!!prefs.contrast}
        className={page === 'table' && t.saved ? 'app' : 'shell'}
        data-instant={prefs.instant}
        data-haptics={prefs.haptics}
        data-focus={!prefs.seats}
        data-phase={g.phase}
        data-motion={t.transition?.type}
        aria-busy={!!t.transition}
        onKeyDownCapture={(e) => {
          if (e.key === 'Escape' && !panel && !t.transition && e.target.tagName !== 'INPUT')
            document.querySelector('.controls.editing button.undo')?.click()
        }}
        style={{ '--hold': prefs.holdTime + 'ms' }}
        onPointerDownCapture={prime}
        onTouchEndCapture={prime}
        onClickCapture={(e) => {
          if (t.transition && !e.target.closest('.speaker')) {
            e.stopPropagation()
            e.preventDefault()
          }
        }}
      >
        {t.storageWarning && (
          <div role="alert" className="saveError">
            {t.storageWarning} {t.saved && <button onClick={t.backup}>Backup</button>}
            <button onClick={t.retry}>Retry</button>
          </div>
        )}
        {page !== 'table' || !t.saved ? (
          <Lobby
            {...{
              page: page === 'table' ? 'home' : page,
              go,
              t,
              open,
              enabled,
              toggle,
              prefs,
              change,
              install,
              play,
            }}
          />
        ) : (
          <>
            <header>
              <button className="brand" aria-label="Home" onClick={() => go('home')}>
                <img src={asset('/mark.png')} alt="" />
                All In
              </button>
              <div
                className="info"
                style={{
                  '--blind-digits': fmt(g.small).length + fmt(g.big).length + 3,
                }}
              >
                {!!prefs.shot && !panel && !t.transition && g.phase === 'betting' ? (
                  <Shot
                    mode={mode}
                    key={[g.hand, g.turn, g.street, g.log.length].join('-')}
                    seconds={prefs.shot}
                  />
                ) : (
                  <span>
                    {{ omaha: 'PLO', limit: 'Limit', short: '6+', counter: 'Pot' }[mode] || 'Hand'}{' '}
                    <b>#{g.hand}</b>
                  </span>
                )}
                <i />
                {counter ? (
                  <span>Chip counter</span>
                ) : (
                  <span title="Blinds">
                    <Coins size={17} />
                    <b>
                      {fmt(g.small)} / {fmt(g.big)}
                    </b>
                  </span>
                )}
                <i />
                <span className="street">
                  <i className="live" />
                  {counter
                    ? 'Open'
                    : g.phase === 'betting'
                      ? streets[g.street]
                      : g.phase === 'done'
                        ? 'Complete'
                        : 'Showdown'}
                </span>
              </div>
              <nav>
                {counter ? (
                  <button className="icon" aria-label="Table tools" onClick={() => open('host')}>
                    <Settings2 size={19} />
                  </button>
                ) : g.clock ? (
                  <button className="levelTimer" aria-label="Blind clock" onClick={() => open('clock')}>
                    <LevelTime clock={g.clock} />
                  </button>
                ) : (
                  <button className="icon" aria-label="Correct a hand" onClick={() => open('fix')}>
                    <History size={19} />
                  </button>
                )}
                <button
                  className="navIcon"
                  aria-label={counter ? 'Public board' : 'Players'}
                  title={counter ? 'Public board' : 'Players'}
                  onClick={() => open(counter ? 'public' : 'players')}
                >
                  <Users />
                  <span>
                    {!counter && face.phase !== 'done' && live.length < seated.length && (
                      <>{live.length} / </>
                    )}
                    {seated.length}
                  </span>
                </button>
                <button
                  className="navIcon speaker"
                  aria-label={enabled ? 'Mute sounds' : 'Enable sounds'}
                  title={enabled ? 'Mute sounds' : 'Enable sounds'}
                  onClick={toggle}
                >
                  {enabled ? <Volume2 /> : <VolumeX />}
                </button>
                <button aria-label="Table menu" className="icon" onClick={() => open('menu')}>
                  <Ellipsis />
                </button>
              </nav>
            </header>
            <PlaySettings.Provider value={prefs}>
              {counter ? <Counter key={t.session} t={t} /> : <GameTable t={t} open={open} />}
            </PlaySettings.Provider>
          </>
        )}
        {panel ? (
          <Dialog key={panel} title={titles[panel]} hide={hide}>
            {panel === 'host' && (
              <HostTools
                t={t}
                prefs={prefs}
                change={change}
                open={open}
                flip={() => {
                  turn(!manual)
                  hide()
                  sound('flip')
                }}
              />
            )}
            {panel === 'public' && <PublicBoard g={g} />}
            {panel === 'interval' && <IntervalPanel t={t} hide={hide} />}
            {panel === 'clock' && <ClockPanel t={t} />}
            {panel === 'vault' && <Vault t={t} />}
            {panel === 'fix' && <Corrections t={t} hide={hide} />}
            {panel === 'practice' && <Practice prefs={prefs} />}
            {panel === 'rematch' && (
              <>
                <p>
                  {rematch.length < 2
                    ? 'Add players in New game to start another table.'
                    : 'Archive this game and restart with ' +
                      rematch.length +
                      ' remaining players, their starting stacks and current rules. The dealer moves one seat.'}
                </p>
                <button
                  className="primary wide"
                  disabled={rematch.length < 2}
                  onClick={() =>
                    t.start({
                      ...g,
                      hands: g.clock?.hands,
                      minutes: g.clock?.minutes,
                      dealer:
                        rematch.findIndex((p) => g.players.indexOf(p) > g.dealer) < 0
                          ? 0
                          : rematch.findIndex((p) => g.players.indexOf(p) > g.dealer),
                      players: rematch.map((p) => ({ ...p, stack: p.startingStack })),
                    })
                  }
                >
                  Archive &amp; play again
                </button>
              </>
            )}
            {panel === 'menu' && (
              <div className="tableMenu">
                <div className="quickTools">
                  {menu(Settings2, 'Table tools', 'host')}
                  {counter ? (
                    menu(History, 'Hand history', 'history')
                  ) : (
                    <>
                      {menu(Timer, 'Blind clock', 'clock')}
                      {menu(Users, 'Players & stacks', 'players')}
                      {menu(Undo2, 'Correct a hand', 'fix')}
                    </>
                  )}
                </div>
                {!counter && (
                  <div className="menuGroup">
                    {[
                      ['seats', 'Show other seats'],
                      ['avatars', 'Show avatars'],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        className="pref menuSwitch"
                        role="switch"
                        aria-label={label}
                        aria-checked={prefs[key]}
                        onClick={() => {
                          change(key)
                          sound('select')
                        }}
                      >
                        <span>{label}</span>
                        <i />
                      </button>
                    ))}
                  </div>
                )}
                <div className="menuGroup">
                  <button className="row pick" onClick={() => visit('home')}>
                    <House size={19} />
                    Home
                    <ChevronRight className="push" size={18} />
                  </button>
                  <button className="row pick" onClick={() => visit('standings')}>
                    <ChartNoAxesColumn size={19} />
                    Standings
                    <ChevronRight className="push" size={18} />
                  </button>
                  {!counter && menu(History, 'Hand history', 'history')}
                  {menu(Archive, 'Games & backups', 'vault')}
                  <button className="row pick" onClick={() => visit('settings')}>
                    <Settings size={19} />
                    Settings
                    <ChevronRight className="push" size={18} />
                  </button>
                </div>
                <div className="menuGroup">
                  {menu(Layers, 'Hand rankings', 'ranks')}
                  {menu(BookOpen, 'How to play', 'rules')}
                  {menu(GraduationCap, 'Practice', 'practice')}
                </div>
                <div className="quickTools">
                  {rematch.length >= 2 && menu(RotateCcw, 'Rematch', 'rematch')}
                  {menu(Plus, 'New game', 'setup')}
                </div>
                <p>
                  {!counter && (prefs.fixed ? 'Two sides · ' : 'Pass & play · ')}
                  {modes[mode]}
                </p>
              </div>
            )}
            {panel === 'ranks' && <Ranks mode={mode} />}
            {panel === 'setup' && <Setup t={t} prefs={prefs} change={change} />}
            {panel === 'players' && <Players t={t} />}
            {(panel === 'cards' || panel === 'result') && g.phase !== 'betting' && (
              <Results t={t} hide={hide} enterCards={panel === 'cards'} />
            )}
            {panel === 'history' && (
              <div className="detailBox">
                <small>Hand #{g.hand} · Contributions</small>
                {g.players
                  .filter((p) => p.paid)
                  .map((p) => (
                    <div className="splitLine" key={p.name}>
                      {p.name}
                      <b>{fmt(p.paid)}</b>
                    </div>
                  ))}
                <button className="secondary wide" onClick={() => visit('activity')}>
                  Full history &amp; replay
                </button>
              </div>
            )}
            {panel === 'history' &&
              g.log
                .slice()
                .reverse()
                .map((entry, i) => (
                  <div className="row log" key={i}>
                    <small>
                      #{entry.hand} · {counter ? 'Chip counter' : streets[entry.street]}
                    </small>
                    {entry.text}
                  </div>
                ))}
            {panel === 'rules' && (
              <>
                <button className="secondary wide" onClick={() => open('practice')}>
                  Try a practice hand
                </button>
                <Guide mode={mode} />
              </>
            )}
            {message}
          </Dialog>
        ) : (
          message
        )}
      </div>
    </ShowAvatars.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
