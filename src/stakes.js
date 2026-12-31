import { currentLocale } from './game.js'
// Favor familiar, whole-chip blind levels. Stack depth is a target, not a requirement.
const levels = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
export const depths = [50, 100, 200]

// Preserve invalid input for correction. Stripping punctuation can turn 1.5 into 15.
export function chipText(text) {
  const value = text.trim()
  if (/^\d+$/.test(value)) return value
  const region = currentLocale()
  const grouped =
    region === 'de-DE'
      ? /^\d{1,3}(\.\d{3})+$/
      : region === 'fr-FR'
        ? /^\d{1,3}([ \u00a0\u202f]\d{3})+$/
        : region === 'en-IN'
          ? /^\d{1,2}(,\d{2})*,\d{3}$/
          : /^\d{1,3}(,\d{3})+$/
  return grouped.test(value) ? value.replace(/\D/g, '') : value
}
export const wholeChips = (value) => /^\d+$/.test(String(value)) && Number.isSafeInteger(+value)

export function suggestChips(small, big) {
  if (!Number.isInteger(small) || !Number.isInteger(big) || small < 1 || big <= small) return null
  // Smallest chip must make both blinds exactly, even for custom stakes.
  let a = big,
    b = small
  while (b) [a, b] = [b, a % b]
  let unit = 1
  for (let scale = 1; scale <= big; scale *= 10) {
    for (const n of [1, 2, 5]) {
      const value = n * scale
      if (value <= big / 16 && a % value === 0) unit = value
    }
  }
  const middle = big % (4 * unit) === 0 && big >= 16 * unit ? big / 4 : small
  if (big <= 4) return [1, 2, 5, 10, 25]
  if (big === 5) return [1, 5, 10, 25, 100]
  const choices = [unit, middle, big, 5 * big, 10 * big]
  // Fill any duplicate or oversized shortcuts with useful alternatives.
  const values = new Set()
  for (const n of [...choices, small, 2 * big, 25 * big, 2 * unit, 5 * unit, 10 * unit, 1, 5, 25, 100]) {
    if (n <= 999999999) values.add(n)
    if (values.size === 5) break
  }
  return [...values].sort((a, b) => a - b)
}

export function stakesFor(stack, depth = 100) {
  const target = Math.max(2, stack / depth)
  const scale = 10 ** Math.floor(Math.log10(target))
  const big = levels.reduce(
    (best, n) => {
      const candidate = scale * n
      if (candidate < 2 || (!Number.isInteger(candidate / 2) && ![5, 15, 25].includes(candidate))) return best
      return Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best
    },
    Math.max(2, scale),
  )
  const small = big % 2 === 0 ? big / 2 : big === 25 ? 10 : Math.floor(big / 2)
  return { small, big, chips: suggestChips(small, big) }
}
