import { chromium, webkit, devices } from 'playwright'
import { savedGame } from './db.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const url = process.env.APP_URL || 'http://localhost:4173/'
const wk = process.argv.includes('--webkit')
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({
  ...devices['iPhone 15 Pro'],
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  reducedMotion: 'reduce',
})
const page = await context.newPage()
page.setDefaultTimeout(5500)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const b = (name) => page.getByRole('button', { name, exact: true })
const tap = (name) => b(name).tap()
const shot = async (name) => page.screenshot({ path: '.qa/session-' + name + '.png' })
const see = async (text) => page.getByText(text, { exact: true }).first().waitFor()
const menu = async (name) => {
  await tap('Table menu')
  await tap(name)
}
try {
  await page.goto(url)
  await tap('Settings')
  await page.getByRole('switch', { name: 'Confirm by tap' }).tap()
  await page.getByText('Try the controls').tap()
  await b('25').tap()
  await tap('Practice raise')
  await tap('Confirm')
  await tap('Split · 25 each')
  await tap('Close')
  await tap('Home')
  await tap('New game')
  await page.locator('.lineups summary').first().tap()
  await page.getByLabel('Lineup name').fill('Friday')
  await tap('Save')
  await see('Lineups saved on this device.')
  await tap('Start game')
  await tap('Call 100')
  await shot('confirm')
  await tap('Cancel')
  await tap('Call 100')
  await tap('Confirm')
  await see('Mia’s turn')
  await tap('Correct a hand')
  await shot('fix')
  await page.locator('dialog').getByRole('button', { name: 'Undo' }).tap()
  await page.locator('dialog').getByRole('button', { name: 'Redo' }).tap()
  await tap('Void misdeal')
  await tap('Void hand')
  await see('Misdeal')
  await tap('Players')
  await page.locator('.hostTools summary').tap()
  await page.getByLabel('New player name').fill('Ana')
  await tap('Add to next hand')
  await page.getByRole('button', { name: 'Sit out' }).first().tap()
  await tap('Close')
  await tap('Next hand')
  await see('#2')
  await menu('Games & backups')
  await shot('vault')
  const file = page.waitForEvent('download')
  await tap('Save backup')
  const path = await (await file).path()
  const g = JSON.parse(readFileSync(path, 'utf8')).game
  assert.equal(g.players[0].away, true)
  assert.equal(g.players.length, 7)
  await tap('End & archive session')
  await tap('Archive & end')
  await tap('History')
  await page.getByText('Games & backups', { exact: false }).first().tap()
  await see('Restore')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'game.json', mimeType: 'application/json', buffer: readFileSync(path) })
  await tap('Restore')
  await see('#2')
  await page.reload()
  await see('#2')
  assert.equal((await savedGame(page)).players.length, 7)
  await menu('Blind clock')
  await tap('10m')
  await tap('Pause')
  await tap('Resume')
  await tap('Level up next hand')
  await tap('Close')
  await tap('Players')
  await page.locator('.hostTools summary').tap()
  await page.getByLabel('New player name').fill('Barry')
  await tap('Add to next hand')
  await see('Pending for next hand')
  await tap('Close')
  await page.reload()
  await see('#2')
  assert.equal((await savedGame(page)).scheduled[0].name, 'Barry')
  assert.equal((await savedGame(page)).clock.queued, true)
  if (!wk) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const other = await page.context().newPage()
    await other.goto(url + '#table')
    await other.getByRole('button', { name: 'Take over here' }).click({ timeout: 5000 })
    await other.getByText('#2', { exact: true }).waitFor({ timeout: 5000 })
    await see('Table open in another tab')
    await other.close()
    await tap('Take over here')
    await see('#2')
    await page.context().setOffline(true)
    await page.reload()
    await see('#2')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Practice, tap controls, undo/redo, misdeal, seats, archive, backup restore and reload passed',
    wk ? 'WebKit' : 'Chrome including tab takeover and offline',
  )
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-450))
  throw e
} finally {
  await browser.close()
}
