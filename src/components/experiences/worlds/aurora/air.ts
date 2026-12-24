/**
 * Where falling electrons spend their energy, and what colour the air gives back.
 * Everything here is worked out from published formulas; nothing touches the screen. See SOURCE.md.
 */
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
export const smooth = (from: number, to: number, v: number) => { const t = clamp((v - from) / (to - from)); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * NRLMSISE model air over Tromsø on a January night: height in km, then log10 of the number of
 * N2, O2 and O per cubic centimetre, then temperature in kelvin.
 */
const air = [
  [80, 14.282, 13.71, 10.138, 217], [85, 13.966, 13.394, 11.484, 203], [90, 13.609, 13.035, 11.673, 202], [95, 13.251, 12.671, 11.641, 204],
  [100, 12.907, 12.306, 11.579, 197], [105, 12.534, 11.897, 11.467, 201], [110, 12.141, 11.452, 11.252, 233], [115, 11.773, 11.029, 11.011, 291],
  [120, 11.459, 10.662, 10.797, 366], [130, 10.991, 10.1, 10.476, 518], [140, 10.663, 9.692, 10.256, 633], [150, 10.405, 9.365, 10.088, 719],
  [170, 9.991, 8.845, 9.826, 831], [200, 9.485, 8.237, 9.521, 912], [250, 8.751, 7.388, 9.092, 957], [300, 8.06, 6.599, 8.696, 968],
  [400, 6.727, 5.075, 7.933, 971], [500, 5.435, 3.6, 7.196, 971], [650, 3.566, 1.465, 6.128, 971],
] as const

export function airAt(height: number) {
  const h = clamp(height, 80, 650)
  let i = 0
  while (i < air.length - 2 && air[i + 1][0] < h) i++
  const a = air[i], b = air[i + 1], t = (h - a[0]) / (b[0] - a[0])
  const n2 = 10 ** mix(a[1], b[1], t), o2 = 10 ** mix(a[2], b[2], t), o = 10 ** mix(a[3], b[3], t), temperature = mix(a[4], b[4], t)
  const mass = (28.013 * n2 + 31.998 * o2 + 15.999 * o) * 1.66054e-24
  const count = n2 + o2 + o
  const gravity = 980.665 * (6371 / (6371 + h)) ** 2
  /** Scale height in centimetres. */
  const scale = (1.380649e-16 * temperature) / ((mass / count) * gravity)
  return { n2, o2, o, temperature, density: mass, scale }
}

/** Fang and others (2010), table 1: how electrons of one energy ionise the air on the way down. */
const fang = [
  [1.24616, 1.45903, -0.242269, 0.0595459], [2.23976, -4.22918e-7, 0.0136458, 0.00253332], [1.41754, 0.144597, 0.0170433, 6.39717e-4], [0.248775, -0.15089, 6.30894e-9, 0.00123707],
  [-0.465119, -0.105081, -0.0895701, 0.012245], [0.386019, 0.0017543, -7.4296e-4, 4.60881e-4], [-0.645454, 8.49555e-4, -0.0428581, -0.00299302], [0.94893, 0.197385, -0.0025066, -0.00206938],
]

/** Share of the beam's energy left in each kilometre, for electrons of one energy in keV (0.1 to 1000). */
export function energyLeft(energy: number, height: number) {
  const { density, scale } = airAt(height), l = Math.log(energy)
  const c = fang.map(p => Math.exp(p[0] + p[1] * l + p[2] * l * l + p[3] * l * l * l))
  const y = (2 / energy) * ((density * scale) / 6e-6) ** 0.7
  const f = c[0] * y ** c[1] * Math.exp(-c[2] * y ** c[3]) + c[4] * y ** c[5] * Math.exp(-c[6] * y ** c[7])
  return (f / scale) * 1e5
}

/** Height in km where electrons of this energy lose the most, and how far the fastest get. */
export function stopsAt(energy: number) {
  let peak = 0, best = 0
  for (let h = 84; h <= 500; h += h < 140 ? 0.5 : 2) { const q = energyLeft(energy, h); if (q > best) { best = q; peak = h } }
  let low = peak
  while (low > 82 && energyLeft(energy, low) > best * 0.1) low -= 0.5
  return { peak, low }
}

/** Seconds an oxygen atom waits before it shines, when nothing bumps into it. */
export const waits = { green: 0.74, red: 107 }

/**
 * Chance that an excited oxygen atom shines before a collision takes the energy away.
 * Red is taken away mostly by nitrogen, green by oxygen molecules. Rates: Solomon and others (1988), Gattinger and others (1985).
 */
export function survives(height: number) {
  const { n2, o2, o, temperature: t } = airAt(height)
  const red = 1 / waits.red, green = 1 / waits.green
  const redLoss = 2e-11 * Math.exp(107.8 / t) * n2 + 2.9e-11 * Math.exp(67.5 / t) * o2 + 8e-12 * o
  const greenLoss = 4e-12 * Math.exp(-865 / t) * o2 + 2e-14 * o
  return { red: red / (red + redLoss), green: green / (green + greenLoss) }
}

/** Light given off at one height: red and green from oxygen atoms, blue and pink from nitrogen molecules. */
export function glow(energy: number, height: number) {
  const { n2, o2, o } = airAt(height), all = 0.92 * n2 + o2 + 0.56 * o, ions = energyLeft(energy, height), live = survives(height)
  const nitrogen = (0.92 * n2) / all, atoms = (0.56 * o) / all
  // Most green light is passed on: an excited nitrogen molecule has to meet an oxygen atom.
  const handed = nitrogen * (o / (o + 0.14 * o2 + 1.4e10))
  return {
    green: ions * (handed + 0.16 * atoms) * live.green,
    red: ions * (0.55 + 1.1 * atoms) * live.red,
    blue: ions * nitrogen * 0.24,
    pink: ions * nitrogen * 0.2,
  }
}

/** The colours of the four kinds of light on a screen, in linear light, the way a camera sees them. */
export const paint = {
  green: [0.055, 1, 0.2],
  red: [1, 0.055, 0.13],
  blue: [0.24, 0.13, 1],
  pink: [1, 0.12, 0.5],
} as const
const kinds = ['green', 'red', 'blue', 'pink'] as const

export const table = { width: 160, rows: 16, low: 84, high: 500, slow: 0.1, fast: 100 }
/** Heights are packed closer together near the bottom, where the edge is sharp. */
export const heightAt = (x: number) => table.low + (table.high - table.low) * x * x
export const energyAt = (y: number) => table.slow * (table.fast / table.slow) ** y

/**
 * Colour by height (across) and by electron energy (down), twice: first for a natural mix, then for electrons of one energy.
 * A real curtain is never one energy: part of the flow is slower, and that part makes the tall red tops.
 * The amount of red goes in the fourth channel, because red has no fine detail: its atoms wait a minute or two and drift.
 */
export function colourTable() {
  const { width, rows } = table, out = new Float32Array(width * rows * 2 * 4)
  for (let one = 0; one < 2; one++) for (let j = 0; j < rows; j++) {
    const energy = energyAt(j / (rows - 1))
    const flow: Array<[number, number]> = one ? [[energy * 0.86, 0.3], [energy, 0.4], [energy * 1.16, 0.3]] : [[energy * 0.5, 0.2], [energy * 0.85, 0.26], [energy * 1.25, 0.24], [energy * 1.9, 0.1], [Math.max(0.12, energy * 0.2), 0.1], [0.45, 0.05], [0.18, 0.05]]
    let top = 0
    for (let i = 0; i < width; i++) {
      const h = heightAt(i / (width - 1)), sum = { green: 0, red: 0, blue: 0, pink: 0 }
      for (const [e, share] of flow) { const g = glow(clamp(e, 0.1, 200), h); for (const key of kinds) sum[key] += g[key] * share }
      const k = ((one * rows + j) * width + i) * 4
      for (let c = 0; c < 3; c++) out[k + c] = sum.green * paint.green[c] + 0.34 * sum.blue * paint.blue[c] + 0.62 * sum.pink * paint.pink[c]
      out[k + 3] = 1.7 * sum.red
      top = Math.max(top, sum.green + 1.2 * sum.red + (one ? 0.8 * (sum.blue + sum.pink) : 0))
    }
    // Every row is equally bright; how bright a curtain is comes from the flow of electrons.
    for (let i = 0; i < width * 4; i++) out[((one * rows + j) * width) * 4 + i] /= top
  }
  return out
}
