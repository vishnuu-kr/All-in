import { asset } from './sound'

export function potArt(color) {
  return asset('/pot' + color + '.webp')
}

export function rackArt(color) {
  return asset('/rack-layer' + color + '.webp')
}
