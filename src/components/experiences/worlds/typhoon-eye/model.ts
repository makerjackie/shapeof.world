/**
 * The numbers behind the picture. Lengths in kilometres, wind in metres per
 * second, temperatures in °C. Sources and limits are listed in SOURCE.md.
 */

import { readNumber } from '~/lib/share-state'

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
export const probeStart: Probe = { radius: 0, angle: -0.36 }
export const probeRadius = (r: number) => clamp(Math.round(2 * r) / 2, 0, probeReach)

/** All three former stops shared a physical location, not a step number. */
export function readProbe(state: Record<string, string>): Probe {
  return {
    radius: probeRadius(readNumber(state, 'r', probeStart.radius, { min: 0, max: probeReach })),
    angle: readNumber(state, 'a', probeStart.angle, { min: -Math.PI, max: Math.PI }),
  }
}

/** A quick drag may skip the narrow ring between two pointer events.
 * Remember the crossing without moving the point away from the finger.
 * A tap or slider jump only samples its endpoint. */
export function crossesPeak(previous: Probe, next: Probe) {
  const peak = megi.windRadius
  return (previous.radius - peak) * (next.radius - peak) < 0
}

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
  // On a short phone half a kilometre can be less than one pixel. Make
  // the peak tangible on the map, but keep every half step on the slider.
  const nearPeak = Math.abs(distance - megi.windRadius * scale) <= Math.min(3, 1.5 * scale)
  return { radius: nearPeak ? megi.windRadius : probeRadius(distance / scale), angle: Math.atan2(dz, dx) }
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
 * the way in and up. Here it sweeps once across the open side, then climbs in front of the cut wall.
 */
export function parcelTurn(at: number) {
  const s = clamp(at)
  if (s < loopLeg.sea) {
    const t = s / loopLeg.sea
    return mix(-2.86, -0.16, t ** 1.65 * (1 + 1.65 * (1 - t)))
  }
  if (s < loopLeg.out) return mix(-0.16, -0.10, (s - loopLeg.sea) / (loopLeg.out - loopLeg.sea))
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
    const foot = risingAir(0.45)
    const along = 1 - (1 - t) ** 1.4
    // The sea supplies water as air approaches the foot of the eyewall.
    // Join the same point at 450 m, including the moisture and temperature.
    return {
      radius: mix(44, wallRadius(0.45) + 6, along), height: mix(0.9, 0.45, along),
      temperature: mix(27, foot.temperature, t ** 1.5), water: mix(16.5, foot.water, t ** 1.5), stage: 'sea',
    }
  }
  if (s < 0.62) {
    const t = (s - 0.36) / 0.26
    const height = mix(0.45, 14.6, t * t * (3 - 2 * t))
    const bend = smooth(12, 14.6, height) * 8
    return { radius: wallRadius(height) + 6 + bend, height, ...risingAir(height), stage: 'wall' }
  }
  if (s < 0.82) {
    const t = (s - 0.62) / 0.2
    const height = 14.6 + 0.7 * Math.sin(t * Math.PI * 0.5)
    return { radius: wallRadius(14.6) + 14 + t * 26, height, ...risingAir(height), stage: 'out' }
  }
  const t = (s - 0.82) / 0.18
  const height = mix(13.5, 2.2, t)
  // Sinking air is squeezed and warms; by mid-level it is about ten degrees warmer than the wall beside it.
  const warmer = 11 * Math.exp(-(((height - 6) / 5) ** 2))
  return { radius: mix(4.5, 3, t), height, temperature: risingAir(height).temperature + warmer, water: risingAir(height).water * mix(0.9, 0.55, t), stage: 'sink' }
}

/* ---------- The flight ---------- */

export const flightStages = ['space', 'bands', 'sea', 'wall', 'eye'] as const
/** Cross the inner edge just as the densest part of the wall fills the view. */
export const eyeStart = 0.797
/** A deliberate look up within the open eye. The normal tour still follows
 * the original horizon. Dragging the scene can look beyond either pose. */
export const eyePitch = (at: number, normal: number, sky: boolean) =>
  sky ? mix(normal, 35, smooth(eyeStart + 0.012, 0.904, at)) : normal

export type FlightStage = (typeof flightStages)[number]
/** The best place to stand still at each stage. */
export const flightStops: Record<FlightStage, number> = { space: 0, bands: 0.42, sea: 0.62, wall: 0.772, eye: 0.985 }
/** Where a flight that keeps moving joins each stage: just ahead of the first lightning, and on the last stretch of the wall. */
export const flightEntries: Record<FlightStage, number> = { ...flightStops, wall: 0.742, eye: 0.786 }
export const flightStageAt = (s: number): FlightStage => (s < 0.3 ? 'space' : s < 0.555 ? 'bands' : s < 0.728 ? 'sea' : s < 0.785 ? 'wall' : 'eye')

/**
 * The first cloud tops are live volumes. Keep the ridges visible until
 * the plane is really inside, where thin wisps soften the change in light.
 * Only the crossing into the eye needs an instant of complete whiteout.
 */
export function cloudVeil(s: number) {
  const deck = smooth(0.292, 0.305, s) * (1 - smooth(0.315, 0.332, s))
  const rim = smooth(0.7885, eyeStart - 0.001, s) * (1 - smooth(eyeStart + 0.002, 0.812, s))
  return 0.49 * deck + rim
}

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
  [0, 520, 400, 0.0, -31.4],
  [0.1, 345, 222, 0.0, -31],
  [0.18, 230, 130, 0.0, -27],
  [0.25, 183, 38, 0.01, -14],
  [0.283, 171, 15.6, 0.03, -10],
  [0.3, 166, 10.5, 0.05, -8],
  [0.33, 158, 4.9, 0.08, -4],
  [0.39, 118, 2.9, 0.17, 1],
  [0.47, 72, 1.9, 0.27, 1],
  [0.53, 46, 0.72, 0.33, -2],
  [0.575, 34, 0.12, 0.36, -11],
  [0.62, 31.4, 0.027, 0.38, -10],
  [0.665, 30.6, 0.026, 0.40, -3],
  [0.7, 29.6, 0.045, 0.42, 4],
  [0.735, 25.5, 0.23, 0.45, 11],
  [0.761, 18.2, 0.95, 0.47, 8],
  [0.785, 13.2, 1.8, 0.49, 6],
  [0.812, 8.34, 2.15, 0.5, 8],
  [0.86, 6.8, 2.24, 0.57, 11],
  [0.9, 5.75, 2.3, 0.655, 13],
  [0.95, 4.2, 2.42, 0.82, 16],
  [1, 3.2, 2.5, 1.0, 18],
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
/** The flight comes in from the south, so the sun stands to the left all the way. */
const start = -1.675
/** Where the traveller ends up looking: a little west of north, along the edge between sunlit and shaded cloud. */
const gaze = -2.80
const far = curve(1, true), high = curve(2, true), around = curve(3), tilt = curve(4)

/** Where the plane is and which way it looks. East is x, up is y, south is z. */
export function flight(at: number) {
  const radius = far(at)
  const angle = around(at) + start
  const place = (s: number) => {
    const r = far(s), a = around(s) + start
    return [r * Math.cos(a), -r * Math.sin(a)] as const
  }
  const [x, z] = place(at)
  const [nx, nz] = place(Math.min(1, at + 0.02))
  const [bx, bz] = place(Math.max(0, at - 0.02))
  const forward = Math.atan2(nx - bx, nz - bz)
  const inward = Math.atan2(-x, -z)
  const turn = Math.atan2(Math.sin(inward - forward), Math.cos(inward - forward))
  const path = forward + turn * mix(1, 0.55, smooth(0.2, 0.5, at)), arrived = smooth(0.79, 0.93, at)
  return { x, z, height: high(at), radius, angle, heading: path + Math.atan2(Math.sin(gaze - path), Math.cos(gaze - path)) * arrived, pitch: tilt(at) }
}

/* ---------- Pictures traced beforehand ---------- */

/** Where the sun stands from the first sight to the eye: west, a little south, 46° up. (The day is stretched: from space it is drawn lower.) */
export const eyeSun = [-0.684, 0.719, 0.121] as const

/** Height at which pictures taken from straight above are laid out, km. */
export const mapHeight = 14

export const eyeStops = [['gate', 0.812], ['half', 0.9], ['eye', 1]] as const
export type PlateId = 'cut' | (typeof eyeStops)[number][0]
type Plate = {
  /** Observer in the original volume, kilometres. */
  at: [number, number, number]
  /** Azimuth and elevation bounds, in degrees. North is 0. */
  window: [number, number, number, number]
}
const panorama = (at: number): Plate => {
  const { x, z, height } = flight(at)
  return { at: [x, height - (x * x + z * z) / 12742, z], window: [-180, 180, 90, -90] }
}
export const plates: Record<PlateId, Plate> = {
  gate: panorama(eyeStops[0][1]), half: panorama(eyeStops[1][1]), eye: panorama(eyeStops[2][1]),
  cut: { at: [0, 17, 56], window: [-76.8, 76.8, 37, -59] },
}

/** Follow the air without letting a wide lens leave the traced section.
 * Aim through a soft dead zone: near the wall the camera barely has to move. */
export function cutView(at: number, aspect: number, lens: number, offset: number, x: number, y: number, z: number) {
  const air = heatLoop(at), azimuth = parcelTurn(at)
  const dx = air.radius * Math.cos(azimuth) - x, dz = z + air.radius * Math.sin(azimuth)
  const dy = air.height - air.radius * air.radius / 12742 - y
  const bearing = Math.atan2(dx, dz), centre = Math.atan2(-x, z)
  const deg = Math.PI / 180
  const half = lens * deg / 2, height = Math.tan(half), width = height * aspect
  const follow = (difference: number, slack: number) => difference - Math.tanh(difference / slack) * slack
  const limit = Math.max(0, 72 * deg - Math.atan(width * (1 + 2 * offset)))
  const pan = centre + follow(bearing - centre, Math.atan(width * (bearing < centre ? 0.4 : 0.54)))
  const yaw = clamp(pan, -limit, limit)
  const angle = Math.atan2(dy, Math.hypot(dx, dz) * Math.cos(bearing - yaw))
  const level = Math.atan2(6.5 - y, Math.hypot(x, z))
  const elevation = level + follow(angle - level, Math.atan(height * (angle < level ? 0.29 : 0.50)))
  return { yaw, pitch: clamp(elevation, -56 * deg + half, 34 * deg - half) }
}

/** The eye itself turns as a 3D surface. Wind shear, vertical billows and
 * outflow need short-lived material coordinates: two moving generations,
 * half a period apart. Each is invisible when its coordinates renew. */
export const wallTurn = (megi.wind / (1000 * megi.windRadius)) * 2.4
// The shell carries broad illumination. Four independently transported
// strata of small billows remain distinct over arbitrarily many revolutions.
export const eyeLayerRates = [1.16, 1.04, 0.92, 0.80] as const
export function lightingPhase(time: number) {
  const period = 5.6
  const age = time % period
  return {
    young: age - period / 2,
    old: ((age + period / 2) % period) - period / 2,
    share: smooth(0, 1, Math.abs(2 * age / period - 1)),
    turn: (time * wallTurn) % (2 * Math.PI),
    bands: eyeLayerRates.map(rate => (time * wallTurn * rate) % (2 * Math.PI)),
  }
}

/** Which two pictures surround a point of the flight, and how much of the second shows. */
export function between(stops: ReadonlyArray<readonly [PlateId, number]>, at: number): [PlateId, PlateId | null, number] {
  const last = stops.length - 1
  if (at <= stops[0][1]) return [stops[0][0], null, 0]
  for (let i = 0; i < last; i++) if (at < stops[i + 1][1]) {
    const t = (at - stops[i][1]) / (stops[i + 1][1] - stops[i][1])
    if (t <= 0.2) return [stops[i][0], null, 0]
    if (t >= 0.8) return [stops[i + 1][0], null, 0]
    return [stops[i][0], stops[i + 1][0], smooth(0.2, 0.8, t)]
  }
  return [stops[last][0], null, 0]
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
    /** Nothing left to see but the cloud and rain at the window. */
    deep: at < eyeStart ? smooth(0.731, 0.748, at) : 0,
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
