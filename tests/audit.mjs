import { savedGame, emptyDB } from './db.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import { createGame, move } from '../src/game.js'

mkdirSync('.qa', { recursive: true })
const engine = process.argv.includes('--webkit') ? webkit : chromium
const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
try {
  const p = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const field = (name) => p.getByLabel(name, { exact: true })
  const shot = async (name) => {
    await p.waitForTimeout(300)
    await p.screenshot({ path: '.qa/audit-' + engine.name() + '-' + name + '.png' })
    assert.ok(
      await p.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll('.sheet')].every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      ),
      name,
    )
  }
  const game = (...stacks) =>
    createGame({
      players: stacks.map((stack, i) => ({ name: ['Ana', 'Ben', 'Cam', 'Don'][i], stack })),
      small: 5,
      big: 10,
      chips: [1, 5, 10, 25, 100],
    })
  const saved = () => savedGame(p)
  await p.goto((process.env.APP_URL || 'http://localhost:4173/') + '#table')
  const load = async (g) => {
    await emptyDB(p)
    await p.evaluate((game) => {
      localStorage.localTable = JSON.stringify({ game, prev: { players: [{}, {}] } })
      localStorage.allInOptions = JSON.stringify({ instant: true })
    }, g)
    await p.reload()
    await p.locator('.front').waitFor()
    await p.evaluate(() => document.fonts.ready)
  }
  await load(game(60, 500, 500))
  assert.ok(await btn('Undo').isDisabled())
  const r = await btn('Add 100 chips').boundingBox()
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  await p.mouse.down()
  await p.mouse.move(r.x + r.width / 2, r.y - 105, { steps: 10 })
  await p.mouse.up()
  const pay = field('You pay')
  await pay.waitFor()
  assert.equal(await pay.inputValue(), '60')
  assert.equal((await saved()).turn, 0)
  await shot('preview')
  for (const invalid of ['1.5', '-40', '2,0', '5e1']) {
    await pay.fill(invalid)
    assert.equal(await pay.inputValue(), invalid)
    assert.ok(await p.locator('.edit .primary').isDisabled())
  }
  await btn('Clear bet').tap()
  await btn('Players').tap()
  assert.match(await p.locator('.playerRow').first().innerText(), /10 to call/)
  await shot('players')
  await btn('Close').tap()
  await btn('Table menu').tap()
  await btn('New game').tap()
  await field('Starting stack').fill('5.5')
  assert.ok(await btn('Start game').isDisabled())
  await field('Starting stack').fill('1,000')
  assert.equal(await field('Starting stack').inputValue(), '1000')
  await field('Player 2').fill(' aNA ')
  assert.ok(await btn('Start game').isDisabled())
  await p.locator('.setupError button').tap()
  await shot('fix')
  assert.ok(await field('Player 1').evaluate((el) => el === document.activeElement))
  await field('Player 2').fill('Ben')
  assert.ok(await btn('Start game').isEnabled())
  await btn('Close').tap()
  const large = createGame({
    ...game(50, 50),
    players: Array.from({ length: 30 }, (_, i) => ({ name: 'Player ' + (i + 1), stack: 100 })),
    dealer: 26,
  })
  await load(large)
  await btn('Players').tap()
  await p.waitForFunction(() => {
    const row = document.querySelector('[data-acting="true"]').getBoundingClientRect()
    return (
      row.top >= document.querySelector('.dialogTitle').getBoundingClientRect().bottom &&
      row.bottom <= innerHeight
    )
  })
  await shot('roster')
  await btn('Close').tap()
  const allIn = [{ type: 'raise', amount: 200 }, ...Array(3).fill({ type: 'match' })].reduce(
    move,
    game(30, 65, 100, 200),
  )
  await load(allIn)
  await shot('showdown')
  assert.match(await p.locator('.showdownInfo').innerText(), /4 players left/)
  await btn('Choose winners').tap()
  const pots = p.locator('.potSummary')
  const pick = (i, name) => pots.nth(i).locator('.pick').filter({ hasText: name })
  assert.equal(await pots.count(), 3)
  assert.match(await p.locator('.refund').innerText(), /100.*Don/)
  assert.ok(await btn('Award chips').isDisabled())
  await pick(0, 'Ana').tap()
  await pick(1, 'Ben').tap()
  await pick(1, 'Cam').tap()
  assert.match(await pick(1, 'Ben').innerText(), /53/)
  assert.match(await pick(1, 'Cam').innerText(), /52/)
  assert.ok(await pick(2, 'Cam').isDisabled())
  await pots.last().scrollIntoViewIfNeeded()
  await shot('payout')
  await btn('Award chips').tap()
  assert.deepEqual(
    (await saved()).players.map((s) => s.stack),
    [120, 53, 122, 100],
  )
  await btn('Results').tap()
  assert.equal(await pots.count(), 3)
  await btn('Close').tap()
  await btn('Undo').tap()
  await btn('Choose winners').tap()
  await pick(0, 'Cam').tap()
  assert.ok(await pick(1, 'Cam').isDisabled())
  assert.ok(await pick(2, 'Cam').isDisabled())
  await btn('Award chips').tap()
  await btn('Next hand').tap()
  await btn('Home').tap()
  await btn('Standings').tap()
  await shot('standings')
  assert.match(await p.locator('.rankRow').first().innerText(), /\+195/)
  await btn('History').tap()
  await field('Filter by hand').selectOption('1')
  const download = p.waitForEvent('download')
  await btn('Export hand').tap()
  const file = await download
  assert.equal(file.suggestedFilename(), 'all-in-hand-1.txt')
  const log = readFileSync(await file.path(), 'utf8')
  assert.match(log, /^#1 .*Ana deals/)
  assert.doesNotMatch(log, /#2 /)
  await emptyDB(p)
  await p.evaluate(() => {
    localStorage.localTable = '{"game":{"players":[{},{}]}}'
    location.hash = 'table'
  })
  await p.reload()
  await btn('New game').waitFor()
  assert.match(await p.locator('.kicker').first().innerText(), /Save unavailable/i)
  assert.deepEqual(errors, [])
  console.log(engine.name(), 'mobile audit passed')
} finally {
  await browser.close()
}
