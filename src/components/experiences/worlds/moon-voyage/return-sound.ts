/** Small procedural effects for the return. Filtered noise only, with no
 * timers, network requests, oscillators, or dependence on video frame rate. */
import { dice } from './math'

export type ReturnBed = 'pressure' | 'wind'
export type ReturnHit = 'water' | 'cloth'
const rates = { pressure: 14.17, wind: 13.63 }
const seeds = { pressure: 13, wind: 89 }
const level = { pressure: .117, wind: .09 }
const sampleRate = 24000

export function *generateEffect(ctx: BaseAudioContext, id: ReturnBed) {
  const n = Math.round(sampleRate * rates[id]), join = 3600
  const data = ctx.createBuffer(2, n, sampleRate)
  for (let ear = 0; ear < data.numberOfChannels; ear++) {
    const noise = dice(seeds[id] * 2 + ear)
    const common = dice(seeds[id] + 29)
    const samples = new Float32Array(n + join), out = data.getChannelData(ear)
    let bass = 0, thump = 0, mid = 0, silk = 0, crackle = 0
    let wall = 0, panel = 0, hull = 0, shell = 0, foam = 0
    for (let i = 0; i < samples.length; i++) {
      if (i && i % 8192 === 0) yield
      const white = noise() * 2 - 1
      const shared = common() * 2 - 1
      const x = .63 * shared + .37 * white
      // Successive differences give the low hull, body, air and spray bands.
      bass += (x - bass) * .005
      thump += (x - thump) * .026
      mid += (x - mid) * .14
      silk += (white - silk) * .48
      if (noise() < .0018) crackle = noise()
      crackle *= .987
      // Two lossy panel resonances.
      wall += panel * .019
      panel += .019 * (x - wall - .28 * panel)
      hull += shell * .057
      shell += .057 * (x - hull - .48 * shell)
      foam += (white - foam) * .173
      const deep = (thump - bass) * 10, body = (mid - thump) * 4.1, air = (silk - mid) * 1.71
      let v: number
      if (id === 'pressure') {
        v = deep * .69 + body * (.12 + .61 * crackle) + air * .039 + panel * 2.2 + shell * .67
      } else {
        v = deep * .14 + body * .49 + air * .21 + foam * .87 + shell * .49
      }
      samples[i] = v
    }
    // Crossfade both ends of each bed.
    let power = 0, peak = 0
    for (let i = 0; i < n; i++) {
      let v = samples[i]
      if (i < join) {
        const a = i / join
        v = samples[n + i] * Math.sqrt(1 - a) + v * Math.sqrt(a)
      }
      out[i] = v
      power += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    const gain = Math.min(.91 / Math.max(.001, peak), level[id] / Math.sqrt(power / n))
    for (let i = 0; i < n; i++) out[i] *= gain
  }
  return data
}

export function makeEffect(ctx: BaseAudioContext, id: ReturnBed) {
  const build = generateEffect(ctx, id)
  let next = build.next()
  while (!next.done) next = build.next()
  return next.value
}
