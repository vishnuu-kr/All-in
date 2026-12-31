import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
mkdirSync('.qa', { recursive: true })
const url = process.env.APP_URL || 'http://localhost:4173'
const file = pathToFileURL(resolve('All-In.html')).href
const errors = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = async (p, name) => {
  const el = button(p, name)
  const hold = await el.evaluate((b) => b.classList.contains('hold'))
  await el.click({ delay: hold ? 535 : 0 })
}
const point = async (el) => {
  const r = await el.boundingBox()
  return [r.x + r.width / 2, r.y + r.height / 2]
}
async function drag(p, el, to, pic) {
  await p.mouse.move(...(await point(el)))
  await p.mouse.down()
  await p.mouse.move(...to, { steps: 14 })
  if (pic) {
    if (pic === 'swipe') assert.equal(await p.locator('.carried').count(), 5)
    await p.waitForTimeout(215)
    await shot(p, pic)
  }
  await p.mouse.up()
}
const shot = async (p, name) => p.screenshot({ path: '.qa/' + name + '.png', fullPage: true })
const board = async (p, n) => {
  const states = await p.locator('.boardCard').evaluateAll((cards) => cards.map((c) => c.dataset.state))
  assert.deepEqual(
    states,
    Array.from({ length: 5 }, (_, i) => (i < n ? 'dealt' : 'down')),
  )
}
const idle = async (p) => p.locator('.app[aria-busy="false"]').waitFor()

const count = (p) => p.locator('.pile .puck').count()
const front = async (p, name) => {
  await idle(p)
  await p.waitForTimeout(415)
  const current = p.locator('.seat.front')
  assert.ok((await current.innerText()).includes(name))
  const bounds = await current.boundingBox()
  assert.ok(Math.abs(bounds.x + bounds.width / 2 - p.viewportSize().width / 2) < 2)
}
async function open(b, where, width = 390, height = 844) {
  const p = await b.newPage({ viewport: { width, height } })
  p.setDefaultTimeout(4700)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('websocket', () => errors.push('Unexpected websocket'))
  if (where === file) await p.context().setOffline(true)
  await p.addInitScript(() => {
    window.hits = 0
    if (!window.AudioBufferSourceNode) {
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        window.hits++
        return play.call(this)
      }
      return
    }
    const original = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.hits++
      return original.apply(this, a)
    }
  })
  await p.goto(where + '#table')
  await p.getByRole('button', { name: /Quick play/ }).click()
  await p.waitForSelector('.seat')
  await p.evaluate(() => document.fonts.ready)
  return p
}
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await open(b, url)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.context().setOffline(true)
  await p.reload()
  await front(p, 'Alex')
  const blinds = await count(p)
  const spot = await button(p, 'Add 100 chips').boundingBox()
  await p.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2)
  await p.mouse.down()
  await p.waitForFunction(() => Number(document.querySelector('.stepper input')?.value) >= 300)
  await p.mouse.up()
  assert.ok(Number(await p.getByLabel('You pay').inputValue()) >= 300)
  await click(p, 'Clear bet')
  await click(p, 'Add 100 chips')
  await click(p, 'Add 500 chips')
  await shot(p, 'pending')
  await button(p, 'Raise · pay 600').click()
  assert.equal(await count(p), blinds)
  const raise = await point(button(p, 'Raise · pay 600'))
  await p.mouse.move(...raise)
  await p.mouse.down()
  await p.waitForTimeout(220)
  await shot(p, 'hold')
  await p.mouse.move(100, 560)
  await p.waitForTimeout(400)
  await p.mouse.up()
  assert.equal(await count(p), blinds)
  await click(p, 'Raise · pay 600')
  assert.ok((await p.locator('.flight').count()) >= 2)
  const height = p.viewportSize().height
  const launch = await p
    .locator('.flight')
    .first()
    .evaluate((el) => {
      const frames = el.getAnimations()[0].effect.getKeyframes()
      return frames.map((f) => new DOMMatrix(f.transform.split(' perspective')[0]).m42)
    })
  assert.ok(launch[0] - launch.at(-1) > height * 0.25, 'A raise must cross the table from the rack')
  assert.ok(Math.min(...launch) < launch.at(-1), 'Chip bounces before settling')
  // Read the seat, balance and rack in one frame, before the turn can change.
  const outgoing = await p.waitForFunction(() => {
    const seat = document.querySelector('.front')
    if (seat?.querySelector('.balance')?.textContent !== '9,400') return false
    const visible = [...document.querySelectorAll('.chips .clay')].filter(
      (chip) => getComputedStyle(chip).visibility === 'visible',
    )
    return { player: seat.innerText, count: visible.length }
  })
  const snapshot = await outgoing.jsonValue()
  assert.equal(snapshot.count, 30)
  assert.match(snapshot.player, /Alex/)
  await shot(p, 'betting')
  await front(p, 'Mia')
  assert.ok((await count(p)) > blinds)
  assert.equal(await p.locator('#pot strong').innerText(), '750')
  await shot(p, 'raised')
  await p.waitForFunction(() => window.hits >= 4)
  await click(p, 'Undo')
  await front(p, 'Alex')
  const chip = button(p, 'Add 100 chips')
  const [sx, sy] = await point(chip)
  await p.mouse.move(sx, sy)
  await p.mouse.down()
  await p.mouse.move(sx, sy - 94, { steps: 6 })
  await p.locator('[data-ready="true"]').waitFor()
  assert.equal(await p.locator('.carried').count(), 1)
  await p.mouse.move(sx, sy - 24, { steps: 4 })
  await p.mouse.up()
  assert.equal(await count(p), blinds)
  await p.locator('.carried').waitFor({ state: 'detached' })
  assert.equal(await p.locator('.pushTrail').count(), 0)
  await drag(p, chip, [sx, sy - 94], 'push')
  assert.equal(await p.getByLabel('You pay').inputValue(), '100')
  assert.equal(await count(p), blinds)
  await drag(p, chip, [sx, sy - 94])
  await front(p, 'Mia')
  assert.equal(await p.locator('#pot strong').innerText(), '350')
  await click(p, 'Undo')
  await front(p, 'Alex')
  const middle = await point(p.locator('.pile'))
  await drag(p, button(p, 'Add 100 chips'), [300, 575])
  assert.equal(await count(p), blinds)
  assert.equal(await p.locator('.editing').count(), 0)
  await drag(p, button(p, 'Add 25 chips'), middle)
  assert.equal(await p.getByLabel('You pay').inputValue(), '25')
  await drag(p, button(p, 'Add 100 chips'), middle, 'drag')
  assert.equal(await p.getByLabel('You pay').inputValue(), '125')
  await drag(p, button(p, 'Add 100 chips'), middle)
  await front(p, 'Mia')
  assert.equal(await p.locator('#pot strong').innerText(), '375')
  await click(p, 'Undo')
  await front(p, 'Alex')
  const bar = p.locator('.swipe')
  const [x, y] = await point(bar)
  await drag(p, bar, [x, y - 42])
  assert.equal(await count(p), blinds)
  await p.waitForFunction(() => !document.querySelector('.carried'))
  await drag(p, bar, [x, y - 155], 'swipe')
  assert.equal(await p.locator('dialog[open]').count(), 0)
  assert.equal(await p.locator('.flight').count(), 32)
  assert.equal(await p.locator('.chips [data-height="0"]').count(), 5)
  await p.waitForTimeout(725)
  assert.match(await p.locator('.front').innerText(), /Alex/)
  await shot(p, 'burst')
  await front(p, 'Mia')
  assert.ok((await count(p)) > blinds)
  await shot(p, 'posted')
  await click(p, 'Mute sounds')
  await p.reload()
  await front(p, 'Mia')
  await button(p, 'Enable sounds').waitFor()
  await click(p, 'Undo')
  await front(p, 'Alex')
  await click(p, 'Call 100')
  await front(p, 'Mia')
  assert.equal(await p.evaluate(() => window.hits), 0)
  await click(p, 'Enable sounds')
  await click(p, 'Table menu')
  await click(p, 'New game')
  await shot(p, 'setup')
  for (let i = 0; i < 4; i++) await click(p, 'Remove last player')
  await p.getByLabel('Starting stack').fill('150')
  await p.getByLabel('Player 1', { exact: true }).fill('Ana')
  await click(p, 'Start game')
  await front(p, 'Ana')
  await click(p, 'All in')
  const rackSize = await p.locator('.chips .clay').count()
  assert.ok(rackSize > 0)
  assert.equal(await p.locator('.flight').count(), rackSize)
  await p.waitForFunction(
    () =>
      [...document.querySelectorAll('.chips .liveToken')].filter((col) => col.dataset.height === '0')
        .length === 5,
  )
  await front(p, 'Mia')
  assert.equal(await p.locator('.chips,.side.all,.swipe').count(), 0)
  await click(p, 'Call all-in 148')
  await idle(p)
  await board(p, 5)
  await p.waitForTimeout(1860)
  await shot(p, 'showdown')
  const whole = await count(p)
  await click(p, 'Choose winners')
  await p.locator('dialog .pick').first().click()
  await click(p, 'Award chips')
  assert.equal(await p.locator('.flight').count(), whole)
  await p.waitForTimeout(760)
  await shot(p, 'payout')
  await idle(p)
  assert.equal(await count(p), 0)
  assert.equal(await p.locator('#pot strong').innerText(), '300')
  assert.equal(await p.locator('.front .balance').innerText(), '300')
  assert.equal(await p.locator('.awardRack .clay').count(), 44)
  assert.equal(await p.locator('.awardRack .clay:visible').count(), 44)
  await p.waitForTimeout(490)
  await shot(p, 'result')
  await click(p, 'Rebuy')
  await p
    .getByLabel(/Rebuy for/)
    .last()
    .click()
  assert.equal(await p.getByLabel('Rebuy amount').inputValue(), '150')
  await click(p, 'Add chips')
  await click(p, 'Close')
  await click(p, 'Next hand')
  await p.getByText('#2', { exact: true }).waitFor()
  await board(p, 0)
  console.log(
    'Hold, cancel, chip drag, stack swipe, offline PWA, raising, chip animation, sound, undo, all-in, showdown and rebuy passed.',
  )
  const cards = await open(b, file)
  await click(cards, 'Table menu')
  await click(cards, 'New game')
  for (let i = 0; i < 4; i++) await click(cards, 'Remove last player')
  await click(cards, 'Start game')
  await board(cards, 0)
  for (const [i, n] of [3, 4, 5].entries()) {
    await cards.waitForTimeout(290)
    await click(cards, i === 0 ? 'Call 50' : 'Check')
    await idle(cards)
    await cards.waitForTimeout(290)
    await click(cards, 'Check')
    if (!i) {
      await cards.locator('[data-motion="check"]').waitFor()
      await cards.waitForTimeout(106)
      await shot(cards, 'check')
    }
    await idle(cards)
    await board(cards, n)
    if (!i) {
      await cards.waitForTimeout(450)
      await shot(cards, 'flipping')
      await cards.waitForTimeout(720)
      await shot(cards, 'flop')
    }
  }
  await cards.waitForTimeout(1000)
  assert.equal(await cards.locator('button.boardCard').count(), 0)
  await cards.reload()
  await cards.locator('.boardCard').first().waitFor()
  await board(cards, 5)
  await click(cards, 'Undo')
  await board(cards, 4)
  console.log('Automatic board, offline reload and undo passed.')
  await cards.waitForTimeout(300)
  await click(cards, 'Fold')
  await cards.locator('[data-motion="fold"]').waitFor()
  await cards.waitForTimeout(125)
  await shot(cards, 'fold')
  await cards.locator('[data-motion="win"]').waitFor()
  await idle(cards)
  assert.equal(await count(cards), 0)
  await click(cards, 'Undo')
  await cards.waitForTimeout(300)
  for (let i = 0; i < 3; i++) {
    await click(cards, 'Check')
    await idle(cards)
    await cards.waitForTimeout(360)
  }
  await click(cards, 'Choose winners')
  for (const pick of await cards.locator('dialog .pick').all()) await pick.click()
  await click(cards, 'Award chips')
  assert.equal(await cards.locator('.winner').count(), 2)
  await idle(cards)
  assert.equal(await count(cards), 0)
  assert.deepEqual(await cards.locator('.balance').allInnerTexts(), ['10,000', '10,000'])
  await shot(cards, 'split')
  console.log('Uncontested and split pot payouts passed.')
  const standalone = await open(b, file)
  await shot(standalone, 'offline')
  assert.ok(await standalone.evaluate(() => [...document.images].every((i) => i.naturalWidth > 0)))
  await button(standalone, 'Raise · pay 200').click()
  await click(standalone, 'Raise · pay 200')
  assert.match(await standalone.locator('.front').innerText(), /Alex/)
  await standalone.waitForFunction(() => window.hits > 0)
  await standalone.reload()
  await front(standalone, 'Mia')
  await button(standalone, 'Raise · pay 300').click()
  await standalone.getByLabel('You pay').fill('10000')
  await click(standalone, 'All in 10,000')
  await idle(standalone)
  assert.equal(await standalone.locator('dialog[open]').count(), 0)
  await click(standalone, 'Undo')
  await click(standalone, 'Table menu')
  await click(standalone, 'New game')
  for (let i = 0; i < 12; i++) await button(standalone, 'Add player').first().click()
  await click(standalone, 'Start game')
  assert.equal(await standalone.locator('.seat').count(), 6)
  await click(standalone, 'Players')
  assert.equal(await standalone.locator('dialog .row').count(), 18)
  await click(standalone, 'Close')
  await standalone.emulateMedia({ reducedMotion: 'reduce' })
  await click(standalone, 'All in')
  assert.equal(await standalone.locator('.flight').count(), 0)
  console.log('Standalone offline file, persistence, 18-seat setup and reduced motion passed.')
} finally {
  await b.close()
}
const w = await webkit.launch()
try {
  const p = await open(w, url)
  await button(p, 'Raise · pay 200').click()
  await click(p, 'Add 100 chips')
  assert.equal(await p.getByLabel('You pay').inputValue(), '100')
  await click(p, 'Add 100 chips')
  await click(p, 'Raise · pay 200')
  await p.getByText('Mia’s turn').waitFor()
  await front(p, 'Mia')
  assert.ok(await p.evaluate(() => window.hits > 0))
  await shot(p, 'webkit')
  console.log('WebKit turn change passed.')
} finally {
  await w.close()
}
assert.deepEqual(errors, [])
