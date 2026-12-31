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
function Settings({ prefs, change, enabled, toggle, open, install }) {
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
          ['Quick', 'Standard', 'Long'],
          'Hold for ' + prefs.holdTime / 1000 + ' seconds to commit an action.',
        )}
        <Setting
          title="Protect all in"
          checked={prefs.guardAllIn}
          change={() => change('guardAllIn')}
          detail="Taps and swipes prepare an all-in bet. Hold to commit it."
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
          title="Show avatars"
          checked={prefs.avatars}
          change={() => {
            change('avatars')
            sound('select')
          }}
          detail="Player portraits at the table and in lists"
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
            ? 'Your table is saved locally. Open the app once online to cache it for offline play.'
            : local
              ? 'Open the hosted site to install. This file also works offline.'
              : 'On iPhone, open in Safari and choose Share → Add to Home Screen. On Android, choose Install app in your browser menu. Open it once online before playing offline.'}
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

function exportLog(rows, hand) {
  const txt = rows.map((l) => '#' + l.hand + ' · ' + streets[l.street] + ' · ' + l.text).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }))
  a.download = hand ? 'all-in-hand-' + hand + '.txt' : 'all-in-hand-history.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function Activity({ game }) {
  const [filter, setFilter] = useState('')
  const rows = game.log.filter((row) => !filter || row.hand === Number(filter))
  if (!filter) rows.reverse()
  return (
    <>
      <div className="activityTop">
        <select aria-label="Filter by hand" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All hands</option>
          {Array.from({ length: game.hand }, (_, i) => (
            <option key={i} value={game.hand - i}>
              Hand #{game.hand - i}
            </option>
          ))}
        </select>
        <button className="secondary" onClick={() => exportLog(filter ? rows : game.log, filter)}>
          <Download size={16} />
          {filter ? 'Export hand' : 'Export log'}
        </button>
      </div>
      <div className="surfaceBox timeline">
        {rows.map((entry, i) => (
          <React.Fragment key={i}>
            {(entry.hand !== rows[i - 1]?.hand || entry.street !== rows[i - 1]?.street) && (
              <div className="roomLabel">
                Hand #{entry.hand} · {streets[entry.street]}
              </div>
            )}
            <div className="activityRow" data-win={entry.text.includes(' wins ')}>
              <span>{entry.text}</span>
            </div>
          </React.Fragment>
        ))}
      </div>
    </>
  )
}
function Standings({ game }) {
  const seats = game.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.stack - a.stack)
  seats.forEach((p, i) => {
    p.rank = seats[i - 1]?.stack === p.stack ? seats[i - 1].rank : i + 1
    p.net = p.stack + p.paid - p.buyIn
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
        Stacks exclude chips in the pot. Gain or loss counts completed hands only and excludes rebuys. Tied
        winners each get a win.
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
              {t.storageWarning || (saved ? 'Saved on this device' : 'No-limit Texas Hold’em')}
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
                {g.phase === 'done' ? 'Complete' : g.phase === 'showdown' ? 'Showdown' : streets[g.street]}
              </div>
            ) : (
              <p>Deal your own cards and pass the phone to bet. Works offline.</p>
            )}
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
                    Quick play <span>· 6 players</span>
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
          {page === 'settings' ? (
            <Settings {...{ prefs, change, enabled, toggle, open, install }} />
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
            <Activity game={g} />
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
