export async function savedGame(page, clear = false) {
  return page.evaluate(async (clear) => {
    const req = indexedDB.open('all-in-table:' + new URL('.', document.baseURI).pathname, 1)
    const get = (r) =>
      new Promise((resolve, reject) => {
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
    const db = await get(req)
    const tables = db.transaction('state', 'readwrite').objectStore('state')
    try {
      return clear ? await get(tables.clear()) : (await get(tables.get('table')))?.game
    } finally {
      db.close()
    }
  }, clear)
}
export const emptyDB = async (page) => {
  await page.locator('.app,.shell').first().waitFor()
  await savedGame(page, true)
}
