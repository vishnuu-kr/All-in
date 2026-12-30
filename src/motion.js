import { useLayoutEffect, useRef } from 'react'
import { art } from './art'
import { format as fmt, sum } from './game'
import { lightBurst } from './light'
import { sound } from './sound'

function midpoint(el) {
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

// One composited layer for each chip. Paths are calculated once, never during a frame.
function effect(node, frames, duration, delay) {
  document.body.append(node)
  const a = node.animate(frames, { duration, delay, fill: 'both' })
  a.onfinish = a.oncancel = () => node.remove()
}

function impact(point, big, delay, payout = false) {
  flash(point, delay, big)
  const wave = document.createElement('span')
  wave.className = 'wave'
  Object.assign(wave.style, {
    left: point.x - 40 + 'px',
    top: point.y - 40 + 'px',
    width: '80px',
    height: '80px',
  })
  effect(
    wave,
    [
      { transform: 'scale(.32)', opacity: 0 },
      { transform: 'scale(.72)', opacity: 0.9, offset: 0.13 },
      { transform: 'scale(' + (big ? 2.9 : 1.75) + ')', opacity: 0 },
    ],
    big ? 630 : 410,
    delay,
  )
  lightBurst(point, big, delay, payout)
}
// Follow the actual pair of cards, even when the phone is held sideways.
function tableAction(root, tx) {
  const cards = root.querySelector('.front .backs')
  const origin = midpoint(cards)
  const board = midpoint(root.querySelector('.board'))
  const animations = []
  const folding = tx.type === 'fold'
  if (folding) {
    const dx = (board.x - origin.x) * 0.67 - Math.min(82, innerWidth * 0.23)
    const dy = (board.y - origin.y) * 0.76
    for (const [i, card] of [...cards.children].entries()) {
      const sign = i ? 1 : -1
      animations.push(
        card.animate(
          [
            { translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 },
            {
              translate: -sign * 14 + 'px 6px',
              rotate: -sign * 12 + 'deg',
              scale: 1.04,
              offset: 0.2,
              filter: 'brightness(1.3)',
            },
            {
              translate: dx * 0.58 + 'px ' + dy * 0.39 + 'px',
              rotate: -29 + sign * 11 + 'deg',
              scale: 0.86,
              offset: 0.56,
              opacity: 1,
            },
            { translate: dx + 'px ' + dy + 'px', rotate: -63 + sign * 17 + 'deg', scale: 0.48, opacity: 0 },
          ],
          { duration: 453, delay: i * 48, fill: 'both', easing: 'cubic-bezier(.38,0,.24,1)' },
        ),
      )
    }
  } else {
    // Two knuckle taps. The second is slightly firmer.
    animations.push(
      cards.animate(
        [
          { translate: '0 0' },
          { translate: '0 4px', offset: 0.13 },
          { translate: '0 -2px', offset: 0.32 },
          { translate: '0 6px', offset: 0.46 },
          { translate: '0 -1px', offset: 0.69 },
          { translate: '0 0' },
        ],
        { duration: 435 },
      ),
    )
    for (let n = 0; n < 2; n++) {
      const ring = document.createElement('span')
      ring.className = 'knock'
      ring.style.left = origin.x + (n ? 7 : -7) + 'px'
      ring.style.top = origin.y + cards.offsetHeight * 0.26 + 'px'
      effect(
        ring,
        [
          { transform: 'scale(.2)', opacity: 0 },
          { transform: 'scale(.6)', opacity: 1, offset: 0.14 },
          { transform: 'scale(' + (n ? 1.8 : 1.35) + ')', opacity: 0 },
        ],
        310,
        55 + 145 * n,
      )
    }
  }
  let live = true
  function finish() {
    if (!live) return
    live = false
    tx.settle()
  }
  Promise.all(animations.map((a) => a.finished)).then(finish, finish)
  const fallback = setTimeout(finish, 850)
  return () => {
    live = false
    clearTimeout(fallback)
    animations.forEach((a) => a.cancel())
  }
}

function flash(point, delay, big) {
  const glint = document.createElement('span')
  glint.className = 'landingLight'
  glint.style.left = point.x + 'px'
  glint.style.top = point.y + 'px'
  effect(
    glint,
    [
      { opacity: 0, transform: 'scale(.08,.5)' },
      { opacity: 1, transform: 'scale(.6,1.2)', offset: 0.15 },
      { opacity: 0, transform: 'scale(' + (big ? 1.45 : 0.9) + ',.2)' },
    ],
    big ? 520 : 310,
    delay,
  )
}

// Follow an arc in screen coordinates. The element itself becomes the landed chip.
function arc(node, from, to, duration, delay, intensity, mode) {
  const payout = mode === 'win',
    sliding = mode === 'call'
  const drift = (Math.random() - 0.5) * intensity
  const rise =
    Math.min(145, Math.hypot(to.x - from.x, to.y - from.y) * (sliding ? 0.055 : 0.34)) *
    (0.72 + Math.random() * 0.43)
  const spin = (Math.random() - 0.5) * 360 * intensity
  const stamped = node.style.transform
  // Edge-on tumbling highlights the thickness while the outer chips fan out.
  const tumble = mode === 'all' && Math.abs(drift) > 0.44 ? Math.sign(drift) * 180 : 0
  const frames = Array.from({ length: 25 }, (_, n) => {
    const t = n / 24,
      travel = Math.min(1, t / 0.88),
      u = sliding ? 1 - (1 - travel) ** 1.7 : travel,
      lift = 4 * u * (1 - u)
    const x = (from.x - to.x) * (payout ? u : 1 - u) + lift * drift * 105
    const y =
      (from.y - to.y) * (payout ? u : 1 - u) -
      rise * lift -
      (t > 0.88 ? Math.sin(((t - 0.88) * Math.PI) / 0.12) * 6 : 0)
    const scale = (payout ? 1 - 0.68 * u : 1 + 0.61 * (1 - u)) + lift * intensity * 0.55
    return {
      transform: `translate3d(${x}px,${y}px,0) perspective(350px) rotateX(${lift * drift * 60 + tumble * (1 - u)}deg) rotateY(${lift * drift * 29}deg) scale(${scale}) rotate(${spin * (payout ? u : 1 - u)}deg) ${stamped}`,
      opacity: payout ? Math.min(1, (1 - t) * 6) : Math.min(1, t * 12),
      zIndex: n > 0 && n < 20 ? 100 + Math.floor(delay) : parseInt(node.style.zIndex) || 1,
    }
  })
  node.classList.add('flight')
  return node.animate(frames, { duration, delay, fill: 'both' })
}

function transfer(root, tx) {
  const win = tx.type === 'win',
    all = tx.type === 'all',
    big = win || all
  const pile = root.querySelector('.pile')
  const chips = [...pile.querySelectorAll('.puck')]
  const center = midpoint(pile)
  const pot = root.querySelector('#pot strong')
  const animations = []
  const actor = root.querySelector('.front')
  const start = sum(tx.before.players, 'paid')
  const targets = []
  const counters = []
  const extras = []
  const duration = win ? 615 : all ? 560 : tx.type === 'raise' ? 410 : 350
  const intro = win ? 335 : all && !tx.origins ? 215 : 0
  const stagger = win ? 440 : all ? 475 : tx.type === 'raise' ? 163 : 86
  const end = intro + duration + stagger
  if (big) {
    const bloom = root.querySelector('.pool')
    if (bloom)
      animations.push(
        bloom.animate(
          [
            { opacity: 1, scale: '1' },
            { opacity: 1, scale: '1.15', filter: 'brightness(1.65)', offset: 0.33 },
            { opacity: 1, scale: '1.28', filter: 'brightness(2.2)', offset: 0.72 },
            { opacity: win ? 0 : 1, scale: '1' },
          ],
          { duration: end, fill: 'both' },
        ),
      )
  }
  if (win) {
    // Rotate the winner into focus before the rake. Split the visible pile by share.
    const wins = tx.after.wins
    const total = sum(wins, 'amount')
    const seen = new Set()
    for (const w of wins) {
      const seat = root.querySelector('[data-seat="' + w.i + '"]')
      const dest = seat?.querySelector('.face') || root.querySelector('.more')
      const point = midpoint(dest)
      targets.push(point)
      const balance = seat?.querySelector('.balance')
      if (balance) counters.push([balance, tx.before.players[w.i].stack, tx.after.players[w.i].stack])
      if (!seen.has(dest)) impact(point, true, intro + duration * 0.85 + stagger * 0.48, true)
      seen.add(dest)
    }
    const order = chips.reverse()
    let index = 0,
      limit = wins[0].amount
    order.forEach((chip, i) => {
      const from = midpoint(chip)
      const fraction = i / Math.max(1, order.length - 1)
      while (index < wins.length - 1 && ((i + 0.5) * total) / order.length > limit)
        limit += wins[++index].amount
      const target = targets[index]
      const dest = { x: target.x + (Math.random() - 0.5) * 26, y: target.y + (Math.random() - 0.5) * 20 }
      animations.push(arc(chip, dest, from, duration, intro + fraction * stagger, 1.35, tx.type))
    })
    counters.push([pot, start, 0])
  } else {
    const newChips = chips.slice(-tx.arrivals.length)
    // At the display limit, leave the previous top layers in place under the new arrivals.
    const retained = chips.length - newChips.length
    tx.pile.slice(retained).forEach((color, n) => {
      const under = newChips[n].cloneNode(false)
      under.src = art(color, 1, true)
      pile.prepend(under)
      extras.push(under)
    })
    const tray = Array.from(document.querySelectorAll('.chips .token'), midpoint)
    if (!tx.origins) {
      const rack = document.querySelectorAll('.chips .token')
      for (const color of new Set(tx.arrivals)) {
        const src = rack[color]
        if (!src || all) continue
        const dx = (center.x - tray[color].x) * 0.055,
          dy = (center.y - tray[color].y) * 0.055
        src.animate(
          [
            { translate: '0 0' },
            { translate: dx + 'px ' + dy + 'px', offset: 0.26, filter: 'brightness(1.35)' },
            { translate: '0 2px', offset: 0.72 },
            { translate: '0 0' },
          ],
          { duration: 290 },
        )
      }
    }
    const count = Math.max(newChips.length, all ? 32 : tx.type === 'raise' ? 5 : 2)
    // A short stack can still make an all-in splash. Extra accents disappear under the pile.
    const accents = count - newChips.length
    for (let i = 0; i < count; i++) {
      const delay = intro + (i / Math.max(1, count - 1)) * stagger
      const real = i >= accents
      const chip = real ? newChips[i - accents] : new Image()
      const color = real ? Number(chip.dataset.color) : all ? i % 5 : tx.arrivals[i % tx.arrivals.length]
      if (!real) {
        chip.className = 'puck extra'
        chip.src = art(color, 1, true)
        chip.alt = ''
        pile.append(chip)
        extras.push(chip)
      }
      const animation = arc(
        chip,
        tx.origins?.[color] || tray[color] || midpoint(actor),
        midpoint(chip),
        duration,
        delay,
        all ? 1.62 : tx.type === 'raise' ? 0.87 : 0.18,
        tx.type,
      )
      if (!real) animation.onfinish = () => chip.remove()
      animations.push(animation)
    }
    impact(center, big, intro + duration * 0.84)
    if (all && !tx.origins) lightBurst(tray[2], false, 95)
    if (all) {
      impact(center, true, end - 95)
      root.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(3px)' },
          { transform: 'translateY(-2px)' },
          { transform: 'none' },
        ],
        { duration: 195, delay: end - 180 },
      )
    }
    counters.push(
      [pot, start, start + tx.paid],
      [
        actor.querySelector('.balance'),
        tx.before.players[tx.before.turn].stack,
        tx.before.players[tx.before.turn].stack - tx.paid,
      ],
    )
  }
  const land = intro + duration * 0.77
  let frame
  function tick() {
    const elapsed = animations.at(-1)?.currentTime ?? 0
    const progress = Math.max(0, Math.min(1, (elapsed - land) / (end - land)))
    for (const [node, a, b] of counters) node.textContent = fmt(Math.round(a + (b - a) * progress))
    if (progress < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  const hit = setTimeout(
    () => {
      sound(big ? 'impact' : 'land')
      const node = win ? actor.querySelector('.profile') : pot
      node.animate(
        [
          { scale: '1' },
          { scale: big ? '1.25' : '1.13', filter: 'brightness(1.35) drop-shadow(0 0 10px #ffb944aa)' },
          { scale: '.97' },
          { scale: '1' },
        ],
        { duration: big ? 525 : 305 },
      )
    },
    land + stagger * 0.5,
  )
  let active = true
  const finish = () => {
    if (active) {
      for (const [node, , final] of counters) node.textContent = fmt(final)
      active = false
      tx.settle()
    }
  }
  Promise.all(animations.map((a) => a.finished)).then(finish, finish)
  // A backgrounded or interrupted browser must never leave the hand locked.
  const fallback = setTimeout(finish, end + 450)
  return () => {
    active = false
    clearTimeout(hit)
    clearTimeout(fallback)
    cancelAnimationFrame(frame)
    for (const a of animations) {
      a.effect?.target?.classList.remove('flight')
      a.cancel()
    }
    for (const node of extras) node.remove()
  }
}
export function useMotion(ref, event, game, transition) {
  const previous = useRef([])
  useLayoutEffect(() => {
    if (!transition) return
    try {
      return ['fold', 'check'].includes(transition.type)
        ? tableAction(ref.current, transition)
        : transfer(ref.current, transition)
    } catch {
      transition.settle()
    }
  }, [transition, ref])
  useLayoutEffect(() => {
    if (transition && transition.type !== 'win') return
    const root = ref.current
    const slots = Array.from(root.querySelectorAll('.seat'))
    // A new action can arrive before the previous rotation settles.
    for (const el of slots) for (const animation of el.getAnimations()) animation.cancel()
    if (event?.type === 'undo' || event?.type === 'deal')
      for (const el of document.querySelectorAll('.wave,.embers,.knock,.landingLight')) el.remove()
    const order = slots.map((n) => n.dataset.seat)
    const before = previous.current
    previous.current = order
    if (!event || matchMedia('(prefers-reduced-motion: reduce)').matches || !root.animate) return
    const { type } = event
    const positions = slots.map(midpoint)
    if (type === 'rebuy') return
    // Fan the pair as it reaches the next player, preserving the resting tilt.
    if (order[0] !== before[0] || type === 'deal') {
      root.querySelectorAll('.front .backs i').forEach((card, i) => {
        const side = i ? 1 : -1
        card.animate(
          [
            { rotate: side * -13 + 'deg', translate: -side * 27 + '% 14%', opacity: 0 },
            { rotate: side * 4 + 'deg', translate: side * 4 + '% -3%', opacity: 1, offset: 0.72 },
            { rotate: '0deg', translate: '0 0', opacity: 1 },
          ],
          { duration: 330, delay: i * 38, fill: 'backwards', easing: 'cubic-bezier(.22,.68,.26,1)' },
        )
      })
    }
    for (const [n, el] of slots.entries()) {
      const old = before.indexOf(el.dataset.seat)
      if (type === 'deal' || !positions[old]) {
        el.animate(
          [
            { opacity: 0, transform: 'translateY(-20px) scale(.85)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 250, delay: n * 30, fill: 'backwards' },
        )
        continue
      }
      if (old === n) continue
      const dx = positions[old].x - positions[n].x,
        dy = positions[old].y - positions[n].y
      // Slide nearby opponents. Bring the next player into focus separately.
      const adjacent =
        old !== 0 && n !== 0 && (old - n + slots.length) % slots.length === 1 && slots.length > 2
      const curve = Math.min(1, innerWidth / 800)
      const start = 'translate(' + dx + 'px,' + dy + 'px)'
      const frames = adjacent
        ? [
            { transform: start, opacity: 0.86 },
            {
              transform:
                'translate(' + (dx * 0.5 - dy * 0.11 * curve) + 'px,' + (dy * 0.5 + dx * 0.1 * curve) + 'px)',
              offset: 0.5,
            },
            { transform: 'none', opacity: 1 },
          ]
        : [
            { transform: 'translateY(14px) scale(.84)', opacity: 0 },
            { transform: 'translateY(-2px) scale(1.04)', opacity: 1, offset: 0.73 },
            { transform: 'none', opacity: 1 },
          ]
      el.animate(frames, {
        duration: adjacent ? 370 : 315,
        delay: 0,
        fill: 'backwards',
        easing: 'cubic-bezier(.22,.78,.28,1)',
      })
    }
  }, [event, game, ref, transition])
}
