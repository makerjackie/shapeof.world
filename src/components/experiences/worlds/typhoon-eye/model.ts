/**
 * The numbers behind the picture. Lengths in kilometres, wind in metres per
 * second, temperatures in °C. Sources and limits are listed in SOURCE.md.
 */

/** Typhoon Megi, 17 October 2010. */
export const megi = {
  /** Strongest wind and how far from the centre it blows (Hsu et al. 2019). */
  wind: 75,
  windRadius: 14,
  /** Mean radius of the opening in the cloud, measured on the MODIS infrared image. */
  eyeRadius: 13,
  /** Sea surface under the eye two days before it passed (NOAA OISST). */
  sea: 29,
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low))
  return t * t * (3 - 2 * t)
}

/* ---------- How strong a storm the sea can feed ---------- */

/** Upper limit seen in the western North Pacific, 1981-2003 (Zeng, Wang & Wu 2007). */
export const windLimit = (sea: number) => 15.69 + 98.03 * Math.exp(0.1806 * (sea - 30))

/**
 * Where the wind settles. Real storms stay below the limit because of wind shear
 * and the cold water they stir up; the share is set so 29 °C gives Megi. Below
 * about 26.5 °C thunderstorms can no longer hold together, drawn as a fade-out.
 */
const share = megi.wind / windLimit(megi.sea)
export const settledWind = (sea: number) => windLimit(sea) * share * smooth(20, 26.5, sea)

/** Emanuel (2012): dV/dt = k (Vp² - V²). k is set so Megi grows from 33 to 75 m/s in about three days. */
const growth = 1e-7
export function nextWind(wind: number, sea: number, hours: number) {
  const settled = settledWind(sea)
  let value = wind
  const steps = Math.max(1, Math.ceil(hours))
  for (let i = 0; i < steps; i++) {
    value += growth * (settled ** 2 - value ** 2) * ((hours * 3600) / steps)
  }
  return clamp(value, 8, 110)
}

/** Atkinson & Holliday (1977) for the western North Pacific, wind in knots. */
export const pressureFor = (wind: number) => 1010 - (wind / 0.5144 / 6.7) ** (1 / 0.644)

/** GB/T 19201 grades. */
const grades = [
  [51, '超强台风'], [41.5, '强台风'], [32.7, '台风'], [24.5, '强热带风暴'], [17.2, '热带风暴'], [10.8, '热带低压'], [0, '已经散掉'],
] as const
export const gradeFor = (wind: number) => grades.find(([from]) => wind >= from)![1]

/** Weaker storms keep their strongest wind farther out. */
export const windRadiusFor = (wind: number) => megi.windRadius + Math.max(0, megi.wind - wind) * 0.35

/** Wind near the sea at a distance from the centre: calm in the middle, a sharp peak, a long tail. */
export function windAt(radius: number, wind = megi.wind) {
  const peak = windRadiusFor(wind)
  return radius < peak ? wind * (radius / peak) ** 2 : wind * (peak / radius) ** 0.55
}

/** Map the near-surface wind profile to a north-up slice through the eye.
 * The top-down camera, hit tests and marker share this exact projection. */
export type Probe = { radius: number; angle: number }
export const probeReach = 60
export const probeStart: Probe = { radius: megi.windRadius, angle: -0.36 }
export function windMap(width: number, height: number) {
  const portrait = width / height < 0.9
  const low = height <= 510 && !portrait
  const centreX = width * (portrait ? 0.5 : low ? 0.62 : 0.58)
  const centreY = height * (portrait ? 0.552 : low ? 0.45 : 0.475)
  const reach = Math.min(width * (portrait ? 0.429 : 0.325), height * (portrait ? 0.228 : low ? 0.249 : 0.303))
  return { centreX, centreY, scale: reach / probeReach }
}
export function locateProbe(x: number, y: number, width: number, height: number): Probe {
  const { centreX, centreY, scale } = windMap(width, height)
  const dx = x - centreX, dz = y - centreY
  const distance = Math.hypot(dx, dz)
  if (distance < 6) return { radius: 0, angle: 0 }
  return { radius: clamp(Math.round(2 * distance / scale) / 2, 0, probeReach), angle: Math.atan2(dz, dx) }
}

/** How open the eye is: ragged storms have none. */
export const eyeOpening = (wind: number) => smooth(36, 56, wind)

/* ---------- One lump of air, from the sea to the top ---------- */

const celsius = 273.15
/** Water a kilogram of saturated air holds, in grams (Bolton 1980). */
export function saturation(temperature: number, pressure: number) {
  const vapour = 6.112 * Math.exp((17.67 * temperature) / (temperature + 243.5))
  return (622 * vapour) / (pressure - vapour)
}

/** Temperature and pressure of saturated air rising through the eyewall, every 0.25 km. */
export const ascent = (() => {
  const rows: Array<{ height: number; temperature: number; pressure: number; water: number }> = []
  let temperature = 26.5
  let pressure = 910
  for (let i = 0; i <= 64; i++) {
    const water = saturation(temperature, pressure)
    rows.push({ height: i / 4, temperature, pressure, water })
    const kelvin = temperature + celsius
    const ratio = water / 1000
    const lapse = (9.81 * (1 + (2.5e6 * ratio) / (287 * kelvin))) / (1005 + (2.5e6 ** 2 * ratio * 0.622) / (287 * kelvin ** 2))
    pressure *= Math.exp((-9.81 * 250) / (287 * kelvin))
    temperature -= lapse * 250
  }
  return rows
})()

export function risingAir(height: number) {
  const at = clamp(height, 0, 16) * 4
  const low = ascent[Math.floor(at)]
  const high = ascent[Math.min(64, Math.floor(at) + 1)]
  const t = at - Math.floor(at)
  return { temperature: mix(low.temperature, high.temperature, t), water: mix(low.water, high.water, t) }
}

export const loopStages = ['sea', 'wall', 'out', 'sink'] as const
export type LoopStage = (typeof loopStages)[number]
export const loopStarts: Record<LoopStage, number> = { sea: 0.04, wall: 0.45, out: 0.68, sink: 0.88 }

/** Where each leg of the loop ends. */
export const loopLeg = { sea: 0.36, wall: 0.62, out: 0.82 }

/**
 * How far around the eye the followed air has gone. Real air circles many times on
 * the way in and up; here it turns less than half a circle, so it stays in view.
 */
export function parcelTurn(at: number) {
  const s = clamp(at)
  if (s < loopLeg.sea) return mix(-2.75, -1.95, (s / loopLeg.sea) ** 1.4)
  if (s < loopLeg.wall) return mix(-1.95, -0.62, (s - loopLeg.sea) / (loopLeg.wall - loopLeg.sea))
  if (s < loopLeg.out) return mix(-0.62, -0.22, 1 - (1 - (s - loopLeg.wall) / (loopLeg.out - loopLeg.wall)) ** 2)
  return -1.2
}

/** Inner edge of the eyewall: nearly upright low down, leaning out higher up. */
export const wallRadius = (height: number) => 9.5 + 0.1 * height + 0.018 * height * height

/**
 * The path of the air in the cut. Three legs form one loop; the last one is the
 * separate, slow sinking inside the eye. Speeds along it are not to scale.
 */
export function heatLoop(at: number): { radius: number; height: number; temperature: number; water: number; stage: LoopStage } {
  const s = clamp(at)
  if (s < 0.36) {
    const t = s / 0.36
    const radius = mix(118, 17, t ** 0.9)
    // Air spreads inward at nearly constant temperature while the sea keeps adding vapour.
    return { radius, height: mix(0.9, 0.45, t), temperature: mix(27, 26.5, t), water: mix(16.5, risingAir(0).water, t ** 1.5), stage: 'sea' }
  }
  if (s < 0.62) {
    const t = (s - 0.36) / 0.26
    const height = mix(0.45, 14.6, t * t * (3 - 2 * t))
    const bend = smooth(12, 14.8, height) * 8
    return { radius: wallRadius(height) + 6 + bend, height, ...risingAir(height), stage: 'wall' }
  }
  if (s < 0.82) {
    const t = (s - 0.62) / 0.2
    const height = 14.6 + 0.7 * Math.sin(t * Math.PI * 0.5)
    return { radius: wallRadius(14.6) + 14 + t * 100, height, ...risingAir(height), stage: 'out' }
  }
  const t = (s - 0.82) / 0.18
  const height = mix(13.5, 2.2, t)
  // Sinking air is squeezed and warms; by mid-level it is about ten degrees warmer than the wall beside it.
  const warmer = 11 * Math.exp(-(((height - 6) / 5) ** 2))
  return { radius: mix(4.5, 3, t), height, temperature: risingAir(height).temperature + warmer, water: risingAir(height).water * mix(0.9, 0.55, t), stage: 'sink' }
}

/* ---------- The flight ---------- */

export const flightStages = ['space', 'bands', 'sea', 'wall', 'eye'] as const
export type FlightStage = (typeof flightStages)[number]
export const flightStops: Record<FlightStage, number> = { space: 0, bands: 0.42, sea: 0.62, wall: 0.755, eye: 0.985 }
export const flightStageAt = (s: number): FlightStage => (s < 0.3 ? 'space' : s < 0.555 ? 'bands' : s < 0.728 ? 'sea' : s < 0.797 ? 'wall' : 'eye')

/** How fast the flight plays: quick through blank white cloud, slower above the waves, slowest in the eyewall and the eye. */
export function flightPace(s: number) {
  const white = smooth(0.25, 0.27, s) * (1 - smooth(0.32, 0.345, s))
  const low = smooth(0.56, 0.62, s) * (1 - smooth(0.7, 0.73, s))
  const wall = smooth(0.725, 0.742, s) * (1 - smooth(0.788, 0.798, s))
  const eye = smooth(0.8, 0.82, s)
  return 1 + 0.9 * white - 0.26 * low - 0.58 * wall - 0.35 * eye
}

/** Progress, distance from the centre, height, angle around it, and how far the view tilts up (degrees). */
const route = [
  [0, 900, 620, 0.0, -36],
  [0.1, 560, 210, 0.05, -25],
  [0.2, 250, 78, 0.14, -20],
  [0.27, 195, 18.5, 0.24, -9],
  [0.3, 178, 10.5, 0.28, -8],
  [0.33, 160, 4.9, 0.32, -4],
  [0.39, 118, 2.9, 0.44, 1],
  [0.47, 72, 1.9, 0.66, 1],
  [0.53, 46, 0.72, 0.84, -2],
  [0.575, 34, 0.12, 0.95, -11],
  [0.62, 31.4, 0.027, 1.0, -10],
  [0.665, 30.6, 0.026, 1.03, -3],
  [0.7, 29.6, 0.045, 1.06, 4],
  [0.735, 25.5, 0.185, 1.16, 11],
  [0.761, 18, 0.33, 1.34, 4],
  [0.785, 13.2, 0.62, 1.5, 2],
  [0.81, 9.3, 0.35, 1.56, 6],
  [0.845, 7, 0.16, 1.62, 14],
  [0.89, 4.5, 1.35, 1.75, 32],
  [0.95, 2.1, 2.8, 1.87, 66],
  [0.985, 0.9, 3.2, 1.92, 87],
  [1, 0.55, 3.3, 1.94, 88],
] as const

/** A curve through the stops without overshoot (Fritsch-Carlson). */
function curve(column: 1 | 2 | 3 | 4, log = false) {
  const x = route.map(row => row[0])
  const y = route.map(row => (log ? Math.log(row[column]) : row[column]))
  const d = x.slice(1).map((value, i) => (y[i + 1] - y[i]) / (value - x[i]))
  const m = x.map((_, i) => (i === 0 ? d[0] : i === d.length ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return (at: number) => {
    const s = clamp(at)
    const i = Math.min(d.length - 1, x.filter(value => value <= s).length - 1)
    const h = x[i + 1] - x[i]
    const t = (s - x[i]) / h
    const value = (1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h * m[i + 1]
    return log ? Math.exp(value) : value
  }
}
const far = curve(1, true), high = curve(2, true), around = curve(3), tilt = curve(4)

/** Where the plane is and which way it looks. East is x, up is y, south is z. */
export function flight(at: number) {
  const radius = far(at)
  const angle = around(at) - 0.95
  const place = (s: number) => {
    const r = far(s), a = around(s) - 0.95
    return [r * Math.cos(a), -r * Math.sin(a)] as const
  }
  const [x, z] = place(at)
  const [nx, nz] = place(Math.min(1, at + 0.02))
  const [bx, bz] = place(Math.max(0, at - 0.02))
  const forward = Math.atan2(nx - bx, nz - bz)
  const inward = Math.atan2(-x, -z)
  const turn = Math.atan2(Math.sin(inward - forward), Math.cos(inward - forward))
  return { x, z, height: high(at), radius, angle, heading: forward + turn * mix(1, 0.55, smooth(0.2, 0.5, at)), pitch: tilt(at) }
}

/* ---------- What it feels like on the way ---------- */

/** Height of the larger waves (the highest third) after wind has blown over 100 km of sea, metres. Hasselmann et al. (1973). */
export const waveHeight = (wind: number, fetch = 1e5) => 0.0016 * Math.sqrt((9.81 * fetch) / Math.max(wind, 1) ** 2) * (wind ** 2 / 9.81)

/** What reaches the traveller at a point of the flight, each 0 to 1. */
export function senses(at: number) {
  const { radius, height } = flight(at)
  const under = smooth(0.3, 0.36, at) * (1 - smooth(0.79, 0.803, at))
  const wall = smooth(0.7, 0.75, at) * (1 - smooth(0.788, 0.803, at))
  const low = 1 - smooth(0.25, 1.4, height)
  return {
    /** Cloud streaming past the window. */
    mist: Math.max(smooth(0.262, 0.28, at) * (1 - smooth(0.315, 0.335, at)) * 0.8, wall),
    rain: under * (0.3 + 0.35 * smooth(0.45, 0.6, at) + 0.35 * wall),
    /** Drops on the glass dry off slowly once the rain has stopped. */
    glass: smooth(0.33, 0.42, at) * (0.4 + 0.6 * smooth(0.5, 0.7, at)) * (1 - smooth(0.796, 0.866, at)),
    rough: under * (0.12 + 0.4 * smooth(0.42, 0.6, at) + 0.5 * wall),
    spray: low * smooth(28, 58, windAt(radius)),
    low,
    wall,
    inEye: smooth(0.79, 0.806, at),
    wind: windAt(radius),
  }
}

/** A restless value from 0 to 1 that never repeats soon: gusts, bumps and the howl all follow it. */
export function gust(time: number) {
  const slow = Math.sin(time * 0.61) + Math.sin(time * 0.37 + 1.7) + Math.sin(time * 1.13 + 0.4)
  const quick = Math.sin(time * 2.9 + 2 * Math.sin(time * 0.7)) * 0.5
  return clamp(0.5 + (slow + quick) / 5.4)
}
