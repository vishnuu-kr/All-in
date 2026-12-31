export const ranks = '23456789TJQKA'
export const suits = 'shdc'
export const categories = [
  'High card',
  'One pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
  'Royal flush',
]

const rank = (card) => ranks.indexOf(card[0]) + 2
const valid = (card) =>
  typeof card === 'string' && card.length === 2 && ranks.includes(card[0]) && suits.includes(card[1])

function compare(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return 0
}

function scoreFive(cards) {
  const counts = new Map()
  for (const card of cards) counts.set(rank(card), (counts.get(rank(card)) || 0) + 1)
  // Multiplicity first puts tied pairs, trips and kickers in comparison order.
  const values = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || b - a)
  const first = counts.get(values[0])
  const second = counts.get(values[1])
  const flush = cards.every((card) => card[1] === cards[0][1])
  const wheel = values.join() === '14,5,4,3,2'
  if (wheel) values.push(values.shift())
  const straight = wheel || (values.length === 5 && values[0] - values[4] === 4)
  let category = 0
  if (straight && flush) category = values[0] === 14 ? 9 : 8
  else if (first === 4) category = 7
  else if (first === 3 && second === 2) category = 6
  else if (flush) category = 5
  else if (straight) category = 4
  else if (first === 3) category = 3
  else if (first === 2) category = second === 2 ? 2 : 1
  return {
    name: categories[category],
    score: [category, ...values],
    cards: cards.sort((a, b) => values.indexOf(rank(a)) - values.indexOf(rank(b))),
  }
}

export function bestHand(cards) {
  if (cards.length !== 7 || !cards.every(valid) || new Set(cards).size !== 7)
    throw new Error('Choose seven different cards.')
  let best
  // Omitting each pair covers all 21 possible five-card hands, including the board alone.
  for (let a = 0; a < 6; a++) {
    for (let b = a + 1; b < 7; b++) {
      const candidate = scoreFive(cards.filter((_, i) => i !== a && i !== b))
      if (!best || compare(candidate.score, best.score) > 0) best = candidate
    }
  }
  return best
}

export function contenders(pots) {
  return [...new Set(pots.flatMap((pot) => pot.eligible))].sort((a, b) => a - b)
}

// Five shared cards followed by each live seat's pair in seating order.
export function resolveCards(pots, cards) {
  const players = contenders(pots)
  if (!Array.isArray(cards) || cards.length !== 5 + players.length * 2 || !cards.every(valid))
    throw new Error('Complete the board and each live hand.')
  if (new Set(cards).size !== cards.length) throw new Error('Each card can only be used once.')
  const board = cards.slice(0, 5)
  const hands = {}
  players.forEach((id, index) => {
    const hole = cards.slice(5 + index * 2, 7 + index * 2)
    hands[id] = { hole, ...bestHand([...board, ...hole]) }
  })
  const winners = pots.map(({ eligible }) => {
    const best = eligible.reduce((lead, i) => (compare(hands[i].score, hands[lead].score) > 0 ? i : lead))
    return eligible.filter((i) => compare(hands[i].score, hands[best].score) === 0)
  })
  return { board, hands, winners }
}
