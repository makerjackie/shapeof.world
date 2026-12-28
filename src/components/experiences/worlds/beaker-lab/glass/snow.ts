import type { CupFrame, Impact, Point } from '../frame'
import type { Volume } from './volume'
import { pigment, sourceSite } from './materials'
import { type Pen, type View, clamp, down, glow, mix, noise, oval, smooth, tau } from './draw'

export interface Plume {
  e: Impact
  power: number
  origin?: number
  t: number
  width: number
  x: number
  fall: number
  seed: number
}

/** Optical allocation only. Never infer products from reagent names or particle counts. */
export function distribution(cup: CupFrame, depth: number) {
  const plumes: Plume[] = []
  const lime = cup.reaction?.id === 'lime'
  const material = pigment(cup)
  const added = cup.impacts.reduce((sum, e) => sum + Math.max(0, e.solid), 0)
  const scale = added > cup.solid ? cup.solid / added : 1
  let bed = Math.max(0, cup.solid - added)
  let haze = 0
  let clear = 0
  let drift = 0
  for (const e of cup.impacts) {
    const amount = Math.max(0, e.solid) * scale
    if (amount <= 0) continue
    const t = e.age
    const spread = 1 - Math.exp(-1.5 * t)
    const settled = smooth(3.1, 15, t)
    const diffused = smooth(1.11, 4.9, t)
    const local = amount * (1 - settled) * (1 - diffused)
    bed += amount * settled
    const suspended = amount * (1 - settled) * diffused
    haze += suspended
    clear += suspended * smooth(3.1, 14.7, t)
    drift += suspended * e.x * (1 - smooth(1.31, 6.5, t))
    if (local > 1e-8) {
      const origin = lime ? Math.max(0, depth - 102) : 0
      const fall = lime ? Math.max(0, origin - spread * Math.min(origin * .60, 233)) :
        Math.min(depth, (300 * spread + 21 * t) * (material?.descent ?? 1))
      plumes.push({
        e, t, fall, origin,
        seed: cup.seed + 941 * e.id,
        x: e.x * 1000 * (1 - .28 * smooth(.72, 4.9, t)),
        width: (6 + 108 * spread + t * 18) * clamp(.72 + Math.sqrt(amount / .03) * .28, .72, 1.42)
          * (material?.spread ?? (lime ? 1.23 : 1)),
        power: local / .0283,
      })
    }
  }
  // Successive stirs lift the same bed. Track the strongest lift and the
  // portion still high in the water separately so that neither the mass nor
  // the settling front jumps when a newer pulse overtakes the previous one.
  let resuspended = 0
  let upper = 0
  if (bed > 0) {
    const ages = cup.stirAges?.length ? cup.stirAges : [cup.stirAge]
    for (const age of ages) {
      if (age >= 10) break
      const lifted = bed * .86 * smooth(0, .46, age) * (1 - smooth(1.52, 10, age))
      resuspended = Math.max(resuspended, lifted)
      upper = Math.max(upper, lifted * (1 - smooth(2.1, 10, age)))
    }
  }
  clear += resuspended - upper
  haze += resuspended
  return { plumes, bed: bed - resuspended, haze, front: haze ? clear / haze : 0, drift: haze ? drift / haze : 0 }
}

export function plumeCenter(cloud: Plume) {
  const phase = noise(cloud.seed) * tau
  return {
    x: cloud.x + Math.sin(phase + cloud.t * 1.33) * cloud.width * .27,
    y: cloud.fall - cloud.width * .26,
  }
}

const layerHeight = (amount: number) => 5 + 45 * Math.log1p(6.1 * amount)

/** Share our optical centroid with the hit target and the microscope camera. */
export function cloudFocus(cup: CupFrame): Point {
  const k = cup.width / 1000
  const depth = Math.max(1, (cup.bottom - cup.surface) / k - 111)
  const id = cup.reaction?.id
  if (id === 'plate' || id === 'chalk' || id === 'oxygen') {
    return { x: cup.cx, y: cup.bottom - k * (id === 'plate' ? 283 : 207) }
  }
  if (id === 'lime' && cup.solid <= 1e-8) {
    const outlet = sourceSite(cup, 0)
    return { x: cup.cx + k * outlet.x, y: cup.bottom + k * outlet.y }
  }
  const { plumes, bed, haze, front, drift } = distribution(cup, depth)
  const convert = (x: number, y: number) => ({
    x: cup.cx + clamp(x, -416, 416) * k,
    y: cup.surface + clamp(y, 0, depth + 25) * k,
  })
  let main: Plume | undefined
  let best = 0
  for (const cloud of plumes) {
    const weight = cloud.power / (1 + cloud.t * .38)
    if (weight > best) {
      main = cloud
      best = weight
    }
  }
  const bulk = bed + haze
  const y = bulk > 0 ? mix(depth - layerHeight(bed) + 18, depth * (.60 + .33 * front), haze / bulk) : depth * .4
  if (!main) return convert(drift * 1000, y)
  const c = plumeCenter(main)
  const significance = bulk <= 0 ? 1 : smooth(.002, .089, main.power * .0283 / bulk)
  return convert(mix(drift * 1000, c.x, significance), mix(y, c.y, significance))
}

function sediment(p: Pen, v: View, quantity: number) {
  if (quantity < 1e-7) return
  const color = pigment(v.cup)
  const h = Math.min(-v.y - 85, layerHeight(quantity))
  if (h <= 0) return
  const level = -115 - h
  p.save()
  p.globalAlpha = 1 - Math.exp(-77 * quantity)
  const surface = (x: number) => level + 77 * Math.sqrt(Math.max(0, 1 - (x / 456) ** 2))
    + 4 * Math.sin(x * .026) + 2.7 * Math.sin(x * .077 + .8)
  p.beginPath()
  for (let x = -456; x <= 456; x += 4) p.lineTo(x, surface(x) - 10)
  p.lineTo(456, -17)
  p.lineTo(-456, -17)
  p.closePath()
  p.fillStyle = down(p, level, -37, [
    [0, color?.shade ?? '#a9bbae'], [.62, color?.body ?? '#fbfbf4'], [1, color?.shade ?? '#c6d1c7'],
  ])
  p.fill()
  oval(p, 0, level, 454, 76, down(p, level - 80, level + 78, [
    [0, color?.shade ?? '#6d877757'], [.54, color?.body ?? '#e6ece2b8'],
    [.92, color?.edge ?? '#ffffffd4'], [1, color?.body ?? '#eaefe4dc'],
  ]))
  // Speckled top surface of the settled bed, projected onto the same ellipse.
  for (let i = 0; i < (v.low ? 90 : 359); i++) {
    const key = v.cup.seed + i * 301
    const a = noise(key) * tau
    const distance = Math.sqrt(noise(key + 1))
    const x = 443 * distance * Math.cos(a)
    const y = level + 74 * distance * Math.sin(a)
    const size = .81 + 3.4 * noise(key + 2)
    oval(p, x, y, size * 1.4, size * .62, i % 4 ? (color?.edge ?? '#ffffff78') : (color?.shade ?? '#54705f4e'))
  }
  for (let i = 0; i < (v.low ? 95 : 351); i++) {
    const key = v.cup.seed + i * 93
    const x = 884 * (noise(key) - .5)
    const y = surface(x) - 10 * noise(key + 1) ** 3 + 4
    const size = .61 + 3.1 * noise(key + 2)
    oval(p, x, y, size * 1.36, size, i % 6 ? (color?.body ?? '#fdfdf7c4') : (color?.shade ?? '#8aa090a0'))
  }
  p.restore()
}

function suspension(p: Pen, v: View, amount: number, front: number, drift: number) {
  if (amount < 1e-7) return
  const { y, cup, low } = v
  const depth = Math.max(1, -y - 105)
  const color = pigment(cup)
  const strength = 1 - Math.exp(-(cup.reaction ? 32 : 11.8) * amount)
  const t = v.t
  p.save()
  p.globalAlpha = strength
  const height = depth * (1 - front * .86)
  const top = -105 - height
  const cx = 1000 * drift
  const center = -108 - height * .40
  p.beginPath()
  for (let x = -472; x <= 472; x += 8) {
    const bend = 7 * Math.sin(x * .017 + .43 * t) + 5.1 * Math.sin(x * .041 + t)
    p.lineTo(x, top + bend)
  }
  p.lineTo(472, 0)
  p.lineTo(-472, 0)
  p.closePath()
  p.clip()
  const mist = color ? color.body + 'c9' : undefined
  glow(p, cx - 125, center, 669, height * .72, mist ?? '#eef3e87a')
  glow(p, cx + 175, center + height * .21, 675, height * .58, mist ?? '#fafbf38e')
  glow(p, cx + 74, top + height * .75, 577, height * .57, mist ?? '#fafbf389')
  if (front > 0) {
    p.globalAlpha = strength * smooth(0, .19, front)
    glow(p, cx - 71, top + height * .32, 741, height * .373, mist ?? '#f4f6ec6b')
  }
  for (let i = 0; i < (low ? 123 : 421); i++) {
    const k = cup.seed + i * 329
    const r = noise(k + 1) ** 2
    const q = (noise(k + 2) + .039 * t * (1 + r)) % 1
    const z = noise(k + 4)
    const x = cx + (noise(k) - .5) * 798 + 32 * Math.sin(q * 5 + z * tau)
      + cup.stir * 137 * Math.sin(t * 6 + 4 * z + q * 3.5)
    const py = top + height * (.06 + .97 * q)
    p.globalAlpha = Math.sqrt(strength) * (.4 + .58 * z) * smooth(0, .19, q)
    const size = (1.38 + 3.6 * r) * (color?.fleck ?? 1)
    oval(p, x, py, size, size * .8, color?.edge ?? '#ffffff')
  }
  // Grains cling together and come down as flakes, rocking from side to side.
  if (!cup.reaction || color?.fleck == null || color.fleck <= 1) for (let i = 0; i < (low ? 26 : 84); i++) {
    const k = cup.seed + i * 613 + 77
    const r = noise(k + 1), near = noise(k + 4)
    const q = (noise(k + 2) + (.075 + .06 * r) * t) % 1
    const sway = Math.sin(t * (.9 + near) + k) * (14 + 16 * r)
    const x = clamp(cx + (noise(k) - .5) * 780 + sway, -440, 440), py = top + height * (.04 + 1.02 * q)
    const size = 3.4 + 5.2 * r * (.5 + near)
    p.globalAlpha = Math.sqrt(strength) * (.5 + .5 * near) * smooth(0, .12, q) * (1 - smooth(.94, 1, q))
    glow(p, x, py, size * 2.1, size * 1.7, (color?.edge ?? '#ffffff').slice(0, 7) + '66')
    for (let j = 0; j < 4; j++) oval(p, x + (noise(k + 10 + j) - .5) * size * 1.7, py + (noise(k + 20 + j) - .5) * size * 1.2, size * (.34 + .3 * noise(k + 30 + j)), size * .3, color?.edge ?? '#ffffff')
  }
  p.restore()
}

export function snow(p: Pen, v: View, volume: Volume) {
  if (!(v.cup.solid > 1e-8)) return
  const { plumes, bed, haze, front, drift } = distribution(v.cup, Math.max(1, -v.y - 111))
  sediment(p, v, bed)
  suspension(p, v, haze, front, drift)
  volume.draw(p, v, plumes)
}
