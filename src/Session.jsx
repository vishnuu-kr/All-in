import React, { useState, useEffect } from 'react'
import {
  Archive,
  Bookmark,
  Download,
  FileUp,
  RotateCcw,
  ShieldCheck,
  Trash2,
  WifiOff,
  Undo2,
  Redo2,
} from 'lucide-react'
import { archiveList, backup, importBackup } from './vault'
import { build } from './offline'
import { format as fmt, move, sum, streets, funded, levelDue, levels, handLevels, modes } from './game'
import { Hold, PlaySettings } from './Gestures'
import { sound } from './sound'
const date = (n) =>
  n
    ? new Date(n).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Previous table'
export function Status({ t }) {
  const { ready, waiting } = t.offline
  return (
    <div className="statusCard">
      <div className="detailRow">
        <span className={'readyIcon ' + (ready ? 'verified' : '')}>
          {ready ? <ShieldCheck /> : <WifiOff />}
        </span>
        <div>
          <strong>{ready ? 'Ready offline' : 'Offline copy unverified'}</strong>
          <small>
            Build {build} · {t.storageWarning || (t.at ? 'Saved ' + date(t.at) : 'Local play')}
          </small>
        </div>
      </div>
      {!ready && (
        <p>
          Open the installed app online and reload to finish caching. Export a backup before changing
          browsers.
        </p>
      )}
      {waiting && (!t.saved || t.game.phase === 'done') && !t.storageWarning ? (
        <button className="secondary" onClick={waiting}>
          Apply update
        </button>
      ) : waiting ? (
        <p>Update ready after this hand.</p>
      ) : null}
    </div>
  )
}
function Preview({ g }) {
  return (
    <div className="detailBox">
      <small>
        {modes[g.rules?.mode || 'holdem']} · Hand #{g.hand} ·{' '}
        {g.phase === 'betting' ? streets[g.street] : g.phase}
      </small>
      <b>
        {g.players.length} players · {fmt(sum(g.players, 'stack') + sum(g.players, 'paid'))} chips
      </b>
      <p>{g.players.map((p) => p.name).join(' · ')}</p>
    </div>
  )
}
export function Vault({ t }) {
  const [items, set] = useState([]),
    [error, fail] = useState(''),
    [filter, search] = useState(''),
    [ask, confirm] = useState(null)
  const refresh = () =>
    archiveList()
      .then(set)
      .catch(() => fail('Archives unavailable on this device.'))
  useEffect(() => {
    refresh()
  }, [])
  async function read(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      confirm({ game: importBackup(await file.text()) })
      fail('')
    } catch {
      fail('Unable to verify this backup. Choose a valid All In JSON file.')
    }
  }
  if (ask)
    return (
      <>
        <h3>{ask.delete ? 'Delete this archive?' : ask.end ? 'End this session?' : 'Restore a copy?'}</h3>
        <Preview g={ask.game} />
        <p>
          {ask.delete
            ? 'This removes the selected archive permanently.'
            : ask.end
              ? 'The table will be archived. You can restore it at any time.'
              : t.saved
                ? 'Your current game will be archived before this copy opens.'
                : 'Your backup stays unchanged.'}
        </p>
        <div className="duoButtons">
          <button className="secondary" onClick={() => confirm(null)}>
            Cancel
          </button>
          <button
            className="primary"
            onClick={async () => {
              if (ask.delete) {
                try {
                  set(await archiveList(ask.id))
                  confirm(null)
                } catch {
                  confirm(null)
                  fail('Could not delete archive.')
                }
              } else t.replace(ask.end ? null : ask.game)
            }}
          >
            {ask.delete ? 'Delete' : ask.end ? 'Archive & end' : 'Restore'}
          </button>
        </div>
      </>
    )
  return (
    <>
      <Status t={t} />
      <p>
        Backups contain names, stacks, actions and any cards entered. Keep them private. Share a text recap
        instead for a card-free summary.
      </p>
      {t.saved && (
        <button className="row pick" aria-label="Save backup" onClick={t.backup}>
          <Download />
          Save backup <small className="push">JSON</small>
        </button>
      )}
      <label className="row pick importFile">
        <FileUp />
        Restore backup
        <input type="file" accept=".json,application/json" aria-label="Restore backup" onChange={read} />
      </label>
      {t.saved && (
        <button className="row pick" onClick={() => confirm({ game: t.game, end: true })}>
          <Archive />
          End & archive session
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {!!items.length && (
        <details className="clubFold">
          <summary>Games played on this device</summary>
          <p>Counts reflect archived sessions. Restored copies count separately.</p>
          {Object.entries(modes).map(([id, name]) => (
            <div className="splitLine" key={id}>
              {name}
              <b>{items.filter((a) => (a.game.rules?.mode || 'holdem') === id).length}</b>
            </div>
          ))}
        </details>
      )}
      <div className="roomLabel">Archives · {items.length}</div>
      {items.length ? (
        <input
          className="sessionInput"
          placeholder="Search by player or date"
          aria-label="Find an archive"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      ) : (
        <p>
          Starting another game archives your table here. Archives stay on this device until you delete them.
        </p>
      )}
      {items
        .filter((a) =>
          (date(a.at) + ' ' + a.game.players.map((p) => p.name).join(' '))
            .toLowerCase()
            .includes(filter.trim().toLowerCase()),
        )
        .map((a) => (
          <div key={a.id} className="archiveItem">
            <b>{date(a.at)}</b>
            <Preview g={a.game} />
            <div className="duoButtons">
              <button onClick={() => confirm(a)}>Restore</button>
              <button onClick={() => backup(a.game)}>Export</button>
              <button aria-label="Delete archive" onClick={() => confirm({ ...a, delete: true })}>
                <Trash2 size={17} />
              </button>
            </div>
            <details>
              <summary>Review hands</summary>
              <Replay game={a.game} />
            </details>
          </div>
        ))}
      <details>
        <summary>Privacy &amp; support</summary>
        <p>
          Play chips have no cash value. Games, settings and lineups stay in this browser. No player account
          or game analytics. Loading the website contacts GitHub Pages. Private browsing, clearing storage or
          uninstalling may erase saves.
        </p>
        <p>
          To erase games, end the session and delete the archives. Remove saved lineups in New game. Clear
          site data to remove all local settings as well. Backups you downloaded are separate.
        </p>
        <a href="https://github.com/vishnuu-kr/All-in/issues" target="_blank" rel="noreferrer">
          Report an issue on GitHub
        </a>
        <p>Include the build and device only. Keep private game files out of public issues.</p>
      </details>
    </>
  )
}
export function Corrections({ t, hide }) {
  const { game: g, prev } = t
  const [confirm, ask] = useState(false)
  const undoLabel = prev ? g.log.slice(prev.log.length)[0]?.text : ''
  const redoLabel = t.nextLabel
  return (
    <>
      {confirm ? (
        <>
          <h3>Return all contributions?</h3>
          <p>
            Hand #{g.hand} will close as a misdeal. The same dealer stays if available. Undo is available
            before the next deal.
          </p>
          {g.players
            .filter((p) => p.paid)
            .map((p) => (
              <div className="row" key={p.name}>
                {p.name}
                <b className="push">+{fmt(p.paid)}</b>
              </div>
            ))}
          <div className="duoButtons">
            <button onClick={() => ask(false)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                t.act({ type: 'void' })
                hide()
              }}
            >
              Void hand
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="roomLabel">Hand #{g.hand}</div>
          <p>Review the last 25 changes. A new action replaces the redo path.</p>
          <div className="detailBox">
            <small>Undo preview</small>
            <b>{undoLabel || 'No earlier action'}</b>
            {prev &&
              g.players.map((p, i) =>
                p.stack !== prev.players[i]?.stack ? (
                  <div className="splitLine" key={p.name}>
                    <span>{p.name}</span>
                    {fmt(p.stack)} → {prev.players[i] ? fmt(prev.players[i].stack) : 'removed'}
                  </div>
                ) : null,
              )}
          </div>
          <div className="duoButtons">
            <button disabled={!prev} onClick={t.undo}>
              <Undo2 size={16} />
              Undo
            </button>
            <button disabled={!t.canRedo} onClick={t.redo}>
              <Redo2 size={16} />
              Redo
            </button>
          </div>
          {redoLabel && <p>Redo · {redoLabel}</p>}
          {g.phase !== 'done' && (
            <button className="row pick" onClick={() => ask(true)}>
              <RotateCcw />
              Void misdeal
            </button>
          )}
          <button className="primary wide" onClick={hide}>
            Return to table
          </button>
        </>
      )}
    </>
  )
}
export function Host({ t }) {
  const g = t.game
  const [name, set] = useState(''),
    [amount, value] = useState('' + g.startingStack),
    [leaving, ask] = useState(-1)
  const live = g.phase !== 'done'
  const pending = g.scheduled || []
  const schedule = (change) => t.act(live ? { type: 'schedule', change } : change)
  const preview =
    !live && !pending.length && g.players.filter(funded).length >= 2 ? move(g, { type: 'next' }) : null
  const changes = pending.length ? (
    <div className="detailBox">
      <b>Pending for next hand</b>
      {pending.map((c, j) => (
        <div key={j} className="splitLine">
          <span>
            {c.name || g.players[c.i].name} ·{' '}
            {c.type === 'away' ? (g.players[c.i].away ? 'Return' : 'Sit out') : c.type}{' '}
            {c.amount && fmt(c.amount)}
          </span>
          <button
            aria-label={'Cancel change ' + (j + 1)}
            onClick={() => t.act({ type: 'schedule', remove: j })}
          >
            Cancel
          </button>
        </div>
      ))}
      {!live && (
        <button className="primary wide" onClick={() => t.act({ type: 'applySeats' })}>
          Apply changes
        </button>
      )}
    </div>
  ) : null
  if (pending.length && !live) return changes
  return (
    <>
      {changes}
      <details className="hostTools">
        <summary>Manage seats &amp; next deal</summary>
        <p>
          {live
            ? 'Schedule changes now, then review them after payout. Current bets stay in the pot.'
            : preview
              ? 'Next deal · ' +
                preview.players[preview.dealer].name +
                ' deals · SB ' +
                g.players[preview.sb].name +
                ' · BB ' +
                g.players[preview.bb].name
              : 'Two active stacks are needed to deal.'}
        </p>
        {g.players.map(
          (p, i) =>
            !p.left && (
              <div key={i} className="sessionSeat">
                <b>{p.name}</b>
                {leaving === i ? (
                  <>
                    <p>
                      Remove {live ? 'this player’s final stack' : fmt(p.stack) + ' chips'}? This seat stays
                      in the records.
                    </p>
                    <div className="duoButtons">
                      <button onClick={() => ask(-1)}>Cancel</button>
                      <button
                        onClick={() => {
                          schedule({ type: 'leave', i })
                          ask(-1)
                        }}
                      >
                        Confirm exit
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="duoButtons">
                    <button onClick={() => schedule({ type: 'away', i })}>
                      {p.away ? 'Return' : 'Sit out'}
                    </button>
                    <button onClick={() => ask(i)}>Leave</button>
                  </div>
                )}
              </div>
            ),
        )}
        {live && (
          <div className="sessionSeat">
            <div className="roomLabel">Schedule top-up</div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                schedule({ type: 'rebuy', i: +f.get('seat'), amount: +f.get('amount') })
              }}
              className="joinSeat"
            >
              <select aria-label="Top-up player" name="seat">
                {g.players.map(
                  (p, i) =>
                    !p.left && (
                      <option
                        value={i}
                        key={i}
                        disabled={!!g.rules?.rebuys && (p.rebuys || 0) >= g.rules.rebuys}
                      >
                        {p.name}
                        {!!g.rules?.rebuys && ' · ' + (p.rebuys || 0) + '/' + g.rules.rebuys}
                      </option>
                    ),
                )}
              </select>
              <input
                aria-label="Top-up amount"
                name="amount"
                inputMode="numeric"
                pattern="[0-9]+"
                required
                defaultValue={g.startingStack}
              />
              <button className="secondary">Queue</button>
            </form>
          </div>
        )}
        <div className="roomLabel">Late arrival</div>
        <div className="joinSeat">
          <input
            placeholder="Player name"
            aria-label="New player name"
            maxLength="22"
            value={name}
            onChange={(e) => set(e.target.value)}
          />
          <input
            aria-label="New player stack"
            inputMode="numeric"
            value={amount}
            onChange={(e) => value(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <button
          className="secondary wide"
          disabled={!name.trim() || !+amount}
          onClick={() => {
            schedule({ type: 'join', name: name.trim(), amount: +amount })
            set('')
          }}
        >
          Add to next hand
        </button>
      </details>
    </>
  )
}
export function Replay({ game, t }) {
  const [hand, select] = useState(game.hand),
    [step, jump] = useState(null)
  const rows = game.log.filter((l) => l.hand === hand)
  const n = Math.min(step ?? rows.length - 1, rows.length - 1)
  const row = rows[n]
  const marks = game.marked || []
  const prior = rows[n - 1]?.balances
  return (
    <div className="replay">
      <div className="splitLine">
        <select
          aria-label="Replay hand"
          value={hand}
          onChange={(e) => {
            select(+e.target.value)
            jump(null)
          }}
        >
          {Array.from({ length: game.hand }, (_, i) => game.hand - i).map((h) => (
            <option key={h} value={h}>
              {marks.includes(h) ? '★ ' : ''}Hand #{h}
            </option>
          ))}
        </select>
        {t && (
          <button
            aria-label="Bookmark hand"
            aria-pressed={marks.includes(hand)}
            onClick={() => t.bookmark(hand)}
          >
            <Bookmark size={18} fill={marks.includes(hand) ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>
      {row && (
        <>
          <div className="roomLabel">
            {game.phase === 'counter' ? 'Pot ' + row.hand : streets[row.street]} · {n + 1} / {rows.length}
          </div>
          <b>{row.text}</b>
          <input
            type="range"
            aria-label="Replay action"
            min={0}
            max={rows.length - 1}
            value={n}
            onChange={(e) => jump(+e.target.value)}
          />
          {row.balances?.map((v, i) => (
            <div key={i} className="splitLine">
              <span>{game.players[i]?.name}</span>
              <span>
                {prior && prior[i] !== v && prior[i] != null ? (
                  <small>
                    {v > prior[i] ? '+' : ''}
                    {fmt(v - prior[i])} ·{' '}
                  </small>
                ) : null}
                {fmt(v)}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
export function Practice({ prefs }) {
  const [step, set] = useState(0)
  return (
    <PlaySettings.Provider value={prefs}>
      <div className="lessonPad">
        <div className="roomLabel">Practice · No chips at risk</div>
        <p role="status">
          {
            [
              'Mia bets 10. Tap the chip to prepare a 25 payment.',
              'Call 10 + raise 15. ' +
                (prefs.twoTap
                  ? 'Tap to review, cancel once, then confirm.'
                  : 'Hold until filled, then release. Slide off to cancel.') +
                '',
              'Alex matches. You both play the board. Split the 50-chip pot equally.',
              '25 each. The table is balanced.',
            ][step]
          }
        </p>
        {step === 0 ? (
          <button
            className="sampleChip"
            onClick={() => {
              sound('chip1')
              set(1)
            }}
          >
            25
          </button>
        ) : step === 1 ? (
          <div className="actions">
            <Hold
              className="primary"
              label="Practice raise"
              onCommit={() => {
                sound('raise')
                set(2)
              }}
            >
              Pay 25
            </Hold>
          </div>
        ) : (
          <button
            className="secondary wide"
            onClick={() => {
              sound('select')
              set(step === 2 ? 3 : 0)
            }}
          >
            {step === 2 ? 'Split · 25 each' : 'Try again'}
          </button>
        )}
      </div>
    </PlaySettings.Provider>
  )
}
export function LevelTime({ clock }) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    if (clock.hands || clock.paused != null || clock.queued) return
    tick(Date.now())
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [clock])
  const seconds = Math.max(0, Math.ceil((clock.paused ?? clock.deadline - now) / 1000))
  if (levelDue(clock, now)) return <>Next ↑</>
  if (clock.hands)
    return (
      <>
        {clock.paused != null ? 'Ⅱ ' : ''}
        {clock.left} {clock.left === 1 ? 'hand' : 'hands'}
      </>
    )
  return (
    <>
      {clock.paused != null ? 'Ⅱ ' : ''}
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </>
  )
}
export function ClockPanel({ t }) {
  const { clock, small, big } = t.game
  return (
    <>
      <div className="detailBox">
        <small>
          {clock
            ? 'Level ' + clock.level + ' · ' + (clock.hands ? clock.hands + ' hands' : clock.minutes + ' min')
            : 'Fixed blinds'}{' '}
          · {fmt(small)} / {fmt(big)}
        </small>
        {clock && (
          <>
            <h2 className="countdown">
              <LevelTime clock={clock} />
            </h2>
            <p>
              {big <= 499999999 ? 'Next level · ' + fmt(small * 2) + ' / ' + fmt(big * 2) : 'Maximum level'}
            </p>
          </>
        )}
      </div>
      {clock && (
        <div className="duoButtons">
          <button disabled={!!clock.queued} onClick={() => t.act({ type: 'clock' })}>
            {clock.paused != null ? 'Resume' : 'Pause'}
          </button>
          <button
            disabled={!clock.queued && big > 499999999}
            onClick={() => t.act({ type: 'clock', advance: !clock.queued, cancelAdvance: !!clock.queued })}
          >
            {clock.queued ? 'Cancel increase' : 'Level up next hand'}
          </button>
        </div>
      )}
      <p>
        When the countdown ends, blinds double on the next deal. Only one level advances at a time. Choosing a
        duration restarts the countdown.
      </p>
      <div className="soundBoard">
        {levels.map((n) => (
          <button
            key={n}
            aria-pressed={clock?.minutes === n}
            onClick={() => t.act({ type: 'clock', minutes: n })}
          >
            {n}m
          </button>
        ))}
      </div>
      <p>
        Or count hands. The current hand counts when started during play. The countdown shows deals left
        before blinds rise.
      </p>
      <div className="soundBoard">
        {handLevels.map((n) => (
          <button
            key={n}
            aria-pressed={clock?.hands === n}
            aria-label={n + ' hands'}
            onClick={() => t.act({ type: 'clock', hands: n })}
          >
            {n}
          </button>
        ))}
      </div>
      {clock && (
        <button className="secondary wide" onClick={() => t.act({ type: 'clock', minutes: 0 })}>
          Keep current blinds
        </button>
      )}
    </>
  )
}
