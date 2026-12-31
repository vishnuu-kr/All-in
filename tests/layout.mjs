import { savedGame, emptyDB } from './db.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createGame, move } from '../src/game.js'
const sizes = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [393, 852],
  [430, 932],
  [568, 320],
  [667, 375],
  [844, 390],
  [932, 430],
  [768, 1024],
  [1440, 900],
]
mkdirSync('.qa', { recursive: true })
const errors = []
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
})
p.on('pageerror', (e) => errors.push(e.message))
await p.goto((process.env.APP_URL || 'http://localhost:4173/') + '#table')
await p.waitForSelector('.shell')
await p.addStyleTag({
  content: '*{animation:none!important;transition:none!important}',
})
await p.evaluate(() => document.fonts.ready)
const base = createGame({
  players: ['Alex', 'Mia', 'Leo', 'Sophie', 'Jake', 'Zoe'].map((name, i) => ({
    name,
    stack: 10000,
    avatar: i,
  })),
  dealer: 3,
  small: 50,
  big: 100,
  chips: [5, 25, 100, 500, 1000],
})
for (const [mode, game] of Object.entries({
  normal: base,
  deep: {
    ...base,
    players: base.players.map((player, i) =>
      i === base.turn ? { ...player, stack: 40000, buyIn: 40000 } : player,
    ),
  },
  raise: move(base, { type: 'raise', amount: 2025 }),
  big: move(
    createGame({
      ...base,
      players: base.players.map((p, i) => ({
        ...p,
        name: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(i, i + 20),
        stack: 999999999,
      })),
    }),
    { type: 'raise', amount: 123456789 },
  ),
  full: base,
})) {
  await emptyDB(p)
  await p.evaluate(
    ({ game, mode }) => {
      localStorage.localTable = JSON.stringify({ game })
      localStorage.allInOptions = JSON.stringify({ seats: mode === 'full' })
    },
    { game, mode },
  )
  await p.reload()
  await p.waitForSelector('.front')
  if (mode === 'deep') assert.equal(await p.locator('.chips .clay').count(), 52)
  await p.evaluate(() => document.fonts.ready)
  await p.addStyleTag({
    content: '*{animation:none!important;transition:none!important}',
  })
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    const notched = (height >= 812 && width < 500) || (width >= 812 && height < 500)
    const css = await p.addStyleTag({
      content: notched
        ? width < height
          ? '.app{padding-top:50px;padding-bottom:46px}'
          : '.app{padding-inline:44px;padding-bottom:21px}'
        : '/* normal */',
    })
    await p.waitForTimeout(65)
    const metrics = await p.evaluate(() => {
      const issues = []
      const actions = document.querySelector('.actions').getBoundingClientRect()
      if (innerWidth <= 740 && innerHeight > innerWidth && innerHeight - actions.bottom < 20)
        issues.push('controls too low')
      const pos = (el) => el.getBoundingClientRect()
      const r = (sel) => pos(document.querySelector(sel))
      for (const el of document.querySelectorAll(
        '.front,.front .profile,.side,.chips button,.actions button,.hold .command,.balance,.front .status,.info,nav,.brand,.board,.front .face,.front .decision',
      )) {
        const a = pos(el)
        if (a.left < -0.5 || a.right > innerWidth + 1 || a.bottom > innerHeight || a.top < 0)
          issues.push(el.className + ' out')
        if (el.matches('.command,.balance,.front .status') && el.scrollWidth > el.clientWidth + 1)
          issues.push(el.className + ' clips')
        if (el.matches('.command') && a.width > pos(el.parentElement).width - 2)
          issues.push(el.innerText + ' over')
      }
      for (const [a, b] of [
        ['.front .profile', '.side.all'],
        ['.chips .c4 .clay:last-of-type', '.side.all'],
        ['.chips .c0 .clay:last-of-type', '.side.undo'],
        ['.front .profile', '.chips'],
        ['.front .profile', '.potLabel'],
        ['.front .face', '.potLabel'],
        ['.potLabel', '.side.all'],
        ['.brand', 'nav'],
        ['.front .seat-copy', '.front .decision'],
        ['.front .face', '.chips'],
        ['.board', '.potLabel'],
      ]) {
        const x = r(a),
          y = r(b)
        if (x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top)
          issues.push(a + ' vs ' + b)
      }
      return issues
    })
    if (metrics.length) errors.push([mode, width, ...metrics])
    if (width <= 393 || [568, 667, 844, 768].includes(width))
      await p.screenshot({ path: '.qa/' + mode + width + '.png' })
    await css.evaluate((el) => el.remove())
  }
}
await b.close()
assert.deepEqual(errors, [])
console.log('Verified 12 layouts with blinds, deep stacks, raises, large values and full table')
