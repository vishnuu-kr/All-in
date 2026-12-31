import { chromium, webkit } from 'playwright'
import { createGame, move } from '../src/game.js'
import { savedGame, emptyDB } from './db.mjs'
import assert from 'node:assert/strict'
const wk = process.argv.includes('--webkit')
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => p.getByRole('button', { name, exact: true })
  const tap = (name) => button(name).tap()
  await p.goto((process.env.APP_URL || 'http://localhost:4173/') + '#table')
  const start = (mode, stack) =>
    createGame({
      rules: { mode },
      players: ['Rey', 'Sam', 'Ari'].map((name) => ({ name, stack })),
      small: 5,
      big: 10,
      chips: [1, 5, 10, 25, 100],
    })
  async function load(game, instant = true) {
    await emptyDB(p)
    await p.evaluate(
      ({ game, instant }) => {
        localStorage.localTable = JSON.stringify({ game })
        localStorage.allInOptions = JSON.stringify({ instant })
      },
      { game, instant },
    )
    await p.reload()
    await button('Table menu').waitFor()
  }
  await load(move(move(start('holdem', 5), { type: 'match' }), { type: 'twice' }))
  await tap('Choose winners')
  const pick = (pot, name) => p.locator('.potSummary').nth(pot).locator('.pick').filter({ hasText: name })
  await pick(1, 'Sam').tap()
  await pick(0, 'Ari').tap()
  await pick(0, 'Ari').tap()
  assert.equal(await button('Award chips').isDisabled(), true)
  await pick(0, 'Rey').tap()
  assert.equal(await pick(1, 'Sam').getAttribute('aria-pressed'), 'true')
  await tap('Award chips')
  await button('Results').waitFor()
  assert.deepEqual(
    (await savedGame(p)).players.map((s) => s.stack),
    [8, 7, 0],
  )
  await load(start('counter', 500))
  const add = async () => {
    await tap('Add 100 chips')
    await tap('Put in 100')
    await p.locator('.counterPad summary').tap()
  }
  await add()
  await p.locator('.counterPad details .clubLine').first().tap()
  await tap('Return all')
  await p.locator('.counterPad summary').waitFor({ state: 'detached' })
  await add()
  assert.ok(await button('Award 100').isDisabled())
  assert.equal(await p.locator('.counterPad [aria-pressed=true]').count(), 0)
  await load(start('omaha', 500))
  await tap('Table menu')
  await p.getByRole('switch', { name: 'Show other seats' }).tap()
  await tap('Close')
  await p.locator('.app[data-focus=false]').waitFor()
  assert.equal(await p.locator('.seat:not(.front) .backs i:visible').count(), 8)
  await load(start('holdem', 500), false)
  const box = await button('Add 100 chips').boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x, y - 160, { steps: 6 })
  await p.locator('[data-ready=true]').waitFor()
  await p.mouse.up()
  await p.waitForFunction(() => document.querySelector('.flight'))
  const launched = await p.evaluate(() => [
    document.querySelectorAll('.flight').length,
    document.querySelector('.front').dataset.seat,
  ])
  assert.deepEqual(launched, [1, '0'])
  await p.locator('.front[data-seat="1"]').waitFor()
  assert.equal(await p.locator('.flight,.carried,.magnet').count(), 0)
  assert.equal(await p.locator('#pot strong').innerText(), '115')
  assert.deepEqual(errors, [])
  console.log('Independent runouts, counter resets, four Omaha backs and single-chip landing passed')
} finally {
  await browser.close()
}
