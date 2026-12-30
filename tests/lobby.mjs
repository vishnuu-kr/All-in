import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.qa', { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  p.setDefaultTimeout(9000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const shot = async (n) => {
    await p.waitForTimeout(380)
    await p.screenshot({ path: '.qa/' + n + '.png' })
  }
  await p.goto(process.env.APP_URL || 'http://localhost:4173/')
  await btn('New game').waitFor()
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
    await document.fonts.ready
  })
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [1366, 768],
    [430, 932],
  ]) {
    await p.setViewportSize({ width, height })
    await shot('home' + width)
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.context().setOffline(true)
  await p.reload()
  await p.getByRole('button', { name: /Quick play/ }).tap()
  await p.locator('.front').waitFor()
  await p.waitForTimeout(1300)
  assert.equal(await p.locator('.seat:visible').count(), 1)
  await shot('focus')
  await btn('Home').tap()
  await btn('Resume game').waitFor()
  await shot('resume')
  await btn('Standings').tap()
  await shot('standings')
  await btn('History').tap()
  await shot('history')
  const download = p.waitForEvent('download')
  await btn('Export log').tap()
  assert.match((await download).suggestedFilename(), /hand-history/)
  await btn('Settings').tap()
  await shot('settings')
  await p.getByRole('switch', { name: 'Show other seats' }).tap()
  await btn('Table').tap()
  await p.waitForSelector('.slot1')
  assert.equal(await p.locator('.seat:visible').count(), 6)
  await p.reload()
  await p.waitForSelector('.slot1')
  await p.waitForTimeout(1300)
  await shot('allseats')
  await btn('Home').tap()
  await btn('New game').tap()
  await btn('Start game').tap()
  await btn('Home').waitFor()
  await p.evaluate(async () => await Promise.all([...document.images].map((i) => i.decode())))
  assert.deepEqual(errors, [])
  console.log('Home, resume, standings, log export, mobile layout, settings and new game passed offline')
} finally {
  await b.close()
}
