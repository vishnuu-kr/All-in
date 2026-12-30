// The painted pile is bounded for older phones. The game ledger always keeps exact integer balances.
const capacity = 55
export function contribution(amount, values, selected = [], all = false) {
  const pieces = []
  for (const color of selected) {
    if (values[color] <= amount) {
      pieces.push(color)
      amount -= values[color]
    }
  }
  for (let i = values.length - 1; i >= 0; i--) {
    const count = Math.floor(amount / values[i])
    for (let j = 0; j < Math.min(count, 12); j++) pieces.push(i)
    amount %= values[i]
  }
  if (amount) pieces.push(0)
  // Make change for a splash of chips, keeping explicitly tapped denominations intact.
  const limit = all ? 28 : 5
  for (let i = selected.length; i < pieces.length && pieces.length < limit; i++) {
    const c = pieces[i]
    if (!c) continue
    const ratio = values[c] / values[c - 1]
    if (Number.isInteger(ratio) && ratio + pieces.length - 1 <= limit) {
      pieces.splice(i, 1, ...Array(ratio).fill(c - 1))
    }
  }
  return pieces.slice(-32)
}
export const addLayer = (pile, arrival) => pile.slice(0, capacity - arrival.length).concat(arrival)
export function pileFor(g) {
  if (g.phase === 'done') return []
  if (g.pile) return g.pile
  let pile = []
  for (const p of g.players) {
    if (!p.paid) continue
    const exact = g.chips.indexOf(p.paid)
    pile = addLayer(pile, exact >= 0 ? [exact] : contribution(p.paid, g.chips))
  }
  return pile
}
