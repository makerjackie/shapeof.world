/**
 * The numbers behind the picture, kept apart from drawing so they can be tested.
 * Lengths are micrometres and times are seconds unless a name says otherwise.
 * Where each number comes from is written in SOURCE.md.
 */

/** Paramecium caudatum, averages from the BOSO-Micro tables (Velho Rodrigues, Lisicki & Lauga 2021). */
export const paramecium = {
  length: 242,
  width: 48,
  ciliumLength: 12,
  /** Beats per second. */
  beat: 31.4,
  /** Micrometres per second. */
  speed: 1476.5,
  /** Turns per second around the long axis while swimming. */
  roll: 1.05,
}

/** Distance from one crest of the wave to the next, same tables. */
export const metachrony = { wavelength: 12 }
/** Share of one beat spent on the power stroke: about 9 of 35 ms (Gueron et al. 1997). */
export const powerShare = 9 / 35
/** Distance between neighbouring cilia, and the width of one. */
export const ciliumSpacing = 2.5
export const ciliumWidth = 0.27

export const bodyLengthsPerSecond = paramecium.speed / paramecium.length

/**
 * The places where the zoom rests. A zoom of 0 is the first, 1 the second, and
 * so on; anything between is a real view too. `slow` is how many times slower
 * than life the picture runs there.
 */
export const stations = [
  { id: 'drop', slow: 1 },
  { id: 'paramecium', slow: 16 },
  { id: 'cilia', slow: 80 },
] as const
export type StationId = (typeof stations)[number]['id']
export const lastStation = stations.length - 1

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const smooth = (from: number, to: number, value: number) => {
  const x = clamp((value - from) / (to - from))
  return x * x * (3 - 2 * x)
}
export const mix = (a: number, b: number, amount: number) => a + (b - a) * amount

/** Equal steps of the slider multiply by equal amounts. */
export function between(values: readonly number[], zoom: number) {
  const at = clamp(zoom, 0, values.length - 1)
  const index = Math.min(values.length - 2, Math.floor(at))
  return Math.exp(mix(Math.log(values[index]!), Math.log(values[index + 1]!), at - index))
}

export const slowdown = (zoom: number) => between(stations.map(({ slow }) => slow), zoom)
export const nearestStation = (zoom: number) => stations[Math.round(clamp(zoom, 0, lastStation))]!.id

/** Half the height of the picture in micrometres at each station, for a free area given as shares of the picture. */
export function halfHeights(aspect: number, room: { width: number; height: number }, tilt: number) {
  const fit = (halfWidth: number, halfHeight: number) => Math.max(halfWidth / (room.width * aspect), halfHeight / room.height)
  const reach = paramecium.length / 2 + 9
  const girth = paramecium.width / 2 + paramecium.ciliumLength
  return [
    fit(1800, 2400),
    fit(reach * Math.cos(tilt) + girth * Math.sin(tilt) * 0.5, reach * Math.sin(tilt) + girth * Math.cos(tilt)),
    fit(19, 13.5),
  ]
}

/** A CSS pixel is 1/96 inch by definition, so this is how much larger than life the picture is on an ordinary screen. */
export const cssPixelMicrometres = 25400 / 96
export const magnification = (pixelsPerMicrometre: number) => pixelsPerMicrometre * cssPixelMicrometres

/** Two significant digits, the way a person would say it. */
export function roundly(value: number) {
  if (value < 10) return Math.round(value * 10) / 10
  const unit = 10 ** (Math.floor(Math.log10(value)) - 1)
  return Math.round(value / unit) * unit
}

/** A round length whose bar is at most `longest` pixels wide. */
export function scaleBar(pixelsPerMicrometre: number, longest: number) {
  const most = longest / pixelsPerMicrometre
  const unit = 10 ** Math.floor(Math.log10(most))
  const micrometres = [5, 2, 1].map(step => step * unit).find(length => length <= most) ?? unit
  return { micrometres, pixels: micrometres * pixelsPerMicrometre }
}

/** Water at 20 °C: density × gravity ÷ surface tension, per square micrometre. */
const capillary = (998 * 9.81) / 0.0728 * 1e-12

/**
 * The outline of a hanging drop, from its lowest point up to where it holds on,
 * found by balancing surface tension against weight (Young–Laplace).
 * Heights are measured from the widest part.
 */
export function hangingDrop(tipRadius = 1400, neck = 450) {
  const step = 12
  let r = 0, z = 0, angle = 0, widest = 0, widestAt = 0, volume = 0
  const outline: { r: number; z: number }[] = [{ r, z }]
  for (let i = 0; i < 4000; i++) {
    const bend = (radius: number, height: number, slope: number) =>
      2 / tipRadius - capillary * height - (radius < 1 ? 1 / tipRadius : Math.sin(slope) / radius)
    const half = angle + bend(r, z, angle) * step / 2
    const nextR = r + Math.cos(half) * step, nextZ = z + Math.sin(half) * step
    angle += bend((r + nextR) / 2, (z + nextZ) / 2, half) * step
    volume += Math.PI * ((r + nextR) / 2) ** 2 * (nextZ - z)
    r = nextR
    z = nextZ
    if (r > widest) { widest = r; widestAt = z }
    outline.push({ r, z })
    if (z > widestAt + 100 && r < neck) break
  }
  return {
    outline: outline.map(point => ({ r: point.r, z: point.z - widestAt })),
    radius: widest,
    top: z - widestAt,
    bottom: -widestAt,
    /** Cubic micrometres to microlitres. */
    microlitres: volume * 1e-9,
  }
}
