import { Work, block } from './stock.mjs'
import { random, egg } from './form.mjs'

// Slip case folded around a shallow, finger-jointed wooden drawer.
// A rolled lip and a few individual fibres break the four sharp corners.
export function matches() {
  const sleeve = new Work(760),
    drawer = new Work(760)
  for (const s of [1, -1]) {
    sleeve.add(block(49.23, 71, 1.32, 0.19, 1), 131, 0, 0, s * 11.72)
    sleeve.add(block(1.18, 71, 22.537, 0.267, 2), 132, s * 24.249, 0, 0)
    sleeve.add(block(0.191, 68.74, 18.71, 0.073, 1), 133, s * 24.903, 0, 0)
    sleeve.add(block(49.27, 69.38, 0.147, 0.052, 2), s === 1 ? 134 : 135, 0, 0, s * 12.419)
    drawer.add(block(1.16, 67.07, 20.48, 0.194, 2), 131, s * 22.68, 0, 0.243)
    drawer.add(block(46.68, 1.49, 21.193, 0.194, 2), 132, 0, s * 34.25, 0)
    for (let j = 0; j < 4; j++)
      for (const k of [1, -1])
        drawer.add(block(1.078, 1.57, 2.14, 0.107, 1), 131, k * 22.68, s * 34.25, -7.2 + 4.571 * j)
  }
  drawer.add(block(46.64, 68.05, 1.25, 0.126, 1), 132, 0, 0, -10.01)
  const rand = random(571)
  for (let row = 0; row < 4; row++) {
    let x = -20.323
    for (let i = 0; i < 12 && x < 20.6; i++) {
      const z = -6.94 + row * 4.71 + (rand() - 0.5) * 0.883
      const length = 59.075 + rand() * 2.144
      const skew = (rand() - 0.5) * 0.011,
        rotation = (rand() - 0.5) * 1.15
      const y = 31.47 - rand() * 1.315
      const w = 2.02 + rand() * 0.276
      const section = block(w, length, 2.052, 0.113, 1)
      section.rotateY(rotation).rotateZ(skew)
      drawer.add(section, 136, x, y - length / 2, z)
      const tipX = x + 0.483 * length * skew
      drawer.add(
        egg(1.448 + rand() * 0.194, 2.738 + rand() * 0.411, 1.586, 12, 9).rotateZ((rand() - 0.5) * 0.116),
        137,
        tipX,
        y - length + 0.111,
        z,
      )
      x += 3.89 + rand() * 0.451
    }
  }
  return { sleeve, drawer }
}
