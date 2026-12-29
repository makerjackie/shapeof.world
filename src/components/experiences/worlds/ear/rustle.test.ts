import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { CONTACT, flight, RUSTLE, twilight } from './rustle'

function tips(t: number, ratio: number) {
  const { root, span, rotation, stem, attached, scale } = flight(t, ratio)
  return {
    falling: new Vector3(span, 0, 0).applyEuler(rotation).add(root),
    anchored: new Vector3(scale, 0, 0).applyEuler(attached).add(stem),
    stem,
  }
}

it.each([
  [1440, 900],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
])('brings two leaf tips together during the second gust at %i by %i', (w, h) => {
  const ratio = w / h
  const contact = tips(CONTACT, ratio)
  expect(contact.falling.distanceTo(contact.anchored)).toBeLessThan(1e-10)
  for (const delta of [-0.18, 0.18]) {
    const { falling, anchored, stem } = tips(CONTACT + delta, ratio)
    expect(falling.distanceTo(anchored)).toBeGreaterThan(0.02)
    expect(stem.distanceTo(contact.stem)).toBe(0)
  }
  // The petiole receives the impulse and damps out. The loose blade
  // comes forward, then clears the lower margin of the screen.
  const kick = tips(CONTACT + 0.09, ratio)
  expect(kick.anchored.y).toBeLessThan(contact.anchored.y - 0.018)
  expect(kick.falling.z).toBeGreaterThan(kick.anchored.z)
  const end = tips(RUSTLE, ratio)
  expect(end.anchored.distanceTo(contact.anchored)).toBeLessThan(0.01)
  expect(end.falling.y).toBeLessThan(-0.5)
})
it('ends with rim light after the leaf has passed', () => {
  expect(twilight(0)).toBe(0)
  expect(twilight(CONTACT)).toBeLessThan(0.3)
  let darkness = 0
  for (let frame = 0; frame < 240; frame++) {
    const shade = twilight(frame / 60)
    expect(shade).toBeGreaterThanOrEqual(darkness)
    darkness = shade
  }
  expect(twilight(RUSTLE)).toBe(1)
})
