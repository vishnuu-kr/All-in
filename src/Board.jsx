import React, { useEffect, useRef, useState } from 'react'
import { Card } from './Cards'
import { asset, sound } from './sound'

// An unmarked card tracks the physical deal without generating ranks or asking for input.
function Flip({ show, delay, deal, changed, instant }) {
  const [motion] = useState({ changed, delay, deal, instant })
  useEffect(() => {
    if (!motion.changed && !motion.deal) return
    const timer = setTimeout(
      () => sound('flip'),
      motion.instant || matchMedia('(prefers-reduced-motion: reduce)').matches
        ? motion.delay * 0.12
        : motion.delay + 155,
    )
    return () => clearTimeout(timer)
  }, [motion])
  return (
    <span
      className={'flip ' + (motion.changed ? 'turnOver' : 'arrive')}
      style={{ animationDelay: motion.delay + 'ms', '--flip-delay': motion.delay + 'ms' }}
    >
      <span className={'surface ' + (show ? 'dealt' : 'reverse')}>
        <img alt="" src={asset('/mark.svg')} />
      </span>
      {motion.changed ? (
        <span className={'surface other ' + (show ? 'reverse' : 'dealt')}>
          <img alt="" src={asset('/mark.svg')} />
        </span>
      ) : (
        <span className="surface other" />
      )}
    </span>
  )
}
export function Board({ g, event, instant }) {
  const complete = g.phase === 'showdown' || (g.phase === 'done' && g.pots.some((p) => p.eligible.length > 1))
  const count = complete ? 5 : [0, 3, 4, 5][g.street]
  const main = g.showdown?.hands[g.wins[0]?.i]
  const previous = useRef(count)
  const start = previous.current
  useEffect(() => {
    previous.current = count
  }, [count])
  return (
    <div
      className="board"
      role="img"
      aria-label={
        g.showdown ? 'Community cards ' + g.showdown.board.join(' ') : count + ' of 5 community cards dealt'
      }
    >
      {Array.from({ length: 5 }, (_, i) => {
        const show = i < count
        return (
          <span key={i} className="boardCard" data-state={show ? 'dealt' : 'down'}>
            {main ? (
              <Card card={g.showdown.board[i]} lit={main.cards.includes(g.showdown.board[i])} />
            ) : (
              <Flip
                key={String(show)}
                show={show}
                instant={instant}
                deal={event?.type === 'deal'}
                changed={show !== i < start}
                delay={
                  event?.type === 'deal' || !event
                    ? i * 94
                    : Math.max(i - start, 0) * 144 +
                      65 +
                      (i >= 3 && start < 3 ? 185 : 0) +
                      (i === 4 && start < 4 ? 185 : 0)
                }
              />
            )}
          </span>
        )
      })}
    </div>
  )
}
