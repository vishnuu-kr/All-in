import React, { useEffect, useRef } from 'react'
import { sound } from './sound'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const buzz = (ms) => {
  if (!reduced()) navigator.vibrate?.(ms)
}
const holdTime = 480

// Pointer and keyboard holds use one timer and one cancellation path.
export function Hold({ children, label, className, disabled, onCommit, onTap }) {
  const ref = useRef()
  const pending = useRef()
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
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [])
  function begin(id, start) {
    const el = ref.current
    if (disabled || pending.current || document.querySelector('[data-holding],.app[data-drag]')) return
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
    else if (!reduced())
      current.el.animate([{ scale: '0.965' }, { scale: '1.025' }, { scale: '1' }], { duration: 180 })
  }
  return (
    <button
      ref={ref}
      disabled={disabled}
      className={'hold ' + className}
      aria-label={label}
      aria-description="Hold for half a second to confirm"
      style={{ '--hold': holdTime + 'ms' }}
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
      <span className="command">{children}</span>
      <span className="holdHint" aria-hidden="true">
        <i />
        Hold
      </span>
    </button>
  )
}
const middle = (el) => {
  const box = el.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}
function carry(source) {
  const chip = source.cloneNode(true)
  const size = source.getBoundingClientRect().width
  const from = middle(source)
  chip.classList.add('carried')
  chip.style.width = size + 'px'
  document.body.append(chip)
  return { chip, from }
}
function position(item, x, y, angle, scale) {
  item.x = x
  item.y = y
  item.chip.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
}
function putBack(item) {
  const { chip, from } = item
  if (reduced()) {
    chip.remove()
    return
  }
  const start = chip.style.transform
  position(item, from.x, from.y, 0, 1)
  const a = chip.animate([{ transform: start }, { transform: chip.style.transform }], {
    duration: 240,
    easing: 'cubic-bezier(.18,.72,.24,1)',
  })
  a.onfinish = a.oncancel = () => chip.remove()
}

// Keep the drag on the compositor. React state changes only for taps, repeats and drops.
export function useRack({ preview, drop, add, allIn, busy }) {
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
    delete g.el.dataset.lift
    g.halo?.remove()
    g.trail?.remove()
    g.message?.remove()
    const complete = commit && g.ready && !latest.current.busy
    if (g.items) {
      const origins = []
      for (const [n, item] of g.items.entries()) {
        origins[g.all ? n : g.i] = middle(item.chip)
        if (complete) item.chip.remove()
        else putBack(item)
      }
      if (complete) {
        buzz(g.all ? 24 : 10)
        if (g.all) latest.current.allIn(origins)
        else latest.current.drop(g.i, origins)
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
    const g = { id: e.pointerId, el, i, app, all: i === null, x: e.clientX, y: e.clientY }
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
    if (!g.items) {
      if (Math.hypot(dx, dy) < 9) return
      clearTimeout(g.timer)
      const pot = g.app.querySelector('#pot')
      g.target = middle(pot)
      g.horizontal = matchMedia('(orientation:landscape) and (max-height:570px)').matches
      g.radius = g.horizontal
        ? Math.min(46, innerHeight * 0.096)
        : Math.min(92, innerHeight * 0.078, innerWidth * 0.17)
      g.radiusX = g.horizontal ? pot.getBoundingClientRect().width / 2 + 24 : g.radius
      g.items = g.all
        ? [...g.app.querySelectorAll('.chips .token')].map(carry)
        : [carry(g.el.querySelector('.token'))]
      g.app.dataset.drag = g.all ? 'stack' : 'chip'
      g.el.dataset.lift = 'true'
      g.halo = document.createElement('div')
      g.halo.className = 'magnet'
      Object.assign(g.halo.style, {
        left: g.target.x + 'px',
        top: g.target.y + 'px',
        width: g.radiusX * 2 + 'px',
        height: g.radius * 2 + 'px',
      })
      g.app.append(g.halo)
      if (!reduced()) {
        const trail = document.createElement('div')
        trail.className = 'pushTrail'
        const origin = g.items[g.all ? 2 : 0].from
        trail.style.left = origin.x + 'px'
        trail.style.top = origin.y + 'px'
        g.app.append(trail)
        g.trail = trail
      }
      g.message = document.createElement('div')
      g.message.className = 'announcement dragMessage'
      g.message.append(document.createElement('b'), document.createElement('span'))
      g.app.querySelector('.arena').append(g.message)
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
    const pushed = progress >= 1 && across < along * (g.all ? 0.95 : 0.55)
    const ready = pushed || (!g.all && distance <= 1)
    if (g.trail) {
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
        ? ['ALL IN', ready ? 'Release to push' : g.horizontal ? 'Swipe left' : 'Swipe up']
        : latest.current.preview(g.i, ready, g.horizontal)
      g.message.firstChild.textContent = title
      g.message.lastChild.textContent = subtitle
    }
    if (g.all) {
      const reach = Math.max(0, Math.min(1.28, along / threshold))
      for (const [n, item] of g.items.entries()) {
        const { from } = item
        const px = from.x + (x - from.x) * reach * 0.51
        const py = from.y + (y - from.y) * reach * 0.51
        position(item, px, py + Math.abs(2 - n) * reach * 8, (n - 2) * reach * 6, 1 + 0.04 * reach)
      }
    } else {
      const pull = Math.max(0, 1 - distance / 1.45) ** 2 * 0.72
      const lift = 1 - pull
      const lead = 16 * progress * lift
      position(
        g.items[0],
        e.clientX + (x - e.clientX) * pull - (g.horizontal ? lead : 0),
        e.clientY + (y - e.clientY) * pull - (g.horizontal ? 0 : lead) - 10 * lift,
        Math.max(-14, Math.min(14, dx * 0.1)),
        1 + 0.14 * lift,
      )
    }
    if (g.trail) {
      const item = g.items[g.all ? 2 : 0]
      const vx = item.x - item.from.x,
        vy = item.y - item.from.y
      g.trail.style.transform = `translateX(-50%) rotate(${Math.atan2(vx, -vy)}rad) scaleY(${Math.hypot(vx, vy) / 100})`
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
