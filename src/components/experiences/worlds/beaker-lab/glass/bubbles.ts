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

export function bubbles(p: Pen, v: View, sprite: Layer) {
  const { cup, low, quiet, y } = v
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
