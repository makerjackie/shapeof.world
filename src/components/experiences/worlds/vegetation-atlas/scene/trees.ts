/**
 * Trees grown from rules, one recipe per species, so each has the outline it has on Changbai Mountain: round lindens,
 * tall Korean pines with ragged tops, spires of spruce and fir, light larches, and the birches of the treeline, which
 * creep along the ground and all point away from the wind. Every leaf quad carries how much sun and sky reaches it, worked out once inside the crown.
 */
import { random } from './terrain'

export const SPECIES = ['linden', 'oak', 'birch', 'pine', 'spruce', 'fir', 'larch', 'erman', 'dwarf'] as const
export type Species = (typeof SPECIES)[number]
export const VARIANTS = 3
/** The picture of a creeping birch: half its width, where its root stands, its height and the height of the tree in it. */
export const DWARF = { half: 2.9, root: 2.05, high: 3.3, tall: 2.6 } as const

/** x y z · normal · long axis · width height · sun sky · hue · kind (0 leaves, 1 spray, 2 tuft, 3 flower) */
export const LEAF = 15
/** x y z · normal · colour · sun sky */
export const WOOD = 11

type V = [number, number, number]
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const unit = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export class Plant {
  leaves: number[] = []
  wood: number[] = []
  /** Top of the picture in metres; the picture is two thirds as wide as it is high. */
  frame = 1
  /** Half the width of the picture, where that is not a third of its height. */
  half?: number
  /** How much of the frame the plant's own height takes. */
  constructor(readonly tall: number, readonly rand: () => number) {}

  leaf(at: V, normal: V, along: V, w: number, h: number, hue: number, kind: number) {
    const n = unit(normal), t = unit(add(along, n, -(along[0] * n[0] + along[1] * n[1] + along[2] * n[2])))
    this.leaves.push(at[0], at[1], at[2], n[0], n[1], n[2], t[0], t[1], t[2], w, h, 1, 1, hue, kind)
  }
  sphere(): V { const { rand } = this, y = rand() * 2 - 1, a = rand() * 6.2832, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r] }

  /** A tapered limb through a few points. */
  limb(points: V[], r0: number, r1: number, colour: V, sides = 6) {
    const rings: V[][] = [], normals: V[][] = []
    for (let i = 0; i < points.length; i++) {
      const dir = unit(add(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)], -1))
      const side = unit(cross(dir, Math.abs(dir[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), up = cross(dir, side), r = mix(r0, r1, i / (points.length - 1))
      const ring: V[] = [], normal: V[] = []
      for (let k = 0; k < sides; k++) { const a = k / sides * 6.2832, n = add([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], up, Math.sin(a)); normal.push(n); ring.push(add(points[i], n, r)) }
      rings.push(ring); normals.push(normal)
    }
    const put = (i: number, k: number) => { const p = rings[i][k % sides], n = normals[i][k % sides]; this.wood.push(p[0], p[1], p[2], n[0], n[1], n[2], colour[0], colour[1], colour[2], 1, 1) }
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) { put(i, k); put(i, k + 1); put(i + 1, k); put(i + 1, k); put(i, k + 1); put(i + 1, k + 1) }
  }
  /** A limb that starts one way and bends to its end. */
  bough(from: V, to: V, lift: number, r0: number, r1: number, colour: V, sides = 5) {
    const middle: V = [mix(from[0], to[0], .5), mix(from[1], to[1], .5) + lift, mix(from[2], to[2], .5)], points: V[] = []
    for (let i = 0; i <= 5; i++) { const t = i / 5, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; points.push([from[0] * a + middle[0] * b + to[0] * c, from[1] * a + middle[1] * b + to[1] * c, from[2] * a + middle[2] * b + to[2] * c]) }
    this.limb(points, r0, r1, colour, sides)
    return points
  }

  /** A cushion of leaves around the end of a bough. */
  cushion(at: V, radius: number, flat: number, count: number, size: number, tone: number) {
    const { rand } = this
    for (let i = 0; i < count; i++) {
      const d = this.sphere(), r = Math.pow(rand(), .42)
      if (d[1] < -.25 && rand() < .72) continue
      const p: V = [at[0] + d[0] * r * radius, at[1] + d[1] * r * radius * flat, at[2] + d[2] * r * radius], w = this.sphere()
      this.leaf(p, [d[0] * .7 + w[0] * .75, d[1] * .7 + .45 + w[1] * .6, d[2] * .7 + w[2] * .75], this.sphere(), size * mix(.75, 1.3, rand()), size * mix(.6, 1, rand()), Math.min(1, Math.max(0, tone + (rand() - .5) * .7 + d[1] * .16)), 0)
    }
  }

  /** Lets the sun and the sky through the crown: counts the leaves in small boxes and marches out of them. */
  light(sun: V, dense: number) {
    const cell = Math.max(.12, this.tall / 46), n = 64, up = Math.ceil(this.frame / cell) + 2, grid = new Float32Array(n * n * up), { leaves, wood } = this
    const box = (x: number, y: number, z: number) => { const i = Math.floor(x / cell + n / 2), j = Math.floor(y / cell), k = Math.floor(z / cell + n / 2); return i < 0 || k < 0 || j < 0 || i >= n || k >= n || j >= up ? -1 : (j * n + k) * n + i }
    for (let i = 0; i < leaves.length; i += LEAF) { const b = box(leaves[i], leaves[i + 1], leaves[i + 2]); if (b >= 0) grid[b] += leaves[i + 9] * leaves[i + 10] }
    const area = dense / (cell * cell)
    const clear = (x: number, y: number, z: number, d: V, steps: number) => { let sum = 0; for (let s = 1; s <= steps; s++) { const t = cell * (s * 1.15 - .1), b = box(x + d[0] * t, y + d[1] * t, z + d[2] * t); if (b >= 0) sum += grid[b] } return Math.exp(-sum * area) }
    const skies: V[] = [[0, 1, 0], unit([.7, .7, .3]), unit([-.7, .7, .3]), unit([.1, .6, .8]), unit([0, .5, -.8])]
    const fill = (list: number[], stride: number, at: number) => {
      for (let i = 0; i < list.length; i += stride) {
        list[i + at] = clear(list[i], list[i + 1], list[i + 2], sun, 16)
        let sky = 0; for (const d of skies) sky += clear(list[i], list[i + 1], list[i + 2], d, 9)
        list[i + at + 1] = sky / skies.length
      }
    }
    fill(leaves, LEAF, 11); fill(wood, WOOD, 9)
    return this
  }
}

const BARK = { linden: [.085, .07, .055], oak: [.06, .048, .038], birch: [.62, .58, .52], pine: [.16, .085, .055], spruce: [.075, .06, .05], fir: [.1, .09, .08], larch: [.12, .08, .06], erman: [.6, .5, .4], dwarf: [.66, .57, .46] } satisfies Record<Species, V>

function broadleaf(kind: 'linden' | 'oak' | 'birch', rand: () => number, dense: number) {
  const tall = kind === 'birch' ? 20 : 24, p = new Plant(tall, rand), bark = BARK[kind], slim = kind === 'birch'
  p.frame = tall * 1.05
  const spread = kind === 'oak' ? 7.2 : kind === 'linden' ? 6.1 : 3.1, base = tall * (slim ? .34 : kind === 'oak' ? .24 : .2), lean: V = [(rand() - .5) * 1.6, 0, (rand() - .5) * 1.2]
  const stem = (y: number): V => [lean[0] * (y / tall) ** 1.6 + Math.sin(y * .32 + lean[0] * 9) * .16, y, lean[2] * (y / tall) ** 1.6]
  p.limb([0, .12, .25, .4, .6, .8, .94].map(t => stem(t * tall)), slim ? .19 : .4, .05, bark, 8)
  // The outline: a tall egg for the linden, a broad uneven dome for the oak, a slim column for the birch.
  const outline = (t: number) => kind === 'oak' ? Math.sqrt(Math.max(.02, 1 - ((t - .4) / .66) ** 2)) : kind === 'linden' ? Math.sin(Math.PI * Math.min(1, .2 + t * .8)) ** .6 : Math.sin(Math.PI * Math.min(1, .24 + t * .76)) ** .85
  // A few big lobes make each crown its own shape; the light falls between them.
  const lobes = Array.from({ length: 7 }, () => [rand() * 6.2832, rand(), mix(.72, 1.12, rand())]), lumps = slim ? 46 : 74
  for (let i = 0; i < lumps; i++) {
    const t = Math.min(1, (i + rand()) / lumps), y = mix(base, tall * .95, t), a = i * 2.39996 + rand() * .9
    let swell = .9
    for (const [la, lt, k] of lobes) { const near = Math.max(0, Math.cos(a - la)) ** 2 * Math.max(0, 1 - Math.abs(t - lt) * 2.6); swell = mix(swell, k, near) }
    const inner = rand() < .2, r = spread * outline(t) * swell * (inner ? .45 : mix(.78, .98, rand())), size = spread * (slim ? .3 : .27) * mix(.7, 1.3, rand())
    const from = stem(Math.max(tall * .16, y - r * mix(.45, .9, rand()))), end: V = [from[0] + Math.cos(a) * r, y + (rand() - .5) * .8, from[2] + Math.sin(a) * r]
    if (i % 3 === 0) p.bough(from, end, slim ? .8 : .5, .05 + .08 * (1 - t), .02, bark)
    p.cushion(end, size, slim ? 1.05 : .84, Math.round((slim ? 170 : 215) * dense * (inner ? .5 : 1)), slim ? .25 : .32, (kind === 'oak' ? .34 : .5) + (rand() - .5) * .34)
    if (slim) for (let k = 0; k < 15 * dense; k++) { const d = p.sphere(); p.leaf([end[0] + d[0] * size, end[1] - size * (.4 + rand() * .9), end[2] + d[2] * size], [d[0], .3, d[2]], [d[0] * .2, -1, d[2] * .2], .55, .15, rand(), 0) }
  }
  return p
}

function pine(rand: () => number, dense: number) {
  const tall = 30, p = new Plant(tall, rand), fork = rand() < .7
  p.frame = tall * 1.04
  const stem = (y: number): V => [Math.sin(y * .11 + 2) * .22, y, 0]
  p.limb([0, .15, .3, .5, .7, .86, fork ? .9 : .97].map(t => stem(t * tall)), .48, .1, BARK.pine, 8)
  // Long bare trunk, then heavy limbs that lift towards their ends, some far longer than others.
  const limbs = 38, heavy = rand() * 6.2832
  for (let i = 0; i < limbs; i++) {
    const t = Math.min(1, (i + rand() * .9) / limbs), y = mix(tall * .4, tall * .94, t), a = i * 2.39996 + rand() * 1.2
    const r = Math.max(.9, (1.7 + 2.9 * Math.sin(Math.PI * (.2 + t * .66))) * mix(.5, 1.18, rand()) * (1 + .22 * Math.cos(a - heavy))), from = stem(y - .4), end: V = [from[0] + Math.cos(a) * r, y + r * mix(.14, .5, t) * mix(.4, 1.3, rand()), Math.sin(a) * r]
    const line = p.bough(from, end, -.4, .11 * (1 - t * .5), .03, BARK.pine)
    for (let j = 2; j <= 5; j++) {
      const c = line[j], wide = (j === 5 ? 1.15 : .85) * mix(.75, 1.2, rand())
      for (let m = 0; m < 62 * dense; m++) { const d = p.sphere(), q = Math.cbrt(rand()) * wide; p.leaf([c[0] + d[0] * q, c[1] + d[1] * q * .55 + .12, c[2] + d[2] * q], [d[0] * .8, .5 + d[1] * .6, d[2] * .8], p.sphere(), .56, .56, Math.min(1, Math.max(0, .3 + rand() * .5 + d[1] * .22)), 2) }
    }
  }
  if (fork) for (const side of [-1, 1]) { const top: V = [side * mix(.8, 1.3, rand()), tall * mix(.93, 1, rand()), side * .3]; p.bough(stem(tall * .87), top, .7, .1, .03, BARK.pine); for (let m = 0; m < 130 * dense; m++) { const d = p.sphere(); p.leaf([top[0] + d[0] * .85, top[1] - .8 + d[1] * 1.1, top[2] + d[2] * .85], [d[0], .5, d[2]], p.sphere(), .54, .54, .3 + rand() * .6, 2) } }
  return p
}

/** Spruce, fir and larch: boughs all the way down a straight stem, each hung with twigs. */
function spire(kind: 'spruce' | 'fir' | 'larch', rand: () => number, dense: number) {
  const tall = kind === 'spruce' ? 27 : kind === 'fir' ? 22 : 25, p = new Plant(tall, rand), bark = BARK[kind]
  p.frame = tall * 1.03
  const wide = kind === 'spruce' ? 3.7 : kind === 'fir' ? 2.5 : 3.9, low = kind === 'larch' ? .24 : kind === 'fir' ? .05 : .08, count = kind === 'larch' ? 105 : kind === 'fir' ? 270 : 250
  p.limb([[0, 0, 0], [.05, tall * .4, 0], [0, tall * .8, .04], [0, tall, 0]], kind === 'fir' ? .22 : .32, .02, bark, 7)
  const thin = rand() * 6.28, gaps = Array.from({ length: 5 }, () => [rand(), rand() * 6.28])
  for (let i = 0; i < count; i++) {
    // More boughs low down, where they are longer.
    const t = 1 - Math.pow(1 - (i + rand()) / count, .62), y = tall * mix(low, .975, Math.min(1, Math.max(0, t + (kind === 'larch' ? (rand() - .5) * .07 : 0)))), a = i * 2.39996 + rand() * (kind === 'larch' ? 2.6 : .7)
    let reach = wide * (kind === 'fir' ? Math.pow(1 - t, .86) : kind === 'spruce' ? Math.pow(1 - t, .76) : Math.sin(Math.PI * Math.min(1, .3 + t * .7)) * .98) + .16
    reach *= mix(kind === 'larch' ? .4 : .62, 1.1, Math.sqrt(rand())) * (1 - .22 * Math.max(0, Math.cos(a - thin)))
    for (const [gt, ga] of gaps) if (Math.abs(gt - t) < .035 && Math.cos(a - ga) > .2) reach *= .55
    const r = reach, out: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-Math.sin(a), 0, Math.cos(a)]
    const rise = kind === 'spruce' ? mix(-.52, .5, t * t) : kind === 'fir' ? mix(-.26, .6, t * t) : mix(-.12, .5, t) + (rand() - .5) * .34, sway = (rand() - .5) * .25
    const at = (q: number): V => { const w = r * q; return [out[0] * w + side[0] * sway * w * q, y + rise * w + (kind === 'fir' ? 0 : .1 * w * q * q), out[2] * w + side[2] * sway * w * q] }
    if (r > .8) p.limb([at(0), at(.5), at(.96)], .028 + .012 * r, .01, bark, 3)
    const step = (kind === 'larch' ? .3 : .27) / Math.min(1.2, dense) / Math.max(.45, r)
    for (let q = .1 + rand() * step; q <= 1.03; q += step) {
      const c = at(q), half = r * (1.08 - q) * .46 + .24
      for (const s of [-1, 1]) {
        const w = Math.min(kind === 'spruce' ? 1.15 : .85, half * mix(.75, 1.3, rand())), hang = unit([side[0] * s * .8 + out[0] * mix(.3, .7, rand()), kind === 'spruce' ? mix(-1.1, -.35, rand()) : kind === 'fir' ? mix(-.3, .15, rand()) : mix(-.7, .1, rand()), side[2] * s * .8 + out[2] * mix(.3, .7, rand())])
        p.leaf(add(c, hang, w * .42), [out[0] * .3 + (rand() - .5) * .7, .9, out[2] * .3 + (rand() - .5) * .7], hang, w, kind === 'larch' ? .24 : .32, Math.min(1, rand() * .72 + q * .34), 1)
      }
    }
    p.leaf(at(.98), [out[0] * .3, .9, out[2] * .3 + (rand() - .5) * .4], [out[0], rise + .2, out[2]], .7, .28, .8, 1)
  }
  for (let i = 0; i < 9; i++) p.leaf([0, tall * (.955 + i * .005), 0], [Math.cos(i), .2, Math.sin(i)], [0, 1, 0], .7, .2, .7, 1)
  return p
}

/** Erman's birch. The lower the place in the row, the harder the wind has bent it. */
function erman(rand: () => number, dense: number, bent: number) {
  const tall = mix(9.5, 3.4, bent), p = new Plant(tall, rand), stems = bent > .7 ? 5 : bent > .3 ? 4 : 3, wide = mix(3.3, 2.9, bent)
  p.frame = Math.max(tall * 1.06, wide * 3.5)
  for (let i = 0; i < stems; i++) {
    const a = i / stems * 6.2832 + rand(), out = mix(.5, 1, rand()) * wide * .55, lean = -mix(.4, 1.1, bent)
    const knee: V = [Math.cos(a) * out * .8 + lean * .3, tall * mix(.3, .42, rand()), Math.sin(a) * out * .7], top: V = [Math.cos(a) * out + lean, tall * mix(.68, .92, rand()), Math.sin(a) * out]
    const line = p.bough([Math.cos(a) * .14, -.1, Math.sin(a) * .14], knee, mix(.1, -.5, bent), mix(.15, .085, bent), .085, BARK.erman, 7), up = p.bough(line[5], top, (rand() - .3) * .6, .085, .035, BARK.erman, 6)
    const ends: V[] = [top, up[3], up[4]]
    for (let k = 0; k < 7; k++) { const from = up[1 + k % 5], b = rand() * 6.2832, r = wide * mix(.24, .55, rand()), end: V = [from[0] + Math.cos(b) * r + lean * .22, Math.min(tall * .97, from[1] + mix(.1, .9, rand()) * tall * .13), from[2] + Math.sin(b) * r]; p.bough(from, end, .15, .04, .012, BARK.erman, 4); ends.push(end) }
    for (const end of ends) p.cushion(end, wide * mix(.26, .4, rand()), .58, 135 * dense, mix(.2, .15, bent), .45 + rand() * .3)
  }
  return p
}

/**
 * Erman's birch where trees give up. Snow and wind press the stems down: they leave the ground almost flat, creep away
 * from the wind and lift only at their ends, under a crown shaved into a wedge. Points to -x; its root is at DWARF.root.
 */
function dwarf(rand: () => number, dense: number, variant: number) {
  const p = new Plant(DWARF.tall, rand), high = [2.6, 2.15, 1.75][variant], long = [3.5, 4.1, 3.7][variant], stems = [4, 5, 5][variant], bark = BARK.dwarf
  p.frame = DWARF.high; p.half = DWARF.half
  // The wind cuts the crown low on its own side and lets it rise in the lee.
  const roof = (q: number) => high * mix(.34, 1, Math.min(1, Math.max(0, q * 1.35)) ** .8) * (1 - .3 * Math.max(0, q - .8) / .4)
  for (let i = 0; i < stems; i++) {
    const reach = long * mix(.66, 1, (i + rand() * .6) / stems), rise = mix(.55, .95, rand()), side = (i - (stems - 1) / 2) * .5 + (rand() - .5) * .3, wave = rand() * 6.28, points: V[] = []
    for (let k = 0; k <= 11; k++) {
      const t = k / 11, up = .3 * (1 - Math.exp(-7 * t)) + .06 * Math.sin(t * 8 + wave) * Math.min(1, t * 4) + .5 * Math.max(0, (t - .45) / .55) ** 1.5
      points.push([DWARF.root - reach * t - .08 * Math.sin(t * 11 + wave), high * up * rise - .06, side * t ** .7 * 1.5 + .12 * Math.sin(t * 9 + wave * 2)])
    }
    p.limb(points, mix(.085, .13, rand()), .03, bark, 7)
    const ends: V[] = [points[11]]
    for (let k = 0; k < 10; k++) {
      const from = points[4 + Math.min(7, Math.floor(k * .8))], q = (DWARF.root - from[0]) / long, go = mix(.45, 1.25, rand()), x = from[0] - go, top = roof(q + go / long)
      const end: V = [x, Math.max(from[1] + .12, top * mix(.6, .97, Math.sqrt(rand()))), from[2] + (rand() - .5) * 1.5]
      p.bough(from, end, -mix(.05, .42, rand()) * go, .026, .006, bark, 4); ends.push(end)
    }
    // Dead wood on the side the wind comes from.
    if (rand() < .7) { const from = points[2 + Math.floor(rand() * 2)], end: V = [from[0] - mix(.45, 1, rand()), from[1] + high * mix(.1, .26, rand()), from[2] + (rand() - .5) * .5]; p.bough(from, end, -.08, .018, .004, [.3, .27, .24], 3) }
    for (const end of ends) {
      const wide = mix(.26, .5, rand()), tone = .42 + rand() * .32
      for (let m = 0; m < 105 * dense; m++) {
        const d = p.sphere(), r = rand() ** .45, w = p.sphere()
        if (d[1] < -.2 && rand() < .75) continue
        // Leaves stream out behind the twig.
        const x = end[0] + d[0] * r * wide * 1.5 - .12, y = Math.min(high * 1.05, end[1] + d[1] * r * wide * .46)
        if (Math.abs(x) > DWARF.half - .12) continue
        p.leaf([x, y, end[2] + d[2] * r * wide], [d[0] * .5 + w[0] * .7, .6 + d[1] * .6 + w[1] * .5, d[2] * .6 + w[2] * .7], [-.6 + w[0], w[1] * .5, w[2]], mix(.13, .2, rand()), mix(.1, .15, rand()), Math.min(1, Math.max(0, tone + (rand() - .5) * .7 + d[1] * .2)), 0)
      }
    }
  }
  return p
}

export function grow(species: Species, variant: number, dense: number, sun: V): Plant {
  const rand = random(SPECIES.indexOf(species) * 977 + variant * 131 + 17)
  const p = species === 'pine' ? pine(rand, dense) : species === 'erman' ? erman(rand, dense, variant / 2) : species === 'dwarf' ? dwarf(rand, dense, variant)
    : species === 'spruce' || species === 'fir' || species === 'larch' ? spire(species, rand, dense) : broadleaf(species, rand, dense)
  return p.light(sun, species === 'spruce' || species === 'fir' ? .5 : species === 'pine' ? .55 : species === 'larch' ? .42 : .6)
}

/** Low plants, in the order they sit in their picture. */
/** Mats are drawn from a little above, the way a walker sees them. */
export const TIP = .42
export const LOW = ['fern', 'shrub', 'sedge', 'rhododendron', 'dryas', 'poppy', 'bilberry', 'cushion'] as const

export function growLow(kind: (typeof LOW)[number], dense: number, sun: V): Plant {
  const rand = random(LOW.indexOf(kind) * 733 + 5), p = new Plant(kind === 'shrub' ? 2 : 1, rand)
  p.frame = p.tall * 1.05
  const wide = p.frame * .31, k = p.tall
  if (kind === 'fern') for (let i = 0; i < 13; i++) {
    const a = i / 13 * 6.2832 + rand() * .5, r = wide * mix(.7, 1.05, rand()), high = mix(.55, .92, rand())
    for (let t = .1; t <= 1; t += .03 / dense) {
      const x = Math.cos(a) * r * t ** 1.25, z = Math.sin(a) * r * t ** 1.25, y = high * (1.62 * t - .92 * t * t * t), w = .2 * Math.sin(Math.PI * Math.min(1, .16 + t * .84)) + .015
      for (const s of [-1, 1]) p.leaf([x - Math.sin(a) * s * w * .5, y - .02, z + Math.cos(a) * s * w * .5], [Math.cos(a) * .5, .9, Math.sin(a) * .5], [-Math.sin(a) * s + Math.cos(a) * .5, -.25, Math.cos(a) * s + Math.sin(a) * .5], w * 1.15, .046, .35 + rand() * .6, 1)
    }
  }
  if (kind === 'shrub') for (let i = 0; i < 15; i++) {
    const a = i * 2.4, r = wide * Math.sqrt((i + .5) / 15) * .95, end: V = [Math.cos(a) * r, k * mix(.5, .92, rand()) * (1 - r * r * .55), Math.sin(a) * r]
    p.bough([Math.cos(a) * .05, 0, Math.sin(a) * .05], end, .1, .018, .006, [.09, .07, .05], 4)
    p.cushion(end, .27, .7, 95 * dense, .1, .45 + rand() * .3); p.cushion([end[0] * .7, end[1] * .6, end[2] * .7], .24, .7, 50 * dense, .1, .3)
  }
  if (kind === 'sedge') for (let i = 0; i < 230 * dense; i++) {
    const a = rand() * 6.2832, lean = Math.pow(rand(), .7) * .34, high = mix(.35, .96, rand()), r = rand() * .1
    for (let s = 0; s < 3; s++) { const t = (s + .5) / 3; p.leaf([Math.cos(a) * (r + lean * t * t), high * t * (1 - .12 * t), Math.sin(a) * (r + lean * t * t)], [Math.cos(a), .35, Math.sin(a)], [Math.cos(a) * lean * t * 2, high, Math.sin(a) * lean * t * 2], high * .42, .019, rand(), 4) }
  }
  if (kind === 'rhododendron') for (let i = 0; i < 34; i++) {
    const a = i * 2.4, r = wide * .74 * Math.sqrt((i + .5) / 34), y = .46 * (1 - (r / wide) ** 2 * 1.1) * mix(.7, 1.15, rand()) + .04, c: V = [Math.cos(a) * r, y, Math.sin(a) * r]
    for (let m = 0; m < 26 * dense; m++) { const b = rand() * 6.2832, q = .03 + rand() * .07; p.leaf([c[0] + Math.cos(b) * q, y - rand() * .16, c[2] + Math.sin(b) * q], [Math.cos(b) * .6, .8, Math.sin(b) * .6], [Math.cos(b), .15, Math.sin(b)], .1, .042, rand() * .8, 0) }
    if (i % 3 === 1) for (let m = 0; m < 8; m++) { const d = p.sphere(); p.leaf([c[0] + d[0] * .042, y + .03 + Math.abs(d[1]) * .035, c[2] + d[2] * .042], [d[0], Math.abs(d[1]) + .4, d[2]], p.sphere(), .036, .032, .3 + rand() * .7, 3) }
  }
  if (kind === 'dryas' || kind === 'bilberry' || kind === 'cushion') {
    for (let m = 0; m < 1250 * dense; m++) { const a = rand() * 6.2832, r = wide * 1.02 * Math.sqrt(rand()), y = (kind === 'bilberry' ? .34 : .17) * (1 - (r / wide) ** 2 * .8) * mix(.35, 1, rand()); const d = p.sphere(); p.leaf([Math.cos(a) * r, y, Math.sin(a) * r], [d[0], 1, d[2]], d, .062, .03, rand() * .9, 0) }
    if (kind !== 'bilberry') for (let i = 0; i < (kind === 'dryas' ? 13 : 24); i++) { const a = i * 2.4 + .4, r = wide * .92 * Math.sqrt((i + .5) / 24 * (kind === 'dryas' ? 1.8 : 1)), y = (kind === 'dryas' ? .24 : .15) * (1 - (r / wide) ** 2 * .7) + .05 + rand() * .05; if (kind === 'dryas') p.limb([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r, y, Math.sin(a) * r]], .005, .004, [.1, .12, .05], 3); for (let m = 0; m < 9; m++) { const b = m / 8 * 6.2832; p.leaf([Math.cos(a) * r + Math.cos(b) * .024, y, Math.sin(a) * r + Math.sin(b) * .024], [Math.cos(b) * .35 - .1, .8, Math.sin(b) * .35 + .5], [Math.cos(b), 0, Math.sin(b)], .044, .032, m === 8 ? 0 : kind === 'dryas' ? .55 : .2, 3) } }
  }
  if (kind === 'poppy') for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = wide * .82 * Math.sqrt((i + .5) / 9), top: V = [Math.cos(a) * r, mix(.55, .95, rand()), Math.sin(a) * r]
    p.bough([Math.cos(a) * r * .35, 0, Math.sin(a) * r * .35], top, .06, .006, .004, [.09, .13, .04], 3)
    for (let m = 0; m < 12; m++) { const b = m / 12 * 6.2832; p.leaf([top[0] + Math.cos(b) * .04, top[1] + .02, top[2] + Math.sin(b) * .04], [Math.cos(b) * .8, .5, Math.sin(b) * .8 + .3], [Math.cos(b), .5, Math.sin(b)], .078, .07, .9, 3) }
    for (let m = 0; m < 30 * dense; m++) { const b = rand() * 6.2832; p.leaf([Math.cos(a) * r * .35 + Math.cos(b) * .08, .05 + rand() * .13, Math.sin(a) * r * .35 + Math.sin(b) * .08], [Math.cos(b), .8, Math.sin(b)], [Math.cos(b), .6, Math.sin(b)], .11, .026, rand(), 0) }
  }
  return p.light(sun, .5)
}
