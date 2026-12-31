import { chromium, webkit, devices } from 'playwright'
import assert from 'node:assert/strict'
import { savedGame } from './db.mjs'
const wk = process.argv.includes('--webkit')
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
try {
  for (const mode of ['Pot-limit Omaha', 'Chip counter', 'Short deck', 'Fixed limit']) {
    const p = await browser.newPage({
      ...devices['iPhone 15 Pro'],
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 1,
    })
    p.setDefaultTimeout(5500)
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    const b = (name) => p.getByRole('button', { name, exact: true })
    const tap = (name) => b(name).tap()
    const shot = async (n) => {
      await p.waitForTimeout(460)
      await p.screenshot({ path: '.qa/club-' + n + (wk ? '-wk' : '') + '.png' })
    }
    await p.goto(process.env.APP_URL || 'http://localhost:4173/')
    await tap('New game')
    await p.locator('.ruleForm summary').tap()
    await p.locator('.clubModes button').filter({ hasText: mode }).tap()
    if (mode === 'Pot-limit Omaha') {
      await p.getByLabel('Ante', { exact: true }).selectOption('bb')
      await p.getByLabel('Blind levels').selectOption('h3')
      await p.getByLabel('5 min break').selectOption('1')
      await shot('rules')
    }
    await tap('Start game')
    await b('Table menu').waitFor()
    await shot(mode.split(' ')[0])
    if (mode === 'Chip counter') {
      await tap('Add 100 chips')
      await tap('Put in 100')
      await p.locator('.counterPad summary').tap()
      await p.locator('.counterPad details .clubLine').first().tap()
      await tap('Award 100')
      await p
        .getByText(/collects 100/)
        .first()
        .waitFor()
      assert.equal((await savedGame(p)).hand, 2)
    } else {
      if (mode === 'Fixed limit' || mode === 'Pot-limit Omaha') assert.equal(await b('All in').count(), 0)
      if (mode === 'Pot-limit Omaha') {
        await tap('Table menu')
        await tap('Table tools')
        await p.getByLabel('Shot clock').selectOption('30')
        await shot('tools')
        await tap('Public board')
        await shot('public')
        for (const [width, height] of [
          [1024, 768],
          [820, 1180],
          [812, 375],
        ]) {
          await p.setViewportSize({ width, height })
          await shot('board' + width)
          const box = await p.locator('dialog').boundingBox()
          assert.ok(box.width >= width - 1 && box.height >= height - 1)
          assert.equal(await p.locator('dialog .playing,dialog .face').count(), 0)
          assert.ok(await p.locator('.sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
        }
        await p.setViewportSize({ width: 375, height: 812 })
        const g = await savedGame(p)
        for (const seat of g.players) assert.ok(!(await p.locator('dialog').innerText()).includes(seat.name))
        await tap('Close')
        await shot('timer')
        await tap('Table menu')
        await tap('Table tools')
        await tap('Flip table 180°')
        await shot('flip')
        await tap('Add 100 chips')
        await p.waitForTimeout(200)
        const chip = await b('Add 100 chips').boundingBox()
        const x = chip.x + chip.width / 2,
          y = chip.y + chip.height / 2
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x, y + 145, { steps: 12 })
        await p.mouse.up()
        await p.waitForTimeout(1250)
        assert.equal((await savedGame(p)).price, 200)
        await tap('Table menu')
        await tap('Table tools')
        await tap('Flip table 180°')
        await p.context().setOffline(true)
        await p.reload()
        await p.locator('.app,.shell').first().waitFor()
        if (await b('Resume game').count()) await tap('Resume game')
        await b('Table menu').waitFor()
        assert.equal((await savedGame(p)).rules.mode, 'omaha')
      }
    }
    assert.deepEqual(errors, [])
    await p.context().close()
    console.log(mode, 'passed')
  }
} finally {
  await browser.close()
}
