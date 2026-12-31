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

function scoreFive(cards, short) {
  const counts = new Map()
  for (const card of cards) counts.set(rank(card), (counts.get(rank(card)) || 0) + 1)
  // Multiplicity first puts tied pairs, trips and kickers in comparison order.
  const values = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || b - a)
  const first = counts.get(values[0])
  const second = counts.get(values[1])
  const flush = cards.every((card) => card[1] === cards[0][1])
  const wheel = values.join() === (short ? '14,9,8,7,6' : '14,5,4,3,2')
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
    score: [short && [5, 6].includes(category) ? 11 - category : category, ...values],
    cards: cards.sort((a, b) => values.indexOf(rank(a)) - values.indexOf(rank(b))),
  }
}

export function bestHand(cards, short = false) {
  if (cards.length !== 7 || !cards.every(valid) || new Set(cards).size !== 7)
    throw new Error('Choose seven different cards.')
  let best
  // Omitting each pair covers all 21 possible five-card hands, including the board alone.
  for (let a = 0; a < 6; a++) {
    for (let b = a + 1; b < 7; b++) {
      const candidate = scoreFive(
        cards.filter((_, i) => i !== a && i !== b),
        short,
      )
      if (!best || compare(candidate.score, best.score) > 0) best = candidate
    }
  }
  return best
}

export function contenders(pots) {
  return [...new Set(pots.flatMap((pot) => pot.eligible))].sort((a, b) => a - b)
}

function omaha(board, hole) {
  let best
  // Six hole pairs times ten board triples.
  for (let a = 0; a < 3; a++)
    for (let b = a + 1; b < 4; b++)
      for (let x = 0; x < 4; x++)
        for (let y = x + 1; y < 5; y++) {
          const hand = scoreFive([hole[a], hole[b], ...board.filter((_, i) => i !== x && i !== y)])
          if (!best || compare(hand.score, best.score) > 0) best = hand
        }
  return best
}

export const holeCount = (mode) => (mode === 'omaha' ? 4 : 2)
export const sharedCount = (g) => [0, 3, 4, 5][g.street]
export const cardCount = (g) =>
  5 + holeCount(g.rules?.mode) * contenders(g.pots).length + (g.twice ? 5 - sharedCount(g) : 0)
// Draft layout is board, private cards in live seat order, then the second runout.
// Map by seat ID when someone mucks so no card can move to a neighbour.
export function carryCards(before, after) {
  const cards = before.draftCards
  const old = contenders(before.pots)
  const width = holeCount(before.rules?.mode)
  const next = cards.slice(0, 5)
  for (const i of contenders(after.pots)) {
    const start = 5 + width * old.indexOf(i)
    next.push(...cards.slice(start, start + width))
  }
  if (after.twice)
    next.push(
      ...(before.twice ? cards.slice(5 + old.length * width) : Array(5 - sharedCount(after)).fill(null)),
    )
  return next
}
export function resolveGameCards(g, cards) {
  const mode = g.rules?.mode
  if (!g.twice) return resolveCards(g.pots, cards, mode)
  if (cards.length !== cardCount(g) || new Set(cards).size !== cards.length)
    throw Error('Complete both boards with distinct cards.')
  const common = sharedCount(g)
  const end = cards.length - (5 - common)
  const first = resolveCards(
    g.pots.filter((p) => p.run === 1),
    cards.slice(0, end),
    mode,
  )
  const second = resolveCards(
    g.pots.filter((p) => p.run === 2),
    [...cards.slice(0, common), ...cards.slice(end), ...cards.slice(5, end)],
    mode,
  )
  return { ...first, second, winners: [...first.winners, ...second.winners] }
}
export function resolveCards(pots, cards, mode) {
  const size = holeCount(mode)
  const players = contenders(pots)
  if (!Array.isArray(cards) || cards.length !== 5 + players.length * size || !cards.every(valid))
    throw new Error('Complete the board and each live hand.')
  if (new Set(cards).size !== cards.length) throw new Error('Each card can only be used once.')
  if (mode === 'short' && cards.some((c) => rank(c) < 6)) throw Error('Short deck starts at six.')
  const board = cards.slice(0, 5)
  const hands = {}
  players.forEach((id, index) => {
    const hole = cards.slice(5 + index * size, 5 + (index + 1) * size)
    hands[id] = {
      hole,
      ...(mode === 'omaha' ? omaha(board, hole) : bestHand([...board, ...hole], mode === 'short')),
    }
  })
  const winners = pots.map(({ eligible }) => {
    const best = eligible.reduce((lead, i) => (compare(hands[i].score, hands[lead].score) > 0 ? i : lead))
    return eligible.filter((i) => compare(hands[i].score, hands[best].score) === 0)
  })
  return { board, hands, winners }
}
