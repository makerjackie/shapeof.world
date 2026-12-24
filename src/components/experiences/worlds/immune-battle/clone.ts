/**
 * Where the descendants of one cell are, generation after generation, so that
 * the whole growth can be played back and forth. Each daughter starts beside
 * her sister and is pushed out until nobody overlaps. Lengths are cell radii.
 */
import { clamp, ease, mix, seeded, smooth } from './math'

export const drawn = 12
/** By this part of a round everyone has found a place, and nobody divides yet. */
export const rest = 0.54
type Generation = { /** Three numbers a cell. */ born: Float32Array; at: Float32Array; /** Which way the mother pulled apart. */ way: Float32Array; reach: number }

export function createClone() {
  const random = seeded(41), list: Generation[] = [{ born: new Float32Array(3), at: new Float32Array(3), way: new Float32Array([1, 0, 0]), reach: 1 }]
  /** Works out the next generation; false when all are done. */
  const more = () => {
    const last = list[list.length - 1]!, n = 2 ** list.length; if (list.length > drawn) return false
    const born = new Float32Array(n * 3), way = new Float32Array(n * 3), apart = 0.98
    for (let i = 0; i < n / 2; i++) {
      // Sisters part along the surface of the ball of cells more often than towards its middle.
      const x = last.at[i * 3]!, y = last.at[i * 3 + 1]!, z = last.at[i * 3 + 2]!, far = Math.hypot(x, y, z) || 1
      let a = random() - 0.5, b = random() - 0.5, c = random() - 0.5; const inward = (a * x + b * y + c * z) / far / far * 0.6; if (list.length > 2) { a -= x * inward; b -= y * inward; c -= z * inward } if (list.length === 1) { a = 1; b = 0.22; c = 0.1 }
      const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l
      for (const side of [0, 1]) { const s = side ? -1 : 1, o = (i * 2 + side) * 3; born.set([x + a * s * apart, y + b * s * apart, z + c * s * apart], o); way.set([a, b, c], o) }
    }
    const at = born.slice(), size = 2.2, gap = 2.06, buckets = new Map<number, number[]>(), key = (x: number, y: number, z: number) => (x + 64) + (y + 64) * 128 + (z + 64) * 16384
    for (let round = 0; round < 26; round++) {
      buckets.clear()
      for (let i = 0; i < n; i++) { const k = key(Math.floor(at[i * 3]! / size), Math.floor(at[i * 3 + 1]! / size), Math.floor(at[i * 3 + 2]! / size)), found = buckets.get(k); if (found) found.push(i); else buckets.set(k, [i]) }
      for (let i = 0; i < n; i++) {
        const o = i * 3, x = at[o]!, y = at[o + 1]!, z = at[o + 2]!, cx = Math.floor(x / size), cy = Math.floor(y / size), cz = Math.floor(z / size); let px = 0, py = 0, pz = 0
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const j of buckets.get(key(cx + a, cy + b, cz + c)) ?? []) {
          if (j === i) continue; const q = j * 3, dx = x - at[q]!, dy = y - at[q + 1]!, dz = z - at[q + 2]!, d2 = dx * dx + dy * dy + dz * dz
          if (d2 < gap * gap && d2 > 1e-6) { const d = Math.sqrt(d2), push = (gap - d) / d * 0.42; px += dx * push; py += dy * push; pz += dz * push }
        }
        const pull = 0.0035; at[o] = x + px - x * pull; at[o + 1] = y + py - y * pull; at[o + 2] = z + pz - z * pull
      }
    }
    let reach = 0; for (let i = 0; i < n; i++) reach = Math.max(reach, Math.hypot(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!))
    list.push({ born, at, way, reach: reach + 1 })
    return true
  }
  return {
    more, ready: () => list.length > drawn,
    reach(x: number) { const g = Math.min(list.length - 1, Math.floor(x)), next = list[Math.min(list.length - 1, g + 1)]!; return mix(list[g]!.reach, next.reach, smooth(0.6, 1, x - g)) },
    /** Calls back for every cell after `x` divisions: place, size, the direction it divides in, how far the halves are apart (0 when whole) and which half it is. */
    each(x: number, put: (index: number, px: number, py: number, pz: number, size: number, way: Float32Array, o: number, apart: number, side: number) => void) {
      x = clamp(x, 0, list.length - 1 + rest); const g = Math.floor(x), f = x - g, { born, at } = list[g]!, settle = ease(clamp(f / 0.55)), split = g + 1 < list.length ? smooth(0.55, 1, f) : 0, n = 2 ** g
      const small = mix(g ? 0.82 : 1, 1, settle), next = split > 0 ? list[g + 1]! : null
      for (let i = 0; i < n; i++) {
        const o = i * 3, px = mix(born[o]!, at[o]!, settle), py = mix(born[o + 1]!, at[o + 1]!, settle), pz = mix(born[o + 2]!, at[o + 2]!, settle)
        if (!next) { put(i, px, py, pz, small, list[g]!.way, o, 0, 0); continue }
        for (const side of [0, 1]) { const s = side ? -1 : 1, q = (i * 2 + side) * 3, d = split * 0.98 * s; put(i * 2 + side, px + next.way[q]! * d, py + next.way[q + 1]! * d, pz + next.way[q + 2]! * d, mix(1, 0.82, split), next.way, q, split, s) }
      }
    },
  }
}
