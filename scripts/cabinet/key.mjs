// The lock maker supplies the blank and the cutter's profile. Neither the
// simulator nor its renderer is a dependency of the cabinet in the browser.
import { parts } from '../lock/mill.mjs'
import { Stock } from '../lock/solid.mjs'
import { BLADE, MOUTH, STOCK, bladeEnd } from '../../src/components/experiences/worlds/lock/model.ts'
import { Work } from './stock.mjs'

// Keep the shoulder and the five cuts fixed relative to one another. The
// keepsake has a longer neck and a wider grip, giving 60 mm tip to heel.
// Re-centre this blank only. The working key in the lock is untouched.
function handle(x) {
  return x + 3.2 - (x < -4.34 ? 5.45 : 0) + Math.min(0, x + 13) * 2 / 12.75
}
export function key() {
  const [lo, hi, bed] = MOUTH
  const tool = [[lo, STOCK], ...BLADE.filter(([x]) => x > lo && x < hi), [hi, bladeEnd(hi)]]
  const bit = new Stock()
  for (let i = 1; i < tool.length; i++) {
    const a = tool[i - 1],
      b = tool[i]
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    for (const sign of [-1, 1]) {
      const section = ([x, y]) => [
        [[x, bed, 1.025 * sign], [0, 0, sign], 0],
        [[x, y - 0.076, 1.025 * sign], [0, 0, sign], 0],
        [[x, y - 0.076, 1.025 * sign], [0, 0, sign], 0.64],
        [[x, y - 0.019, 0.999 * sign], [-0.707 * Math.sin(angle), 0.707 * Math.cos(angle), 0.707 * sign], 1],
        [[x, y, 0.937 * sign], [-Math.sin(angle), Math.cos(angle), 0], 0.89],
        [[x, y, 0], [-Math.sin(angle), Math.cos(angle), 0], 0.38],
      ]
      bit.bridge(section(a), section(b), 3)
    }
  }
  const batch = new Work(1000)
  for (const { vertices, faces } of [parts.key, bit]) {
    const ids = vertices.map(([x, y, z, , u, v, w, polish]) =>
      batch.point(handle(x / 1000), y / 1000, z / 1000, u / 8192, v / 8192, w / 8192, 20, polish / 1000),
    )
    for (const i of faces) batch.index.push(ids[i])
  }
  return batch
}
