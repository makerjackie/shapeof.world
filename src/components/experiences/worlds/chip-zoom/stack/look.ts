import type { Shot } from './shots'

/** Light and lens per shot (pass 5). Everything here is illustrative staging, not data: where a
 * highlight travels, how deep the focus is, how the light pools. */

/** The glint: a small warm light kept exactly where the flat metal tops mirror it toward the camera,
 * so a near-white highlight slides along the power ring's wires (window frame, µm). It rides the
 * centre line of the ring's bundle: along the bottom edge, round the 45° chamfer, up the right side,
 * and back, slowing at both ends like a pendulum. */
export const GLINT_PATH: [number, number][] = [[215, 151], [455, 151], [487, 183], [487, 250]]
/** Seconds for one swing there and back; light height above the tops (µm, as drawn); intensity. */
export const GLINT = { period: 24, height: 420, intensity: 0.26, color: '#ffeccf' }
/** Where the glint starts (seconds into its swing): approaching the chamfer, so the opening's
 * first frame (the poster) already has it there. */
export const GLINT_T0 = 0.24 * GLINT.period

export function pathLength(path: [number, number][]) {
  let length = 0
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
  return length
}

/** Point at fraction s (0–1) of the path's length. */
export function pathAt(path: [number, number][], s: number): [number, number] {
  const total = pathLength(path)
  let left = Math.min(1, Math.max(0, s)) * total
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1], [x1, y1] = path[i]
    const l = Math.hypot(x1 - x0, y1 - y0)
    if (left <= l || i === path.length - 1) {
      const t = l > 0 ? Math.min(1, left / l) : 0
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]
    }
    left -= l
  }
  return path[path.length - 1]
}

/** Where along its path the glint is at time t (seconds): a slow swing, there and back. */
export function glintAt(t: number): { s: number; power: number } {
  return { s: 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / GLINT.period), power: 1 }
}

/** The lens: focus on the shot's subject, a blur radius (fraction of the picture height) at
 * infinity, and how much faster it grows in front of the focus. 0 = sharp everywhere. */
export const LENS: Record<Shot, { aperture: number; near: number }> = {
  die: { aperture: 0.010, near: 1.2 },
  corner: { aperture: 0.016, near: 1.4 },
  cells: { aperture: 0.018, near: 1.15 },
  scan: { aperture: 0, near: 1 },
}

/** A pool of light on the subject: the metal and the glass around it stay lit; beyond r1 (µm, layout)
 * they step down by `dim`. Centre in the window frame. */
export const POOL: Record<Shot, { x: number; y: number; r0: number; r1: number; dim: number }> = {
  die: { x: 0, y: 0, r0: 1e9, r1: 2e9, dim: 0 },
  corner: { x: 430, y: 150, r0: 70, r1: 300, dim: 0.6 },
  cells: { x: 288.5, y: 512.75, r0: 1.6, r1: 4.2, dim: 0.5 },
  scan: { x: 262, y: 525, r0: 70, r1: 170, dim: 0.62 },
}
