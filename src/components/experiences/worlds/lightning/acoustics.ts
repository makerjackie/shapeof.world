import { clamp, mix, random, returnPath, smooth, type Flash, type Point } from './model'

// 20 °C in still air. Wind, gradients, echo paths and the speed of light
// are outside this travel-time model. The listener is at the origin.
export const SOUND_SPEED = 343
export const RATE = 24000
export interface Location {
  east: number
  north: number
}
export interface Source extends Location {
  height: number
}
export type Track = { points: Source[]; weight: number }
export type AcousticMap = { target: Location; tracks: Track[]; closest: Source; seconds: number; last: number }
export const radius = (q: Source) => Math.hypot(q.east, q.north, q.height)
export const interpolate = (a: Source, b: Source, t: number): Source => ({
  east: mix(a.east, b.east, t),
  north: mix(a.north, b.north, t),
  height: mix(a.height, b.height, t),
})
export function closestPoint(a: Source, b: Source) {
  const x = b.east - a.east,
    y = b.north - a.north,
    h = b.height - a.height
  return interpolate(a, b, clamp(-(a.east * x + a.north * y + a.height * h) / (x * x + y * y + h * h || 1)))
}
export function travel(tracks: Track[], target: Location): AcousticMap {
  let closest = tracks[0].points[0],
    last = 0
  for (const { points } of tracks) {
    for (let j = 0; j < points.length; j++) {
      const b = points[j]
      last = Math.max(last, radius(b))
      if (j === 0) continue
      const near = closestPoint(points[j - 1], b)
      if (radius(near) < radius(closest)) closest = near
    }
  }
  return { target, tracks, closest, seconds: radius(closest) / SOUND_SPEED, last: last / SOUND_SPEED }
}

/** Rotate the actual discharge in plan and put its foot under the finger.
 * The same vertices go to the aerial drawing and the pressure synthesis.
 * Continue the path horizontally in the cloud, beyond the main view, using
 * another portion of the computed graph, folded into the third dimension. */
export function acousticMap(f: Flash, target: Location): AcousticMap {
  const up = f.reach.up.find((u) => u.site === f.reach.joined)!.path
  const main = [...up.slice(0, -1), ...returnPath(f)]
  const foot = main[0],
    rand = random(f.seed + 73),
    angle = rand() * Math.PI * 2
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const locate = (p: Point): Source => ({
    east: target.east + c * (p.x - foot.x),
    north: target.north + s * (p.x - foot.x),
    height: p.y,
  })
  const points = main.map(locate)
  const high = points[points.length - 1],
    origin = main[main.length - 1]
  const tail: Source[] = [high]
  for (let i = main.length - 2; i >= 0; i--) {
    const p = main[i],
      d = origin.y - p.y
    tail.push({
      east: high.east - s * d + c * (p.x - origin.x),
      north: high.north + c * d + s * (p.x - origin.x),
      height: high.height + 0.26 * d + 0.3 * (p.x - origin.x),
    })
  }
  return travel(
    [
      { points, weight: 1 },
      { points: tail, weight: 0.44 },
    ],
    target,
  )
}

/** Approximate N waves. Sample each straight piece at intervals of at most
 * 3 m, sum pressure at its propagation delay, and add short scattered tails.
 * Optical delays in this kilometre-scale example are under one audio sample.
 * The first non-silent sample is scheduled relative to the nearest point.
 * This models the shape of the sound, never the absolute acoustic pressure. */
export function thunder(map: AcousticMap, seed: number) {
  const rand = random(seed ^ 0xab2708),
    far = clamp(map.seconds / 6)
  const samples = Math.ceil((map.last - map.seconds + 1.72) * RATE)
  const body = new Float32Array(samples),
    crack = new Float32Array(samples)
  const grain = new Float32Array(samples),
    muffled = new Float32Array(samples)
  for (const { points, weight } of map.tracks) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        len = Math.hypot(b.east - a.east, b.north - a.north, b.height - a.height)
      if (!len) continue
      const n = Math.ceil(len / 3),
        angle = Math.min(1, Math.abs(radius(b) - radius(a)) / len)
      const energy = (weight * (0.52 + rand() * 0.82) * (0.27 + 0.73 * (1 - angle * angle)) * (len / n)) / 3
      for (let j = 0; j < n; j++) {
        const u = interpolate(a, b, (j + 0.07 + rand() * 0.86) / n)
        const d = radius(u),
          arrival = Math.max(0, Math.round((d / SOUND_SPEED - map.seconds) * RATE))
        const amp = (energy * (0.64 + 0.81 * rand())) / (1 + d / 118) ** 1.07
        const span = Math.round(RATE * (0.004 + rand() * 0.009 + 0.006 * clamp(d / 1800)))
        const high = amp * (0.36 + rand() * 0.69) * Math.exp(-d / 430)
        for (let k = 0; k < span; k++) {
          const v = k / span
          body[arrival + k] += amp * (1 - 2 * v)
          crack[arrival + k] += high * (2 * rand() - 1) * (1 - v) ** 2
        }
        // Ground reflections and many small scattered returns arrive afterwards.
        for (let p = 0; p < 102; p++) {
          const delay = (0.004 + rand() ** 1.63 * (0.42 + d * 0.00032)) * RATE
          const t = arrival + Math.floor(delay)
          if (t < samples) grain[t] += amp * (rand() - 0.5) * Math.exp(-delay / (RATE * (0.24 + far * 0.43)))
        }
      }
    }
  }
  let low = 0,
    low2 = 0,
    bass = 0,
    lowEnd = 0,
    top = 0,
    mid = 0,
    max = 0,
    sum = 0,
    wide = 0,
    shallow = 0,
    deep = 0,
    sub = 0,
    under = 0,
    r1 = 0,
    r2 = 0,
    thick = 0,
    oak = 0,
    rock = 0
  for (let i = 0; i < samples; i++) {
    const t = i / RATE
    low += (body[i] - low) * (0.145 - 0.106 * far)
    low2 += (low - low2) * 0.053
    bass += (low2 - bass) * 0.016
    lowEnd += (bass - lowEnd) * 0.0066
    top += (crack[i] - top) * 0.62
    mid += (grain[i] - mid) * 0.078
    wide += (mid - wide) * 0.032
    shallow += (wide - shallow) * 0.027
    deep += (shallow - deep) * 0.0141
    sub += (deep - sub) * 0.0078
    under += (sub - under) * 0.0054
    oak += (mid - oak) * 0.112
    rock += (oak - rock) * 0.072
    const tail =
      (deep - sub) * 1.26 +
      (sub - under) * 0.64 +
      (shallow - deep) * 0.48 +
      (wide - shallow) * 0.118 +
      (rock - wide) * (0.066 - 0.028 * far)
    const bore = bass - lowEnd
    const bodyTone = 1.9854 * r1 - 0.98568 * r2 + 0.00023 * bore
    r2 = r1
    r1 = bodyTone
    thick += (bore - thick) * (0.028 - 0.019 * far)
    const edge = Math.exp(-4.9 * t) * (1 - far)
    const pressure =
      thick * 0.66 +
      bore * 0.38 +
      bodyTone * 0.92 +
      (low2 - bass) * (0.128 + edge * 0.56) +
      (low - low2) * (0.018 + edge * 0.35) +
      top * (edge * 1.03 + 0.04) +
      tail * (32 + far * 78)
    const value = pressure * smooth(t / (0.017 + 0.045 * far)) * smooth((samples - i) / (0.21 * RATE))
    muffled[i] = value
    max = Math.max(max, Math.abs(value))
    sum += value * value
  }
  const rms = Math.sqrt(sum / samples)
  const gain = (0.066 - 0.021 * far) / Math.max(rms, max * 0.081, 1e-5)
  for (let i = 0; i < samples; i++) muffled[i] = 0.48 * Math.tanh((muffled[i] * gain) / 0.48)
  return muffled
}
