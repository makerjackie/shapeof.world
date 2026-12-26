import { PARCELS, POINTS } from './tide'

// The two rows of points are followed by one row of padded bounding boxes.
// A texel several stellar radii away usually needs only the nearest few spans.
export const SPAN = 8, BLOCKS = PARCELS / SPAN
export const INDEX_ROWS = 3

/** Reuse the same storage for the GPU upload. Source positions are unchanged. */
export function indexStreams(lines: Float32Array, out: Float32Array) {
  out.set(lines)
  const row = POINTS * 4
  for (let side = 0; side < 2; side++) {
    const base = side * row
    out[base + 3] = 0
    for (let block = 0; block < BLOCKS; block++) {
      const first = base + 4 * block * SPAN
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity
      for (let j = first; j <= first + 4 * SPAN; j += 4) {
        const x = lines[j], y = lines[j + 1], w = lines[j + 2] + .001
        l = Math.min(l, x - w); r = Math.max(r, x + w)
        b = Math.min(b, y - w); t = Math.max(t, y + w)
        if (j !== first) {
          const length = Math.hypot(x - lines[j - 4], y - lines[j - 3])
          out[j + 3] = out[j - 1] + Math.max(length, .0001)
        }
      }
      const box = 2 * row + (side * BLOCKS + block) * 4
      out[box] = l; out[box + 1] = b; out[box + 2] = r; out[box + 3] = t
    }
  }
  return out
}
