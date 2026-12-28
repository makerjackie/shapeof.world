/**
 * The shape of the mountain. Heights are true metres above sea level; horizontal distance is shortened, so a
 * climb that really takes thirty kilometres of gentle forest fits in one view. A cone around a crater lake,
 * cut into spurs that run down from the rim. x points uphill (south), y up, and the camera looks along -z (east).
 */
export const CENTRE = { x: 5250, z: -1300, squash: .68 }
export const LAKE = 2189
/** The visitor climbs along the crest of one spur. */
const CREST = 1300, SPACING = 820, FOOT = 5250

/** Metres walked towards the crater, and the height of the spurs there. */
const PROFILE: readonly (readonly [number, number])[] = [
  [-5200, 560], [-2600, 610], [-900, 672], [-200, 712], [300, 810], [900, 1015], [1500, 1290], [2100, 1610], [2700, 1945],
  [3200, 2240], [3650, 2480], [4000, 2655], [4150, 2702], [4200, 2640], [4300, 2400], [4430, 2200], [4580, 2090], [6400, 2040],
]
const slopes = PROFILE.map(([, h], i) => {
  const a = PROFILE[Math.max(0, i - 1)], b = PROFILE[Math.min(PROFILE.length - 1, i + 1)]
  // The rim is the highest point: level there.
  return h === 2702 ? 0 : (b[1] - a[1]) / (b[0] - a[0])
})
export function profile(s: number): number {
  const last = PROFILE.length - 1
  if (s <= PROFILE[0][0]) return PROFILE[0][1]
  if (s >= PROFILE[last][0]) return PROFILE[last][1]
  let i = 0
  while (PROFILE[i + 1][0] < s) i++
  const [s0, h0] = PROFILE[i], [s1, h1] = PROFILE[i + 1], w = s1 - s0, t = (s - s0) / w, t2 = t * t, t3 = t2 * t
  return h0 * (2 * t3 - 3 * t2 + 1) + slopes[i] * w * (t3 - 2 * t2 + t) + h1 * (3 * t2 - 2 * t3) + slopes[i + 1] * w * (t3 - t2)
}
/** Metres towards the crater at which the spur reaches this height. */
export function reach(height: number): number {
  let a = -900, b = 4150
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (profile(m) < height) a = m; else b = m }
  return (a + b) / 2
}

export function random(seed: number) {
  let state = seed >>> 0
  return () => { state = state + 0x6d2b79f5 | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
const lattice = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}
/** Smooth noise, 0 to 1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v)
  const a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1)
  return a + (b - a) * p + (c - a) * q + (a - b - c + d) * p * q
}
const fbm = (x: number, y: number, octaves: number) => {
  let sum = 0, size = .5
  for (let i = 0; i < octaves; i++) { sum += (noise(x, y) - .5) * size; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; size *= .5 }
  return sum
}
export const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const width = (d: number) => .35 + .65 * d / FOOT

/** Where on the cone a point is: metres towards the crater, and which spur (whole numbers are crests). */
export function place(x: number, z: number) {
  const dz = (z - CENTRE.z) * CENTRE.squash, d = Math.hypot(x - CENTRE.x, dz)
  return { s: FOOT - d, d, spur: ((z - CENTRE.z) / width(d) - CREST) / SPACING }
}
/** The crest the visitor climbs, at a distance towards the crater. */
export function crest(s: number) {
  const d = FOOT - s, z = CENTRE.z + CREST * width(d), dz = (z - CENTRE.z) * CENTRE.squash
  return { x: CENTRE.x - Math.sqrt(Math.max(0, d * d - dz * dz)), z }
}

export function heightAt(x: number, z: number): number {
  const { s, spur } = place(x, z)
  const own = 1 - smooth(.1, .42, Math.abs(spur))
  // The far spurs wander; the one underfoot stays straight.
  const wander = (fbm(x / 1500 + 3.1, spur * .8 + 7.7, 3) * 1.15) * (1 - own)
  const at = spur + wander, nearest = Math.round(at), off = Math.abs(at - nearest) * 2
  const valley = Math.pow(off * off * (3 - 2 * off), .82)
  const cut = s < 0 ? 70 + 60 * smooth(-1500, 0, s) : s < 2300 ? 130 + 170 * smooth(0, 2300, s) : 300 - 235 * smooth(2500, 3950, s)
  const inner = smooth(4120, 4220, s)
  const lift = (lattice(nearest, 5) - .5) * 120 * smooth(-500, 1500, s) * (1 - smooth(3100, 4000, s)) * (nearest === 0 ? 0 : 1)
  let h = profile(s) + (lift - cut * valley) * (1 - inner)
  // Side gullies on the flanks, and the broken teeth of the rim.
  const rough = fbm(x / 420, z / 420, 5)
  h += rough * (46 + 90 * smooth(2300, 3400, s)) * (1 - .86 * own * (1 - inner)) * (1 - smooth(4430, 4540, s))
  const flank = Math.abs(noise(x / 190 + 31, spur * 2.6) - .5) * 2
  h -= (1 - flank) * 26 * valley * smooth(0, 1200, s) * (1 - inner)
  const angle = Math.atan2((z - CENTRE.z) * CENTRE.squash, x - CENTRE.x)
  const crag = (k: number, seed: number) => 1 - Math.abs(noise(angle * k, seed) * 2 - 1)
  const teeth = (crag(4.3, 2.5) ** 1.6 - .42) * 190 + (crag(13, 8.5) - .5) * 95 + (crag(37, 4.5) - .5) * 34
  const path = smooth(.02, .3, Math.abs(spur)) * .9 + .1
  h += teeth * smooth(3500, 4130, s) * (1 - smooth(4260, 4540, s)) * path
  return h
}

/** How much of the low morning sun reaches a point: marches towards it over the heights. */
export function sunlit(height: (x: number, z: number) => number, x: number, y: number, z: number, sun: readonly [number, number, number]) {
  let light = 1
  for (let i = 1, t = 26; i <= 16; i++, t *= 1.32) {
    const clear = y + 5 + sun[1] * t - height(x + sun[0] * t, z + sun[2] * t)
    light = Math.min(light, .5 + clear / (t * .09))
    if (light <= 0) return 0
  }
  return Math.max(0, Math.min(1, light))
}
