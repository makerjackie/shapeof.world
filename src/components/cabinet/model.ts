import rooms from './setting.json'

import { pieces } from '~/lib/cabinet'
export type Room = keyof typeof rooms
export const balanceHz = 4
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
export const smooth = (n: number) => {
  const v = clamp(n)
  return v * v * (3 - 2 * v)
}
export function lightAt(hour: number) {
  const night = 1 - smooth((hour - 5) / 2) + smooth((hour - 18) / 2)
  const warm = Math.max(night, 0.08 + 0.73 * smooth((hour - 14) / 4))
  return { night, warm }
}

export function openings(format: Room) {
  const { places, empty, half: side, stiles } = rooms[format]
  const full = pieces.map(id => {
    const [x, bottom, top] = places[id]
    const dividers = stiles.filter(([, low, high]) => low <= bottom && high >= top).map(([pos]) => pos)
    const left = Math.max(-side, ...dividers.filter(v => v < x).map(v => v + 6))
    const right = Math.min(side, ...dividers.filter(v => v > x).map(v => v - 6))
    return [left, right, bottom, top]
  })
  return [...full, ...empty].map(([left, right, low, high]) => [
    (left + right) / 2,
    (low + high) / 2,
    (right - left) / 2,
    (high - low) / 2,
  ])
}

export function framing(w: number, h: number) {
  const format = w / h < 0.92 ? 'tall' : 'wide'
  const [width, height] = rooms[format].frame
  const scale = format === 'tall' ? w / width : Math.min(h / height, w / width)
  const total = Math.max(h, Math.round(height * scale))
  return { format, total, scale } as const
}

export const fronts = ['drawer0', 'drawer1', 'drawer2', 'leftDoor', 'rightDoor'] as const
export type Front = (typeof fronts)[number]
