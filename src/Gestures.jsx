import React, { useEffect, useRef } from 'react'
import { potArt } from './art'
import { sound } from './sound'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const buzz = (ms) => {
  if (!reduced() && !document.querySelector('.app[data-haptics=false]')) navigator.vibrate?.(ms)
}
export const PlaySettings = React.createContext({ holdTime: 480 })

// Pointer and keyboard holds use one timer and one cancellation path.
export function Hold({ children, label, className, disabled, onCommit, onTap, amount }) {
  const { holdTime } = React.useContext(PlaySettings)
  const ref = useRef()
  const pending = useRef()
  const hintTimer = useRef()
  function cancel() {
    const gesture = pending.current
    if (!gesture) return
    clearTimeout(gesture.timer)
    gesture.el.removeAttribute('data-holding')
    pending.current = null
  }
  useEffect(() => {
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      cancel()
      clearTimeout(hintTimer.current)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [])
  function begin(id, start) {
    const el = ref.current
    if (disabled || pending.current || document.querySelector('[data-holding],.app[data-drag]')) return
    clearTimeout(hintTimer.current)
    el.removeAttribute('data-hint')
    el.dataset.holding = 'true'
    sound('press')
    const gesture = { el, id, rect: el.getBoundingClientRect(), start }
    pending.current = gesture
    gesture.commit = () => {
      if (pending.current !== gesture) return
      cancel()
      if (
        el.isConnected &&
        !el.disabled &&
        !el.closest('[inert]') &&
        !document.querySelector('dialog[open]')
      ) {
        buzz(14)
        onCommit()
      }
    }
    gesture.timer = setTimeout(gesture.commit, holdTime)
  }
  function release(id, end) {
    const current = pending.current
    if (!current || current.id !== id) return
    // A busy renderer can dispatch release before an overdue timer. Event
    // timestamps measure the actual hold even if painting blocked the main thread.
    const elapsed = end - current.start
    if (elapsed >= holdTime) return current.commit()
    cancel()
    if (onTap && elapsed < 250) onTap()
    else {
      current.el.dataset.hint = 'true'
      hintTimer.current = setTimeout(() => current.el.removeAttribute('data-hint'), 1200)
      sound('remove')
      if (!reduced())
        current.el.animate([{ scale: '0.965' }, { scale: '1.025' }, { scale: '1' }], { duration: 180 })
    }
  }
  const digits = amount?.length || 0
  const long = digits >= 5
  const stacked = digits >= 7
  return (
    <button
      ref={ref}
      disabled={disabled}
      className={'hold ' + className + (long ? ' long' : '') + (stacked ? ' stacked' : '')}
      aria-label={label}
      aria-description={'Hold for ' + holdTime / 1000 + ' seconds to confirm'}
      style={{ '--hold': holdTime + 'ms', '--amount-digits': digits }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        begin(e.pointerId, e.timeStamp)
      }}
      onPointerMove={(e) => {
        const g = pending.current
        if (!g || g.id !== e.pointerId) return
        const { left, right, top, bottom } = g.rect
        if (e.clientX < left - 7 || e.clientX > right + 7 || e.clientY < top - 7 || e.clientY > bottom + 7)
          cancel()
      }}
      onPointerUp={(e) => release(e.pointerId, e.timeStamp)}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onBlur={cancel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') cancel()
        if ([' ', 'Enter'].includes(e.key)) {
          e.preventDefault()
          if (!e.repeat) begin(e.key, e.timeStamp)
        }
      }}
      onKeyUp={(e) => {
        if ([' ', 'Enter'].includes(e.key)) {
          e.preventDefault()
          release(e.key, e.timeStamp)
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (!e.detail && !pending.current) onCommit()
      }}
    >
      <span className="fill" aria-hidden="true" />
      <span className="command">
        {children}
        {amount && <span className="amount">{amount}</span>}
      </span>
      <span className="holdHint" aria-hidden="true">
        Hold to confirm
      </span>
    </button>
  )
}
const middle = (el) => {
  const box = el.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}
// Use the same screen coordinates for the pickup, release and launch.
function pickup(g) {
  if (reduced() || g.app.dataset.instant === 'true') return
  const tokens = [...g.app.querySelectorAll('.chips .token')]
  g.carried = tokens.flatMap((el, i) => {
    if (!g.all && g.i !== i) return []
    const box = el.getBoundingClientRect()
    const size = Math.min(85, box.width * (g.all ? 0.85 : 1.03))
    const img = g.all ? el.cloneNode(true) : new Image()
    if (!g.all) {
      img.alt = ''
      img.src = potArt(i)
    }
    img.setAttribute('aria-hidden', 'true')
    img.classList.add('carried')
    img.style.width = Math.round(size) + 'px'
    const source = middle(g.all ? el : el.querySelector('b'))
    document.body.append(img)
    return [{ img, source, size, i }]
  })
}
function follow(g, dx, dy, progress) {
  if (!g.carried) return
  const near = Math.min(1, Math.hypot(dx, dy) / 60)
  const aim = g.horizontal ? g.x + dx - 20 * near : g.x + dx
  const height = g.y + dy - (g.horizontal ? 0 : (g.all ? 42 : 26) * near)
  const clamp = (n, bound, size) => Math.min(bound - size / 2, Math.max(size / 2, n))
  g.origins = {}
  for (const { img, source, i, size } of g.carried) {
    const spread = g.all ? (i - 2) * size * (0.73 - progress * 0.29) : 0
    const arc = g.all ? Math.abs(i - 2) * 7 - 10 : 0
    const x = clamp(source.x + (aim + spread - source.x) * near, innerWidth, size)
    const y = clamp(source.y + (height + arc - source.y) * near, innerHeight, size)
    const angle = g.all ? (i - 2) * 6 : Math.max(-26, Math.min(26, dx * 0.25)) + progress * 12
    img.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${angle}deg)`
    const heightOffset = g.all ? (0.21 - (+img.dataset.height - 1) * 0.0635) * size : 0
    g.origins[i] = { x, y: y + heightOffset, size, angle }
  }
}
function putBack(g, released) {
  for (const { img, source } of g.carried || []) {
    if (released || document.hidden || !img.animate) {
      img.remove()
      continue
    }
    const anim = img.animate(
      [
        { transform: img.style.transform },
        {
          transform: `translate3d(${source.x}px,${source.y}px,0) translate(-50%,-50%) scale(.87)`,
          opacity: 0,
        },
      ],
      { duration: 205, easing: 'cubic-bezier(.23,.7,.24,1)', fill: 'both' },
    )
    anim.oncancel = anim.onfinish = () => img.remove()
  }
}
export function useRack({ preview, drop, add, allIn, busy }) {
  const { guardAllIn } = React.useContext(PlaySettings)
  const current = useRef()
  const latest = useRef()
  latest.current = { preview, drop, add, allIn, busy }
  function end(commit = false) {
    const g = current.current
    if (!g) return
    current.current = null
    clearTimeout(g.timer)
    delete g.app.dataset.drag
    delete g.app.dataset.ready
    delete g.el.dataset.push
    g.app.style.removeProperty('--press')
    g.halo?.remove()
    g.message?.remove()
    const complete = commit && g.ready && !latest.current.busy
    putBack(g, complete)
    if (g.halo) {
      if (complete) {
        buzz(g.all ? 24 : 10)
        if (g.all) latest.current.allIn(g.origins)
        else latest.current.drop(g.i, g.origins)
      } else sound('press')
    } else if (commit && !g.repeating && !latest.current.busy) {
      if (!g.all) latest.current.add(g.el, g.i)
      else if (!reduced())
        g.el.animate(
          [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }],
          { duration: 280 },
        )
    }
  }
  useEffect(() => {
    const cancel = () => end()
    const escape = (e) => {
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    document.addEventListener('visibilitychange', cancel)
    window.addEventListener('keydown', escape)
    return () => {
      cancel()
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
      document.removeEventListener('visibilitychange', cancel)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (busy) end()
  }, [busy])
  function start(e, i) {
    if (e.button !== 0 || !e.isPrimary || current.current || busy || document.querySelector('[data-holding]'))
      return
    const el = e.currentTarget
    const app = el.closest('.app')
    const g = {
      id: e.pointerId,
      el,
      i,
      app,
      all: i === null,
      x: e.clientX,
      y: e.clientY,
    }
    current.current = g
    el.setPointerCapture(e.pointerId)
    if (!g.all) {
      const tick = () => {
        if (!el.isConnected || el.disabled || latest.current.busy) return
        g.repeating = true
        latest.current.add(el, i)
        g.timer = setTimeout(tick, 150)
      }
      g.timer = setTimeout(tick, 390)
    }
  }
  function move(e) {
    const g = current.current
    if (!g || g.id !== e.pointerId) return
    if (g.repeating) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 23) clearTimeout(g.timer)
      return
    }
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y
    if (!g.halo) {
      if (Math.hypot(dx, dy) < 9) return
      clearTimeout(g.timer)
      const pot = g.app.querySelector('#pot')
      g.target = middle(pot)
      g.horizontal = matchMedia('(orientation:landscape) and (max-height:570px)').matches
      g.radius = g.horizontal
        ? Math.min(46, innerHeight * 0.096)
        : Math.min(92, innerHeight * 0.078, innerWidth * 0.17)
      g.radiusX = g.horizontal ? pot.getBoundingClientRect().width / 2 + 24 : g.radius
      g.app.dataset.drag = g.all ? 'stack' : 'chip'
      g.el.dataset.push = 'true'
      g.halo = document.createElement('div')
      g.halo.className = 'magnet'
      Object.assign(g.halo.style, {
        left: g.target.x + 'px',
        top: g.target.y + 'px',
        width: g.radiusX * 2 + 'px',
        height: g.radius * 2 + 'px',
      })
      g.app.append(g.halo)
      g.message = document.createElement('div')
      g.message.className = 'announcement dragMessage'
      g.message.append(document.createElement('b'), document.createElement('span'))
      g.app.querySelector('.arena').append(g.message)
      pickup(g)
      sound('lift')
    }
    const { x, y } = g.target
    const distance = Math.hypot((e.clientX - x) / g.radiusX, (e.clientY - y) / g.radius)
    const along = g.horizontal ? -dx : -dy
    const across = Math.abs(g.horizontal ? dy : dx)
    const threshold = Math.min(138, Math.max(76, (g.horizontal ? innerWidth : innerHeight) * 0.135))
    // A short, deliberate straight push works from any denomination. Diagonal
    // movement still requires reaching the pot. Reversing disarms either path.
    const travel = g.all ? threshold : Math.min(86, Math.max(58, threshold * 0.65))
    const progress = Math.max(0, Math.min(1, along / travel))
    follow(g, dx, dy, progress)
    const pushed = progress >= 1 && across < along * (g.all ? 0.95 : 0.55)
    const ready = pushed || (!g.all && distance <= 1)
    if (!reduced()) {
      g.app.style.setProperty('--press', String(progress))
      const directed = across < along * (g.all ? 0.95 : 0.55)
      const armed = Math.max(directed ? progress : 0, g.all ? 0 : 2 - distance)
      g.halo.style.setProperty('--travel', Math.min(1, Math.max(0, armed)) * 360 + 'deg')
    }
    if (g.ready !== ready) {
      g.ready = ready
      g.app.dataset.ready = String(ready)
      if (ready) {
        sound('armed')
        buzz(8)
      }
      const [title, subtitle] = g.all
        ? [
            'ALL IN',
            ready
              ? guardAllIn
                ? 'Release to prepare'
                : 'Release to push'
              : g.horizontal
                ? 'Swipe left'
                : 'Swipe up',
          ]
        : latest.current.preview(g.i, ready, g.horizontal)
      g.message.firstChild.textContent = title
      g.message.lastChild.textContent = subtitle
    }
  }
  return (i) => ({
    onPointerDown: (e) => start(e, i),
    onPointerMove: move,
    onPointerUp: (e) => {
      if (e.pointerId === current.current?.id) {
        move(e)
        end(true)
      }
    },
    onLostPointerCapture: () => end(),
    onPointerCancel: () => end(),
    onContextMenu: (e) => e.preventDefault(),
    onClick: (e) => {
      if (!e.detail && i !== null) add(e.currentTarget, i)
    },
  })
}
