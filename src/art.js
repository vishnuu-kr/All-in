import { asset } from './sound'

// Transparent Cycles renders are shared by the rack, drag proxies, pot and payouts.
export function art(color, count, flying = false) {
  return asset('/' + (flying ? 'pot' : 'rack') + color + '.webp')
}
