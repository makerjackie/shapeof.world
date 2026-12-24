/** When each kind of wave arrives, when the phone rings and how hard the ground moves. Distances in kilometres, times in seconds from the moment the rock breaks. */

/** Speeds in the upper crust: the iasp91 reference model (Kennett and Engdahl 1991), 0 to 20 km. */
export const VP = 5.8, VS = 3.36
/** Depth where the rock starts to break. */
export const DEEP = 11
/** Average time to the first alert in the key areas of China's network. */
export const ALERT = 7
export const MAGNITUDE = 7

export const reach = (across: number) => Math.hypot(across, DEEP)
export const arrival = (across: number, speed: number) => reach(across) / speed
/** Seconds between the alert and the slow wave; negative inside the blind zone. */
export const warning = (across: number) => arrival(across, VS) - ALERT
/** Distance from the epicentre within which the slow wave beats the alert. */
export const BLIND = Math.sqrt((ALERT * VS) ** 2 - DEEP ** 2)

/** Peak ground velocity on firm ground in cm/s for a strike-slip quake (Boore, Stewart, Seyhan and Atkinson 2014), `away` from the fault. */
export const spread = (away: number, magnitude = MAGNITUDE) => { const r = Math.hypot(away, 5.3); return (-1.243 + 0.1489 * (magnitude - 4.5)) * Math.log(r) - 0.00344 * (r - 1) }
export const source = (magnitude = MAGNITUDE) => 5.078 + (magnitude <= 6.2 ? 1.073 * (magnitude - 6.2) - 0.1536 * (magnitude - 6.2) ** 2 : 0.2252 * (magnitude - 6.2))
export const peakSpeed = (away: number, magnitude = MAGNITUDE) => Math.exp(source(magnitude) + spread(away, magnitude))
/** Intensity from peak velocity, GB/T 17742-2020, appendix A. */
export const intensity = (cms: number) => Math.min(12, Math.max(1, 3 * Math.log10(cms / 100) + 9.77))
/** Far from the source the fast wave moves the ground less by the cube of the speed ratio (Aki and Richards). */
export const FAINT = (VS / VP) ** 3

/** The shaking is a sum of these beats, in cycles per second. Weights follow the fall of a quake's spectrum above its corner. */
export const BEATS = [0.22, 0.31, 0.47, 0.68, 1.05, 1.6, 2.4], PHASE = [0.4, 2.9, 1.3, 5.1, 3.7, 0.9, 4.4]
/** How long the strong part lasts: breaking 72 km from the middle at 2.8 km/s. */
export const LASTS = 36 / 2.8
/** Rise and fall of the shaking (Saragoni and Hart window as used by Boore 2003); 1 at its height. */
export const swell = (t: number) => { if (t <= 0) return 0; const a = t / (0.4 * LASTS); return a ** 1.253 * Math.exp(1.253 * (1 - a)) }
const speedOf = (t: number, seed: number) => BEATS.reduce((v, f, i) => v + f ** -0.5 * Math.cos(6.2832 * f * t + PHASE[i] * (1 + seed)), 0) * swell(t)
/** Makes the highest peak of the sum exactly 1, so that the published peak velocity is what the ground reaches. */
export const SCALE = (() => { let m = 0; for (let t = 0; t < 40; t += 0.01) m = Math.max(m, Math.abs(speedOf(t, 0))); return 1 / m })()
/** Ground velocity and displacement for a peak velocity of 1, `t` seconds after the wave has arrived. */
export function train(t: number, seed = 0) {
  if (t <= 0) return { speed: 0, shift: 0 }
  let v = 0, d = 0
  BEATS.forEach((f, i) => { const w = 6.2832 * f, a = f ** -0.5 * SCALE, p = w * t + PHASE[i] * (1 + seed); v += a * Math.cos(p); d += (a / w) * Math.sin(p) })
  const s = swell(t); return { speed: v * s, shift: d * s }
}
/** Ground motion in a town: velocity in cm/s and displacement in cm. */
export function motion(across: number, away: number, t: number, magnitude = MAGNITUDE) {
  const peak = peakSpeed(away, magnitude), fast = train(t - arrival(across, VP), 0.7), slow = train(t - arrival(across, VS))
  return { speed: peak * (slow.speed + FAINT * fast.speed), shift: peak * (slow.shift + FAINT * fast.shift) }
}
/** How many of one quake fit into another. */
export const energy = (from: number, to: number) => 10 ** (1.5 * (to - from))
