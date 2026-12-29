import { sourceSite } from './materials'
import { type Pen, type View, type Layer, clamp, down, glow, mix, noise, oval, smooth, stroke } from './draw'

/** A glint and its opposite internal reflection are stamped on projected gas pockets. */
function bubble(p: Pen) {
  const g = p.createRadialGradient(25, 24, 3, 31, 31, 29)
  g.addColorStop(0, '#acc7b747')
  g.addColorStop(.51, '#82988b15')
  g.addColorStop(.72, '#09150f73')
  g.addColorStop(.88, '#1b3429c6')
  g.addColorStop(1, '#dae3d3e6')
  oval(p, 32, 32, 27, 27, g, down(p, 4, 58, [
    [0, '#fbfcfa'], [.49, '#acc5b6a3'], [.92, '#e0e8da'], [1, '#f6f8f5'],
  ]), 2.8)
  glow(p, 20, 18, 19, 17, '#edf1eaa4')
  oval(p, 20, 17, 7.4, 5.2, '#fdfefd')
  oval(p, 12, 26, 2, 2, '#e0e8db')
  p.beginPath()
  p.arc(31, 29, 21, .55, 1.95)
  stroke(p, '#e2e9dde7', 3.6)
  oval(p, 44, 46, 3.7, 2.1, '#f1dbc2')
}

/** Gas starts on the exposed mineral or at the immersed inlet. The inlet
 * shows the arriving pulse, independently of the amount left in solution. */
function streams(p: Pen, v: View, sprite: Layer) {
  const { cup, low, quiet } = v
  const inlet = cup.reaction?.id === 'lime'
  const fine = cup.reaction?.id === 'oxygen'
  const events = cup.impacts.filter(e => inlet ? e.age < 2.35 : e.gas > 0 && e.age < 20)
  if (inlet ? !events.length : cup.gas <= 1e-7) return
  const image = sprite.paint('co2', 64, 64, bubble)
  const amount = inlet ? 1 : 1 - Math.exp(-Math.sqrt(cup.gas * 63))
  const slots = (low ? 64 : 142) * amount * (fine ? 1.15 : 1)
  const weight = events.map(e => inlet ? 1 - smooth(1.17, 2.35, e.age) : e.gas / (1 + e.age * .31) ** 2)
  const total = weight.reduce((sum, value) => sum + value, 0)
  p.save()
  for (let j = events.length ? 0 : -1; j < events.length; j++) {
    const event = events[j]
    const age = event?.age ?? cup.time
    const count = inlet ? (low ? 14 : 26) * weight[j] : event ? slots * weight[j] / total : slots
    for (let i = 0; i < count; i++) {
      const k = cup.seed + (event?.id ?? 0) * 701 + i * 23
      const site = sourceSite(cup, k)
      const ageHere = age - (inlet ? .62 : .96) * noise(k + 4)
      if (ageHere < 0 && !quiet) continue
      const large = noise(k + 7) ** 2
      const speed = .45 + .22 * noise(k + 9) + .30 * large + (inlet ? .12 : 0)
      const u = quiet ? noise(k + 11) : ageHere * speed
      if (inlet && u >= 1) continue
      const phase = u % 1
      const rise = phase * (.70 + phase * .30)
      const radius = (fine ? 3 + 8 * large : inlet ? 8 + 14 * large : 5 + 11 * large)
        * (.67 + phase * .57) * smooth(0, .07, phase)
      const spread = (noise(k + 1) - .5) * (inlet ? 146 : 186)
      const wave = Math.sin(rise * 12 + 7 * noise(k + 5))
      const drift = 82 * Math.sin(rise * 8 + 4 * v.t) * cup.stir
      const x = clamp(site.x + rise * (spread + drift + 24 * wave), -441, 441)
      const y = mix(site.y, v.y + (noise(k + 8) - .5) * 82, rise)
      p.globalAlpha = clamp(count - i) * (1 - smooth(.94, 1, phase)) * (.64 + noise(k + 6) * .36)
      if (radius < .01) continue
      p.drawImage(image, x - radius, y - radius, 2 * radius, 2 * radius)
      if (!low && phase > .88) {
        const r = radius * (1 + 21 * (phase - .88))
        oval(p, x, y + radius, r, r * .26, null, '#f0f4ed82', 1.7)
      }
    }
  }
  p.restore()
}

export function bubbles(p: Pen, v: View, sprite: Layer) {
  const { cup, low, quiet, y } = v
  const id = cup.reaction?.id
  if (id === 'chalk' || id === 'oxygen' || id === 'lime') return streams(p, v, sprite)
  if (cup.gas <= 1e-7) return
  const image = sprite.paint('co2', 64, 64, bubble)
  const depth = Math.max(1, -y - 155)
  // The snapshot controls visibility. Counts are a bounded optical sample, never a molecular tally.
  const slots = (low ? 150 : 390) * (1 - Math.exp(-Math.sqrt(cup.gas * 14)))
  const sources = cup.impacts.filter(e => e.gas > 1e-8 && e.age < 19)
  const weights = sources.map(e => e.gas / (1 + e.age * .27) ** 2)
  const total = weights.reduce((sum, n) => sum + n, 0)
  p.save()
  for (let j = sources.length ? 0 : -1; j < sources.length; j++) {
    const source = sources[j]
    const count = source ? slots * weights[j] / total : slots
    const key = cup.seed + (source?.id ?? 0) * 2377
    const impact = (source?.x ?? 0) * 1000
    const age = source?.age ?? cup.time
    const cloud = smooth(0, 1.77, age)
    for (let i = 0; i < count; i++) {
      const k = key + 73 * i
      const elapsed = age - .39 * noise(k + 2)
      if (elapsed < 0 && !quiet) continue
      const size = noise(k + 12) ** 2
      const speed = .5 + .36 * noise(k + 8) + .34 * size
      const phase = quiet ? noise(k + 9) : (elapsed * speed + noise(k + 9)) % 1
      const z = noise(k + 10) * 2 - 1
      const rise = phase * (1 - .14 * (1 - phase))
      const wall = i % 7 === 4
      const r = (3.7 + size * 17.5) * (.66 + .5 * phase) * (1 + .17 * z)
      const spread = .57 * cloud + .32 * smooth(.6, 4, age)
      const cx = impact * (1 - spread) + (noise(k) * 2 - 1) * (53 + spread * 399)
      const wave = Math.sin(phase * (7.2 + noise(k + 1) * 9) + 32 * noise(k + 4))
      const spin = Math.sin(.015 * cx + age * 5 + phase * 2) * cup.stir * 108
      const side = (noise(k) < .5 ? -1 : 1) * (402 + 38 * noise(k + 5))
      const anchor = wall ? mix(cx, side, smooth(.72, 2.16, age)) : cx
      const x = clamp(anchor + (quiet ? 0 : wave * (6 + phase * 12) + spin), -451, 451)
      const d = Math.min(depth, 22 + (150 + depth * .9) * smooth(0, .8, age)) * (.42 + .58 * noise(k + 6))
      const py = y + (1 - rise) * d + z * 61 * Math.sqrt(1 - (x / 475) ** 2)
      p.globalAlpha = clamp(count - i) * (.74 + .23 * z)
        * smooth(0, .13, phase) * (1 - smooth(.95, 1, phase)) * smooth(0, .00046, cup.gas)
      if (r < 4.1) oval(p, x, py, r * .75, r * .75, '#e0e8dbbf')
      else {
        p.drawImage(image, x - r, py - r, r * 2, r * 2)
        if (!low) oval(p, x - .37 * r, py - .42 * r, .225 * r, .149 * r, '#ffffffdc')
      }
      if (phase > .93 && !low) oval(p, x, py, r * (1 + 23 * (phase - .93)), r * .36, null, '#edf1eab0', 2)
    }
  }
  p.restore()
}

/** What reaches the top gathers for a moment in a raft, bursts, and throws up a little spray. */
export function foam(p: Pen, v: View, sprite: Layer) {
  const { cup, low, quiet, y } = v
  if (cup.experiment !== 'gas' || cup.gas <= 1e-6 || cup.reaction?.id === 'lime') return
  const image = sprite.paint('co2', 64, 64, bubble)
  const power = 1 - Math.exp(-Math.sqrt(cup.gas * 30))
  const last = cup.impacts.slice().reverse().find(e => e.gas > 0)
  const age = last?.age ?? 9
  const cx = (last?.x ?? 0) * 1000 * Math.exp(-age * .35), spread = 150 + 250 * smooth(0, 3, age)
  p.save()
  const count = (low ? 40 : 105) * power
  for (let i = 0; i < count; i++) {
    const k = cup.seed + i * 57
    const beat = v.t * (.55 + .7 * noise(k + 1)) + noise(k + 2), life = quiet ? .5 : beat % 1, n = k + 31 * Math.floor(beat)
    const a = noise(n + 3) * Math.PI * 2, d = Math.sqrt(noise(n + 4))
    const x = clamp(cx + Math.cos(a) * d * spread, -430, 430), z = Math.sin(a) * d * .8
    const lie = Math.sqrt(1 - (x / 471) ** 2)
    const r = (5 + 13 * noise(n + 5) ** 2) * smooth(0, .24, life) * (1 + .12 * z)
    p.globalAlpha = clamp(count - i) * (1 - smooth(.9, 1, life)) * .92
    if (r > .5) p.drawImage(image, x - r, y + z * 78 * lie - r * 1.15, r * 2, r * 2)
    if (!quiet && !low && life > .86 && i % 3 === 0) {
      const up = (life - .86) / .14
      p.globalAlpha = (1 - up) * power
      oval(p, x + (noise(n + 6) - .5) * 60 * up, y + z * 78 * lie - 16 - 74 * up * (1.3 - up), 3, 3.6, '#fbfdf6')
    }
  }
  p.restore()
}
