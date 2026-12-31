import { savedGame, emptyDB } from './db.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium, devices, webkit } from 'playwright'
import sharp from 'sharp'

// WebKit provides iPhone viewport profiles and touch taps. Also exercise continuous
// touch and multi-touch input in Chrome using its touch event dispatcher.
const touch = process.argv.includes('--touch')
const browser = touch ? await chromium.launch({ channel: 'chrome' }) : await webkit.launch()
const url = (process.env.APP_URL || 'http://localhost:4173/') + '#table'
const errors = []
mkdirSync('.qa', { recursive: true })
async function open(profile, standalone = false) {
  const device = devices[profile]
  const screen = profile.includes('landscape')
    ? { width: device.screen.height, height: device.screen.width }
    : device.screen
  const page = await browser.newPage({ ...device, screen, viewport: standalone ? screen : device.viewport })
  page.setDefaultTimeout(6500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.getByRole('button', { name: /Quick play/ }).tap()
  await page.locator('.front').waitFor()
  await page.evaluate(() => document.fonts.ready)
  if (standalone) {
    // WebKit desktop has no physical notch. Substitute explicit insets for this check.
    await page.evaluate(() => {
      const portrait = innerHeight > innerWidth
      const insets = portrait
        ? { top: 59, bottom: 34, left: 0, right: 0 }
        : { top: 0, bottom: 21, left: 59, right: 59 }
      const style = document.createElement('style')
      style.textContent = [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
        .join('\n')
        .replace(/env\(safe-area-inset-(\w+)\)/g, (_, edge) => insets[edge] + 'px')
      document.head.append(style)
    })
  }
  return page
}
const point = async (el) => {
  const { x, y, width, height } = await el.boundingBox()
  return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) }
}
const shot = async (p, name) =>
  p.screenshot({ scale: 'css', path: '.qa/iphone-' + (touch ? 'touch-' : '') + name + '.png' })
try {
  if (!touch)
    for (const [profile, full] of [
      ['iPhone SE'],
      ['iPhone 15 Pro'],
      ['iPhone 15 Pro Max'],
      ['iPhone 15 Pro landscape'],
      ['iPhone 15 Pro', true],
      ['iPhone 15 Pro landscape', true],
    ]) {
      const p = await open(profile, full)
      const label = profile + (full ? '-full' : '')
      await p.waitForTimeout(440)
      const screen = await shot(p, label)
      // A loaded atlas alone doesn't guarantee a painted chip in WebKit. Check
      // for the bright edge stripes on all five faces before the first touch.
      const faces = await p.locator('.chips .clay:last-of-type').evaluateAll((nodes) =>
        nodes.map((node) => {
          const r = node.getBoundingClientRect()
          return {
            left: Math.round(r.x),
            top: Math.round(r.y),
            width: Math.floor(r.width),
            height: Math.floor(r.height),
          }
        }),
      )
      assert.equal(faces.length, 5)
      for (const [i, face] of faces.entries()) {
        const pixels = await sharp(screen).extract(face).greyscale().raw().toBuffer()
        const bright = pixels.filter((n) => n > 120).length
        assert.ok(
          bright > pixels.length * 0.07,
          label + ' missing chip ' + i + ' ' + bright + '/' + pixels.length,
        )
      }
      for (const editing of [false, true]) {
        if (editing) {
          await p.locator('.hold.primary').tap()
          await p.locator('.stepper').waitFor()
          await p.waitForTimeout(320)
        }
        const issues = await p.evaluate(() => {
          const list = []
          for (const el of document.querySelectorAll(
            '.chips button,.swipe,.actions button,.side,.betTools button',
          )) {
            const r = el.getBoundingClientRect()
            if (!r.width || !r.height) continue
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            if (
              !el.contains(hit) ||
              r.bottom > innerHeight ||
              r.right > innerWidth ||
              r.left < 0 ||
              r.top < 0
            )
              list.push(el.outerHTML.slice(0, 65))
          }
          return list
        })
        assert.deepEqual(issues, [], label + ' ' + (editing ? 'draft' : 'table') + ' ' + issues)
        if (editing) await shot(p, label + '-edit')
      }
      if (profile.includes('landscape')) {
        await p.getByRole('button', { name: 'Clear bet' }).tap()
        const swipe = await point(p.locator('.swipe'))
        await p.mouse.move(swipe.x, swipe.y)
        await p.mouse.down()
        await p.mouse.move(swipe.x - 152, swipe.y, { steps: 6 })
        await p.locator('[data-ready=true]').waitFor()
        await shot(p, label + '-swipe')
        await p.mouse.move(swipe.x - 115, swipe.y, { steps: 3 })
        await p.mouse.up()
        assert.equal(await p.locator('#pot strong').innerText(), '150')
        assert.equal(await p.locator('.app').getAttribute('aria-busy'), 'false')
      }
      await p.close()
    }
  const p = await open('iPhone 15 Pro')
  const session = touch ? await p.context().newCDPSession(p) : null
  const send = (type, ...points) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((pt, id) => ({ ...pt, id })) })
  const down = async (pt) => {
    if (touch) return send('touchStart', pt)
    await p.mouse.move(pt.x, pt.y)
    await p.mouse.down()
  }
  const move = (pt) => (touch ? send('touchMove', pt) : p.mouse.move(pt.x, pt.y, { steps: 4 }))
  const up = () => (touch ? send('touchEnd') : p.mouse.up())
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const pot = () => p.locator('#pot strong').innerText()
  const settled = () => p.locator('.app[aria-busy="false"]').waitFor()
  const saved = () => savedGame(p)
  await btn('Add 500 chips').tap()
  assert.equal(await p.locator('.stepper input').inputValue(), '500')
  await btn('Clear bet').tap()
  await btn('Fold').tap()
  assert.ok(await p.locator('.hold.fold[data-hint]').isVisible())
  const call = await point(btn('Call 100'))
  const chip = await point(btn('Add 500 chips'))
  const swipe = await point(p.locator('.swipe'))
  const push = (pt, n) => move({ ...pt, y: pt.y - n })
  await down(call)
  await p.waitForTimeout(110)
  await push(call, 70)
  await p.waitForTimeout(510)
  await up()
  assert.equal((await saved()).log.length, 3)
  await down(call)
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await p.waitForTimeout(510)
  await up()
  assert.equal((await saved()).log.length, 3)
  if (touch) {
    await down(call)
    await send('touchStart', call, chip)
    await p.waitForTimeout(510)
    await up()
    assert.equal((await saved()).log.length, 3)
    await down(chip)
    await push(chip, 135)
    await p.locator('[data-ready=true]').waitFor()
    await send('touchCancel')
    await p.locator('[data-pickup]').waitFor({ state: 'detached' })
    assert.equal(await p.locator('.magnet').count(), 0)
  }
  for (const start of [chip, swipe]) {
    await down(start)
    await push(start, 158)
    await p.locator('[data-ready=true]').waitFor()
    await push(start, 121)
    await p.locator('[data-ready=false]').waitFor()
    assert.match(await p.locator('.dragMessage').innerText(), /Release to cancel/)
    await up()
    assert.equal((await saved()).log.length, 3)
    await p.locator('.carried').first().waitFor({ state: 'detached' })
  }
  await down(chip)
  await push(chip, 158)
  await push(chip, 119)
  await push(chip, 151)
  await p.locator('[data-ready=true]').waitFor()
  await shot(p, 'push')
  await up()
  await p.locator('[data-motion=raise]').waitFor()
  assert.equal((await saved()).price, 500)
  await settled()
  assert.equal(await pot(), '650')
  await btn('Undo').tap()
  await down(swipe)
  await push(swipe, 160)
  await p.locator('[data-ready=true]').waitFor()
  assert.equal(await p.locator('.carried').count(), 5)
  await shot(p, 'swipe')
  await up()
  await p.locator('[data-motion=all]').waitFor()
  assert.equal(await p.locator('.front').getAttribute('data-seat'), '0')
  assert.equal((await saved()).players[0].stack, 0)
  await settled()
  assert.equal(await p.locator('.front').getAttribute('data-seat'), '1')
  assert.equal(await pot(), '10,150')
  assert.equal(await p.locator('.flight,.carried,.magnet').count(), 0)
  await btn('Undo').tap()
  await down(call)
  await p.locator('[data-armed=true]').waitFor()
  assert.equal((await saved()).price, 100)
  await up()
  await p.locator('[data-motion=call]').waitFor()
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await settled()
  assert.equal(await pot(), '250')
  assert.equal(await p.locator('.flight,.carried,.magnet').count(), 0)
  await p.reload()
  assert.equal(await pot(), '250')
  await p.evaluate(() => (localStorage.allInOptions = JSON.stringify({ holdTime: 750 })))
  await p.reload()
  await down(await point(btn('Fold')))
  await p.locator('[data-holding]').waitFor()
  await p.setViewportSize({ width: 734, height: 343 })
  await p.waitForTimeout(800)
  await up()
  assert.equal((await saved()).turn, 1)
  await p.setViewportSize({ width: 393, height: 659 })
  await p.waitForTimeout(250)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const nextChip = await point(btn('Add 500 chips'))
  await down(nextChip)
  await push(nextChip, 130)
  await p.locator('.carried').waitFor()
  await up()
  assert.equal(await p.locator('.flight,.carried').count(), 0)
  assert.equal(await pot(), '750')
  assert.deepEqual(errors, [])
  console.log(
    touch
      ? 'Continuous touch and multi-touch passed'
      : 'iPhone WebKit layouts, taps and pointer gestures passed',
  )
} finally {
  await browser.close()
}
