/**
 * A simple eye that can be calculated: one surface for the cornea, two for the lens, paraxial rays.
 * The resting eye is the Bennett–Rabbetts schematic eye. Lengths in millimetres, powers in dioptres.
 * Sources and limits are in SOURCE.md.
 */
export const rest = { cornea: 7.8, front: 11, back: 6.47515, chamber: 3.6, lens: 3.7, length: 24.086, media: 1.336, core: 1.422 }
/** How far a pair of glasses sits in front of the eye. */
export const vertex = 12
/** The most a young lens can add; it shrinks year by year and is nearly gone at fifty. */
export const reach = 10

export type Lens = { front: number; back: number; chamber: number; lens: number }
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const solve = (low: number, high: number, over: (x: number) => boolean) => { for (let i = 0; i < 44; i++) { const middle = (low + high) / 2; if (over(middle)) high = middle; else low = middle } return (low + high) / 2 }

/** Where light that reaches the cornea with vergence `into` comes together, measured from the front of the cornea. */
export function focus(into: number, lens: Lens, cornea = rest.cornea) {
  const { media, core } = rest
  let v = into + (media - 1) / cornea * 1000
  v /= 1 - lens.chamber / 1000 / media * v
  v += (core - media) / lens.front * 1000
  v /= 1 - lens.lens / 1000 / core * v
  v += (core - media) / lens.back * 1000
  return lens.chamber + lens.lens + media / v * 1000
}

/** The lens when the eye adds `power`: rounder, mostly in front, and thicker. Shapes are solved so that the picture really lands on the retina. */
export function lensAt(power: number): Lens {
  const p = clamp(power, 0, 14), lens = rest.lens + 0.045 * p, chamber = rest.chamber - 0.034 * p
  const shape = (k: number): Lens => ({ front: 1 / (1 / rest.front + k), back: 1 / (1 / rest.back + 0.55 * k), chamber, lens })
  return p < 1e-6 ? shape(0) : shape(solve(-0.01, 0.3, k => focus(-p, shape(k)) < rest.length))
}

/** Vergence a resting eye of this length needs to see sharply. Negative means short-sighted: −3 is what opticians in China call 300 degrees. */
export function refraction(length: number, cornea = rest.cornea) {
  const lens = lensAt(0)
  return solve(-40, 30, v => focus(v, lens, cornea) < length)
}
/** The length that goes with a prescription. */
export const lengthFor = (dioptres: number) => focus(dioptres, lensAt(0))

/** Vergence at the cornea of light from something `near` dioptres away, through glasses of this power. */
export function arrive(near: number, glasses: number) { const v = -near / (1 - vertex / 1000 * near) + glasses; return v / (1 - vertex / 1000 * v) }

export type Look = { length: number; /** Distance to the thing looked at, in dioptres: 0 is far away, 3 is 33 cm. */ near: number; /** Power of the glasses. */ glasses: number; cornea?: number; /** Diameter of the pupil. */ pupil: number }
/** Everything about one look: how hard the lens works, where the light meets, and how wide each point of light is smeared. */
export function look({ length, near, glasses, cornea = rest.cornea, pupil }: Look) {
  const into = arrive(near, glasses), need = refraction(length, cornea)
  const effort = clamp(need - into, 0, reach), lens = lensAt(effort), defocus = into + effort - need
  const meets = focus(into, lens, cornea), blur = pupil / 1000 * Math.abs(defocus)
  return { need, into, effort, lens, defocus, meets, /** Angle in radians. */ blur }
}
/** How blurred something at another distance is while the eye stays as it is. */
export const blurAt = (state: { need: number; effort: number }, near: number, glasses: number, pupil: number) => pupil / 1000 * Math.abs(arrive(near, glasses) + state.effort - state.need)

/** Laser surgery flattens the cornea: its new radius, and how much is taken off in the middle of a 6 mm zone (Munnerlyn), in micrometres. */
export function laser(dioptres: number) {
  const d = Math.abs(dioptres), flat = (rest.media - 1) * 1000 / ((rest.media - 1) * 1000 / rest.cornea - d)
  return { cornea: flat, depth: 36 * d / (8 * 0.376) }
}

/** Pupil diameter for a scene of this brightness in cd/m², both eyes open, wide field (Watson & Yellott 2012, after Stanley & Davies 1995). */
export function pupilFor(luminance: number, area = 2827) { const f = (luminance * area / 846) ** 0.41; return 7.75 - 5.75 * (f / (f + 2)) }
/** Share of seeing done by rods: all of it below 0.005 cd/m², none above 5 (the CIE mesopic range). */
export const rodShare = (luminance: number) => clamp((Math.log10(5) - Math.log10(luminance)) / 3, 0, 1)
/** Slider position to luminance: starlight to a white page in the sun. */
export const brightness = (at: number) => 10 ** (-3.7 + 8.1 * at)

/** The blind spot of either eye: this far out from where you look, this big. In degrees. */
export const blind = { out: 15.5, down: 1.5, wide: 5.5, high: 7.5 }
/** Smallest step the eye can tell apart, compared with the very centre, this many degrees away from it. */
export const coarse = (degrees: number) => 1 + degrees / 2.5
/** A bank card is this thick (ISO/IEC 7810). */
export const card = 0.76
