/** How the plates turned. The same turns move the terrain on the graphics chip and the home on the page, so a home cannot slide off its land. */
import groupsOf from './art/plates.json'
import { clamp, ease, line } from './model'

export type V3 = [number, number, number]
type Q = [number, number, number, number]
const RAD = Math.PI / 180, W = 720, H = 360
/** Ages of the known turns: every 5 million years to 540, then every 20 to 1100. */
const KNOTS = [...Array.from({ length: 109 }, (_, k) => k * 5), ...Array.from({ length: 28 }, (_, k) => 560 + k * 20)]
/** Before this the plates only drift for show: nobody knows their places. */
const SHOWN = 1000
export const PLATES = groupsOf.ids.length

export const spot = (lat: number, lon: number): V3 => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]
export const latLon = (p: V3): [number, number] => [Math.asin(clamp(p[2], -1, 1)) / RAD, Math.atan2(p[1], p[0]) / RAD]
const times = (a: Q, b: Q): Q => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]]
const back = (q: Q): Q => [q[0], -q[1], -q[2], -q[3]]
export const move = (q: Q, p: V3): V3 => { const [, x, y, z] = times(times(q, [0, ...p]), back(q)); return [x, y, z] }
function between(a: Q, b: Q, t: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.min(1, d * s); const o = Math.acos(d), k = Math.sin(o), u = k < 1e-5 ? 1 - t : Math.sin((1 - t) * o) / k, v = (k < 1e-5 ? t : Math.sin(t * o) / k) * s
  const q: Q = [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v, a[3] * u + b[3] * v], n = Math.hypot(...q); return q.map(c => c / n) as Q
}
/** Six groups of old land wander apart before Rodinia: axis and how far they get. */
const WANDER: [V3, number][] = [[[0.2, 0.3, 0.93], 95], [[0.8, -0.2, 0.56], -80], [[-0.5, 0.7, 0.5], 70], [[0.1, -0.9, 0.42], -110], [[-0.7, -0.5, 0.5], 85], [[0.45, 0.6, -0.66], 100]]

export class Plates {
  private constructor(private turns: Int16Array, private label: Uint8Array, private born: Uint8Array, readonly picture: ImageBitmap) {}
  static async load(urls: { turns: string; plates: string }) {
    const [turns, picture] = await Promise.all([fetch(urls.turns).then(r => r.arrayBuffer()), fetch(urls.plates).then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))])
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(picture, 0, 0); const d = g.getImageData(0, 0, W, H).data, label = new Uint8Array(W * H), born = new Uint8Array(W * H)
    for (let i = 0; i < W * H; i++) { label[i] = d[i * 4]; born[i] = d[i * 4 + 1] }
    return new Plates(new Int16Array(turns), label, born, picture)
  }
  /** From today's place to the place then. */
  turn(plate: number, age: number): Q {
    const t = clamp(age, 0, SHOWN), k = Math.min(KNOTS.length - 2, t < 540 ? Math.floor(t / 5) : 108 + Math.floor((t - 540) / 20)), at = (j: number): Q => { const o = (plate * KNOTS.length + j) * 4, a = this.turns; return [a[o] / 32767, a[o + 1] / 32767, a[o + 2] / 32767, a[o + 3] / 32767] }
    const q = between(at(k), at(k + 1), (t - KNOTS[k]) / (KNOTS[k + 1] - KNOTS[k])); if (age <= SHOWN) return q
    const [axis, far] = WANDER[groupsOf.groups[plate]], half = (far * (line([[SHOWN, 0], [2600, 0.72], [4540, 1.25]], age)) + 9 * Math.sin((age - SHOWN) / 260) * ease(SHOWN, 1400, age)) * RAD / 2, n = Math.hypot(...axis), s = Math.sin(half) / n
    return times([Math.cos(half), axis[0] * s, axis[1] * s, axis[2] * s], q)
  }
  /** Which plate a place of today is on, and since when that ground exists (millions of years; 1020 means older than we look). */
  plateOf(today: V3) { const [la, lo] = latLon(today), i = clamp(Math.floor((90 - la) * 2), 0, H - 1) * W + (Math.floor((lo + 180) * 2) + W) % W, plate = this.label[i]; return plate < PLATES ? { plate, since: this.born[i] * 4 } : { plate: 0, since: 0 } }
  /** Where a place of today was. */
  was(today: V3, age: number) { return move(this.turn(this.plateOf(today).plate, age), today) }
  /** Which place of today was here. Nothing when that ground is gone. */
  today(here: V3, age: number): V3 | null {
    for (const plate of groupsOf.rank) { const p = move(back(this.turn(plate, age)), here), q = this.plateOf(p); if (q.plate === plate && q.since >= Math.min(age, 1000)) return p }
    return null
  }
  /** Turns as rows of numbers for the graphics chip: now → today, now → picture A, now → picture B. */
  table(age: number, a: number, b: number, out: Float32Array) {
    for (let p = 0; p < PLATES; p++) {
      const home = back(this.turn(p, age)), set = [home, times(this.turn(p, a), home), times(this.turn(p, b), home)]
      set.forEach(([w, x, y, z], k) => {
        const rows = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
        rows.forEach((row, r) => { const o = ((k * 3 + r) * PLATES + p) * 4; out[o] = row[0]; out[o + 1] = row[1]; out[o + 2] = row[2]; out[o + 3] = 0 })
      })
    }
  }
}
export const RANK = groupsOf.rank
