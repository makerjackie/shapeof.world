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

/** Escherichia coli, same tables. Turns are per second: the bundle against the water, the body the other way, the motor in the skin. */
export const bacterium = { length: 2.5, width: 0.88, flagellum: 7.6, pitch: 2.37, speed: 24.1, bundle: 131, roll: 23, motor: 154 }
/** Bacteriophage T4, in nanometres: the head, the sheath of the tail long and short with its width each time, and the plate under it (Rao & Black 2010; Leiman et al. 2010). */
export const phage = { long: 120, wide: 86, sheath: 92.5, thin: 24, short: 42, fat: 33, plate: 27, leg: 144 }
/** Stators around the motor when all places are taken (Tan et al. 2024). */
export const stators = 11
/** Slices in the big ring, and teeth on each stator (Tan et al. 2024). */
export const ringSlices = 34
export const statorTeeth = 5
/**
 * How far a stator has turned when the big ring has turned by `round`. Two gears
 * that touch from outside turn opposite ways; a small one inside a big one turns
 * the same way. So the ring can reverse while the stators never do.
 * `at` is where the stator stands around the ring, `inward` 0 outside and 1 inside.
 */
export function statorTurn(round: number, at: number, inward: number) {
  const gear = ringSlices / statorTeeth, tooth = Math.PI * 2 / statorTeeth
  const outside = -gear * (round - at) + at, within = gear * (round - at) + at
  // Moving from one side to the other it slips by less than one tooth.
  const gap = within - outside - Math.round((within - outside) / tooth) * tooth
  return outside + gap * inward
}

/** Volvox carteri (Pedley, Brumley & Goldstein 2016). It turns once in about six seconds; `whip` is the length of a flagellum. */
export const volvox = { length: 400, cells: 2000, whip: 20, beat: 32.3, turn: 0.16 }
/** Euglena gracilis, BOSO-Micro tables. */
export const euglena = { length: 47.5, width: 10.5, whip: 45, beat: 41.15, speed: 100.9, roll: 1.25 }

/**
 * Vorticella convallaria (Ryu, Pepper, Nagai & France 2017): cilia 17 µm long that beat about 50 times
 * a second, a current of up to 360 µm/s, and a stalk about 100 µm long that winds up in 4 to 9 ms and
 * takes a few seconds to let go. `slow` and `snapSlow` are how it is shown at rest and while it snaps.
 */
export const vorticella = { stalk: 105, thick: 3.6, cilium: 17, beat: 50, current: 300, snap: 0.007, release: 3.6, slow: 14, snapSlow: 60 }
/** Hypsibius exemplaris, a water bear: 112 to 293 µm long, 0.23 body lengths a second, a leg starts a third of a step after the one behind it (PLOS ONE 2024). Dried up it is about half as long. Drying takes hours and waking minutes, so both are shown that many times faster than life. */
export const tardigrade = { length: 220, speed: 0.23 * 220, step: 0.9, tun: 115, drying: 1000, waking: 100 }

/** The neighbours the lens can fly to instead of the Paramecium. */
export const residents = ['volvox', 'euglena', 'diatom', 'vorticella', 'tardigrade'] as const
export type ResidentId = (typeof residents)[number]
export type Subject = 'paramecium' | ResidentId
export const subjects: readonly Subject[] = ['paramecium', ...residents]
/** How many times slower than life each neighbour is shown, whole and from close by. */
export const guestSlow: Record<ResidentId, readonly [number, number]> = { volvox: [2, 10], euglena: [16, 24], diatom: [1, 1], vorticella: [vorticella.slow, vorticella.slow], tardigrade: [1, 1] }
/** The same while the lens is inside a part of a neighbour. */
export const innerSlow = 100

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
  { id: 'bacterium', slow: 120 },
  { id: 'motor', slow: 600 },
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
/** The motor is a speck until the lens is nearly there, so the place takes its name only once it stands large in the picture. */
const motorFrom = 3.75
export const nearestStation = (zoom: number) => stations[zoom > lastStation - 1 && zoom < motorFrom ? lastStation - 1 : Math.round(clamp(zoom, 0, lastStation))]!.id
/** Seconds from one place to another: longer trips take longer, but never drag. Between the bacterium and its motor there is nothing to see on the way, so that one is short. */
export const tripSeconds = (from: number, to: number) => {
  const distance = Math.abs(to - from)
  return Math.min(from, to) > lastStation - 1.3 ? 2.6 * Math.max(0.5, distance) : 1.2 + 3.2 * distance ** 0.7
}
/** On a phone held sideways the motor stands to the right of its words, so it can use nearly all of the height. */
export const besideWords = { x: 0.7, y: 0.45, width: 0.5, height: 0.76 }
/** How much of the viruses is left on the skin: they are gone before the lens is close enough for them to stand beside the motor. */
export const virusShare = (zoom: number) => 1 - smooth(3.03, 3.3, zoom)

/** Half the height of the picture in micrometres at each station, for a free area given as shares of the picture. */
export function halfHeights(aspect: number, room: { width: number; height: number }, tilt: number) {
  const fit = (halfWidth: number, halfHeight: number) => Math.max(halfWidth / (room.width * aspect), halfHeight / room.height)
  const reach = paramecium.length / 2 + 9
  const girth = paramecium.width / 2 + paramecium.ciliumLength
  return [
    fit(1800, 2400),
    fit(reach * Math.cos(tilt) + girth * Math.sin(tilt) * 0.5, reach * Math.sin(tilt) + girth * Math.cos(tilt)),
    fit(19, 13.5),
    fit(tilt > 0.8 ? 2.9 : 4.7, tilt > 0.8 ? 4.4 : 2.2),
    fit(0.036, 0.044),
  ]
}

/** The same for a neighbour: how much room it takes across and up the picture. `tall` is 1 where the diatoms are stacked for an upright phone. */
export function guestHalfHeight(id: ResidentId, aspect: number, room: { width: number; height: number }, tilt: number, tall: number) {
  const fit = (halfWidth: number, halfHeight: number) => Math.max(halfWidth / (room.width * aspect), halfHeight / room.height)
  if (id === 'volvox') return fit(240, 298)
  if (id === 'vorticella') return fit(118, aspect > 1 && room.height < 0.7 ? 120 : 136)
  if (id === 'tardigrade') return fit(122, 84)
  if (id === 'diatom') return mix(fit(92, 78), fit(66, 104), tall)
  return fit(33 * Math.cos(tilt) + 9, 33 * Math.sin(tilt) + 13)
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
