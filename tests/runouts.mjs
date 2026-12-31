import { chromium, webkit } from 'playwright'
import { createGame, move } from '../src/game.js'
import { savedGame, emptyDB } from './db.mjs'
import assert from 'node:assert/strict'
const wk = process.argv.includes('--webkit')
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  page.setDefaultTimeout(4500)
  const b = (name) => page.getByRole('button', { name, exact: true })
  const tap = (name) => b(name).tap()
  const shot = (name) => page.screenshot({ path: '.qa/runout-' + name + (wk ? '-wk' : '') + '.png' })
  await page.goto((process.env.APP_URL || 'http://localhost:4173/') + '#table')
  const start = (mode, stack = 10) =>
    createGame({
      rules: { mode },
      players: ['Noah', 'James'].map((name) => ({ name, stack })),
      small: 5,
      big: 10,
      chips: [1, 5, 10, 25, 100],
    })
  async function load(game, prefs = {}) {
    await emptyDB(page)
    await page.evaluate(
      ({ game, prefs }) => {
        localStorage.localTable = JSON.stringify({ game })
        localStorage.allInOptions = JSON.stringify({ instant: true, ...prefs })
      },
      { game, prefs },
    )
    await page.reload()
    await page.locator('.front').waitFor()
  }
  await load(move(start('omaha'), { type: 'match' }))
  await tap('Choose winners')
  await page.locator('.clubFold summary').tap()
  await tap('Run twice')
  await tap('Enter cards')
  for (const [i, c] of 'As Ks Qs Js Ts Ac Ad 9d 8d 9s 8s 7h 6h Ah 2d 2h Kc 5d'.split(' ').entries()) {
    const suit = { s: 'Spades', d: 'Diamonds', h: 'Hearts', c: 'Clubs' }[c[1]]
    await tap(suit)
    await tap((c[0] === 'T' ? '10' : c[0]) + ' of ' + suit)
    if (i === 13) {
      await shot('input')
      await page.reload()
      await tap('Choose winners')
    }
  }
  await tap('Show winner')
  assert.equal(await page.locator('.bestCards').count(), 2)
  await shot('review')
  await tap('Award chips')
  await b('Results').waitFor()
  await page.reload()
  await b('Results').waitFor()
  const game = await savedGame(page)
  assert.deepEqual(game.showdown.winners, [[1], [0]])
  await load(start('short', 123456789), {
    left: true,
    large: true,
    es: true,
    locale: 'de-DE',
    fixed: true,
    shot: 15,
  })
  await shot('spanish')
  assert.ok((await b('Retirarse').boundingBox()).x > (await b('Subir 15').boundingBox()).x)
  await b('Igualar 5').click({ delay: 550 })
  await page.locator('.app[data-flip=true]').waitFor()
  await shot('fixed')
  await tap('Table menu')
  await tap('Table tools')
  await page.locator('.clubFold summary').first().tap()
  await tap('Check the dealer and posts')
  await tap('Close')
  await tap('Table menu')
  await tap('Table tools')
  await page.locator('.clubFold summary').first().tap()
  assert.equal(await b('Check the dealer and posts').getAttribute('aria-pressed'), 'true')
  await tap('Public board')
  await shot('public')
  assert.deepEqual(errors, [])
  console.log(
    'Two Omaha boards, offline draft recovery, independent winners, translated controls and automatic flip passed',
  )
} finally {
  await browser.close()
}
