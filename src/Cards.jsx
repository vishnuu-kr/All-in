import React, { useState, useRef, useLayoutEffect } from 'react'
import { ChevronRight, Crown, Delete, Pencil, Trophy } from 'lucide-react'
import { categories, contenders, ranks, resolveCards, suits } from './hands'
import { format as fmt, potShares } from './game'
import { sound } from './sound'
import './cards.css'

const symbols = { s: '♠', h: '♥', d: '♦', c: '♣' }
const suitNames = { s: 'Spades', h: 'Hearts', d: 'Diamonds', c: 'Clubs' }
const face = (rank) => (rank === 'T' ? '10' : rank)
const describe = (card) => face(card[0]) + ' of ' + suitNames[card[1]]
export function Card({ card, lit = false }) {
  if (!card) return <span className="playing emptyCard">+</span>
  const [rank, suit] = card
  return (
    <span className={'playing ' + (lit ? 'lit' : '')} data-suit={suit} role="img" aria-label={describe(card)}>
      <b>{face(rank)}</b>
      <span>{symbols[suit]}</span>
    </span>
  )
}
function Line({ cards, highlight = [] }) {
  return (
    <div className="cardLine">
      {cards.map((card, i) => (
        <Card key={i} card={card} lit={highlight.includes(card)} />
      ))}
    </div>
  )
}

function Reason({ game, report, index }) {
  const pot = game.pots[index],
    ids = report.winners[index]
  const rank = (n) => face(ranks[n - 2])
  const top = report.hands[ids[0]]
  const remainder = pot.amount % ids.length
  const odd = potShares(game, pot, ids)
    .slice(0, remainder)
    .map((s) => game.players[s.i].name)
  return (
    <details className="reason">
      <summary>Why this result?</summary>
      {ids.length > 1 && <p>These players share the same best five-card rank. Suits do not break a tie.</p>}
      {pot.eligible.length === 1 && <p>Only one eligible player contributed to this pot.</p>}
      {!!odd.length && <p>Odd chips go to {odd.join(', ')} first, starting left of the dealer.</p>}
      {pot.eligible
        .filter((i) => !ids.includes(i))
        .map((i) => {
          const other = report.hands[i]
          const pos = top.score.findIndex((value, j) => value !== other.score[j])
          return (
            <p key={i}>
              Against {game.players[i].name} ·{' '}
              {pos === 0
                ? top.name + ' beats ' + other.name.toLowerCase()
                : top.name +
                  ' wins at the first different rank, ' +
                  rank(top.score[pos]) +
                  ' over ' +
                  rank(other.score[pos])}
              .
            </p>
          )
        })}
    </details>
  )
}
export function CardReport({ game, report }) {
  return (
    <div className="cardReport">
      {report.winners.map((ids, j) => (
        <section key={j} className="bestCards">
          <div className="cardLabel">
            <Crown size={17} /> {j ? 'Side pot ' + j : 'Main pot'} · {fmt(game.pots[j].amount)}{' '}
            {ids.length > 1 ? ' · Split' : ''}
          </div>
          {potShares(game, game.pots[j], ids).map(({ i, amount }) => (
            <div key={i}>
              <h3>
                {game.players[i].name} · +{fmt(amount)}
              </h3>
              <span>{report.hands[i].name}</span>
              <Line cards={report.hands[i].cards} highlight={report.hands[i].hole} />
            </div>
          ))}
          <Reason game={game} report={report} index={j} />
        </section>
      ))}
      <div className="cardLabel">Community cards</div>
      <Line cards={report.board} highlight={report.hands[report.winners[0][0]].cards} />
      {contenders(game.pots).map((i) => (
        <div className="compareHand" key={i}>
          <Line cards={report.hands[i].hole} highlight={report.hands[i].cards} />
          <div>
            <strong>{game.players[i].name}</strong>
            <small>{report.hands[i].name}</small>
          </div>
          {report.winners.some((ids) => ids.includes(i)) && <Trophy size={17} />}
        </div>
      ))}
    </div>
  )
}

export function CardPicker({ t, hide }) {
  const game = t.game
  const players = contenders(game.pots)
  const count = 5 + 2 * players.length
  const cards = game.draftCards || Array(count).fill(null)
  const [cursor, setCursor] = useState(() => Math.max(0, cards.indexOf(null)))
  const [suit, setSuit] = useState('s')
  const [report, setReport] = useState(null)
  const group = useRef(null)
  const left = cards.filter((c) => !c).length
  const activeName = cursor < 5 ? 'Board' : game.players[players[Math.floor((cursor - 5) / 2)]].name
  useLayoutEffect(() => {
    const list = group.current
    if (!list) return
    const row = list.querySelector('[aria-pressed=true]')?.parentElement
    if (row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2
  }, [cursor, report])
  if (count > 52)
    return (
      <p>
        A 52-card deck fits five board cards and up to 23 live pairs. Use manual selection for this showdown.
      </p>
    )
  if (report)
    return (
      <>
        <button className="editCards" onClick={() => setReport(null)}>
          <Pencil size={15} /> Edit cards
        </button>
        <CardReport game={game} report={report} />
        <button
          className="secondary wide"
          onClick={() => {
            t.draftCards(Array(count).fill(null))
            setCursor(0)
            setReport(null)
          }}
        >
          Clear private cards &amp; board
        </button>
        <footer>
          <button
            className="primary"
            onClick={() => {
              t.act({ type: 'award', cards })
              hide()
            }}
          >
            Award chips <ChevronRight size={18} />
          </button>
        </footer>
      </>
    )
  function selectCard(card) {
    const next = cards.slice()
    next[cursor] = card
    t.draftCards(next)
    if (card) {
      const empty = next.indexOf(null, cursor + 1)
      const nextIndex = empty < 0 ? next.indexOf(null) : empty
      if (nextIndex >= 0) setCursor(nextIndex)
      sound('flip')
    } else sound('remove')
  }
  function slot(index) {
    const card = cards[index]
    return (
      <button
        key={index}
        aria-label={
          (index < 5
            ? 'Board ' + (index + 1)
            : game.players[players[Math.floor((index - 5) / 2)]].name + ' card ' + (((index - 5) % 2) + 1)) +
          (card ? ', ' + describe(card) : '')
        }
        aria-pressed={cursor === index}
        onClick={() => {
          setCursor(index)
          if (card) setSuit(card[1])
        }}
      >
        <Card card={card} />
      </button>
    )
  }
  return (
    <div className="cardPicker">
      <div className="cardLabel">
        Community cards{' '}
        <span>
          {count - left} / {count}
        </span>
      </div>
      <div className="cardSlots">{[0, 1, 2, 3, 4].map(slot)}</div>
      <div className="handsList" ref={group}>
        {players.map((id, i) => (
          <div className="holeRow" key={id}>
            <strong>{game.players[id].name}</strong>
            {slot(5 + 2 * i)}
            {slot(6 + 2 * i)}
          </div>
        ))}
      </div>
      <div className="deckPanel">
        <div className="cardLabel">
          <strong>{activeName}</strong> ·{' '}
          {cursor < 5 ? 'Card ' + (cursor + 1) + ' of 5' : 'Card ' + (((cursor - 5) % 2) + 1) + ' of 2'}
        </div>
        <div className="suitTabs">
          {[...suits].map((s) => (
            <button
              key={s}
              aria-label={suitNames[s]}
              aria-pressed={s === suit}
              data-suit={s}
              onClick={() => {
                setSuit(s)
                sound('press')
              }}
            >
              {symbols[s]}
            </button>
          ))}
        </div>
        <div className="deckRanks">
          {[...ranks].reverse().map((r) => {
            const card = r + suit
            return (
              <button
                key={card}
                disabled={cards.includes(card)}
                aria-label={describe(card)}
                onClick={() => selectCard(card)}
              >
                {face(r)}
              </button>
            )
          })}
          <button aria-label="Clear selected card" disabled={!cards[cursor]} onClick={() => selectCard(null)}>
            <Delete size={19} />
          </button>
        </div>
        <button
          className="wide primary"
          disabled={!!left}
          onClick={(e) => {
            setReport(resolveCards(game.pots, cards))
            e.currentTarget.closest('.sheet').scrollTop = 0
            sound('select')
          }}
        >
          {left ? left + ' card' + (left === 1 ? '' : 's') + ' left' : 'Show winner'}{' '}
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  )
}

const examples = [
  ['As Ks Qs Js Ts', 'Ace through ten, all in one suit.'],
  ['9h 8h 7h 6h 5h', 'Five consecutive cards in one suit.'],
  ['Qc Qh Qd Qs 2s', 'Four of the same rank.'],
  ['Jh Jc Js 8d 8s', 'Three of a kind plus a pair.'],
  ['Ad Jd 8d 5d 3d', 'Five cards in one suit.'],
  ['5c 4h 3s 2d Ah', 'Five consecutive ranks. An ace can play low.'],
  ['8s 8h 8d Kc 4s', 'Three cards of the same rank.'],
  ['Ks Kd 7c 7h 2s', 'Two distinct pairs.'],
  ['Ah Ad Js 7c 4s', 'Two cards of the same rank.'],
  ['As Qd 9h 6s 3c', 'Compare the highest card, then the next.'],
]
export function Ranks() {
  return (
    <div className="handGuide">
      <p>Strongest first. Compare the best five cards. Equal hands split the pot, regardless of suit.</p>
      {examples.map(([cards, detail], i) => (
        <section key={cards}>
          <h3>
            <span className="rankNo">{String(i + 1).padStart(2, '0')}</span>
            {categories.at(-1 - i)}
          </h3>
          <Line cards={cards.split(' ')} />
          <small>{detail}</small>
        </section>
      ))}
    </div>
  )
}

function Streets() {
  const [step, setStep] = useState(0)
  const streets = ['Pre-flop', 'Flop', 'Turn', 'River']
  return (
    <>
      <div className="lessonTable">
        <div className="cardLine">
          {['Qc', 'Jh', 'Ts', '4d', '2s'].map((card, i) =>
            i < [0, 3, 4, 5][step] ? <Card key={i} card={card} /> : <span key={i} className="lessonBack" />,
          )}
        </div>
        <Line cards={['As', 'Kd']} />
      </div>
      <div className="streetTabs">
        {streets.map((name, i) => (
          <button
            key={name}
            aria-pressed={step === i}
            onClick={() => {
              setStep(i)
              sound('flip')
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <p aria-live="polite">
        {
          [
            'Deal two private cards to each player. The app posts the small and big blinds. The player left of the big blind acts first.',
            'Deal three shared cards. Betting starts with the first live player left of the dealer.',
            'Deal a fourth shared card and bet again. In this example, the ace and king already make a straight with the queen, jack and ten.',
            'Deal the fifth shared card. After the final bets, compare the best five cards each player can make.',
          ][step]
        }
      </p>
      <p>
        Set up seats clockwise in New game. Tap D to choose the dealer. With two players, the dealer posts the
        small blind and acts first before the flop.
      </p>
    </>
  )
}
function ShowdownLesson() {
  const [answer, setAnswer] = useState('')
  return (
    <>
      <div className="lessonTable">
        <Line cards={['Kh', 'Kd', '8s', '5c', '2h']} />
        <div className="quiz">
          {[
            ['Alex', 'Ah', 'Qd'],
            ['Mia', 'As', 'Jc'],
          ].map(([name, a, b]) => (
            <button
              key={name}
              aria-pressed={answer === name}
              onClick={() => {
                setAnswer(name)
                sound('select')
              }}
            >
              <Line cards={[a, b]} />
              {name}
            </button>
          ))}
        </div>
      </div>
      <p aria-live="polite">
        {answer
          ? (answer === 'Alex' ? 'Correct. ' : 'Alex wins. ') +
            'Both play a pair of kings with an ace. Alex’s queen beats Mia’s jack as the next kicker.'
          : 'Who wins? Tap a player. Use the best five cards from the board and your two cards. You can play the board alone.'}
      </p>
      <p>
        At showdown, tap Choose winners and select Enter cards to calculate each pot. For a manual tie, select
        every tied player. The app splits odd chips clockwise from the dealer’s left. Only players who
        contributed to a side pot can win it.
      </p>
    </>
  )
}
export function Guide() {
  const [page, setPage] = useState(0)
  const tabs = ['Deal', 'Bet', 'Showdown', 'Hands']
  return (
    <div className="guide">
      <div className="guideTabs">
        {tabs.map((title, i) => (
          <button
            key={title}
            aria-pressed={page === i}
            onClick={() => {
              setPage(i)
              sound('select')
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {page === 0 && <Streets />}
      {page === 1 && (
        <>
          <div className="lessonTable">
            <Line cards={['As', 'Kd']} />
            <strong>100 to call</strong>
          </div>
          <p>
            Pass the device to the player shown. Hold until the button fills, then release. Or enable Confirm
            by tap in Settings. Release early or slide away to cancel.
          </p>
          {[
            ['Fold', 'Leave the hand. Your earlier bets stay in the pot.'],
            ['Check / Call', 'Check for free when matched, or call the amount shown.'],
            [
              'Bet / Raise',
              'Buttons show what you pay now. Raise · pay 200 includes the 100 call and a 100 raise. If you already put in 50 this round, your round total becomes 250.',
            ],
            [
              'Choose an amount',
              'Tap Raise to preview the minimum. Your first chip replaces it. Add chips and hold to confirm, or push a chip to pay directly. Pull back to cancel. An oversized chip only previews all in.',
            ],
            [
              'All in',
              'Tap All in or swipe the bar toward the pot. This commits immediately unless Protect all in is on in Settings. Hold Call all-in when matching uses your last chips. Undo reverses the last action.',
            ],
          ].map(([name, detail]) => (
            <div className="betLesson" key={name}>
              <strong>{name}</strong>
              <span>{detail}</span>
            </div>
          ))}
        </>
      )}
      {page === 2 && <ShowdownLesson />}
      {page === 3 && <Ranks />}
      {page < 3 && (
        <button
          className="primary wide"
          onClick={(e) => {
            setPage(page + 1)
            sound('select')
            e.currentTarget.closest('.sheet').scrollTop = 0
          }}
        >
          Next · {tabs[page + 1]} <ChevronRight size={18} />
        </button>
      )}
    </div>
  )
}
