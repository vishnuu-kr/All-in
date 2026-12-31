// Orthographic projection of a clay cylinder. Match the two Blender cameras
// (42° at the rack, 26° in the pot) and the model's thickness/radius of .175.
// The moving edge is the visible half of the cylinder, even when the face is edge-on.
const rad = Math.PI / 180
const turn = Math.PI * 2
const clay = ['#ed2334', '#10ac85', '#18191f', '#8950df', '#e5a34f']
const band = (i) => (i === 4 ? '#301806' : '#fffdf6')
const gold = (i) => (i === 4 ? '#744415' : '#e8ae5e')
const faceCache = new Map()
const pitch = turn / 8
const inlays = [
  [0, 7],
  [9, 16],
]
const spade =
  typeof Path2D !== 'undefined' &&
  new Path2D(
    'M0 -.39 C-.06 -.25 -.34 -.13 -.34 .04 C-.34 .24 -.12 .22 -.035 .14 Q-.04 .26 -.15 .32 L.15 .32 Q.04 .26 .035 .14 C.12 .22 .34 .24 .34 .04 C.34 -.13 .06 -.25 0 -.39Z',
  )
function disk(ctx, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, turn)
  ctx.fill()
}

// Only the engraving is cached. The face normal, beveled lip, side bands,
// contact shadow and reflections are evaluated at the chip's current pose.
function engraving(i, label) {
  const key = i + '-' + label
  if (faceCache.has(key)) return faceCache.get(key)
  const img = document.createElement('canvas')
  img.width = img.height = 192
  const ctx = img.getContext('2d')
  ctx.translate(96, 96)
  ctx.scale(96, 96)
  disk(ctx, 1, clay[i])
  for (let k = 0; k < 8; k++) {
    ctx.save()
    ctx.rotate(k * pitch)
    for (const [a, b] of inlays) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, 1, (a * pitch) / 40, (b * pitch) / 40)
      ctx.fillStyle = band(i)
      ctx.fill()
    }
    ctx.rotate(0.7 * pitch)
    ctx.fillStyle = gold(i)
    ctx.beginPath()
    ctx.moveTo(0.804, 0)
    ctx.lineTo(0.88, -0.062)
    ctx.lineTo(0.955, 0)
    ctx.lineTo(0.88, 0.062)
    ctx.fill()
    ctx.restore()
  }
  disk(ctx, 0.792, clay[i])
  for (const [r, w, color] of [
    [0.986, 0.018, '#fff6'],
    [0.78, 0.016, '#2f1406a0'],
    [0.758, 0.022, gold(i)],
    [0.695, 0.061, band(i)],
    [0.635, 0.014, '#130f12b0'],
    [0.611, 0.015, gold(i)],
  ]) {
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.setLineDash(r === 0.695 ? [0.023, 0.04523] : [])
    ctx.arc(0, 0, r, 0, turn)
    ctx.stroke()
  }
  const well = ctx.createLinearGradient(0, -0.6, 0, 0.65)
  well.addColorStop(0, '#160b144d')
  well.addColorStop(0.45, '#00000009')
  well.addColorStop(1, '#fff1bc1c')
  disk(ctx, 0.6, well)
  ctx.fillStyle = i === 2 && !label ? gold(i) : band(i)
  ctx.shadowColor = '#180911ad'
  ctx.shadowBlur = 1.5
  ctx.shadowOffsetY = 2
  if (label) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '900 47px Inter, sans-serif'
    ctx.scale(0.01, 0.01)
    ctx.fillText(label, 0, 2, 100)
  } else ctx.fill(spade)
  // A change in custom denominations must not grow the cache indefinitely.
  if (faceCache.size >= 16) faceCache.delete(faceCache.keys().next().value)
  faceCache.set(key, img)
  return img
}

function drawChip(ctx, p, dir) {
  const { x, y, diameter, color, angle, elevation, bank, label = '', opacity = 1 } = p
  const radius = diameter * 0.49
  const sine = Math.sin(elevation * rad)
  const h = Math.max(0.008, Math.abs(sine))
  const depth = 0.175 * Math.abs(Math.cos(elevation * rad))
  const spin = angle * rad
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.translate(x, y)
  ctx.rotate(bank * rad + (dir === -1 ? Math.PI : 0))
  ctx.scale(radius, radius)
  ctx.translate(0, -depth / 2)
  // Curved inlays share azimuth with the face markings.
  function wall(start, end) {
    ctx.moveTo(Math.cos(start), depth + h * Math.sin(start))
    ctx.ellipse(0, depth, 1, h, 0, start, end)
    ctx.ellipse(0, -0.012, 1, h, 0, end, start, true)
    ctx.closePath()
  }
  ctx.beginPath()
  wall(0, Math.PI)
  ctx.fillStyle = clay[color]
  ctx.fill()
  ctx.beginPath()
  const offset = ((spin % pitch) + pitch) % pitch
  for (let k = -1; k < 4; k++) {
    for (const [a, b] of inlays) {
      const start = Math.max(0, offset + (k + a / 40) * pitch)
      const end = Math.min(Math.PI, offset + (k + b / 40) * pitch)
      if (end > start) wall(start, end)
    }
  }
  ctx.fillStyle = band(color)
  ctx.fill()
  const light = Math.max(-0.46, Math.min(0.46, ((p.lightX ?? x) / innerWidth - 0.5) * 0.57 + bank * 0.008))
  const side = ctx.createLinearGradient(-1, 0, 1, 0)
  side.addColorStop(0, '#080e22ad')
  side.addColorStop(0.17 + light * 0.14, '#dceaff65')
  side.addColorStop(0.3, '#0a091834')
  side.addColorStop(0.62, '#10080379')
  side.addColorStop(0.83 + light * 0.13, '#ffdd982d')
  side.addColorStop(1, '#080410bd')
  ctx.beginPath()
  wall(0, Math.PI)
  ctx.fillStyle = side
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(0, depth, 1, h, 0, 0, Math.PI)
  ctx.lineWidth = 0.022
  ctx.strokeStyle = '#09091290'
  ctx.stroke()
  // As a disc tips past vertical the opposite stamped face comes into view.
  ctx.scale(1, sine < 0 ? -h : h)
  ctx.save()
  ctx.rotate(sine < 0 ? -spin : spin)
  ctx.drawImage(engraving(color, label), -1, -1, 2, 2)
  ctx.restore()
  const sun = ctx.createLinearGradient(-0.95, -0.45, 0.95, 0.45)
  const reflection = 0.52 + light * 0.6 + (h - 0.6) * 0.28
  sun.addColorStop(0, '#c4deff46')
  sun.addColorStop(Math.max(0.02, reflection - 0.16), '#ffffff00')
  sun.addColorStop(reflection, '#fff7d839')
  sun.addColorStop(Math.min(0.99, reflection + 0.18), '#ffffff00')
  sun.addColorStop(1, '#12081772')
  disk(ctx, 0.997, sun)
  if (sine < 0) disk(ctx, 1, '#1008154f')
  ctx.beginPath()
  ctx.arc(0, 0, 0.976, 3.3 + light, 4.8 + light)
  ctx.lineWidth = 0.03
  ctx.strokeStyle = '#fff9dfa8'
  ctx.stroke()
  ctx.restore()
}

// A small surface travels with each fingertip column. Draw the underlying
// clay slices first, with real offsets along the tilted cylinder's axis.
export function carriedChip(width, color, count, label) {
  if (!spade) return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const ratio = Math.max(1.5, Math.min(devicePixelRatio || 1, 2.5))
  const span = width * 2.35
  canvas.width = canvas.height = Math.ceil(span * ratio)
  ctx.scale(ratio, ratio)
  canvas.style.width = span + 'px'
  canvas.dataset.height = count
  canvas.dataset.color = color
  function paint(p) {
    ctx.clearRect(0, 0, span, span)
    const pitch = width * 0.08575 * Math.cos(p.elevation * rad)
    for (let n = count - 1; n >= 0; n--) {
      drawChip(
        ctx,
        {
          ...p,
          x: span / 2 - Math.sin(p.bank * rad) * n * pitch,
          y: span / 2 + Math.cos(p.bank * rad) * n * pitch,
          angle: p.angle + (n ? ((n * 17) % 29) - 14 : 0),
          color,
          diameter: width,
          label: n ? '' : label,
          lightX: p.x,
        },
        1,
      )
    }
  }
  return { img: canvas, paint }
}

export function chipLayer(dir, kind) {
  if (!spade) return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  canvas.className = 'chipScene'
  canvas.dataset.scene = kind
  canvas.setAttribute('aria-hidden', 'true')
  // Cap the backing store on high-DPI phones and large tablets.
  const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1900000 / (innerWidth * innerHeight)))
  canvas.width = Math.ceil(innerWidth * ratio)
  canvas.height = Math.ceil(innerHeight * ratio)
  ctx.scale(ratio, ratio)
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, '#030109d9')
  shade.addColorStop(0.52, '#00000078')
  shade.addColorStop(1, '#00000000')
  document.body.append(canvas)
  return {
    paint(poses) {
      if (ctx.isContextLost?.()) return false
      ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio)
      for (const p of poses) {
        if (!p.lift) continue
        ctx.save()
        ctx.globalAlpha = (p.opacity ?? 1) * Math.max(0.12, 0.84 - p.lift / 160)
        ctx.translate(p.x + 0.08 * p.lift, p.y + dir * (p.lift + p.diameter * 0.17))
        ctx.scale(p.diameter * 0.72 + p.lift * 0.19, p.diameter * 0.29 + p.lift * 0.11)
        ctx.fillStyle = shade
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
      }
      for (const p of poses) drawChip(ctx, p, dir)
      return true
    },
    close() {
      canvas.remove()
      canvas.width = canvas.height = 1
    },
  }
}
