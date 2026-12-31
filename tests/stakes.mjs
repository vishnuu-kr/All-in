import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.qa', { recursive: true })
const useWebKit = process.argv.includes('--webkit')
const browser = useWebKit ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  p.setDefaultTimeout(6500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const field = (name) => p.getByLabel(name, { exact: true })
  const toggle = (name) => p.getByRole('switch', { name }).tap()
  const shot = async (name) => {
    await p.waitForTimeout(370)
    await p.screenshot({ path: '.qa/' + name + (useWebKit ? '-wk' : '') + '.png' })
  }
  await p.goto(process.env.APP_URL || 'http://localhost:4173/')
  await btn('Settings').tap()
  await btn('50 BB').tap()
  await btn('0.75s').tap()
  await toggle('Protect all in')
  await toggle('Show stack depth')
  await toggle('Quick turns')
  await p.reload()
  assert.equal(await btn('0.75s').getAttribute('aria-pressed'), 'true')
  await btn('Home').tap()
  await btn('New game').tap()
  await field('Starting stack').fill('1000')
  await field('Starting stack').press('Enter')
  assert.equal(await field('Small blind').inputValue(), '10')
  assert.equal(await field('Big blind').inputValue(), '20')
  assert.equal(await field('Stack 6').inputValue(), '1000')
  await shot('autoStakes')
  await field('Stack 2').fill('2000')
  await field('Starting stack').fill('5000')
  assert.equal(await field('Stack 2').inputValue(), '2000')
  assert.equal(await field('Stack 3').inputValue(), '5000')
  await field('Big blind').fill('20')
  assert.ok(await btn('Start game').isDisabled())
  await field('Small blind').fill('10')
  await p.locator('.chipEditor summary').tap()
  await field('Chip 1').fill('20')
  assert.ok(await btn('Start game').isDisabled())
  await field('Chip 1').fill('2')
  await field('Starting stack').fill('6000')
  assert.equal(await field('Big blind').inputValue(), '20')
  assert.equal(await field('Chip 1').inputValue(), '2')
  await btn('Custom · Reset').tap()
  await btn('5,000').tap()
  assert.deepEqual(
    await p.locator('.denoms input').evaluateAll((nodes) => nodes.map((n) => +n.value)),
    [5, 25, 100, 500, 1000],
  )
  await p.setViewportSize({ width: 320, height: 568 })
  await p.locator('.chipEditor summary').tap()
  await p.locator('.chipEditor summary').tap()
  assert.ok(await p.locator('.sheet').evaluate((node) => node.scrollWidth <= node.clientWidth + 1))
  await shot('tinyStakes')
  assert.ok(
    await field('Chip 5').evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <
          document.querySelector('.setupForm footer').getBoundingClientRect().top &&
        el.getBoundingClientRect().bottom < innerHeight,
    ),
  )
  await btn('Start game').tap()
  assert.equal(await p.locator('.bbDepth').innerText(), '50 BB')
  await shot('tinyDepth')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('showDepth')
  await btn('All in').tap()
  assert.equal(await field('You pay').inputValue(), '5000')
  assert.equal(await p.locator('#pot strong').innerText(), '150')
  await btn('Clear bet').tap()
  const bar = await p.locator('.swipe').boundingBox()
  await p.mouse.move(bar.x + bar.width / 2, bar.y + 20)
  await p.mouse.down()
  await p.mouse.move(bar.x + bar.width / 2, bar.y - 138, { steps: 8 })
  await p.mouse.up()
  assert.equal(await field('You pay').inputValue(), '5000')
  await btn('All in 5,000').click({ delay: 510 })
  assert.equal(await p.locator('#pot strong').innerText(), '150')
  await btn('All in 5,000').click({ delay: 845 })
  assert.equal(await p.locator('#pot strong').innerText(), '5,150')
  assert.equal(await p.locator('.bbDepth').innerText(), '20 BB')
  await btn('Table menu').click()
  await btn('New game').tap()
  assert.equal(await field('Starting stack').inputValue(), '5000')
  assert.equal(await field('Stack 2').inputValue(), '2000')
  assert.deepEqual(errors, [])
  console.log(
    'Automatic stakes, depth, individual buy-ins, custom overrides, validation, protected all-in and hold duration passed',
  )
} finally {
  await browser.close()
}
