import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.qa', { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(6000)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const portrait = p.getByRole('switch', { name: 'Show avatars' })
  const shot = async (name) => {
    await p.waitForTimeout(370)
    await p.screenshot({ path: '.qa/' + name + '.png' })
  }
  await p.goto(process.env.APP_URL || 'http://localhost:4173')
  await btn('Settings').click()
  const volume = p.getByRole('slider')
  await volume.fill('47')
  await portrait.click()
  await p.reload()
  await portrait.waitFor()
  assert.equal(await portrait.getAttribute('aria-checked'), 'false')
  assert.equal(await volume.inputValue(), '47')
  await shot('newSettings')
  await btn('Home').click()
  await btn('New game').click()
  await shot('textSetup')
  assert.equal(await p.locator('.face').count(), 0)
  await btn('Start game').click()
  await p.waitForTimeout(1170)
  await shot('textOnly')
  const draft = p.getByLabel('You pay')
  assert.equal(await p.locator('.holdHint:visible').count(), 0)
  await btn('Fold').click()
  assert.equal(await p.locator('.holdHint:visible').count(), 1)
  await btn('Raise · pay 200').click()
  assert.equal(await draft.inputValue(), '200')
  await btn('Add 500 chips').click()
  assert.equal(await draft.inputValue(), '500')
  await btn('Remove last chip').click()
  assert.equal(await draft.inputValue(), '200')
  await btn('Add 100 chips').click()
  assert.equal(await draft.inputValue(), '100')
  assert.ok(await btn('Min 200').isDisabled())
  await btn('Clear bet').click()
  await btn('Add 100 chips').click()
  await btn('Add 500 chips').click()
  await shot('newDraft')
  assert.match(await p.locator('.decision').innerText(), /600/)
  assert.match(await p.locator('.betContext').innerText(), /Call 100 \+ raise 500/)
  assert.equal(await draft.inputValue(), '600')
  assert.match(await p.locator('.leftover').innerText(), /9,400/)
  await btn('Remove last chip').click()
  assert.equal(await draft.inputValue(), '100')
  for (const [label, total] of [
    ['½ pot', 225],
    ['¾ pot', 287],
    ['Pot', 350],
    ['Min', 200],
  ]) {
    await btn(label).click()
    assert.equal(await draft.inputValue(), String(total))
  }
  await btn('Clear bet').click()
  const box = await btn('Add 500 chips').boundingBox()
  await p.mouse.move(box.x + 25, box.y + 22)
  await p.mouse.down()
  await p.mouse.move(box.x + 25, box.y - 90, { steps: 10 })
  await shot('cleanPush')
  assert.equal(await p.locator('.carried').count(), 1)
  assert.equal(await p.locator('.pushTrail').count(), 0)
  await p.mouse.up()
  await p.locator('[data-motion=raise]').waitFor()
  await p.getByText('Mia’s turn').waitFor()
  assert.equal(await p.locator('#pot strong').innerText(), '650')
  await btn('Table menu').click()
  await portrait.click()
  await btn('Close').click()
  assert.ok(await p.locator('.front .face').isVisible())
  await btn('Table menu').click()
  await portrait.click()
  await btn('Close').click()
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [844, 390],
    [1440, 900],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await shot('text' + width)
    await btn('Add 500 chips').click()
    await shot('edit' + width)
    await btn('Clear bet').click()
  }
  await btn('Home').click()
  await btn('Standings').click()
  assert.equal(await p.locator('.face').count(), 0)
  await btn('Settings').click()
  await p.getByRole('switch', { name: 'Show other seats' }).click()
  await btn('Table').click()
  await shot('textSeats')
  assert.equal(await p.locator('.face').count(), 0)
  await btn('Players').click()
  assert.equal(await p.locator('.face').count(), 0)
  await btn('Close').click()
  for (let i = 0; i < 5; i++) {
    await btn('Fold').click({ delay: 550 })
    await p.locator('.app[aria-busy=false]').waitFor()
    await p.waitForTimeout(350)
  }
  assert.ok((await p.locator('.front').innerText()).includes('Alex'))
  assert.equal(await p.locator('.front .balance').innerText(), '10,150')
  await btn('Home').click()
  await btn('Settings').click()
  await p.getByRole('switch', { name: 'Quick turns' }).click()
  await btn('Table').click()
  await btn('Next hand').click()
  await btn('All in').click()
  assert.equal(await p.locator('.app').getAttribute('aria-busy'), 'false')
  assert.equal(await p.locator('.flight').count(), 0)
  await btn('Table menu').click()
  await btn('New game').click()
  await p.getByLabel('Small blind', { exact: true }).fill('2')
  await p.getByLabel('Big blind', { exact: true }).fill('5')
  await btn('Start game').click()
  await btn('Raise · pay 10').click()
  assert.equal(await draft.inputValue(), '10')
  await btn('Add 100 chips').click()
  assert.equal(await draft.inputValue(), '100')
  await btn('Add 25 chips').click()
  assert.equal(await draft.inputValue(), '125')
  await btn('Remove last chip').click()
  await btn('Raise · pay 100').click({ delay: 550 })
  assert.equal(await p.locator('#pot strong').innerText(), '107')
  assert.deepEqual(errors, [])
  console.log(
    'Avatar-free setup, persistence, menu, settings, chip undo, shortcuts, swipe, folds and payout passed',
  )
} finally {
  await b.close()
}
