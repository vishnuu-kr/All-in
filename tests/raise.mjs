import { savedGame, emptyDB } from './db.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import { createGame, move, options, sum } from '../src/game.js'

mkdirSync('.qa', { recursive: true })
const engine = process.argv.includes('--webkit') ? webkit : chromium
const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const input = page.getByLabel('You pay', { exact: true })
  const text = (selector) => page.locator(selector).innerText()
  const saved = () => savedGame(page)
  const shot = (name) => page.screenshot({ path: '.qa/raise-' + engine.name() + '-' + name + '.png' })
  const start = (stack) =>
    createGame({
      players: ['A', 'B', 'Don', 'C'].map((name) => ({ name, stack })),
      small: 2,
      big: 5,
      chips: [1, 5, 10, 25, 100],
    })
  const replay = (stack = 500) =>
    [0, 0, 100, 195, 0, 0, 300].reduce(
      (g, n) => move(g, n ? { type: 'raise', amount: n } : { type: 'match' }),
      start(stack),
    )
  await page.goto((process.env.APP_URL || 'http://localhost:4173/') + '#table')
  const load = async (game, guardAllIn = false) => {
    await emptyDB(page)
    await page.evaluate(
      ({ game, guardAllIn }) => {
        localStorage.localTable = JSON.stringify({ game })
        localStorage.allInOptions = JSON.stringify({
          avatars: false,
          showDepth: true,
          instant: true,
          guardAllIn,
        })
      },
      { game, guardAllIn },
    )
    await page.reload()
    await page.locator('.front').waitFor()
    await page.evaluate(() => document.fonts.ready)
  }
  await load(replay())
  assert.equal(await text('#pot strong'), '885')
  assert.equal(await text('.front .balance'), '305')
  assert.ok(await btn('Call 105').isVisible())
  assert.match(await text('.betContext'), /195/)
  await shot('choice')
  await btn('Raise · pay 210').tap()
  assert.equal(await input.inputValue(), '210')
  assert.equal(await text('.decision strong'), '210')
  assert.match(await text('.betContext'), /Call 105 \+ raise 105/)
  assert.equal(await text('.leftover'), '405 total · 95 left')
  await shot('minimum')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [1366, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('edit-' + width)
    assert.ok(await page.locator('.betContext').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await btn('Add 100 chips').tap()
  assert.equal(await input.inputValue(), '100')
  await btn('Add 100 chips').tap()
  assert.equal(await input.inputValue(), '200')
  assert.match(await text('.betContext'), /Add 10 to raise/)
  assert.ok(await btn('Min 210').isDisabled())
  assert.equal(await btn('Pot').count(), 0)
  assert.ok(await btn('Set minimum payment to 210').isEnabled())
  await shot('short')
  await btn('Add 10 chips').tap()
  await btn('Raise · pay 210').click({ delay: 550 })
  const g = await saved()
  assert.deepEqual([g.players[2].stack, g.price, g.increment, sum(g.players, 'paid')], [95, 405, 105, 1095])
  assert.equal(options(g).call, 210)
  await btn('Undo').tap()
  await btn('Raise · pay 210').click({ delay: 550 })
  assert.equal((await saved()).players[2].stack, 95)
  await load(replay(3000))
  await btn('Raise · pay 210').tap()
  for (const [name, n] of [
    ['½ pot', 600],
    ['¾ pot', 847],
    ['Pot', 1095],
  ]) {
    await btn(name).tap()
    assert.equal(await input.inputValue(), String(n))
    assert.equal(await text('.decision strong'), n.toLocaleString('en-US'))
  }
  await input.fill('200')
  const chip = await btn('Add 10 chips').boundingBox()
  await page.mouse.move(chip.x + 20, chip.y + 20)
  await page.mouse.down()
  await page.mouse.move(chip.x + 20, chip.y - 90, { steps: 5 })
  assert.match(await text('.dragMessage'), /Raise 210/i)
  await page.mouse.up()
  assert.equal((await saved()).price, 405)
  await load(replay(), true)
  await btn('All in').tap()
  assert.equal(await input.inputValue(), '305')
  assert.equal(await text('.decision strong'), '305')
  await btn('All in 305').click({ delay: 550 })
  assert.equal((await saved()).players[2].stack, 0)
  // With no call due the big blind can check, or pay 5 to raise the round total to 10.
  await load([0, 0, 0].reduce((g) => move(g, { type: 'match' }), start(500)))
  assert.ok(await btn('Check').isVisible())
  await btn('Raise · pay 5').tap()
  assert.equal(await input.inputValue(), '5')
  assert.equal(await text('.decision strong'), '5')
  await btn('Raise · pay 5').click({ delay: 550 })
  assert.equal((await saved()).players[2].stack, 490)
  // When the player's last 155 can't make the normal minimum, the only raise is all in.
  await load(replay(350))
  await btn('All in 155').tap()
  assert.equal(await input.inputValue(), '155')
  assert.equal(await text('.decision strong'), '155')
  assert.match(await text('.betContext'), /Call 105 \+ raise 50/)
  assert.deepEqual(errors, [])
  console.log('Payment, round total, short draft, chip taps, hold, undo, pot presets, push and all-in passed')
} finally {
  await browser.close()
}
