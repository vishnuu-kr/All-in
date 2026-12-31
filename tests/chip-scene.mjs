import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { createGame } from '../src/game.js'
import { savedGame, emptyDB } from './db.mjs'

const wk = process.argv.includes('--webkit')
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(6000)
  await page.addInitScript(() => {
    window.slides = 0
    window.stops = 0
    window.frames = {}
    window.played = []
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (...args) {
      window.played.push(this.src.split('/').pop())
      return play.apply(this, args)
    }
    const audio = window.AudioBufferSourceNode?.prototype
    if (audio) {
      for (const method of ['start', 'stop']) {
        const fn = audio[method]
        audio[method] = function (...args) {
          if (this.loop) window[method === 'start' ? 'slides' : 'stops']++
          return fn.apply(this, args)
        }
      }
    }
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.drawImage
    ctx.drawImage = function (...args) {
      const scene = this.canvas.dataset.scene
      if (scene) window.frames[scene] = (window.frames[scene] || 0) + 1
      return draw.apply(this, args)
    }
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const game = createGame({
    small: 5,
    big: 10,
    players: [
      { name: 'Cleo', stack: 550 },
      { name: 'Ana', stack: 550 },
    ],
    chips: [1, 5, 10, 25, 100],
  })
  await page.goto((process.env.APP_URL || 'http://localhost:4173/') + '#table')
  await emptyDB(page)
  await page.evaluate((game) => {
    localStorage.localTable = JSON.stringify({ game })
    localStorage.allInOptions = JSON.stringify({ avatars: false })
  }, game)
  await page.reload()
  const drag = async (el) => {
    const r = await el.boundingBox()
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 165, { steps: 8 })
    await page.locator('[data-ready=true]').waitFor()
  }
  const idle = async () => {
    await page.locator('.app:not([data-motion])').waitFor()
    assert.equal(await page.locator('.carried,.chipScene,.flight,.magnet').count(), 0)
  }
  await button('Add 100 chips').waitFor()
  await drag(button('Add 100 chips'))
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas.carried')
    return c && c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3] > 200
  })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.locator('.carried').waitFor({ state: 'detached' })
  await idle()
  assert.equal((await savedGame(page)).turn, 0)
  // A stationary hold still repeats after an interrupted drag. It only edits
  // the draft, and clearing that draft leaves the same player on turn.
  const smallChip = button('Add 5 chips')
  await smallChip.hover()
  await page.mouse.down()
  await smallChip.getByText(/^×([2-9]|\d{2,})$/).waitFor()
  await page.mouse.up()
  await button('Clear bet').tap()
  assert.equal((await savedGame(page)).turn, 0)
  await drag(page.locator('.swipe'))
  assert.equal(await page.locator('canvas.carried').count(), 5)
  await page.mouse.up()
  await page.waitForFunction(() => window.frames.all > 5)
  await idle()
  assert.equal((await savedGame(page)).players[0].stack, 0)
  assert.equal(await page.locator('#pot strong').innerText(), '560')
  const loops = await page.evaluate(() => [window.slides, window.stops])
  const webAudio = await page.evaluate(() => !!(window.AudioContext || window.webkitAudioContext))
  if (webAudio) assert.deepEqual(loops, [2, 2])
  else {
    const samples = await page.evaluate(() => window.played)
    assert.ok(samples.includes('click.wav') && samples.includes('cascade.wav'))
  }
  await button('Fold').click({ delay: 580 })
  await page.waitForFunction(() => window.frames.win > 5)
  await idle()
  const paid = await savedGame(page)
  assert.equal(paid.players[0].stack, 560)
  assert.equal(paid.players[1].stack, 540)
  await button('Next hand').tap()
  await button('Mute sounds').tap()
  const played = await page.evaluate(() => window.played.length)
  await drag(button('Add 100 chips'))
  await page.mouse.up()
  await page.waitForFunction(() => window.frames.raise > 0)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await idle()
  assert.deepEqual(await page.evaluate(() => [window.slides, window.stops]), loops)
  assert.equal(await page.evaluate(() => window.played.length), played)
  assert.deepEqual(errors, [])
  console.log(
    'Projected chip faces, canceled pickup, swipe, payout, muted movement and interruption passed',
    webAudio ? 'Web Audio' : 'HTML audio fallback',
    await page.evaluate(() => window.frames),
  )
} finally {
  await browser.close()
}
