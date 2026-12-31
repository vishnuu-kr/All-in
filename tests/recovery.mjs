import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { savedGame } from './db.mjs'
const url = process.env.APP_URL || 'http://localhost:4173/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(5500)
  const b = (name) => p.getByRole('button', { name, exact: true })
  await p.goto(url)
  await p.getByText('Ready offline', { exact: true }).waitFor()
  await p.getByRole('button', { name: /Quick play/ }).click()
  await b('Call 100').waitFor()
  const before = await savedGame(p)
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      const req = add.apply(this, args)
      if (this.name === 'archives') this.transaction.abort()
      return req
    }
  })
  await b('Table menu').click()
  await b('New game').click()
  await b('Remove last player').click()
  await b('Start game').click()
  await p.getByText(/Could not archive/).waitFor()
  assert.deepEqual(await savedGame(p), before)
  await b('Close').click()
  await b('Backup').waitFor()
  await b('Retry').click()
  await b('Retry').waitFor({ state: 'hidden' })
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args)
      if (this.name === 'state') this.transaction.abort()
      return req
    }
  })
  await b('Call 100').click({ delay: 550 })
  await b('Backup').waitFor()
  assert.deepEqual(await savedGame(p), before)
  const file = p.waitForEvent('download')
  await b('Backup').click()
  assert.match((await file).suggestedFilename(), /json$/)
  await p.reload()
  await p.getByText('Mia’s turn').waitFor()
  assert.equal((await savedGame(p)).players[0].stack, 9900)
  console.log('Transaction abort, archive rollback, emergency backup and interrupted-write recovery passed')
} finally {
  await browser.close()
}
