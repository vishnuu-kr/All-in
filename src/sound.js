// Sounds are decoded once on first interaction and mixed locally.
export const asset = (path) => window.tableAssets?.[path] || new URL('.' + path, document.baseURI).href
let context, master, buffers
export let audible = true
export let level = 85
try {
  audible = localStorage.getItem('chipAudio') !== 'off'
  const stored = Number(localStorage.getItem('chipVolume'))
  if (stored > 0 && stored <= 100) level = stored
} catch {}
const files = ['/click.wav', '/cascade.wav', '/flip.wav']
const htmlPlayers = new Set()
const samples = files.map((name) =>
  fetch(asset(name))
    .then((res) => res.arrayBuffer())
    .catch(() => null),
)
export function prime() {
  if (!audible || !(window.AudioContext || window.webkitAudioContext)) return
  try {
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)()
      master = context.createGain()
      master.gain.value = level / 100
      // Leave headroom for simultaneous impacts on small phone speakers.
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -9
      limiter.knee.value = 7
      limiter.ratio.value = 6
      limiter.attack.value = 0.003
      limiter.release.value = 0.115
      master.connect(limiter).connect(context.destination)
      buffers = samples.map(async (bytes) => {
        const data = await bytes
        return data ? context.decodeAudioData(data).catch(() => null) : null
      })
    }
    if (context.state !== 'running') context.resume().catch(() => {})
  } catch {
    context = null
  }
}
export function setLevel(value) {
  level = Math.max(1, Math.min(100, value))
  try {
    localStorage.setItem('chipVolume', String(level))
  } catch {}
  if (master && audible) master.gain.setTargetAtTime(level / 100, context.currentTime, 0.012)
  for (const player of htmlPlayers) player.volume = (0.45 * level) / 100
}
export function setAudio(on) {
  audible = on
  try {
    localStorage.setItem('chipAudio', on ? 'on' : 'off')
  } catch {}
  if (master) {
    master.gain.cancelScheduledValues(context.currentTime)
    master.gain.setValueAtTime(on ? level / 100 : 0, context.currentTime)
  }
  if (!on) {
    for (const player of htmlPlayers) player.pause()
    htmlPlayers.clear()
  }
  if (on) sound('select')
}
function hit(index, delay, offset, duration, speed, gain, pan = 0) {
  const start = context.currentTime + delay
  buffers[index].then((buffer) => {
    if (!buffer || !audible || context.currentTime > start + 0.3) return
    const t = Math.max(start, context.currentTime)
    const source = context.createBufferSource(),
      amp = context.createGain()
    source.buffer = buffer
    source.playbackRate.value = speed
    amp.gain.setValueAtTime(gain, t)
    amp.gain.setTargetAtTime(0, t + (duration / speed) * 0.83, 0.012)
    source.connect(amp)
    if (pan && context.createStereoPanner) {
      const stereo = context.createStereoPanner()
      stereo.pan.value = pan
      amp.connect(stereo).connect(master)
    } else amp.connect(master)
    source.start(t, offset, duration)
  })
}
// A filtered rush followed by a low, short impact under the recorded chip sounds.
let noise
function noiseBuffer() {
  if (!noise) {
    noise = context.createBuffer(1, Math.round(context.sampleRate * 0.65), context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

// One continuous, velocity-controlled felt scrape. Decay between pointer
// events so the rack goes quiet as soon as the hand stops.
export function dragSound(stack) {
  if (!context || !audible || document.hidden || document.querySelector('[data-quiet=true]')) return
  const src = context.createBufferSource()
  const volume = context.createGain()
  const filter = context.createBiquadFilter()
  const stereo = context.createStereoPanner?.()
  src.buffer = noiseBuffer()
  src.loop = true
  volume.gain.value = 0
  filter.type = 'bandpass'
  filter.Q.value = 0.85
  src.connect(filter).connect(volume)
  if (stereo) volume.connect(stereo).connect(master)
  else volume.connect(master)
  src.start()
  let last = 0
  let lastClick = 0
  return {
    move(speed, x) {
      const now = context.currentTime
      if (now - last < 0.014) return
      last = now
      const pan = Math.max(-0.7, Math.min(0.7, (x / innerWidth) * 1.4 - 0.7))
      stereo?.pan.setTargetAtTime(pan, now, 0.02)
      filter.frequency.setTargetAtTime(320 + speed * (stack ? 1100 : 1650), now, 0.018)
      volume.gain.cancelScheduledValues(now)
      volume.gain.setTargetAtTime((stack ? 0.105 : 0.068) * speed, now, 0.012)
      volume.gain.setTargetAtTime(0, now + 0.04, 0.035)
      if (stack && speed > 0.35 && now - lastClick > 0.095) {
        lastClick = now
        hit(0, 0, 0, 0.086, 1.13 - speed * 0.23, 0.16 * speed, pan)
      }
    },
    stop() {
      const now = context.currentTime
      volume.gain.cancelScheduledValues(now)
      volume.gain.setTargetAtTime(0, now, 0.009)
      src.stop(now + 0.05)
    },
  }
}

// Only the most audible contacts get a voice during a large transfer.
// This runs on the same animation clock as the falling layers.
export function chipContact(x, color, weight) {
  if (!audible || !context || document.hidden || document.querySelector('[data-quiet=true]')) return
  const pan = Math.max(-0.75, Math.min(0.75, (x / innerWidth - 0.5) * 1.7))
  const rate = 1.17 - color * 0.062 + Math.random() * 0.07
  hit(0, 0, 0, 0.112, rate, weight, pan)
  hit(0, 0.018, 0.178, 0.12, rate * 0.85, weight * 0.55, pan * 0.5)
}

function sweep(span = 0.52, gain = 0.2, peak = 1900, delay = 0) {
  const t = context.currentTime + delay
  const src = context.createBufferSource()
  src.buffer = noiseBuffer()
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(180, t)
  filter.frequency.exponentialRampToValueAtTime(peak, t + span * 0.71)
  const volume = context.createGain()
  volume.gain.setValueAtTime(0, t)
  volume.gain.linearRampToValueAtTime(gain, t + span * 0.63)
  volume.gain.exponentialRampToValueAtTime(0.001, t + span)
  src.connect(filter).connect(volume).connect(master)
  src.start(t, 0, span)
}
function impact(strength = 1, delay = 0) {
  const t = context.currentTime + delay
  const osc = context.createOscillator(),
    amp = context.createGain()
  osc.frequency.setValueAtTime(162, t)
  osc.frequency.exponentialRampToValueAtTime(49, t + 0.19)
  amp.gain.setValueAtTime(0.001, t)
  amp.gain.exponentialRampToValueAtTime(0.32 * strength, t + 0.012)
  amp.gain.exponentialRampToValueAtTime(0.001, t + 0.31)
  osc.connect(amp).connect(master)
  osc.start(t)
  osc.stop(t + 0.33)
}
// A felt-damped stack settles in short, irregular groups. Keep one centered
// transient for mono, with quieter reflections to the sides.
function scatter(count, start = 0, volume = 0.24) {
  for (let i = 0; i < count; i++) {
    const delay = start + i * (0.016 + 0.003 * i) + Math.random() * 0.009
    const pan = (i % 2 ? -1 : 1) * (0.18 + Math.random() * 0.44)
    hit(
      0,
      delay,
      i % 3 === 2 ? 0.178 : 0,
      0.105,
      0.86 + Math.random() * 0.42,
      volume * (1 - (i / count) * 0.7),
      pan,
    )
  }
}
// Inharmonic vibration of the rim, very short so it reads as a chip, not a bell.
function rim(delay, gain, ratio = 1) {
  const t = context.currentTime + delay
  for (const [hz, decay, level] of [
    [830, 0.066, 1],
    [1907, 0.041, 0.53],
    [3211, 0.032, 0.29],
  ]) {
    const osc = context.createOscillator(),
      amp = context.createGain()
    osc.frequency.value = hz * ratio
    amp.gain.setValueAtTime(0.0001, t)
    amp.gain.linearRampToValueAtTime(gain * level, t + 0.002)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    osc.connect(amp).connect(master)
    osc.start(t)
    osc.stop(t + decay + 0.008)
  }
}
let lastTap = -Infinity
export function sound(type, preview = false) {
  if (!audible || document.hidden) return
  const quiet = document.querySelector('[data-quiet=true]')
  if (!preview && quiet && ['press', 'lift', 'select', 'armed', 'remove', 'flip'].includes(type)) return
  if (type.startsWith('chip')) {
    const now = performance.now()
    if (!preview && now - lastTap < 48) return
    lastTap = now
  }
  prime()
  if (quiet) {
    const choice = [
      'all',
      'impact',
      'win',
      'rake',
      'raiseLand',
      'landSingle',
      'land',
      'fold',
      'check',
      'deal',
    ].includes(type)
    if (!choice && !preview && !type.startsWith('chip')) return
    if (context) {
      hit(type === 'fold' ? 2 : 0, 0, 0, 0.16, choice ? 0.86 : 1.18, choice ? 0.22 : 0.1)
      return
    }
  }
  if (!context) {
    const player = new Audio(
      asset(
        files[['flip', 'fold'].includes(type) ? 2 : !quiet && ['win', 'all', 'raise'].includes(type) ? 1 : 0],
      ),
    )
    player.volume = ((quiet ? 0.15 : 0.45) * level) / 100
    htmlPlayers.add(player)
    player.onended = () => htmlPlayers.delete(player)
    player.play().catch(() => htmlPlayers.delete(player))
    return
  }
  const tap = (d = 0, s = 1, g = 0.4) => hit(0, d, 0, 0.14, s, g)
  const thud = (d = 0, s = 1, g = 0.45) => hit(0, d, 0.178, 0.165, s, g)
  if (type.startsWith('chip')) {
    const speed = [1.32, 1.18, 1.04, 0.95, 0.83][Number(type.at(-1))] || 1
    rim(0.005, 0.042, speed)
    hit(0, 0, 0, 0.14, speed, 0.44, (Number(type.at(-1)) - 2) * 0.23)
    thud(0.042, speed * 0.93, 0.2)
    return
  }
  switch (type) {
    case 'time':
      thud(0, 0.8, 0.24)
      rim(0.035, 0.06, 1.04)
      thud(0.18, 0.85, 0.26)
      break
    case 'put':
      tap(0, 1.09)
      thud(0.07, 0.8)
      tap(0.1, 0.92, 0.2)
      break
    case 'collect':
      sweep(0.33, 0.09, 1900)
      for (let i = 0; i < 6; i++) hit(0, 0.1 + i * 0.042, 0, 0.15, 0.9 + i * 0.054, 0.28, (i - 3) * 0.18)
      impact(0.35, 0.3)
      break
    case 'remove':
      thud(0, 0.82, 0.32)
      tap(0.06, 1.23, 0.2)
      break
    case 'press':
      thud(0, 1.34, 0.22)
      break
    case 'lift':
      tap(0, 1.25, 0.28)
      hit(1, 0.02, 0.15, 0.18, 0.78, 0.24)
      break
    case 'flip':
      hit(2, 0, 0, 0.26, 0.91 + Math.random() * 0.22, 0.8)
      break
    case 'select':
      tap(0, 1.06 + Math.random() * 0.09)
      break
    case 'fold':
      hit(2, 0.1, 0.035, 0.19, 1.09, 0.31, -0.58)
      hit(2, 0.025, 0, 0.26, 0.86, 0.5)
      sweep(0.26, 0.095, 3650, 0.078)
      hit(2, 0.18, 0, 0.24, 1.22, 0.39)
      thud(0.405, 0.67, 0.24)
      thud(0.46, 0.89, 0.13)
      break
    case 'check':
      hit(0, 0.06, 0.17, 0.1, 0.61, 0.24, -0.22)
      hit(0, 0.202, 0.168, 0.096, 0.66, 0.26, 0.22)
      impact(0.22, 0.056)
      impact(0.28, 0.201)
      thud(0.055, 0.69, 0.4)
      thud(0.2, 0.79, 0.44)
      break
    case 'armed':
      rim(0.018, 0.04, 1.22)
      tap(0, 1.4, 0.3)
      thud(0.037, 1.25, 0.19)
      break
    case 'toss':
      // One chip leaving the fingertips. The flight clock cues its own contact.
      tap(0, 1.18, 0.21)
      sweep(0.18, 0.045, 1720)
      break
    case 'landSingle':
      hit(0, 0, 0.178, 0.13, 1.07, 0.35)
      rim(0.002, 0.032, 1.13)
      tap(0.045, 1.23, 0.15)
      tap(0.072, 1.32, 0.065)
      break
    case 'call':
      rim(0.038, 0.025, 1.14)
      tap(0, 1.07, 0.4)
      sweep(0.255, 0.076, 1470)
      thud(0.307, 1.13, 0.33)
      tap(0.346, 0.88, 0.22)
      break
    case 'raise':
      sweep(0.34, 0.13, 2230)
      hit(0, 0.085, 0.178, 0.11, 1.14, 0.22, -0.48)
      hit(0, 0.138, 0, 0.1, 0.95, 0.19, 0.42)
      tap(0, 0.91, 0.4)
      tap(0.045, 1.12, 0.24)
      hit(1, 0.28, 0.03, 0.44, 1.18, 0.52)
      thud(0.43, 0.72, 0.36)
      break
    case 'raiseLand':
      hit(0, 0.076, 0.04, 0.1, 1.25, 0.16, 0.35)
      scatter(4)
      rim(0.015, 0.06, 0.91)
      impact(0.51)
      thud(0, 0.76, 0.36)
      tap(0.06, 1.21, 0.25)
      tap(0.12, 1.02, 0.14)
      break
    case 'land':
      rim(0.004, 0.056)
      impact(0.25)
      thud(0, 0.9, 0.24)
      tap(0.045, 1.14, 0.19)
      break
    case 'rake':
      // Sweep across the five incoming stacks, then settle onto felt.
      for (let i = 0; i < 5; i++) {
        hit(0, i * 0.043, i % 2 ? 0 : 0.178, 0.13, 1.18 - i * 0.075, 0.26, (i - 2) * 0.31)
      }
      rim(0.04, 0.043, 1.05)
      impact(0.62)
      hit(0, 0.245, 0.012, 0.12, 1.2, 0.17, 0.18)
      thud(0.18, 0.76, 0.33)
      break
    case 'impact':
      scatter(4, 0, 0.14)
      hit(1, 0.09, 0.15, 0.33, 0.82, 0.2, 0.32)
      rim(0.06, 0.065, 0.92)
      impact()
      hit(1, 0, 0.04, 0.34, 1.21, 0.32)
      thud(0.12, 0.8, 0.39)
      tap(0.28, 1.08, 0.29)
      break
    case 'all':
      // Release from the rack. Subsequent clacks come from actual landings.
      thud(0, 0.69, 0.48)
      scatter(4, 0.025, 0.2)
      hit(1, 0.08, 0.04, 0.49, 0.9, 0.36, -0.2)
      sweep(0.48, 0.16, 1540)
      break
    case 'win':
      thud(0.03, 0.7, 0.51)
      rim(0.045, 0.064, 1.07)
      sweep(0.54, 0.15, 1860)
      hit(1, 0.26, 0, 0.58, 0.95, 0.4)
      scatter(4, 0.29, 0.17)
      sweep(0.42, 0.115, 2590, 0.48)
      break
    case 'deal':
      for (let i = 0; i < 4; i++) hit(2, i * 0.077, 0, 0.18, 1.28 + i * 0.08, 0.29)
      break
  }
}
