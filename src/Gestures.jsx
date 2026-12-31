import React, { useEffect, useRef } from 'react'
import { potArt } from './art'
import { carriedChip } from './chipScene'
import { sound, dragSound } from './sound'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const buzz = (ms) => {
  if (!reduced() && !document.querySelector('[data-haptics=false]')) navigator.vibrate?.(ms)
}
export const PlaySettings = React.createContext({ holdTime: 480 })

// A second finger, app switch or rotation invalidates the original touch.
// A Safari toolbar resize alone shouldn't interrupt a drag.
function useInterrupt(cancel) {
  useEffect(() => {
    const rotation = matchMedia('(orientation: portrait)')
    const stop = () => cancel()
    const secondTouch = (e) => {
      if (e.pointerType === 'touch' && !e.isPrimary) stop()
    }
    window.addEventListener('pointerdown', secondTouch, true)
    window.addEventListener('blur', stop)
    window.addEventListener('pagehide', stop)
    document.addEventListener('visibilitychange', stop)
    rotation.addEventListener('change', stop)
    return () => {
      stop()
      window.removeEventListener('pointerdown', secondTouch, true)
      window.removeEventListener('blur', stop)
      window.removeEventListener('pagehide', stop)
      document.removeEventListener('visibilitychange', stop)
      rotation.removeEventListener('change', stop)
    }
  }, [])
}

function outside(e, rect) {
  const { clientX: x, clientY: y } = e
  return x < rect.left - 7 || x > rect.right + 7 || y < rect.top - 7 || y > rect.bottom + 7
}

// Pointer and keyboard holds use one timer and one cancellation path.
export function Hold({ children, label, className, disabled, onCommit, onTap, amount }) {
  const confirm = useRef()
  const [review, show] = React.useState(false)
  React.useLayoutEffect(() => {
    if (review) confirm.current?.showModal()
  }, [review])
  const { holdTime, twoTap, es } = React.useContext(PlaySettings)
  const ref = useRef()
  const pending = useRef()
  const hintTimer = useRef()
  function cancel() {
    const gesture = pending.current
    if (!gesture) return
    clearTimeout(gesture.timer)
    gesture.el.removeAttribute('data-holding')
    delete gesture.el.dataset.armed
    pending.current = null
  }
  useInterrupt(cancel)
  useEffect(() => () => clearTimeout(hintTimer.current), [])
  function begin(id, start) {
    const el = ref.current
    if (
      disabled ||
      pending.current ||
      document.querySelector('[data-holding],.app[data-pickup],.app[data-motion]')
    )
      return
    const rect = el.getBoundingClientRect()
    clearTimeout(hintTimer.current)
    el.removeAttribute('data-hint')
    el.dataset.holding = 'true'
    sound('press')
    const gesture = { el, id, rect, start }
    pending.current = gesture
    gesture.commit = () => {
      if (pending.current !== gesture) return
      cancel()
      if (
        !document.hidden &&
        el.isConnected &&
        !el.disabled &&
        !el.closest('[inert]') &&
        (!document.querySelector('dialog[open]') || el.closest('dialog[open]'))
      ) {
        buzz(14)
        onCommit()
      }
    }
    gesture.timer = setTimeout(() => {
      el.dataset.armed = 'true'
      sound('armed')
    }, holdTime)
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
    <>
      <button
        ref={ref}
        disabled={disabled}
        className={'hold ' + className + (long ? ' long' : '') + (stacked ? ' stacked' : '')}
        aria-label={label}
        aria-description={
          twoTap ? 'Tap to review' : 'Hold for ' + holdTime / 1000 + ' seconds and release to confirm'
        }
        style={{ '--hold': holdTime + 'ms', '--amount-digits': digits }}
        onPointerDown={(e) => {
          if (twoTap || e.button !== 0 || !e.isPrimary) return
          e.currentTarget.setPointerCapture(e.pointerId)
          begin(e.pointerId, e.timeStamp)
        }}
        onPointerMove={(e) => {
          const g = pending.current
          if (!g || g.id !== e.pointerId) return
          if (outside(e, g.rect)) cancel()
        }}
        onPointerUp={(e) => {
          const g = pending.current
          if (!g || g.id !== e.pointerId) return
          if (outside(e, g.rect)) cancel()
          else release(e.pointerId, e.timeStamp)
        }}
        onPointerCancel={(e) => {
          if (pending.current?.id === e.pointerId) cancel()
        }}
        onLostPointerCapture={(e) => {
          if (pending.current?.id === e.pointerId) cancel()
        }}
        onBlur={cancel}
        onKeyDown={(e) => {
          if (twoTap) return
          if (e.key === 'Escape') cancel()
          if ([' ', 'Enter'].includes(e.key)) {
            e.preventDefault()
            if (!e.repeat) begin(e.key, e.timeStamp)
          }
        }}
        onKeyUp={(e) => {
          if (twoTap) return
          if ([' ', 'Enter'].includes(e.key)) {
            e.preventDefault()
            release(e.key, e.timeStamp)
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (twoTap || (!e.detail && !e.nativeEvent.pointerType && !pending.current)) {
            if (onTap) onTap()
            else show(true)
          }
        }}
      >
        <span className="fill" aria-hidden="true" />
        <span className="command">
          {children}
          {amount && <span className="amount">{amount}</span>}
        </span>
        <span className="holdHint" aria-hidden="true">
          {es ? 'Mantén para confirmar' : 'Hold to confirm'}
        </span>
      </button>
      {review && (
        <dialog className="tapConfirm" onClose={() => show(false)} ref={confirm} aria-label="Confirm action">
          <div className="sheet">
            <h2>{label}</h2>
            <div className="duoButtons">
              <button className="secondary" onClick={() => confirm.current.close()}>
                {es ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                className="primary"
                onClick={() => {
                  confirm.current.close()
                  buzz(14)
                  onCommit()
                }}
              >
                {es ? 'Confirmar' : 'Confirm'}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  )
}
const middle = (el) => {
  const box = el.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}
// Use the same screen coordinates for the pickup, release and launch.
function pickup(g) {
  const tokens = [...g.rack.querySelectorAll('.token')]
  const fragment = document.createDocumentFragment()
  g.carried = tokens.flatMap((el, i) => {
    if (!g.all && g.i !== i) return []
    const box = el.getBoundingClientRect()
    const size = Math.min(85, box.width * (g.all ? 0.85 : 1.03))
    const label = el.querySelector('b').textContent
    const count = g.all ? Number(el.dataset.height) : 1
    const model = !g.simple && carriedChip(size, i, count, label)
    const img = model?.img || (g.all ? el.cloneNode(true) : new Image())
    if (!model && !g.all) {
      img.alt = ''
      img.src = potArt(i)
    }
    img.setAttribute('aria-hidden', 'true')
    img.classList.add('carried')
    if (!model) img.style.width = Math.round(size) + 'px'
    const source = middle(!model && g.all ? el : el.querySelector('b'))
    fragment.append(img)
    return [{ img, source, size, i, model, label, count }]
  })
  document.body.append(fragment)
  g.audio = dragSound(g.all)
}
function follow(g, dx, dy, progress) {
  if (!g.carried) return
  const near = Math.min(1, Math.hypot(dx, dy) / 60)
  const aim = g.horizontal ? g.x + dx - 20 * near * g.dir : g.x + dx
  const height = g.y + dy - (g.horizontal ? 0 : (g.all ? 42 : 26) * near * g.dir)
  const clamp = (n, bound, size) => Math.min(bound - size / 2, Math.max(size / 2, n))
  g.origins = {}
  const speed = g.simple ? 0 : Math.min(1, Math.hypot(g.vx, g.vy) / 1.6)
  g.audio?.move(speed, aim)
  g.rack.style.setProperty('--gleam', Math.round((100 * aim) / innerWidth) + '%')
  for (const { img, source, i, size, model, label, count } of g.carried) {
    const spacing = g.all ? Math.min(size * (0.93 - progress * 0.23), (innerWidth - size) / 4) : 0
    const spread = (i - 2) * spacing
    const arc = g.all ? Math.abs(i - 2) * 10 - 15 : 0
    const center = g.all ? clamp(aim, innerWidth, size + 4 * spacing) : aim
    const x = clamp(source.x + (center + spread * g.dir - source.x) * near, innerWidth, size)
    const y = clamp(source.y + (height + arc - source.y) * near, innerHeight, size)
    const angle = g.all
      ? (i - 2) * (3 + progress * 3)
      : Math.max(-26, Math.min(26, dx * g.dir * 0.17 + g.vx * 9)) + progress * 10
    const tilt = g.simple ? 0 : near * (g.all ? 4 : 8) + speed * 6
    if (model) {
      const bank = g.all
        ? (i - 2) * 4 * near + g.vx * 3
        : g.vx * 8 + Math.max(-8, Math.min(8, dx * g.dir * 0.055))
      const elevation = 42 + near * 12 - tilt * 0.66
      const top = y + (g.all ? (0.21 - (count - 1) * 0.0635) * size * g.dir * near : 0)
      const p = {
        x,
        y: top,
        angle,
        bank,
        elevation,
        size,
        label,
        vx: g.vx,
        vy: g.vy,
        lift: near * (g.all ? 19 : 13) + speed * 6,
      }
      g.origins[i] = p
      img.style.transform = `translate3d(${x}px,${top}px,0) translate(-50%,-50%) rotate(${g.dir === -1 ? 180 : 0}deg)`
      img.style.setProperty('--lift', Math.round(p.lift) + 'px')
      if (!g.paint)
        g.paint = requestAnimationFrame(() => {
          g.paint = null
          for (const column of g.carried) column.model?.paint(g.origins[column.i])
        })
      continue
    }
    img.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${angle + (g.dir === -1 ? 180 : 0)}deg) perspective(400px) rotateX(${tilt}deg)`
    const heightOffset = g.all ? (0.21 - (+img.dataset.height - 1) * 0.0635) * size : 0
    g.origins[i] = { x, y: y + heightOffset * g.dir, size, angle, tilt, vx: g.vx, vy: g.vy }
  }
}
function putBack(g, released) {
  cancelAnimationFrame(g.paint)
  g.audio?.stop()

  for (const { img, source, i, model } of g.carried || []) {
    if (released || document.hidden || g.simple || !img.animate) {
      img.remove()
      continue
    }
    const at = g.origins?.[i]
    if (model && at) model.paint(at)
    const rotation = g.dir === -1 ? 180 : 0
    if (model) img.style.setProperty('--lift', '4px')
    const anim = img.animate(
      [
        { transform: img.style.transform },
        {
          transform: `translate3d(${source.x}px,${source.y}px,0) translate(-50%,-50%) rotate(${rotation}deg) perspective(400px) rotateX(0deg) scale(.94)`,
          opacity: 0,
        },
      ],
      {
        duration: Math.min(
          315,
          170 + Math.hypot((at?.x ?? source.x) - source.x, (at?.y ?? source.y) - source.y) * 0.36,
        ),
        easing: 'cubic-bezier(.18,.73,.22,1)',
        fill: 'both',
      },
    )
    anim.oncancel = anim.onfinish = () => img.remove()
  }
}
export function useRack({ preview, drop, add, allIn, busy }) {
  const { guardAllIn: protect, twoTap, es } = React.useContext(PlaySettings)
  const guardAllIn = protect || twoTap
  const current = useRef()
  const latest = useRef()
  latest.current = { preview, drop, add, allIn, busy }
  function end(commit = false) {
    const g = current.current
    if (!g) return
    current.current = null
    cancelAnimationFrame(g.repeatFrame)
    delete g.app.dataset.pickup
    delete g.app.dataset.drag
    delete g.app.dataset.ready
    delete g.el.dataset.push
    g.rack.style.removeProperty('--press')
    g.rack.style.removeProperty('--gleam')
    g.halo?.remove()
    g.message?.remove()
    const allowed =
      commit && !document.hidden && !latest.current.busy && !document.querySelector('dialog[open]')
    const complete = allowed && g.ready
    if (g.halo) {
      if (complete) {
        const paid = g.all ? latest.current.allIn(g.origins) : latest.current.drop(g.i, g.origins)
        buzz(paid ? (g.all ? 24 : 10) : 6)
        putBack(g, !!paid)
      } else {
        putBack(g, false)
        if (allowed) sound('press')
      }
    } else if (allowed && !g.repeating) {
      if (!g.all) latest.current.add(g.el, g.i)
      else if (!reduced())
        g.el.animate(
          [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }],
          { duration: 280 },
        )
    }
  }
  useInterrupt(end)
  useEffect(() => {
    const escape = (e) => {
      if (e.key === 'Escape') end()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  useEffect(() => {
    if (busy) end()
  }, [busy])
  function start(e, i) {
    if (e.button !== 0 || !e.isPrimary || current.current || busy || document.querySelector('[data-holding]'))
      return
    const el = e.currentTarget
    const app = el.closest('.app')
    el.setPointerCapture(e.pointerId)
    app.dataset.pickup = 'true'
    const g = {
      dir: app.dataset.flip === 'true' ? -1 : 1,
      rack: app.querySelector('.chips'),
      simple: reduced() || app.dataset.instant === 'true',
      tolerance: e.pointerType === 'touch' ? 12 : 9,
      id: e.pointerId,
      vx: 0,
      vy: 0,
      last: e.timeStamp,
      px: e.clientX,
      py: e.clientY,
      el,
      i,
      app,
      all: i === null,
      x: e.clientX,
      y: e.clientY,
    }
    current.current = g
    if (!g.all) {
      // Do not count a stalled first paint as a hold. Leave time for queued
      // movement to reach the rack before adding any chips, even on a cold load.
      let previous = performance.now()
      let remaining = 390
      const tick = (now) => {
        if (current.current !== g || !el.isConnected || el.disabled || latest.current.busy || g.halo) return
        remaining -= Math.min(64, Math.max(0, now - previous))
        previous = now
        if (remaining <= 0) {
          g.repeating = true
          latest.current.add(el, i)
          remaining = 150
        }
        g.repeatFrame = requestAnimationFrame(tick)
      }
      g.repeatFrame = requestAnimationFrame(tick)
    }
  }
  function move(e) {
    const g = current.current
    if (!g || g.id !== e.pointerId) return
    if (g.repeating) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 23) cancelAnimationFrame(g.repeatFrame)
      return
    }
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y
    // Follow the finger exactly. Filter its speed only for tilt and the release arc.
    const dt = e.timeStamp - g.last
    if (dt > 0) {
      const mix = 1 - Math.exp(-dt / 40)
      for (const [axis, delta] of [
        ['vx', e.clientX - g.px],
        ['vy', e.clientY - g.py],
      ]) {
        const speed = Math.max(-2, Math.min(2, (g.dir * delta) / Math.max(6, dt)))
        g[axis] += mix * (speed - g[axis])
      }
      g.px = e.clientX
      g.py = e.clientY
      g.last = e.timeStamp
    }
    if (!g.halo) {
      if (Math.hypot(dx, dy) < g.tolerance) return
      cancelAnimationFrame(g.repeatFrame)
      const pot = g.app.querySelector('#pot')
      g.target = middle(pot.querySelector('.pile') || pot)
      const rows = Array.from(pot.querySelectorAll('.puck'), (chip) => middle(chip).y)
      if (rows.length) g.target.y = (Math.min(...rows) + Math.max(...rows)) / 2
      g.horizontal = matchMedia('(orientation:landscape) and (max-height:570px)').matches
      g.radius = g.horizontal
        ? Math.min(46, innerHeight * 0.096)
        : Math.min(92, innerHeight * 0.078, innerWidth * 0.17)
      g.radiusX = g.horizontal ? pot.getBoundingClientRect().width / 2 + 24 : g.radius
      // Keep the aiming ring clear of the amount, retaining the larger hit area.
      const label = pot.querySelector('.potLabel').getBoundingClientRect()
      const gap = g.dir === 1 ? label.top - g.target.y : g.target.y - label.bottom
      const ringY = Math.max(0, g.radius * 0.78 - gap + 5)
      g.app.dataset.drag = g.all ? 'stack' : 'chip'
      g.el.dataset.push = 'true'
      g.halo = document.createElement('div')
      g.halo.className = 'magnet'
      Object.assign(g.halo.style, {
        left: g.target.x + 'px',
        top: g.target.y - ringY + 'px',
        width: g.radiusX * 2 + 'px',
        height: g.radius * 2 + 'px',
      })
      if (g.dir === -1) {
        g.halo.style.left = innerWidth - g.target.x + 'px'
        g.halo.style.top = innerHeight - g.target.y - ringY + 'px'
      }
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
    const along = (g.horizontal ? -dx : -dy) * g.dir
    const across = Math.abs(g.horizontal ? dy : dx)
    const threshold = Math.min(138, Math.max(76, (g.horizontal ? innerWidth : innerHeight) * 0.135))
    // A short, deliberate straight push works from any denomination. Diagonal
    // movement still requires reaching the pot. Reversing disarms either path.
    const travel = g.all ? threshold : Math.min(86, Math.max(58, threshold * 0.65))
    // Disarm on a deliberate retreat even if the finger is still beyond the
    // original threshold. Allow small tremors and require a new forward push.
    g.peak = g.ready ? Math.max(g.peak, along) : along
    if (g.ready && g.peak - along >= 22) g.retreat = along
    if (g.retreat != null) {
      g.retreat = Math.min(g.retreat, along)
      if (along >= g.retreat + 22) {
        g.retreat = null
        g.peak = along
      }
    }
    const progress = Math.max(0, Math.min(1, along / travel))
    follow(g, dx, dy, progress)
    const directed = across < along * (g.all ? 0.95 : 0.55)
    const pushed = progress >= 1 && directed
    const ready = g.retreat == null && (pushed || (!g.all && distance <= 1))
    if (g.all) g.rack.style.setProperty('--press', String(progress))
    if (!g.simple) {
      const armed = g.retreat != null ? 0 : Math.max(directed ? progress : 0, g.all ? 0 : 2 - distance)
      g.halo.style.setProperty('--travel', Math.min(1, Math.max(0, armed)) * 360 + 'deg')
    }
    if (g.ready !== ready || g.canceling !== (g.retreat != null)) {
      g.ready = ready
      g.canceling = g.retreat != null
      g.app.dataset.ready = String(ready)
      if (ready) {
        sound('armed')
        buzz(8)
      }
      const [title, subtitle] = g.all
        ? [
            es ? 'TODO' : 'ALL IN',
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
      g.message.lastChild.textContent =
        g.retreat != null
          ? es
            ? 'Suelta para cancelar'
            : 'Release to cancel'
          : es && g.all
            ? ready
              ? guardAllIn
                ? 'Suelta para preparar'
                : 'Suelta para apostar'
              : 'Desliza hacia el bote'
            : subtitle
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
    onLostPointerCapture: (e) => {
      if (e.pointerId === current.current?.id) end()
    },
    onPointerCancel: (e) => {
      if (e.pointerId === current.current?.id) end()
    },
    onContextMenu: (e) => e.preventDefault(),
    onClick: (e) => {
      if (!e.detail && !e.nativeEvent.pointerType && i !== null) add(e.currentTarget, i)
    },
  })
}
