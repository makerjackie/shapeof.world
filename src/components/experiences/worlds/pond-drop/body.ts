/**
 * The shape of Paramecium caudatum: a slipper with a blunt front, a fuller back
 * and a groove that winds from the front left to the mouth. Everything drawn on
 * or in the cell asks this file where the surface is.
 *
 * Length and width are measured; the outline and groove follow photographs.
 * The front points along +x. `t` runs from the front (0) to the back (1) and
 * `turn` goes around the body: 0 is +y, a quarter turn is +z, the mouth side.
 */
import { Vector3 } from 'three'
import { ciliumSpacing, clamp, metachrony, mix, paramecium, smooth } from './model'

const rows = 66
export const kineties = rows

function outline(t: number) {
  const front = clamp(t / 0.2)
  const back = clamp((1 - t) / 0.46)
  return (1 - (1 - front) ** 2) ** 0.5 * (1 - (1 - back) ** 1.9) ** 0.66 * mix(0.7, 1, smooth(0.1, 0.64, t))
}
const fullest = Math.max(...Array.from({ length: 400 }, (_, i) => outline(i / 400)))

/** Half the width of the body at `t`, without the groove. */
export const girth = (t: number) => outline(clamp(t, 0, 1)) / fullest * paramecium.width / 2

/** Which way the groove faces at `t`. */
export const grooveTurn = (t: number) => Math.PI / 2 + 0.95 * (1 - smooth(0, 0.5, t))
const grooveDepth = (t: number) => 0.46 * smooth(0.03, 0.3, t) * (1 - smooth(0.5, 0.6, t)) + 0.12 * smooth(0.4, 0.5, t) * (1 - smooth(0.52, 0.58, t))

/** 1 in the middle of the groove, 0 outside it. */
export function inGroove(t: number, turn: number) {
  const away = Math.atan2(Math.sin(turn - grooveTurn(t)), Math.cos(turn - grooveTurn(t)))
  return Math.exp(-((away / 0.44) ** 2)) * clamp(grooveDepth(t) * 2.2)
}

/** A point of the cell; `depth` 1 is the surface, 0 the middle line. */
export function bodyPoint(t: number, turn: number, depth = 1, out = new Vector3()) {
  const away = Math.atan2(Math.sin(turn - grooveTurn(t)), Math.cos(turn - grooveTurn(t)))
  // One lip is steeper than the other, as in the living cell.
  const width = away > 0 ? 0.38 : 0.5
  const radius = girth(t) * (1 - grooveDepth(t) * Math.exp(-((away / width) ** 2))) * depth
  const bow = 3.6 * Math.sin((t - 0.08) * Math.PI)
  return out.set(
    paramecium.length * (0.5 - t),
    radius * Math.cos(turn) - bow * 0.8,
    radius * Math.sin(turn) * 0.93 - bow * 0.6,
  )
}

const here = new Vector3(), along = new Vector3(), around = new Vector3()

/** Outward normal and the direction towards the back, both along the surface at a point. */
export function bodyFrame(t: number, turn: number, normal: Vector3, back: Vector3) {
  const at = clamp(t, 0.0015, 0.9985)
  const step = 0.0012
  along.copy(bodyPoint(at + step, turn, 1, here)).sub(bodyPoint(at - step, turn, 1, around))
  around.copy(bodyPoint(at, turn + 0.01, 1, here)).sub(bodyPoint(at, turn - 0.01, 1, here.clone()))
  back.copy(along).normalize()
  normal.crossVectors(back, around).normalize()
  // Cross products flip with the winding; the surface always faces away from the middle line.
  if (normal.y * Math.cos(turn) + normal.z * Math.sin(turn) < 0) normal.negate()
}

/** Distance along the surface from the front, sampled once and read by interpolation. */
const arcs = (() => {
  const samples = 512
  const lengths = [0]
  let previousX = 0, previousR = 0
  for (let i = 1; i <= samples; i++) {
    const t = i / samples, r = girth(t), x = t * paramecium.length
    lengths.push(lengths[i - 1]! + Math.hypot(x - previousX, r - previousR))
    previousX = x
    previousR = r
  }
  return lengths
})()
export const arcLength = arcs[arcs.length - 1]!
export function arcAt(t: number) {
  const at = clamp(t) * (arcs.length - 1), index = Math.min(arcs.length - 2, Math.floor(at))
  return mix(arcs[index]!, arcs[index + 1]!, at - index)
}
export function tAtArc(length: number) {
  let low = 0, high = arcs.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (arcs[middle]! < length) low = middle
    else high = middle
  }
  return (low + (length - arcs[low]!) / (arcs[high]! - arcs[low]!)) / (arcs.length - 1)
}

/**
 * How far a cilium lags behind the front of the wave, in beats. The wave runs
 * to the front right. Around the body it must close on itself, so the count of
 * waves around is whole.
 */
const waveAngle = 48 * Math.PI / 180
const wavesAround = Math.round(Math.PI * paramecium.width * Math.sin(waveAngle) / metachrony.wavelength)
export const waveLag = (arc: number, turn: number) =>
  -arc * Math.cos(waveAngle) / metachrony.wavelength + wavesAround * turn / (Math.PI * 2)

export type Cilium = { t: number; turn: number; arc: number; length: number }

/** Where the cilia stand: in rows from front to back, with rows ending where the body gets too narrow for them. */
export function plantCilia(random: () => number): Cilium[] {
  const planted: Cilium[] = []
  const perRow = Math.floor(arcLength / ciliumSpacing)
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < perRow; i++) {
      const arc = (i + 0.5) * ciliumSpacing
      const t = tAtArc(arc)
      const gap = Math.PI * 2 * girth(t) / rows
      const every = gap > 1.3 ? 1 : gap > 0.65 ? 2 : gap > 0.32 ? 4 : 8
      if (row % every !== 0) continue
      // The cell trails a tuft of longer cilia.
      const tail = smooth(0.955, 0.995, t)
      planted.push({
        t, arc,
        turn: row / rows * Math.PI * 2 + (random() - 0.5) * 0.012,
        length: paramecium.ciliumLength * (0.95 + random() * 0.1) * (1 + tail * 0.3),
      })
    }
  }
  return planted
}

/** The same picture on every visit. */
export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let x = Math.imul(state ^ (state >>> 15), 1 | state)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
