// A short-lived transparent layer local to the collision. Particle count is
// independent of the pot size, so a big stack doesn't add any layout work.
export function lightBurst(point, big, delay, payout = false) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.className = 'embers'
  canvas.setAttribute('aria-hidden', 'true')
  const radius = big ? Math.min(245, innerWidth * 0.64) : 114
  const ratio = Math.min(1.5, devicePixelRatio || 1)
  canvas.width = canvas.height = Math.round(radius * 2 * ratio)
  Object.assign(canvas.style, {
    width: radius * 2 + 'px',
    height: radius * 2 + 'px',
    left: point.x - radius + 'px',
    top: point.y - radius + 'px',
  })
  ctx.scale(ratio, ratio)
  ctx.translate(radius, radius)
  ctx.globalCompositeOperation = 'lighter'
  const palette = payout ? ['#ffb53f', '#ffe49a', '#fffacf'] : ['#f53717', '#ff932e', '#ffe7ae']
  const count = big ? 65 : 18
  const sparks = Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * (i + Math.random())) / count
    const power = 0.44 + Math.random() * 0.56
    return {
      vx: Math.cos(angle) * power * radius * 0.88,
      vy: -(Math.sin(angle) * power + 0.08) * radius * 1.55,
      lag: Math.random() * 0.23,
      time: 0.48 + Math.random() * 0.49,
      size: 0.55 + Math.random() * (big ? 1.95 : 1.25),
      color: palette[i % 3],
      flare: i % 6 === 0,
      phase: Math.random() * 6.28,
    }
  })
  const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.86)
  bloom.addColorStop(0, payout ? '#ffbc618f' : '#ff8e585c')
  bloom.addColorStop(0.4, payout ? '#ff921d42' : '#fb2d133c')
  bloom.addColorStop(1, '#fa330000')
  const span = big ? 890 : 535
  let start
  function frame(now) {
    if (!canvas.isConnected || document.hidden) {
      canvas.remove()
      return
    }
    start ??= now
    const t = (now - start) / span
    if (t >= 1) {
      canvas.remove()
      return
    }
    ctx.clearRect(-radius, -radius, radius * 2, radius * 2)
    ctx.globalAlpha = Math.max(0, 1 - t * 1.8)
    ctx.fillStyle = bloom
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
    for (const p of sparks) {
      const u = (t - p.lag) / p.time
      if (u <= 0 || u >= 1) continue
      const x = p.vx * u * (1.65 - 0.65 * u),
        y = p.vy * u + radius * u * u * 0.91
      const alpha = Math.min(1, u * 10) * (1 - u * u)
      const s = p.size * (1 - u * 0.53)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.atan2(p.vy + radius * 1.82 * u, p.vx * (1.65 - 1.3 * u)))
      ctx.globalAlpha = alpha * 0.26
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.ellipse(0, 0, s * 3.4, s * 2.45, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = alpha
      if (p.flare) {
        ctx.rotate(Math.PI * u * 3 + p.phase)
        ctx.fillRect(-s * 1.45, -s, s * 2.9, 2 * s)
        ctx.fillStyle = '#fff7cf'
        ctx.fillRect(-s, -s * 0.4, 2 * s, 0.8 * s)
      } else {
        ctx.fillRect(-s * (5 - 4 * u), -s * 0.52, s * (6 - 4 * u), s * 1.04)
      }
      ctx.restore()
    }
    requestAnimationFrame(frame)
  }
  document.body.append(canvas)
  setTimeout(() => requestAnimationFrame(frame), delay)
}
