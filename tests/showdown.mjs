import { chromium, webkit } from 'playwright'
import { createGame, move } from '../src/game.js'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.qa', { recursive: true })
const engine = process.argv.includes('--webkit') ? webkit : chromium
const b = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  p.setDefaultTimeout(4200)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => p.getByRole('button', { name, exact: true })
  const tap = async (name) => button(name).tap()
  const shot = async (name) => {
    await p.waitForTimeout(460)
    await p.screenshot({ path: '.qa/' + name + '.png' })
  }
  await p.goto(process.env.APP_URL || 'http://localhost:4173/')
  await tap('How to play')
  await tap('Flop')
  await shot('guideDeal')
  await p.locator('.guideTabs').getByText('Showdown').tap()
  await p.locator('.quiz button').first().tap()
  await shot('guideQuiz')
  await p.locator('.guideTabs').getByText('Hands').tap()
  await shot('guideRanks')
  await tap('Close')
  let game = createGame({
    players: ['Alex', 'Mia'].map((name) => ({ name, stack: 1000 })),
    small: 5,
    big: 10,
    chips: [1, 5, 10, 25, 50],
  })
  game = move(move(game, { type: 'raise', amount: 1000 }), { type: 'match' })
  await p.evaluate((game) => {
    localStorage.localTable = JSON.stringify({ game })
    location.hash = 'table'
  }, game)
  await p.reload()
  await tap('Enter cards to find the winner')
  for (const [i, card] of 'Qs Js Ts 4d 2h As Ks Ah Ac'.split(' ').entries()) {
    const suit = { s: 'Spades', h: 'Hearts', d: 'Diamonds', c: 'Clubs' }[card[1]]
    await tap(suit)
    const label = (card[0] === 'T' ? '10' : card[0]) + ' of ' + suit
    await tap(label)
    assert.equal(await button(label).isDisabled(), true)
    if (i === 4) {
      await shot('cardEntry')
      await p.setViewportSize({ width: 320, height: 568 })
      await shot('cardSmall')
      assert.ok(await p.locator('.sheet').evaluate((el) => el.scrollHeight <= el.clientHeight + 1))
      await p.setViewportSize({ width: 390, height: 844 })
      await p.reload()
      await tap('Choose winners')
      await button('Board 1, Q of Spades').waitFor()
    }
  }
  await tap('Show winner')
  assert.match(await p.locator('.bestCards').innerText(), /Royal flush/)
  await shot('cardReview')
  await tap('Edit cards')
  await tap('Board 1, Q of Spades')
  await tap('Clear selected card')
  await tap('Q of Spades')
  await tap('Show winner')
  await tap('Award chips')
  await p.locator('[data-motion=win]').waitFor()
  await p.locator('.prizeShower').waitFor()
  await shot('victory')
  await p.locator('[aria-busy=false]').waitFor()
  await shot('handWon')
  await tap('Results')
  await p.getByText('Royal flush').first().waitFor()
  await tap('Done')
  await tap('Undo')
  await tap('Choose winners')
  await tap('Show winner')
  await tap('Award chips')
  await p.locator('[aria-busy=false]').waitFor()
  await p.reload()
  await p.locator('.front').waitFor()
  assert.equal(await p.locator('.board .playing').count(), 5)
  assert.equal(await p.locator('.front .balance').innerText(), '2,000')
  assert.deepEqual(errors, [])
  console.log('Interactive guide, reload, duplicate blocking, correction, royal flush, award and undo passed')
} finally {
  await b.close()
}
