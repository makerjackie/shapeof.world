import { Vector3 } from 'three'
import { TAU, clamp, ease } from './model'
import { random } from './surface'
import { injuryWeight } from './hearing'

// Local coordinates are a magnified, stylised cut through the organ of Corti.
// The lateral side (outer cells, tall stereocilia) is +Y. Z is above the reticular lamina.
export const PITCH = 1.87
export const ROW_Y = [-2.97, -0.18, 1.21, 2.6] as const
export const HALF = 5
export const relief = (x: number, y: number) =>
  0.068 * Math.sin(0.61 * x + 0.39 * y) + 0.017 * Math.sin(2.4 * x - 0.27 * y) - 0.011 * x * x
export const centreX = (col: number, row: number) => PITCH * col + [-0.02, 0, 0.104, 0.225][row]
export function ridge(x: number, inner: boolean) {
  return inner ? 0.064 - 0.17 * x * x : 0.257 - 0.82 * Math.sqrt(0.005 + x * x)
}
export function mount(x: number, y: number) {
  const pillar = y < -1.02 && y > -2.36
  const row = y < -1.55 ? 0 : clamp(Math.round((y + 0.18) / 1.39) + 1, 1, 3)
  const cx = centreX(Math.round(x / PITCH), row)
  const dx = x - cx,
    dy = y - ROW_Y[row]
  const d = Math.hypot(dx, dy * 1.15)
  const ridge = 0.187 * Math.exp(-1.96 * d * d)
  const relief0 = relief(x, y)
  const cut = 1 - ease((y + 3.68) / 0.239)
  return (
    relief0 -
    0.124 +
    ridge -
    0.177 * cut +
    0.018 * Math.sin(8 * x + 4 * y) +
    (pillar ? 0.031 * Math.cos((TAU * (x + 0.135 * y)) / 0.94) : 0)
  )
}

export type Rod = { base: Vector3; radius: number; height: number; offset: number; level: number; tip?: Rod }
export type Cell = { x: number; y: number; row: number; col: number; rods: Rod[]; weight: number; offset: number }
export function bundles() {
  const dice = random(20126),
    list: Cell[] = []
  for (let col = -HALF; col <= HALF; col++) {
    const drift = 0.06 * (dice() - 0.5)
    for (let row = 0; row < 4; row++) {
      const inner = row === 0
      const x = centreX(col, row) + drift,
        y = ROW_Y[row] + 0.053 * (dice() - 0.5)
      const offset = dice(),
        rods: Rod[] = []
      const count = inner ? 16 : 19
      const altitude = (0.952 + 0.096 * dice()) * (1 + col * 0.018)
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1) - 0.5,
          dx = (inner ? 1.45 : 1.36) * u
        const line = y + ridge(dx, inner) + 0.025 * Math.sin(dx * 5 + offset * 5) + 0.04 * dx * (offset - 0.5)
        let low: Rod | undefined
        // A short rod connects to the flank of the next taller rod in its stack.
        for (let level = 0; level < 3; level++) {
          const lat = (level - 1) * 0.107
          const px = x + dx + (dice() - 0.5) * 0.008
          const py = line + lat + (dice() - 0.5) * (inner ? 0.033 : 0.018)
          const base = new Vector3(px, py, mount(px, py) - 0.034)
          const height =
            (inner ? [0.279, 0.542, 1.067] : [0.282, 0.532, 0.853])[level] *
            altitude *
            (1 - 0.136 * u * u + 0.064 * (dice() - 0.5))
          const rod = {
            base,
            height,
            radius: (inner ? [0.029, 0.038, 0.046] : [0.034, 0.035, 0.036])[level] * (0.95 + 0.093 * dice()),
            level,
            offset: dice(),
          }
          if (low) low.tip = rod
          low = rod
          rods.push(rod)
        }
      }
      list.push({ row, col, x, y, rods, offset, weight: injuryWeight(col) })
    }
  }
  return list
}
