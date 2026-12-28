import { type Pen, type View, clamp, mix, noise, oval, smooth, tau } from './draw'
import { plumeCenter, type Plume } from './snow'
import { pigment } from './materials'

/**
 * A projected 3D vortex ring. Tracers curl radially and descend with the plume.
 * We accumulate optical depth rather than white circles, so a second drop can
 * scatter more light without burning a flat hole in the first. All coordinates
 * come from absolute impact age, including the fine advected eddies.
 */
const size = 128
const mask = size - 1
function eddies() {
  const tile = new Float32Array(size * size)
  for (let cells = 4; cells <= 64; cells *= 2) {
    const sample = (x: number, y: number) => noise(cells * 7341 + (y % cells) * cells + x % cells) * 2 - 1
    const strength = (4 / cells) ** .75
    for (let i = 0; i < tile.length; i++) {
      const x = (i & mask) * cells / size
      const y = (i >> 7) * cells / size
      const u = Math.floor(x)
      const v = Math.floor(y)
      const a = smooth(u, u + 1, x)
      const b = smooth(v, v + 1, y)
      tile[i] += strength * mix(
        mix(sample(u, v), sample(u + 1, v), a),
        mix(sample(u, v + 1), sample(u + 1, v + 1), a), b,
      )
    }
  }
  return tile
}

function warp(tile: Float32Array, x: number, y: number) {
  const u = Math.floor(x), v = Math.floor(y)
  const a = u & mask, b = (u + 1) & mask
  const r = (v & mask) * size, s = ((v + 1) & mask) * size
  return mix(mix(tile[r + a], tile[r + b], x - u), mix(tile[s + a], tile[s + b], x - u), y - v)
}

class Density {
  readonly image = document.createElement('canvas')
  readonly d: Float32Array
  readonly z: Float32Array
  last?: View
  readonly g: Pen
  readonly pixels: ImageData
  readonly k: number
  readonly h: number
  x0 = Infinity
  x1 = -Infinity
  y0 = Infinity
  y1 = -Infinity

  constructor(readonly w: number) {
    this.h = Math.ceil(w * 1.2)
    this.k = w / 1000
    this.image.width = w
    this.image.height = this.h
    this.g = this.image.getContext('2d')!
    this.pixels = this.g.createImageData(w, this.h)
    this.d = new Float32Array(w * this.h)
    this.z = new Float32Array(w * this.h)
  }

  clear() {
    this.d.fill(0)
    this.z.fill(0)
    this.x0 = this.y0 = Infinity
    this.x1 = this.y1 = -Infinity
  }

  /** Compact, continuously differentiable kernel. Do not visit clear water. */
  scatter(x: number, y: number, radius: number, alpha: number, z = 0) {
    const { w, h, d, k } = this
    const u = (500 + x) * k, v = (100 + y) * k
    const r = Math.max(1.38, radius * k)
    const x0 = Math.max(0, Math.floor(u - r)), x1 = Math.min(w, Math.ceil(u + r))
    const y0 = Math.max(0, Math.floor(v - r)), y1 = Math.min(h, Math.ceil(v + r))
    this.x0 = Math.min(this.x0, x0)
    this.x1 = Math.max(this.x1, x1)
    this.y0 = Math.min(this.y0, y0)
    this.y1 = Math.max(this.y1, y1)
    const f = 1 / (r * r)
    const a = alpha * Math.min(1, (radius * k / r) ** 2)
    for (let j = y0; j < y1; j++) {
      const base = j * w
      const row = 1 - (v - j) * (v - j) * f
      if (row <= 0) continue
      const span = r * Math.sqrt(row)
      const end = Math.min(x1, Math.ceil(u + span))
      for (let i = Math.max(x0, Math.ceil(u - span)); i < end; i++) {
        const q = row - (u - i) * (u - i) * f
        const rho = q * q * q * a
        d[base + i] += rho
        this.z[base + i] += rho * z
      }
    }
  }

  light(v: View, tile: Float32Array) {
    const { k, w, h, d, pixels } = this
    const buffer = pixels.data
    const color = pigment(v.cup)
    const densityGain = color?.gain ?? (v.cup.reaction?.id === 'lime' ? 2 : 1)
    const pad = Math.ceil(54 * k)
    const left = Math.max(0, this.x0 - pad), right = Math.min(w, this.x1 + pad)
    const top = Math.max(0, this.y0 - pad), bottom = Math.min(h, this.y1 + pad)
    if (right <= left || bottom <= top) return
    const t = v.t
    const step = .25 / k
    for (let j = top; j < bottom; j++) {
      const q = j * step - t * 12.7
      for (let i = left; i < right; i++) {
        const off = 4 * (j * w + i)
        const u = i * step + t * 7.2
        const a = warp(tile, u, q)
        const b = warp(tile, q + 76, u + 31)
        const dx = i + a * k * 18
        const dy = j + b * k * 17
        const x = Math.floor(dx), y = Math.floor(dy)
        if (x <= 0 || y <= 0 || x >= w - 2 || y >= h - 2) {
          buffer[off + 3] = 0
          continue
        }
        const idx = y * w + x
        const depth = mix(
          mix(d[idx], d[idx + 1], dx - x),
          mix(d[idx + w], d[idx + w + 1], dx - x), dy - y,
        )
        if (depth <= .001) {
          buffer[off + 3] = 0
          continue
        }
        const roll = (d[idx + 1] - d[idx - 1] + d[idx + w] - d[idx - w]) / (1 + depth)
        const facing = this.z[idx] / (.25 + d[idx])
        const shadow = Math.log1p(.19 * depth + .31 * d[Math.max(idx - 4 * w - 3, 0)])
        const light = clamp(1.02 + .46 * roll + .15 * a + .19 * facing - .16 * shadow, .34, 1)
        const grain = v.low ? 0 : warp(tile, u * 2.64 + 11, q * 2.26 + 19)
        const opacity = 1 - Math.exp(-depth * densityGain * (1 + .21 * a + .24 * grain))
        if (color) {
          const f = clamp(light * .99 + grain * .13 - .085 * shadow)
          buffer[off] = mix(color.dark[0], color.bright[0], f)
          buffer[off + 1] = mix(color.dark[1], color.bright[1], f)
          buffer[off + 2] = mix(color.dark[2], color.bright[2], f)
        } else {
          buffer[off] = 81 + 174 * light + 14 * grain
          buffer[off + 1] = 139 + 116 * light + 7 * grain
          buffer[off + 2] = 185 + 70 * light
        }
        buffer[off + 3] = opacity * 252
      }
    }
    const width = right - left, height = bottom - top
    // Bilinear filtering can look just outside a sub-rectangle during close-ups.
    this.g.clearRect(0, 0, w, h)
    this.g.putImageData(pixels, 0, 0, left, top, width, height)
    this.last = v
  }

  reuse(v: View) {
    const old = this.last
    if (!old || old.t !== v.t || v.low !== old.low || v.quiet !== old.quiet || v.y !== old.y) return false
    const a = old.cup, b = v.cup
    return a.seed === b.seed && a.stir === b.stir && a.solid === b.solid &&
      a.reaction?.id === b.reaction?.id &&
      a.impacts.length === b.impacts.length && a.impacts.every((e, i) => {
        const f = b.impacts[i]
        return e.id === f.id && e.age === f.age && e.solid === f.solid && e.x === f.x
      })
  }

  draw(p: Pen, v: View) {
    p.drawImage(this.image, -500, -100 + v.y, 1000, this.h / this.k)
  }
}

function ring(field: Density, v: View, cloud: Plume) {
  const { seed, fall, t, width: r, power } = cloud
  const phase = noise(seed) * tau
  const body = smooth(.04, .42, t)
  const amp = v.quiet ? 0 : v.cup.stir * smooth(0, .2, t)
  const { x: offset, y: center } = plumeCenter(cloud)
  // As flocs disperse, transfer alternate samples to their neighbours. This
  // bounds the cost of long pours without introducing a visible cutoff.
  const sparse = v.low || cloud.e.solid < .004
  const bands = sparse ? 6 : 12
  const samples = sparse ? 34 : 60
  const thin = smooth(1.43, 2.36, t)
  const coarse = smooth(2.12, 3.24, t)
  const density = Math.min(2.3, power ** .78) * (507 / (bands * samples)) * (1 - .63 * smooth(1.2, 4, t))
  const roll = 2.66 + 6.04 * smooth(.06, 2.42, t)
  const growth = .031 * smooth(1.3, 3.3, t)
  for (let j = 0; j < bands; j++) {
    const weight = j % 2 ? 1 - thin : 1 + thin
    if (weight < .002) continue
    const u = (j + .42) / bands
    const layer = roll * u
    const radiusDecay = .61 * Math.exp(-u * 1.07)
    const liftDecay = .44 * Math.exp(-u * .77)
    const key = seed + j * 31
    const diffuse = noise(key + 8) * .42 + .77
    for (let i = 0; i < samples; i++) {
      const gain = weight * (i % 2 ? 1 - coarse : 1 + coarse)
      if (gain < .002) continue
      const a = i * tau / samples + phase + j * .36 + .46 * t
      const rough = .79 * Math.sin(a * 3 + phase + u * 2) + .33 * Math.sin(a * 7 - t * 1.33)
        + .16 * Math.cos(a * 13 + j * .8)
      const g = layer + .79 * rough + .42 * Math.sin(a * 2 + u * 1.62 + phase)
      const radial = r * (.76 - radiusDecay * Math.cos(g) + .12 * rough)
      const z = Math.sin(a) * radial
      const pull = Math.sin(a * 2 + phase + t * .81)
      const sy = center + r * (liftDecay * Math.sin(g) + .28 * rough + .144 * pull)
        + z * .183 + amp * Math.cos(a + v.t * 3.1) * 37
      const sx = offset + Math.cos(a) * radial + r * .16 * pull
        + amp * (110 * Math.sin(z * .009 + v.t * 5.71 + sy * .012) + Math.cos(a) * 70)
      const jitter = noise(key + i * 503)
      const radius = 2.9 + r * diffuse * (.088 + .078 * jitter + growth)
      const value = density * (.171 + .184 * jitter) * (.56 + .44 * body) * (1 + z / r * .27)
      field.scatter(sx, sy, radius, value * gain, z / r)
      if (j % 4 === 0 && i % 6 === 0) {
        // Thin, softly scattering edge around the denser folded sheets.
        field.scatter(sx, sy, radius * 3.15, value * .317, z / r)
      }
    }
  }
  // Counter-rotating side vortices gather thin peripheral sheets and lift their
  // edges. Each strand tapers at both ends to avoid a hard ring silhouette.
  const lift = smooth(.06, 1.61, t) * (1 - smooth(1.45, 3.17, t))
  if (lift > .001) {
    const strands = sparse ? 4 : 9
    const points = sparse ? 21 : 40
    const value = 52 / (points * strands) * Math.min(1.65, power ** .81) * Math.sqrt(lift)
    const stronger = Math.sin(phase) < 0 ? 1 : -1
    for (let j = 0; j < strands; j++) {
      const side = j % 2 ? 1 : -1
      const k = seed + 37 * j
      const depth = noise(k + 1)
      const height = .27 + .51 * noise(k + 2) + (side === stronger ? .19 : 0)
      const reach = .57 + .49 * noise(k + 3)
      const spin = phase + t * .9 + depth * 3.1
      for (let i = 1; i < points; i++) {
        const q = i / points
        const phi = q * (4.34 + lift * 2.3) - .65 + 1.14 * depth + side * .49
        const extent = reach * (.46 + .74 * Math.sin(phi) * (1 - q * .49))
        const sy = center + r * (height * (.62 * Math.cos(phi) - .81) + .16 * Math.sin(spin + q * 10.6))
        const sx = offset + r * (side * extent + .28 * Math.cos(spin + q * 7)) + amp * 96 * Math.cos(v.t * 5 + sy * .014)
        const spread = Math.sin(q * Math.PI)
        field.scatter(sx, sy, 5 + r * (.053 + .097 * depth) * spread, value * spread, depth - .5)
      }
    }
  }
  // Remnants of the feeding jet thin out and detach at different times. Their
  // upper ends still point to the original impact, even after the pipette moves.
  const jet = 1 - smooth(.57, 2.38, t)
  if (jet > .002) {
    const strands = sparse ? 4 : 10
    const points = sparse ? 23 : 44
    const alpha = 57 / (points * strands) * Math.min(2, power ** .81) * jet
    for (let j = 0; j < strands; j++) {
      const k = seed + j * 881
      const side = j % 2 ? 1 : -1
      const depth = noise(k + 1)
      const start = Math.min(.93, smooth(.21, 2.1, t) * (.07 + 1.14 * noise(k + 2)))
      const twist = phase + depth * 3.6 + t * 1.4
      for (let i = 0; i < points; i++) {
        const q = i / points
        const u = mix(start, 1, q)
        const lace = .52 + depth * .42 + .19 * Math.sin(twist + u * 13.6)
        const reach = side * r * u * (1.2 - jet * .35) * lace
        const sy = mix(cloud.origin ?? 0, fall, u) + r * u * (.17 * Math.cos(u * 6 + twist) - .21)
        const sx = mix(cloud.e.x * 1000, offset, u) + reach * (.54 + .66 * Math.sin(twist + u * 4.8))
          + amp * 80 * u * Math.sin(v.t * 5 + sy * .014)
        const fade = smooth(0, .21, q) * (1 - smooth(.77, 1, q))
        field.scatter(sx, sy, 5 + 9 * lace + .045 * u * r, alpha * fade * (.21 + lace), depth - .5)
      }
    }
  }
}

function flakes(p: Pen, v: View, cloud: Plume) {
  const { seed, t, fall, width, power } = cloud
  const color = pigment(v.cup)
  const strength = smooth(.22, 1.9, t) * clamp(Math.sqrt(power * (color?.gain ?? 1)))
  if (strength < .014) return
  p.save()
  for (let i = 0; i < (v.low ? 29 : 78); i++) {
    const k = seed + i * 33
    const a = noise(k + 1)
    const z = noise(k + 3)
    const r = width * (.41 + a * 1.13)
    const phase = tau * noise(k) + .28 * t
    const x = cloud.x + r * Math.cos(phase) + Math.sin(t * 1.33 + z * tau) * width * .16
    const y = v.y + fall + (Math.sin(phase) * .72 - .28) * r + z * t * 33
    const size = (.74 + z * z * 2.84) * (color?.fleck ?? 1)
    p.globalAlpha = strength * (.22 + .71 * z)
    oval(p, x, y, size, size * .88, color?.edge ?? '#ffffff')
    if (color && !v.low && z > .56) {
      oval(p, x + size * .79, y + size * .56, size * .87, size * .64, color.body)
      oval(p, x - size * .23, y - size * .86, size * .58, size * .55, color.edge)
    }
  }
  p.restore()
}

export class Volume {
  private fields: Partial<Record<'A' | 'B', Density>> = {}
  private tile?: Float32Array
  draw(p: Pen, v: View, clouds: Plume[]) {
    if (!clouds.length) return
    const w = v.low ? 144 : Math.round(clamp(v.cup.width * .93, 254, 340))
    let field = this.fields[v.cup.id]
    if (!field || field.w !== w) {
      if (field) field.image.width = field.image.height = 1
      field = this.fields[v.cup.id] = new Density(w)
    }
    if (!field.reuse(v)) {
      field.clear()
      for (const cloud of clouds) ring(field, v, cloud)
      field.light(v, this.tile ??= eddies())
    }
    field.draw(p, v)
    for (const cloud of clouds) flakes(p, v, cloud)
  }
  dispose() {
    for (const field of Object.values(this.fields)) field.image.width = field.image.height = 1
    this.fields = {}
    this.tile = undefined
  }
}
