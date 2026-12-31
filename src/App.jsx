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
  const [players, setPlayers] = useState(() =>
    t.game.players.map((p) => ({
      ...p,
      stack: p.startingStack ?? stack,
      custom: p.startingStack != null && p.startingStack !== stack,
    })),
  )
  const [dealer, setDealer] = useState(t.game?.dealer || 0)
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
      <div className="stakeHead">
        <label htmlFor="startingStack" className="roomLabel">
          Starting stack
        </label>
        {t.saved && (
          <button
            type="button"
            onClick={() => {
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
          {automaticChips && validField(stack) ? fmt(Math.round((+stack / +big) * 10) / 10) + ' BB' : '—'}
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
        <div className="roomLabel">Blinds &amp; chips</div>
        {blinds || customChips ? (
          <button type="button" onClick={auto}>
            Use auto
          </button>
        ) : (
          <small>Auto · {prefs.depth} BB target</small>
        )}
      </div>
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
        <small>Chips are sorted from low to high when you start.</small>
      </details>
      {!problem && +stack <= +big && (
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
      <p>Seat clockwise. Tap D to choose the dealer. Each stack can be edited separately.</p>
      {validField(stack) && players.some((p) => p.custom) && (
        <button
          type="button"
          className="syncStacks"
          onClick={() => setPlayers(players.map((p) => ({ ...p, stack, custom: false })))}
        >
          Reset individual stacks to {fmt(+stack)}
        </button>
      )}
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
        {t.saved && !problem && <small>Starting replaces the current game and history.</small>}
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
    const frame = requestAnimationFrame(() => acting.current?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(frame)
  }, [g.turn])
  function status(p, i) {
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
      {g.players.map((p, i) => (
        <React.Fragment key={i}>
          <div className="row playerRow" data-acting={i === g.turn} ref={i === g.turn ? acting : null}>
            <Face p={p} />
            <div>
              <b>{p.name}</b> <small>{position(g, i)}</small>
              <br />
              <small>
                {status(p, i)}
                {p.paid > 0 && (
                  <span className="paidDetail">
                    {p.bet > 0 && p.paid !== p.bet && fmt(p.bet) + ' this round · '}
                    {fmt(p.paid)} in pot
                  </span>
                )}
              </small>
            </div>
            <b className="push">{fmt(p.stack)}</b>
            {g.phase === 'done' && (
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
                  ? 'New stack ' + fmt(p.stack + Number(amount))
                  : 'Enter 1 to 999,999,999 whole chips.'}
              </small>
            </div>
          )}
        </React.Fragment>
      ))}
      <p>
        {g.phase === 'done'
          ? 'Tap + to add chips before the next hand.'
          : 'Stacks exclude chips already in the pot. You can rebuy after this hand.'}
      </p>
    </>
  )
}
function Results({ t, hide, enterCards }) {
  const [automatic, setAutomatic] = useState(enterCards || !!t.game.draftCards)
  const g = t.game
  const [picks, setPicks] = useState([])
  const selected = []
  const automaticPots = g.pots.map((pot, j) => {
    const forced = forcedWinners(pot, selected[j - 1])
    selected.push(forced.length ? forced : picks[j] || [])
    return !!forced.length
  })
  const missing = selected.findIndex((ids) => !ids.length)
  const potName = (j) => (j ? 'Side pot ' + j : 'Main pot')
  const refund = g.refund && (
    <p className="refund">
      {fmt(g.refund.amount)} uncalled chips returned to {g.players[g.refund.i].name}.
    </p>
  )
  if (g.phase === 'done')
    return (
      <>
        <div className="roomLabel">Hand #{g.hand} · Chips awarded</div>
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
        {!g.showdown &&
          g.pots.length > 1 &&
          g.pots.map(
            (pot, j) =>
              pot.shares && (
                <section className="potSummary" key={j}>
                  <h3>
                    {potName(j)} · {fmt(pot.amount)}
                  </h3>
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
      {automatic ? (
        <CardPicker t={t} hide={hide} />
      ) : (
        <>
          {refund}
          <p>
            Select the strongest hand{g.pots.length > 1 ? ' in the main pot first' : ''}. Tap every tied
            player to split.
          </p>
          {g.pots.map((pot, j) => {
            const shares = potShares(g, pot, selected[j])
            const locked = automaticPots[j]
            return (
              <section className="potSummary" key={j}>
                <h3>
                  {potName(j)} · {fmt(pot.amount)}
                </h3>
                {locked && (
                  <small>
                    {pot.eligible.length === 1
                      ? 'Only eligible player'
                      : 'Same winning hand as the previous pot'}
                  </small>
                )}
                {missing >= 0 && j > missing && !locked ? (
                  <small>Choose the previous pot first.</small>
                ) : (
                  (locked ? selected[j] : pot.eligible).map((i) => (
                    <button
                      key={i}
                      className={'row pick ' + (selected[j].includes(i) ? 'picked' : '')}
                      aria-pressed={selected[j].includes(i)}
                      disabled={locked}
                      onClick={() =>
                        setPicks([
                          ...selected.slice(0, j),
                          selected[j].includes(i) ? selected[j].filter((n) => n !== i) : [...selected[j], i],
                        ])
                      }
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
    () => {
      hide()
      go('table')
    },
    prefs.instant,
  )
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
  const g = t.game
  const titles = {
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
  return (
    <ShowAvatars.Provider value={prefs.avatars}>
      <div
        data-avatars={prefs.avatars}
        className={page === 'table' ? 'app' : 'shell'}
        data-instant={prefs.instant}
        data-haptics={prefs.haptics}
        data-focus={!prefs.seats}
        data-phase={g.phase}
        data-motion={t.transition?.type}
        aria-busy={!!t.transition}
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
        {page !== 'table' || (!t.saved && t.storageWarning) ? (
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
                <img src={asset('/mark.svg')} alt="" />
                All In
              </button>
              <div
                className="info"
                style={{
                  '--blind-digits': fmt(g.small).length + fmt(g.big).length + 3,
                }}
              >
                <span>
                  Hand <b>#{g.hand}</b>
                </span>
                <i />
                <span title="Blinds">
                  <Coins size={17} />
                  <b>
                    {fmt(g.small)} / {fmt(g.big)}
                  </b>
                </span>
                <i />
                <span className="street">
                  <i className="live" />
                  {g.phase === 'betting' ? streets[g.street] : g.phase === 'done' ? 'Complete' : 'Showdown'}
                </span>
              </div>
              <nav>
                <button className="new" aria-label="New game" title="New game" onClick={() => open('setup')}>
                  <Plus size={17} /> <span>New game</span>
                </button>
                <button
                  className="navIcon"
                  aria-label="Players"
                  title="Players"
                  onClick={() => open('players')}
                >
                  <Users />
                  <span>
                    {g.phase !== 'done' && g.players.some((p) => p.fold) && (
                      <>{g.players.filter((p) => !p.fold).length} / </>
                    )}
                    {g.players.length}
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
              <GameTable t={t} open={open} />
            </PlaySettings.Provider>
          </>
        )}
        {panel ? (
          <Dialog key={panel} title={titles[panel]} hide={hide}>
            {panel === 'menu' && (
              <>
                <button className="row pick" onClick={() => visit('home')}>
                  <House size={19} />
                  Home
                  <ChevronRight className="push" size={18} />
                </button>
                <button
                  className="pref menuSwitch"
                  role="switch"
                  aria-label="Show avatars"
                  aria-checked={prefs.avatars}
                  onClick={() => {
                    change('avatars')
                    sound('select')
                  }}
                >
                  <span>Show avatars</span>
                  <i />
                </button>
                {menu(Plus, 'New game', 'setup')}
                {menu(Layers, 'Players & stacks', 'players')}
                {menu(History, 'Hand history', 'history')}
                <button className="row pick" onClick={() => visit('standings')}>
                  <ChartNoAxesColumn size={19} />
                  Standings
                  <ChevronRight className="push" size={18} />
                </button>
                {menu(Layers, 'Hand rankings', 'ranks')}
                {menu(BookOpen, 'How to play', 'rules')}
                <button className="row pick" onClick={() => visit('settings')}>
                  <Settings2 size={19} />
                  Settings
                  <ChevronRight className="push" size={18} />
                </button>
                <p>Pass & play · No-limit Texas Hold’em</p>
              </>
            )}
            {panel === 'ranks' && <Ranks />}
            {panel === 'setup' && <Setup t={t} prefs={prefs} change={change} />}
            {panel === 'players' && <Players t={t} />}
            {(panel === 'cards' || panel === 'result') && g.phase !== 'betting' && (
              <Results t={t} hide={hide} enterCards={panel === 'cards'} />
            )}
            {panel === 'history' &&
              g.log
                .slice()
                .reverse()
                .map((entry, i) => (
                  <div className="row log" key={i}>
                    <small>
                      #{entry.hand} · {streets[entry.street]}
                    </small>
                    {entry.text}
                  </div>
                ))}
            {panel === 'rules' && <Guide />}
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
if (import.meta.env.PROD && location.protocol !== 'file:' && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => {})
