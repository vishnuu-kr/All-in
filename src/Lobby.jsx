import { modes } from './game'
import { Replay, Status } from './Session'
import { stakesFor } from './stakes'
import React, { useState, useEffect } from 'react'
import {
  ArrowRight,
  Plus,
  House,
  ChartNoAxesColumn,
  History,
  Settings2,
  BookOpen,
  Volume2,
  VolumeX,
  ChevronRight,
  Trophy,
  Download,
  Users,
  Layers,
  CircleHelp,
  SquareArrowOutUpRight,
} from 'lucide-react'
import { format as fmt, streets, sum } from './game'
import { depths } from './stakes'
import { asset, level, setLevel, sound } from './sound'
import { Face } from './Table'
import './lobby.css'

const links = [
  ['home', 'Home', House],
  ['standings', 'Standings', ChartNoAxesColumn],
  ['activity', 'History', History],
  ['settings', 'Settings', Settings2],
]
export function usePage() {
  const current = () =>
    ['table', ...links.map(([key]) => key)].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'
  const [page, setPage] = useState(current)
  useEffect(() => {
    const change = () => setPage(current())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return [
    page,
    (name) => {
      location.hash = name
      setPage(name)
    },
  ]
}

export function usePrefs() {
  const [prefs, set] = useState(() => {
    let stored = {}
    try {
      stored = JSON.parse(localStorage.getItem('allInOptions')) || {}
    } catch {}
    return {
      left: false,
      large: false,
      es: false,
      locale: 'en-US',
      fixed: false,
      shot: 0,
      handoff: false,
      four: false,
      twoTap: false,
      quiet: false,
      contrast: false,
      seats: false,
      awake: false,
      avatars: true,
      instant: false,
      haptics: true,
      guardAllIn: false,
      showDepth: false,
      ...stored,
      depth: depths.includes(stored.depth) ? stored.depth : 100,
      holdTime: [320, 480, 750].includes(stored.holdTime) ? stored.holdTime : 480,
    }
  })
  function change(key, value = !prefs[key]) {
    const next = { ...prefs, [key]: value }
    set(next)
    try {
      localStorage.setItem('allInOptions', JSON.stringify(next))
    } catch {}
  }
  return [prefs, change]
}
export function useAwake(active, notify) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let handle,
      closed = false
    async function request() {
      if (document.hidden || closed) return
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (closed) lock.release()
        else handle = lock
      } catch {
        notify('This device could not keep the screen awake.')
      }
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      closed = true
      handle?.release()
      document.removeEventListener('visibilitychange', request)
    }
  }, [active])
}
function Setting({ title, checked, change, detail }) {
  return (
    <button role="switch" aria-label={title} aria-checked={checked} onClick={change} className="pref">
      <span>
        {title}
        <small>{detail}</small>
      </span>
      <i />
    </button>
  )
}
function Settings({ t, prefs, change, enabled, toggle, open, install }) {
  const [volume, setVolume] = useState(level)
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone
  const local = location.protocol === 'file:'
  function choices(title, key, values, labels, detail) {
    return (
      <div className="pref choiceSetting">
        <span>
          {title}
          <small>{detail}</small>
        </span>
        <div className="blindPresets" role="group" aria-label={title}>
          {values.map((value, i) => (
            <button
              key={value}
              aria-pressed={prefs[key] === value}
              onClick={() => {
                change(key, value)
                sound('select')
              }}
            >
              {labels[i]}
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <>
      <Status t={t} />
      <button className="pref surfaceBox" onClick={() => open('vault')}>
        <span>
          Games &amp; backups<small>Archives, restore, privacy and help</small>
        </span>
        <ChevronRight />
      </button>
      <div className="roomLabel">Game setup</div>
      <div className="surfaceBox">
        {choices(
          'Starting depth',
          'depth',
          depths,
          depths.map((n) => n + ' BB'),
          'Target big blinds per stack in new games. Lower values make play faster.',
        )}
        <Setting
          title="Show stack depth"
          checked={prefs.showDepth}
          change={() => change('showDepth')}
          detail="Show the current player’s stack in big blinds too"
        />
      </div>
      <div className="roomLabel">Betting controls</div>
      <div className="surfaceBox">
        {choices(
          'Hold duration',
          'holdTime',
          [320, 480, 750],
          ['0.32s', '0.48s', '0.75s'],
          'Fill the button, then release. Slide away to cancel.',
        )}
        <Setting
          title="Confirm by tap"
          checked={prefs.twoTap}
          change={() => change('twoTap')}
          detail="Tap an action and confirm without a timer. Swipes prepare a bet."
        />
        <button className="pref" onClick={() => open('practice')}>
          <span>
            Try the controls<small>Practice with play chips</small>
          </span>
          <ChevronRight />
        </button>
        <Setting
          title="Protect all in"
          checked={prefs.guardAllIn}
          change={() => change('guardAllIn')}
          detail="Prepare an all-in before committing."
        />
      </div>
      <div className="roomLabel">Sound &amp; feedback</div>
      <div className="surfaceBox">
        <Setting
          title="Sound effects"
          checked={enabled}
          change={toggle}
          detail="Chip clicks, card flips and payouts"
        />
        {enabled && (
          <label className="volume">
            Volume
            <input
              type="range"
              min="1"
              max="100"
              aria-label="Effects volume"
              value={volume}
              onChange={(e) => {
                setVolume(+e.target.value)
                setLevel(+e.target.value)
              }}
              onPointerUp={() => sound('select')}
              onKeyUp={() => sound('select')}
            />
            <output>{volume}%</output>
          </label>
        )}
        {enabled && (
          <>
            <Setting
              title="Quiet table"
              checked={prefs.quiet}
              change={() => change('quiet')}
              detail="Softer actions with fewer incidental clicks"
            />
            <div className="soundBoard">
              {[
                ['Chip', 'chip2'],
                ['Call', 'land'],
                ['Raise', 'raiseLand'],
                ['Win', 'rake'],
              ].map(([name, key]) => (
                <button key={key} onClick={() => sound(key, true)}>
                  {name}
                </button>
              ))}
            </div>
          </>
        )}
        {navigator.vibrate && (
          <Setting
            title="Haptic feedback"
            checked={prefs.haptics}
            change={() => change('haptics')}
            detail="Vibrate on chip pushes, actions and payouts"
          />
        )}
      </div>
      <div className="roomLabel">At the table</div>
      <div className="surfaceBox">
        <Setting
          title="Left-handed actions"
          checked={prefs.left}
          change={() => change('left')}
          detail="Move Raise to the left and Fold to the right"
        />
        <Setting
          title="Larger amounts"
          checked={prefs.large}
          change={() => change('large')}
          detail="Boost the pot, stack and price on your turn"
        />
        <Setting
          title="Acciones en español"
          checked={prefs.es}
          change={() => change('es')}
          detail="Spanish turn prompts and betting buttons. Menus stay in English."
        />
        {choices(
          'Number format',
          'locale',
          ['en-US', 'en-IN', 'de-DE', 'fr-FR'],
          ['123,456', '1,23,456', '123.456', '123 456'],
          'Amounts are always whole chips',
        )}
        <Setting
          title="Four-color suits"
          checked={prefs.four}
          change={() => change('four')}
          detail="Blue diamonds and green clubs with suit symbols"
        />
        <Setting
          title="High contrast"
          checked={prefs.contrast}
          change={() => change('contrast')}
          detail="Brighter text and stronger outlines"
        />
        <Setting
          title="Show avatars"
          checked={prefs.avatars}
          change={() => {
            change('avatars')
            sound('select')
          }}
          detail="Player portraits at the table and in lists"
        />
        <Setting
          title="Pass the phone"
          checked={prefs.handoff}
          change={() => change('handoff')}
          detail="Emphasize the next player by name after each turn"
        />
        <Setting
          title="Show other seats"
          checked={prefs.seats}
          change={() => change('seats')}
          detail="Display opponents around the pot on phones"
        />
        <Setting
          title="Quick turns"
          checked={prefs.instant}
          change={() => change('instant')}
          detail="Skip chip, action and payout animations"
        />
        {navigator.wakeLock && (
          <Setting
            title="Keep screen awake"
            checked={prefs.awake}
            change={() => change('awake')}
            detail="Only while the table is open"
          />
        )}
      </div>
      <div className="roomLabel">Learn to play</div>
      <div className="surfaceBox">
        <button className="pref" onClick={() => open('rules')}>
          <span>
            How to play<small>Betting, gestures and payouts</small>
          </span>
          <BookOpen size={20} />
        </button>
        <button className="pref" onClick={() => open('ranks')}>
          <span>
            Hand rankings<small>From royal flush to high card</small>
          </span>
          <Layers size={20} />
        </button>
      </div>
      <section className="surfaceBox addApp">
        <h3>{installed ? 'Installed on this device' : 'Add All In to your home screen'}</h3>
        <p>
          {installed
            ? 'Check offline readiness above before disconnecting.'
            : local
              ? 'Open the hosted site to install. This file also works offline.'
              : /iPhone|iPad/.test(navigator.userAgent)
                ? 'In Safari, tap Share → Add to Home Screen → Open as Web App. Open once online.'
                : 'Choose Install app or Add to Home Screen from your browser menu. Open once online.'}
        </p>
        {install && !installed && (
          <button className="secondary" onClick={install}>
            <Download size={18} />
            Install app
          </button>
        )}
        {local && (
          <a href="https://vishnuu-kr.github.io/All-in/">
            Open hosted app <SquareArrowOutUpRight size={14} />
          </a>
        )}
      </section>
    </>
  )
}

function logText(rows) {
  return rows
    .map((l) => '#' + l.hand + ' · ' + (l.counter ? 'Chip counter' : streets[l.street]) + ' · ' + l.text)
    .join('\n')
}
function exportLog(rows, hand) {
  const txt = logText(rows)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }))
  a.download = hand ? 'all-in-hand-' + hand + '.txt' : 'all-in-hand-history.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function Activity({ game, t }) {
  const [filter, setFilter] = useState('')
  const rows = game.log.filter((row) => !filter || row.hand === Number(filter))
  const [limit, more] = useState(60)
  if (!filter) rows.reverse()
  return (
    <>
      <details className="reviewHands">
        <summary>Replay &amp; bookmarks</summary>
        <Replay game={game} t={t} />
      </details>
      <div className="activityTop">
        <select
          aria-label="Filter by hand"
          value={filter}
          onChange={(e) => {
            more(60)
            setFilter(e.target.value)
          }}
        >
          <option value="">All hands</option>
          {Array.from({ length: game.hand }, (_, i) => (
            <option key={i} value={game.hand - i}>
              Hand #{game.hand - i} {game.marked?.includes(game.hand - i) ? '★' : ''}
            </option>
          ))}
        </select>
        <button className="secondary" onClick={() => exportLog(filter ? rows : game.log, filter)}>
          <Download size={16} />
          {filter ? 'Export hand' : 'Export log'}
        </button>
      </div>
      <p className="caption">
        {filter ? 'In play order' : 'Latest first'} · Text exports omit private cards.
      </p>
      <details className="reviewHands">
        <summary>Preview export</summary>
        <pre className="exportPreview">{logText(filter ? rows : game.log)}</pre>
      </details>
      <div className="surfaceBox timeline">
        {rows.slice(0, limit).map((entry, i) => (
          <React.Fragment key={i}>
            {(entry.hand !== rows[i - 1]?.hand || entry.street !== rows[i - 1]?.street) && (
              <div className="roomLabel">
                Hand #{entry.hand} · {entry.counter ? 'Chip counter' : streets[entry.street]}
              </div>
            )}
            <div className="activityRow" data-win={entry.text.includes(' wins ')}>
              <span>{entry.text}</span>
              {entry.at && (
                <small>
                  {new Date(entry.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                </small>
              )}
            </div>
          </React.Fragment>
        ))}
      </div>
      {limit < rows.length && (
        <button className="secondary wide" onClick={() => more(limit + 60)}>
          Show more actions
        </button>
      )}
    </>
  )
}
function Standings({ game }) {
  const [closed, set] = useState(false)
  const seats = game.players
    .map((p, i) => ({ ...p, i, stack: p.stack + (closed ? p.paid : 0) }))
    .sort((a, b) => b.stack - a.stack)
  seats.forEach((p, i) => {
    p.rank = seats[i - 1]?.stack === p.stack ? seats[i - 1].rank : i + 1
    p.net = p.stack + (closed ? 0 : p.paid) + (p.withdrawn || 0) - p.buyIn
  })
  return (
    <>
      <div className="totals">
        {[
          ['Hand', game.hand],
          ['Players', seats.length],
          ['In pot', sum(seats, 'paid')],
        ].map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{fmt(n)}</b>
          </div>
        ))}
      </div>
      <div className="roomLabel">Chip standings</div>
      <div className="soundBoard splitOption">
        <button aria-pressed={!closed} onClick={() => set(false)}>
          Available
        </button>
        <button aria-pressed={closed} onClick={() => set(true)}>
          After last hand
        </button>
      </div>
      <div className="surfaceBox scoreboard">
        {seats.map((p) => (
          <div className="rankRow" key={p.i}>
            <small>{p.rank}</small>
            <Face p={p} />
            <span>
              {p.name}
              <span className="stackTrack" aria-hidden="true">
                <i style={{ width: (100 * p.stack) / Math.max(1, seats[0].stack) + '%' }} />
              </span>
              <small>
                {p.left ? 'Left · ' + fmt(p.withdrawn) + ' chips · ' : p.away ? 'Sitting out · ' : ''}
                {p.handsWon || 0} {p.handsWon === 1 ? 'hand' : 'hands'} won
              </small>
            </span>
            <b>
              {fmt(p.stack)}
              {p.buyIn != null && (
                <small data-loss={p.net < 0}>
                  {p.net === 0 ? 'Even' : (p.net > 0 ? '+' : '') + fmt(p.net)}
                </small>
              )}
            </b>
          </div>
        ))}
      </div>
      <p>
        {closed ? 'Stacks include each player’s current contribution.' : 'Stacks exclude chips in the pot.'}{' '}
        Gain or loss counts completed hands only and excludes rebuys. Tied winners each get a win.
      </p>
    </>
  )
}
export function Lobby({ page, go, t, open, enabled, toggle, prefs, change, install, play }) {
  const g = t.game
  const home = page === 'home',
    saved = t.saved
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  const title = links.find(([key]) => key === page)?.[1]
  return (
    <div className={'lobby ' + (home ? 'landing' : 'subpage')}>
      <header>
        <button className="brand" onClick={() => go('home')}>
          <img src={asset('/mark.svg')} alt="" />
          All In
        </button>
        <nav>
          <button className="icon" aria-label={enabled ? 'Mute sounds' : 'Enable sounds'} onClick={toggle}>
            {enabled ? <Volume2 /> : <VolumeX />}
          </button>
          <button className="icon" aria-label="How to play" onClick={() => open('rules')}>
            <CircleHelp />
          </button>
        </nav>
      </header>
      {home ? (
        <main className="welcome">
          <div className="showpiece">
            <div className="heroArc" aria-hidden="true">
              <span>♠</span>
            </div>
            <img src={asset('/hero.webp')} alt="Stacks of colored poker chips" />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <section>
            <div className="kicker">
              {t.storageWarning || (saved ? modes[g.rules?.mode || 'holdem'] : 'Pass & play poker')}
            </div>
            {saved ? (
              <h1>
                Back to
                <br />
                <em>the table.</em>
              </h1>
            ) : (
              <h1>
                Real cards.
                <br />
                <em>Virtual chips.</em>
              </h1>
            )}
            {saved ? (
              <div className="resumeLine">
                <Users size={16} />
                {g.players.length} players <span /> Hand #{g.hand} <span />
                {g.phase === 'counter'
                  ? 'Counter'
                  : g.phase === 'done'
                    ? 'Complete'
                    : g.phase === 'showdown'
                      ? 'Showdown'
                      : streets[g.street]}
              </div>
            ) : (
              <p>Deal real cards and pass one phone to bet.</p>
            )}
            <div className="launchMeta">
              <span className={t.offline.ready ? 'lit' : ''}>
                {t.offline.ready ? 'Ready offline' : 'Local play'}
              </span>
              {saved && g.turn >= 0
                ? ' · ' + g.players[g.turn].name + ' to act'
                : saved
                  ? ' · Saved on this device'
                  : ' · No account needed'}
            </div>
            <div className="startButtons">
              <button className="primary" onClick={saved ? play : () => open('setup')}>
                {saved ? 'Resume game' : 'New game'}
                <ArrowRight size={21} />
              </button>
              <button className="secondary" onClick={saved ? () => open('setup') : play}>
                {saved ? (
                  <>
                    <Plus size={18} />
                    New game
                  </>
                ) : (
                  <>
                    Quick play{' '}
                    <span>
                      · 6 seats · {fmt(stakesFor(10000, prefs.depth).small)}/
                      {fmt(stakesFor(10000, prefs.depth).big)}
                    </span>
                  </>
                )}
              </button>
            </div>
          </section>
        </main>
      ) : (
        <main key={page} className="lobbyPage">
          <div className="roomLabel">
            {page === 'settings' ? 'All In' : saved ? 'Current session' : 'Your table'}
          </div>
          <div className="pageTitle">
            <h1>{title}</h1>
            {saved && (
              <button className="secondary" onClick={play}>
                Table <ArrowRight size={17} />
              </button>
            )}
          </div>
          {page === 'activity' && (
            <button className="pref surfaceBox" onClick={() => open('vault')}>
              <span>
                Games &amp; backups<small>Browse archives or restore a session</small>
              </span>
              <ChevronRight />
            </button>
          )}
          {page === 'settings' ? (
            <Settings {...{ t, prefs, change, enabled, toggle, open, install }} />
          ) : !saved ? (
            <section className="empty surfaceBox">
              {page === 'activity' ? <History /> : <Trophy />}
              <h2>{page === 'activity' ? 'No hands played yet' : 'No players seated yet'}</h2>
              <p>
                {page === 'activity'
                  ? 'Review each betting round and export your hand history here.'
                  : 'Track chip balances, rebuys and wins for your current game.'}
              </p>
              <button className="primary" onClick={() => open('setup')}>
                New game <ChevronRight />
              </button>
            </section>
          ) : page === 'activity' ? (
            <Activity game={g} t={t} />
          ) : (
            <Standings game={g} />
          )}
        </main>
      )}
      <nav className="tabs" aria-label="Navigation">
        {links.map(([key, label, Icon]) => (
          <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
            <Icon size={20} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
