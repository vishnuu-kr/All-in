// The painted pile is bounded for older phones. The game ledger always keeps exact integer balances.
const capacity = 55
// Five shortcuts, not a denomination inventory. The first buy-in fills 32
// layers. Compress profits so a big winner's rack still fits on a phone.
const rackOrder = [
  0, 1, 2, 3, 4, 4, 1, 3, 2, 0, 4, 3, 1, 2, 0, 4, 1, 2, 3, 4, 1, 0, 3, 2, 4, 1, 0, 4, 2, 3, 1, 4, 0, 2, 3, 1,
  4, 0, 3, 2, 1, 4, 0, 2, 3, 1, 0, 4, 2, 3, 1, 0,
]
export function rackLayers(player, balance = player.stack) {
  const ratio = balance / (player.startingStack || player.buyIn || 10000)
  const depth = ratio <= 1 ? 32 * ratio : 32 + Math.log2(ratio) * 12
  const count = Math.min(rackOrder.length, Math.max(balance > 0 ? 5 : 0, Math.round(depth)))
  return rackOrder.slice(0, count)
}
export function rackHeights(player, balance = player.stack) {
  const heights = [0, 0, 0, 0, 0]
  for (const color of rackLayers(player, balance)) heights[color]++
  return heights
}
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
