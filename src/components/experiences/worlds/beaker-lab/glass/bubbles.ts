import { sourceSite } from './materials'
import { type Pen, type View, type Layer, clamp, down, glow, mix, noise, oval, smooth, stroke } from './draw'

/** A glint and its opposite internal reflection are stamped on projected gas pockets. */
function bubble(p: Pen) {
  const g = p.createRadialGradient(25, 24, 3, 31, 31, 29)
  g.addColorStop(0, '#76c1f647')
  g.addColorStop(.51, '#56a9be15')
  g.addColorStop(.72, '#02091873')
  g.addColorStop(.88, '#0c2b44c6')
  g.addColorStop(1, '#b7f1ffe6')
  oval(p, 32, 32, 27, 27, g, down(p, 4, 58, [
    [0, '#f7ffff'], [.49, '#79d9f0a3'], [.92, '#c3eeff'], [1, '#eeffff'],
  ]), 2.8)
  glow(p, 20, 18, 19, 17, '#dcffffa4')
  oval(p, 20, 17, 7.4, 5.2, '#fcffff')
  oval(p, 12, 26, 2, 2, '#c4faff')
  p.beginPath()
  p.arc(31, 29, 21, .55, 1.95)
  stroke(p, '#c7ffffe7', 3.6)
  oval(p, 44, 46, 3.7, 2.1, '#ffd7aa')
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
        oval(p, x, y + radius, r, r * .26, null, '#e2ffff82', 1.7)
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
  const slots = (low ? 105 : 232) * (1 - Math.exp(-Math.sqrt(cup.gas * 9)))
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
      const speed = .36 + .31 * noise(k + 8) + .22 * size
      const phase = quiet ? noise(k + 9) : (elapsed * speed + noise(k + 9)) % 1
      const z = noise(k + 10) * 2 - 1
      const rise = phase * (1 - .14 * (1 - phase))
      const wall = i % 7 === 4
      const r = (3.7 + size * 12.8) * (.72 + .41 * phase) * (1 + .17 * z)
      const spread = .57 * cloud + .32 * smooth(.6, 4, age)
      const cx = impact * (1 - spread) + (noise(k) * 2 - 1) * (53 + spread * 399)
      const wave = Math.sin(phase * (7.2 + noise(k + 1) * 9) + 32 * noise(k + 4))
      const spin = Math.sin(.015 * cx + age * 5 + phase * 2) * cup.stir * 108
      const side = (noise(k) < .5 ? -1 : 1) * (402 + 38 * noise(k + 5))
      const anchor = wall ? mix(cx, side, smooth(.72, 2.16, age)) : cx
      const x = clamp(anchor + (quiet ? 0 : wave * (6 + phase * 12) + spin), -451, 451)
      const d = Math.min(depth, 22 + (140 + depth * .62) * smooth(0, .88, age)) * (.49 + .51 * noise(k + 6))
      const py = y + (1 - rise) * d + z * 61 * Math.sqrt(1 - (x / 475) ** 2)
      p.globalAlpha = clamp(count - i) * (.74 + .23 * z)
        * smooth(0, .13, phase) * (1 - smooth(.95, 1, phase)) * smooth(0, .00046, cup.gas)
      if (r < 4.1) oval(p, x, py, r * .75, r * .75, '#c4f5ffbf')
      else {
        p.drawImage(image, x - r, py - r, r * 2, r * 2)
        if (!low) oval(p, x - .37 * r, py - .42 * r, .225 * r, .149 * r, '#ffffffdc')
      }
      if (phase > .93 && !low) oval(p, x, py, r * (1 + 23 * (phase - .93)), r * .36, null, '#dcffffb0', 2)
    }
  }
  p.restore()
}
