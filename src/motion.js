import { useLayoutEffect, useRef } from 'react'
import { potArt } from './art'
import { format as fmt, sum } from './game'
import { celebrate, lightBurst } from './light'
import { sound, chipContact } from './sound'
import { chipLayer } from './chipScene'
import { rackHeights } from './pile'

function midpoint(el) {
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

// Short-lived light and impact effects run independently of the chip clock.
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
    const dir = root.closest('[data-flip=true]') ? -1 : 1
    const dx = (board.x - origin.x) * 0.82 * dir - Math.min(82, innerWidth * 0.21)
    const dy = (board.y - origin.y) * 0.71 * dir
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
              translate: dx * 0.38 - 19 + 'px ' + dy * 0.36 + 'px',
              rotate: -28 + sign * 9 + 'deg',
              scale: 0.97,
              offset: 0.53,
              opacity: 1,
              filter: 'brightness(1.15) drop-shadow(4px 14px 6px #000a)',
            },
            {
              translate: dx * 0.88 + 'px ' + dy * 0.88 + 'px',
              rotate: -60 + sign * 7 + 'deg',
              scale: 0.69,
              offset: 0.82,
              opacity: 0.92,
              filter: 'brightness(.88) drop-shadow(1px 2px 2px #0007)',
            },
            { translate: dx + 'px ' + dy + 'px', rotate: -65 + sign * 6 + 'deg', scale: 0.59, opacity: 0 },
          ],
          { duration: 503, delay: i * 54, fill: 'both', easing: 'cubic-bezier(.38,0,.24,1)' },
        ),
      )
    }
  } else {
    // Two knuckle taps. The second is slightly firmer.
    animations.push(
      cards.animate(
        [
          { transform: 'translateY(0)' },
          { transform: 'translateY(4px)', offset: 0.13 },
          { transform: 'translateY(-2px)', offset: 0.32 },
          { transform: 'translateY(6px)', offset: 0.46 },
          { transform: 'translateY(-1px)', offset: 0.69 },
          { transform: 'translateY(0)' },
        ],
        { duration: 435 },
      ),
    )
    for (const [i, card] of [...cards.children].entries()) {
      animations.push(
        card.animate(
          [
            { rotate: '0deg' },
            { rotate: (i ? 5 : -4) + 'deg', offset: 0.15 },
            { rotate: '0deg', offset: 0.32 },
            { rotate: (i ? 7 : -6) + 'deg', offset: 0.47 },
            { rotate: '0deg' },
          ],
          { duration: 430 },
        ),
      )
    }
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
      { opacity: 1, transform: 'scale(.72,1.06)', offset: 0.15 },
      { opacity: 0, transform: 'scale(' + (big ? 1.45 : 0.9) + ',.2)' },
    ],
    big ? 520 : 310,
    delay,
  )
}

// The rack and the pot use renders with matching camera angles. Sample one
// parabolic toss, then two damped bounces. The final frame is the actual puck.
function fly(node, source, landing, duration, delay, mode, index, baseSize, tracks, accent = false) {
  const payout = mode === 'win'
  const big = mode === 'all' || payout
  // Flight nodes are inside the table. Convert viewport deltas back to local coordinates.
  const dir = node.closest('[data-flip=true]') ? -1 : 1
  const docking = payout && landing.size
  const sign = index % 2 ? 1 : -1
  const phase = ((index * 37 + 13) % 31) / 31
  // A full swipe can end right over the target. Keep enough height for a visible toss.
  const distance = Math.max(
    mode === 'all' ? Math.min(235, innerHeight * 0.31) : 0,
    Math.hypot(landing.x - source.x, landing.y - source.y),
  )
  const speed = Math.min(1, Math.hypot(source.vx || 0, source.vy || 0) / 2)
  const rise =
    (1 + speed * 0.18) *
    Math.min(innerHeight * 0.16, (distance * 0.18 + 15) * (big ? 1.25 : mode === 'raise' ? 1 : 0.75)) *
    (0.74 + phase * 0.4)
  const spread =
    Math.min(innerWidth * 0.19, distance * 0.25) * (docking ? 0.68 : big ? 1 : mode === 'raise' ? 0.64 : 0.3)
  const turn = (big ? 112 : 46) * sign * (0.65 + phase) + (source.vx || 0) * 20
  const stamp = node.style.transform
  const ratio = Math.min(1.85, (source.size || baseSize) / baseSize)
  const lane = Math.max(
    baseSize * 0.43,
    Math.min(
      innerWidth - baseSize * 0.43,
      (source.x + landing.x) / 2 + sign * spread * (0.45 + phase * 0.55),
    ),
  )
  // Fan a payout around the winner's name, converging on rack columns.
  const acrossTable = docking && innerHeight > innerWidth
  const side = landing.x < innerWidth / 2 ? -1 : 1
  const channel = acrossTable ? innerWidth * (0.5 + side * (0.31 + phase * 0.07)) : lane
  const bend = dir * (channel - (source.x + landing.x) / 2)
  const samples = []
  const color = Number(node.dataset.color)
  const frames = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    const travel = Math.min(1, t / (payout && !docking ? 0.96 : 0.8))
    const u = travel + 0.075 * Math.sin(Math.PI * travel)
    const arc = 4 * u * (1 - u)
    // Ballistic rise, then a smaller second rebound. Freeze contact in the pile.
    const contact = Math.max(0, (t - 0.8) * 5)
    const phaseBounce = contact < 0.625 ? contact / 0.625 : (contact - 0.625) / 0.375
    const bounce =
      payout && !docking ? 0 : 4 * phaseBounce * (1 - phaseBounce) * (contact < 0.625 ? 0.78 : 0.18)
    const flick = Math.pow(1 - u, 3) * u * duration * 0.38
    const x =
      (landing.x - source.x) * dir * (payout ? u : u - 1) +
      (source.vx || 0) * flick +
      arc * bend * (acrossTable ? 0.72 + 0.62 * u : 1) +
      sign * bounce * 2.3
    const y =
      (landing.y - source.y) * dir * (payout ? u : u - 1) +
      (source.vy || 0) * flick -
      arc * rise -
      bounce * (big ? 8 : 5)
    const roll =
      (source.angle || 0) * (1 - u) +
      (big && index % 5 === 0 ? 360 * sign * u : turn * arc) +
      sign * bounce * 5
    const tilt =
      (source.tilt || 0) * (1 - u) +
      Math.sin(2 * Math.PI * u) * (big ? 40 + phase * 15 : 21 + phase * 9) +
      bounce * 12 * sign
    const endScale = docking ? Math.min(1.75, landing.size / baseSize) : 0.25
    const scale =
      (payout ? 1 + (endScale - 1) * u * u : 1 + (ratio - 1) * (1 - u)) + arc * (mode === 'all' ? 0.35 : 0.18)
    const yaw = (big && index % 6 === 1 ? 360 * u : 24 * arc) * sign
    // Project the same toss into viewport coordinates. Start with the actual
    // orientation at release and converge on the rack/pot camera at contact.
    const base = payout ? source : landing
    const startElevation = source.elevation ?? (payout ? 26 : 42)
    const finishElevation = docking ? 42 : 26
    const pitch = startElevation + (finishElevation - startElevation) * u
    const elevation = Math.min(82, pitch + (big && index % 6 === 1 ? -65 * arc : tilt * (big ? 0.5 : 0.74)))
    const bank = (source.bank || 0) * (1 - u) + sign * arc * (big ? 21 : 12) + bounce * sign * 4
    const lift = (source.lift || 0) * (1 - u) + arc * rise + bounce * (big ? 8 : 5)
    const margin = baseSize * scale * 0.49
    samples.push({
      x: Math.min(innerWidth - margin, Math.max(margin, base.x + x * dir)),
      y: base.y + y * dir,
      diameter: baseSize * scale,
      angle: roll,
      elevation,
      bank,
      lift,
    })
    return {
      transform:
        `translate3d(${x}px,${y}px,0) perspective(380px) rotateX(${tilt}deg) rotateY(${yaw}deg) rotate(${roll}deg) scale(${scale}) ${stamp}`.trim(),
      opacity: payout
        ? docking
          ? Math.max(0, Math.min(1, (0.94 - t) * 9))
          : Math.min(1, (1 - t) * 5)
        : (accent ? Math.min(1, (1 - t) * 5) : 1) * (source.angle != null ? 1 : Math.min(1, t * 12)),
      zIndex: (payout ? i > 0 : i < 32) ? 200 - index : parseInt(node.style.zIndex) || 1,
    }
  })
  tracks.push({
    node,
    color,
    delay,
    duration,
    frames,
    samples,
    label: source.label,
    landing,
    contact: delay + duration * (payout && !docking ? 0.96 : 0.8),
  })
  node.classList.add('flight')
  // A single transfer clock drives the entire pile. Do not create a separate
  // compositor layer for every chip of an all-in or payout.
  if (!big) return node.animate(frames, { duration, delay, fill: 'both' })
}

// One transparent drawing surface for the entire transfer. Hand settled chips
// back to the pile as they land, leaving its native layer order intact.
function flightScene(tracks, dir, mode) {
  let scene = chipLayer(dir, mode)
  const payout = mode === 'win'
  const bulk = payout || mode === 'all'
  const fallback = []
  function useSprites(time) {
    if (!bulk) return
    for (const { node, frames, duration, delay } of tracks) {
      node.style.removeProperty('visibility')
      fallback.push(node.animate(frames, { duration, delay: delay - time, fill: 'both' }))
    }
  }
  if (!scene) useSprites(0)
  let nextSound = 0
  let nextContact = 0
  const contacts = [...tracks].sort((a, b) => a.contact - b.contact)
  const close = () => {
    scene?.close()
    for (const animation of fallback) animation.cancel()
    for (const { node } of tracks) {
      node.classList.remove('flight')
      node.style.removeProperty('visibility')
    }
  }
  function paint(time) {
    while (nextContact < contacts.length && contacts[nextContact].contact <= time) {
      const hit = contacts[nextContact++]
      if (tracks.length > 1 && time >= nextSound && time - hit.contact < 85) {
        chipContact(hit.landing.x, hit.color, mode === 'all' ? 0.24 : payout ? 0.2 : 0.15)
        nextSound = time + (payout ? 46 : 36)
      }
    }
    if (!scene) return
    const poses = []
    for (const { samples, node, delay, duration, frames, color, label } of tracks) {
      const progress = (time - delay) / duration
      if (progress >= 1 && payout) {
        node.style.visibility = 'hidden'
        continue
      }
      if (progress >= 1 || (payout && progress < 0)) {
        if (node.style.visibility) node.style.removeProperty('visibility')
        continue
      }
      if (!node.style.visibility) node.style.visibility = 'hidden'
      const frame = Math.max(0, progress) * (samples.length - 1)
      const j = Math.min(samples.length - 2, Math.floor(frame)),
        mix = frame - j
      const a = samples[j],
        b = samples[j + 1]
      const opacity = frames[j].opacity * (1 - mix) + frames[j + 1].opacity * mix
      if (opacity < 0.01) continue
      const pose = { color, opacity, label: progress < 0.2 ? label : '', order: delay }
      for (const key of ['x', 'y', 'diameter', 'angle', 'bank', 'elevation', 'lift'])
        pose[key] = a[key] + (b[key] - a[key]) * mix
      poses.push(pose)
    }
    poses.sort(
      (a, b) =>
        dir * (a.y - b.y) + 1.45 * (a.lift - b.lift) + (mode === 'all' ? (b.order - a.order) * 0.15 : 0),
    )
    // Preserve flight progress if the browser evicts the canvas.
    if (!scene.paint(poses)) {
      scene.close()
      scene = null
      useSprites(time)
      if (!bulk) for (const { node } of tracks) node.style.removeProperty('visibility')
    }
  }
  return { paint, close }
}

// Measure once before any rack writes. Reveal only whole layers, synchronized
// to the flight clock. Each column keeps its own stable base and hit area.
function prepareRack(root, tx) {
  const win = tx.type === 'win'
  const player = win ? tx.after.players[tx.after.wins[0].i] : tx.before.players[tx.before.turn]
  const from = rackHeights(player, player.stack - (win ? tx.after.wins[0].amount : 0))
  const to = rackHeights(player, player.stack - (win ? 0 : tx.paid))
  const nodes = root.closest('.app').querySelectorAll(win ? '.awardRack .liveToken' : '.chips .liveToken')
  return Array.from(nodes, (node, i) => {
    const flipped = root.closest('[data-flip=true]')
    const { width, bottom, left, top } = node.getBoundingClientRect()
    const layers = [...node.querySelectorAll('.clay')]
    let current = layers.length
    return {
      node,
      from: from[i],
      to: to[i],
      point(depth) {
        return {
          x: left + width / 2,
          y:
            (flipped ? top : bottom) - (flipped ? -1 : 1) * width * (0.414 + Math.max(0, depth - 1) * 0.0635),
          size: width,
        }
      },
      set(depth) {
        if (current === depth) return
        for (let j = Math.min(current, depth); j < Math.max(current, depth); j++) {
          layers[j].style.visibility = j < depth ? '' : 'hidden'
        }
        current = depth
        node.dataset.height = depth
        node.style.setProperty('--top', Math.max(0, depth - 1))
      },
    }
  })
}

function transfer(root, tx) {
  const win = tx.type === 'win',
    all = tx.type === 'all',
    big = win || all
  const pile = root.querySelector('.pile')
  const chips = [...pile.querySelectorAll('.puck')]
  // Capture the entire pile before starting any transforms. Interleaving
  // measurements and animation writes forces layout for every chip on WebKit.
  const chipSize = chips[0]?.offsetWidth || 48
  const positions = new Map(chips.map((chip) => [chip, midpoint(chip)]))
  const center = midpoint(pile)
  const rows = Array.from(positions.values(), (p) => p.y)
  if (rows.length) center.y = (Math.min(...rows) + Math.max(...rows)) / 2
  const pot = root.querySelector('#pot strong')
  const animations = []
  const actor = root.querySelector('.front')
  const rack = prepareRack(root, tx)
  const start = win ? sum(tx.after.wins, 'amount') : sum(tx.before.players, 'paid')
  const targets = []
  const counters = []
  const extras = []
  const tracks = []
  const singlePush = tx.origins && Object.keys(tx.origins).length === 1
  const oneChip = tx.selected && !big && tx.arrivals.length === 1
  const duration = big ? 610 : singlePush ? 355 : tx.type === 'raise' ? 475 : 385
  const intro = win ? 280 : all && !tx.origins ? 130 : 0
  const stagger = win ? 445 : all ? 510 : oneChip ? 0 : tx.type === 'raise' ? 178 : 100
  const end = intro + duration + stagger
  const land = intro + duration * 0.8
  const dir = root.closest('[data-flip=true]') ? -1 : 1
  const swiped = all && Object.keys(tx.origins || {}).length > 1
  const releaseAt = [[], [], [], [], []]
  // Keep a shared timeline even when only one chip travels or a flight ends early.
  const clock = root.animate([{}, {}], { duration: end })
  animations.push(clock)
  for (const col of rack) col.set(swiped ? 0 : col.from)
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
    celebrate(center)
    // Rotate the winner into focus before the rake. Split the visible pile by share.
    const wins = tx.after.wins
    const total = sum(wins, 'amount')
    const seen = new Set()
    for (const w of wins) {
      const seat = root.querySelector('[data-seat="' + w.i + '"]')
      const dest =
        seat?.querySelector('.face') || seat?.querySelector('.balance') || root.querySelector('.more')
      const point = midpoint(dest)
      targets.push(point)
      const balance = seat?.querySelector('.balance')
      if (balance)
        counters.push([balance, tx.after.players[w.i].stack - w.amount, tx.after.players[w.i].stack])
      if (!seen.has(dest)) impact(point, true, intro + duration * 0.85 + stagger * 0.48, true)
      seen.add(dest)
    }
    // Rake the exposed faces first, then peel down toward the base.
    const order = chips.reverse().sort((a, b) => +b.dataset.layer - +a.dataset.layer)
    let index = 0,
      limit = wins[0].amount
    order.forEach((chip, i) => {
      const from = positions.get(chip)
      const fraction = i / Math.max(1, order.length - 1)
      while (index < wins.length - 1 && ((i + 0.5) * total) / order.length > limit)
        limit += wins[++index].amount
      const target = targets[index]
      const col = rack[+chip.dataset.color]
      const dest = col
        ? col.point(Math.round(col.from + (col.to - col.from) * fraction))
        : { x: target.x + (Math.random() - 0.5) * 26, y: target.y + (Math.random() - 0.5) * 20 }
      const delay = intro + fraction * stagger
      fly(chip, from, dest, duration, delay, tx.type, i, chipSize, tracks)
    })
    rack.forEach((col, i) => {
      const node = col.node
      const delay = land + stagger * (0.36 + i * 0.095)
      if (i === 1 || i === 4) flash(col.point(col.to), delay, false)
      animations.push(
        node.animate(
          [
            { transform: 'translateY(0)' },
            { transform: 'translateY(3px) scaleY(.95)', filter: 'brightness(1.65)', offset: 0.2 },
            { transform: 'translateY(-4px) scaleY(1.03)', offset: 0.55 },
            { transform: 'translateY(0)' },
          ],
          { duration: 212, delay },
        ),
      )
    })
    counters.push([pot, start, 0])
  } else {
    const newChips = chips.slice(-tx.arrivals.length)
    // At the display limit, leave the previous top layers in place under the new arrivals.
    const retained = chips.length - newChips.length
    tx.pile.slice(retained).forEach((color, n) => {
      const under = newChips[n].cloneNode(false)
      under.src = potArt(color)
      pile.prepend(under)
      extras.push(under)
    })
    const used = new Set()
    const mirrors = [...pile.querySelectorAll('[data-base]')]
    const origins = Object.values(tx.origins || {})
    const release = origins.length === 1 ? origins[0] : null
    const seatOrigin = rack.length ? null : midpoint(actor)
    const displaced = rack.reduce((n, col) => n + col.from - col.to, 0)
    const count =
      all || release || tx.selected
        ? newChips.length
        : Math.max(newChips.length, Math.min(displaced, 18), tx.type === 'raise' ? 5 : 2)
    // Calls and raises get extra motion under the pile. All-ins use exactly the visible rack.
    for (let i = 0; i < count; i++) {
      const progress = i / Math.max(1, count - 1)
      const delay = intro + progress * stagger
      const real = i < newChips.length
      const chip = real ? newChips[i] : new Image()
      const color = real ? Number(chip.dataset.color) : tx.arrivals[i % tx.arrivals.length]
      if (!real) {
        chip.className = 'puck extra'
        chip.src = potArt(color)
        chip.dataset.color = color
        chip.alt = ''
        pile.append(chip)
        extras.push(chip)
      }
      const col = rack[color]
      const lifted = all ? releaseAt[color].length : col ? Math.round(progress * (col.from - col.to)) : 0
      releaseAt[color].push(delay + 22)
      const origin = origins.length > 1 && tx.origins[color]
      const startPoint =
        (i === 0 ? release : null) ||
        (origin && {
          ...origin,
          x: origin.x - dir * Math.sin(((origin.bank || 0) * Math.PI) / 180) * lifted * origin.size * 0.0635,
          y: origin.y + dir * lifted * origin.size * 0.0635,
          angle: origin.angle + (lifted ? ((lifted * 17) % 29) - 14 : 0),
        }) ||
        col?.point(col.from - lifted) ||
        seatOrigin
      const animation = fly(
        chip,
        startPoint,
        positions.get(chip) || center,
        duration,
        delay,
        tx.type,
        i,
        chipSize,
        tracks,
        !real,
      )
      if (!real && animation) animation.onfinish = () => chip.remove()
      if (!used.has(color) && rack[color]) {
        used.add(color)
        animations.push(
          col.node.animate(
            [
              { translate: '0 0' },
              { translate: '0 4px', scale: '.93', offset: 0.21 },
              { translate: '0 -3px', scale: '1.035', offset: 0.55 },
              { translate: '0 0', scale: '1' },
            ],
            { duration: 235, delay },
          ),
        )
      }
      const reflection = mirrors.find((m) => +m.dataset.base === retained + i)
      if (real && reflection)
        animations.push(
          reflection.animate([{ opacity: 0 }, { opacity: 1 }], {
            delay: delay + duration * 0.76,
            duration: 85,
            fill: 'backwards',
          }),
        )
      if (animation) animations.push(animation)
    }
    impact(center, big, intro + duration * 0.8)
    if (tx.type === 'raise') flash(center, end - 134, false)
    // Ripple the settled chips outward from the impact point without moving the flight targets.
    const settled = chips.slice(0, retained)
    settled.forEach((chip, i) => {
      const contact = positions.get(chip)
      const dx = contact.x - center.x,
        dy = contact.y - center.y
      const delay = intro + duration * 0.8 + Math.min(80, Math.hypot(dx, dy) * 0.65)
      const lift = (all ? 5 : tx.type === 'raise' ? 2.3 : 1.2) * (1 + Number(chip.dataset.layer) * 0.05)
      animations.unshift(
        chip.animate(
          [
            { transform: 'translateY(0)' },
            {
              transform:
                'translate(' + dx * 0.028 + 'px,' + -lift + 'px) rotate(' + Math.sign(dx) * 1.6 + 'deg)',
              offset: 0.3,
            },
            { transform: 'translateY(1px)', offset: 0.72 },
            { transform: chip.style.transform },
          ],
          { duration: all ? 260 : 150, delay },
        ),
      )
    })
    if (all) {
      impact(center, true, end - 95)
      pot.parentElement.animate(
        [{ filter: 'none' }, { filter: 'drop-shadow(0 0 12px #ffb341aa)' }, { filter: 'none' }],
        { duration: 420, delay: end - 320 },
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
  const scene = flightScene(tracks, dir, tx.type)
  scene.paint(0)
  let frame
  function tick() {
    const elapsed = clock.currentTime ?? 0
    scene.paint(elapsed)
    const rackProgress = Math.max(
      0,
      Math.min(1, (elapsed - (win ? land : intro) - 18) / Math.max(1, stagger)),
    )
    for (let i = 0; i < rack.length; i++) {
      const col = rack[i]
      if (all) col.set(swiped ? 0 : releaseAt[i].filter((time) => time > elapsed).length)
      else col.set(Math.round(col.from + (col.to - col.from) * rackProgress))
    }
    const progress = Math.max(0, Math.min(1, (elapsed - land) / (end - land)))
    for (const [node, a, b] of counters) {
      const fraction = !win && node !== pot ? rackProgress : progress
      const value = fmt(Math.round(a + (b - a) * fraction))
      if (node.textContent !== value) {
        if (node === pot) node.style.setProperty('--digits', value.length)
        node.textContent = value
      }
    }
    if (progress < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  const hit = setTimeout(
    () => {
      if (big && !document.hidden && !root.closest('[data-haptics=false]'))
        navigator.vibrate?.(win ? [22, 40, 12] : 22)
      sound(
        win ? 'rake' : all ? 'impact' : oneChip ? 'landSingle' : tx.type === 'raise' ? 'raiseLand' : 'land',
      )
      const node = win ? actor.querySelector('.profile') : pot
      node.animate(
        [
          { scale: '1' },
          { scale: big ? '1.11' : '1.055', filter: 'brightness(1.35) drop-shadow(0 0 10px #ffb944aa)' },
          { scale: '.97' },
          { scale: '1' },
        ],
        { duration: big ? 525 : 305 },
      )
    },
    land + stagger * (win ? 0.62 : all ? 0.18 : 0.5),
  )
  let active = true
  const finish = () => {
    if (active) {
      rack.forEach((col) => col.set(col.to))
      for (const [node, , final] of counters) node.textContent = fmt(final)
      pot.style.setProperty('--digits', fmt(win ? start : start + tx.paid).length)
      active = false
      tx.settle()
    }
  }
  Promise.all(animations.map((a) => a.finished)).then(finish, finish)
  // A backgrounded or interrupted browser must never leave the hand locked.
  const fallback = setTimeout(finish, end + 450)
  return () => {
    active = false
    scene.close()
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
    const rotation = matchMedia('(orientation: portrait)')
    const interrupt = () => {
      for (const el of document.querySelectorAll('.wave,.embers,.knock,.landingLight,.prizeShower,.carried'))
        el.remove()
      // The move is already saved. Don't replay an old flight in the new viewport.
      transition?.interrupt()
    }
    const visibility = () => {
      if (document.hidden) interrupt()
    }
    window.addEventListener('pagehide', interrupt)
    rotation.addEventListener('change', interrupt)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', interrupt)
      rotation.removeEventListener('change', interrupt)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [transition])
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
      for (const el of document.querySelectorAll('.wave,.embers,.knock,.landingLight,.prizeShower'))
        el.remove()
    const order = slots.map((n) => n.dataset.seat)
    const before = previous.current
    previous.current = order
    if (
      !event ||
      root.closest('[data-instant="true"]') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !root.animate
    )
      return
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
      const dir = el.closest('[data-flip=true]') ? -1 : 1
      const dx = (positions[old].x - positions[n].x) * dir,
        dy = (positions[old].y - positions[n].y) * dir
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
