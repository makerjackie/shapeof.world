/** Small procedural effects for the return. Filtered noise only, with no
 * timers, network requests, oscillators, or dependence on video frame rate. */
import { clamp, dice } from './math'

export type ReturnBed = 'pressure' | 'wind' | 'ocean'
export type ReturnHit = 'water' | 'cloth'
export type ReturnSound = ReturnBed | ReturnHit
const rates = { pressure: 5.6, wind: 6.25, ocean: 8.35, water: 2.37, cloth: .91 }
const seeds = { pressure: 13, wind: 89, ocean: 47, water: 995, cloth: 662 }
const level = { pressure: .117, wind: .09, ocean: .094, water: .135, cloth: .107 }
const sampleRate = 24000

export function *generateEffect(ctx: BaseAudioContext, id: ReturnSound) {
  const n = Math.round(sampleRate * rates[id]), join = id === 'water' || id === 'cloth' ? 0 : 3600
  const data = ctx.createBuffer(2, n, sampleRate)
  for (let ear = 0; ear < data.numberOfChannels; ear++) {
    const noise = dice(seeds[id] * 2 + ear)
    const common = dice(seeds[id] + 29)
    const samples = new Float32Array(n + join), out = data.getChannelData(ear)
    let bass = 0, thump = 0, mid = 0, silk = 0, crackle = 0, wave = 0, gust = 0, slow = 0
    let wall = 0, panel = 0, hull = 0, shell = 0, foam = 0
    let drop = 0, oscillation = 0, rate = 0
    for (let i = 0; i < samples.length; i++) {
      if (i && i % 8192 === 0) yield
      const t = i / sampleRate
      const white = noise() * 2 - 1
      const shared = common() * 2 - 1
      const x = .63 * shared + .37 * white
      // Successive differences give the low hull, body, air and spray bands.
      bass += (x - bass) * .005
      thump += (x - thump) * .026
      mid += (x - mid) * .14
      silk += (white - silk) * .48
      gust += (shared - gust) * .0011
      slow += (gust - slow) * .00036
      wave += (slow - wave) * .00018
      if (noise() < .0018) crackle = noise()
      crackle *= .987
      // Two lossy panel resonances. Water has a smoother low end and
      // short, irregular bubble resonances after the first impact.
      wall += panel * .019
      panel += .019 * (x - wall - .28 * panel)
      hull += shell * .057
      shell += .057 * (x - hull - .48 * shell)
      foam += (white - foam) * .173
      if (id === 'water' || id === 'ocean') {
        if (noise() < .0038) {
          drop = .14 + noise() * .86
          oscillation = 0
          rate = .079 + .46 * noise()
        }
        oscillation += rate
        rate *= 1.00031
        drop *= .989
      }
      const deep = (thump - bass) * 10, body = (mid - thump) * 4.1, air = (silk - mid) * 1.71
      let v: number
      if (id === 'pressure') {
        const rough = clamp(.68 + gust * 5, .25, 1.18)
        v = deep * .69 + body * (.12 + .61 * crackle) + air * .039 + panel * 2.2 + shell * .67
        v *= rough
      } else if (id === 'wind') {
        const g = clamp(.72 + slow * 19, .36, 1.18)
        v = (deep * .14 + body * .49 + air * .21 + foam * .87 + shell * .49) * g
      } else if (id === 'ocean') {
        const wash = clamp(.46 + wave * 53 + slow * 11, .04, 1)
        const bubbles = Math.sin(oscillation) * drop
        v = deep * (.43 - .21 * wash) + (.39 * body + .27 * air + 1.5 * foam + .48 * bubbles) * wash
        v += .11 * (silk - white) * crackle + .49 * wall
      } else if (id === 'water') {
        const crash = Math.min(1, 91 * t) * Math.exp(-t * 5.1)
        const spray = Math.min(1, 5.1 * t) * Math.exp(-t * 1.86)
        const slap = Math.exp(-Math.abs(t - .36) * 14.4) + .31 * Math.exp(-Math.abs(t - .68) * 9)
        const bubbles = Math.sin(oscillation) * drop
        v = (deep + .38 * body + 1.98 * wall) * (crash + .21 * slap)
        v += (1.48 * foam + .21 * body + .12 * air + 1.08 * bubbles + .19 * crackle * white) * spray
        v += .63 * foam * slap
      } else {
        const snap = Math.min(1, 350 * t) * (Math.exp(-t * 10) + .67 * Math.exp(-Math.abs(t - .106) * 29))
        const flap = .83 * Math.exp(-Math.abs(t - .179) * 37) + .61 * Math.exp(-Math.abs(t - .28) * 22)
        v = (deep * .78 + body * .51 + shell * 1.14 + air * .13) * snap
        v += (.37 * deep + .42 * body + .81 * foam) * flap
      }
      samples[i] = v
    }
    // Crossfade both ends of each bed; only the leading impulse has a
    // transient. The short effects fade to zero and never loop.
    let power = 0, peak = 0
    for (let i = 0; i < n; i++) {
      let v = samples[i]
      if (i < join) {
        const a = i / join
        v = samples[n + i] * (1 - a) + v * a
      }
      if (!join) v *= Math.min(1, i / 36, (n - i - 1) / 690)
      out[i] = v
      power += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    const gain = Math.min(.91 / Math.max(.001, peak), level[id] / Math.sqrt(power / n))
    for (let i = 0; i < n; i++) out[i] *= gain
  }
  return data
}

export function makeEffect(ctx: BaseAudioContext, id: ReturnSound) {
  const build = generateEffect(ctx, id)
  let next = build.next()
  while (!next.done) next = build.next()
  return next.value
}
