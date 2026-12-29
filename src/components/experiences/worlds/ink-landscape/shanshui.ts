/**
 * How a Chinese ink landscape is put together, as plain numbers: where the brush goes, how wide, how much ink
 * and how much water it carries, and when. ink.ts lays these marks on wet paper; nothing here touches the screen.
 *
 * One dial runs through everything: `water`, 0 (a nearly dry brush) to 1 (a brush full of water).
 * Lengths are in CSS pixels of the paper; `unit` scales them so a phone and a desk get the same picture.
 */
export type Pt = { x: number; y: number }

/** One short piece of a brush stroke. `t` is the second at which the brush gets there. */
export type Dab = {
  a: Pt; b: Pt
  /** Half widths at both ends. */
  wa: number; wb: number
  /** Distance along the stroke at both ends, so the hairs of the brush run on from piece to piece. */
  sa: number; sb: number
  /** Which way is across, where two pieces meet. Without it: square to the piece. */
  na?: Pt; nb?: Pt
  /** A single press of the tip, rounded at both ends. */
  round?: boolean
  ink: number; water: number; dry: number; seed: number; t: number
}
/** One column of a wash: wet ink that runs down from a ridge and fades out. */
export type Fall = {
  a: Pt; b: Pt
  /** How far it runs down at both ends. */
  ha: number; hb: number
  /** 0 to 1: a range begins and ends gently. */
  oa: number; ob: number
  sa: number; sb: number
  ink: number; water: number
  /** 0 a flat pale shape, 1 folds and gullies. */
  relief: number
  /** How much of what is already on the paper it covers. */
  cover: number
  /** 1 stands on solid ground, 0 or nothing fades out at the foot. */
  foot?: number
  seed: number; t: number; run: number
}
export type Marks = { dabs: Dab[]; falls: Fall[] }

export const none = (): Marks => ({ dabs: [], falls: [] })
export const join = (...all: Marks[]): Marks => ({ dabs: all.flatMap(m => m.dabs), falls: all.flatMap(m => m.falls) })
export const later = (m: Marks, by: number): Marks => ({ dabs: m.dabs.map(d => ({ ...d, t: d.t + by })), falls: m.falls.map(f => ({ ...f, t: f.t + by })) })
export const endOf = (m: Marks) => Math.max(0, ...m.dabs.map(d => d.t), ...m.falls.map(f => f.t + f.run))

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** The same seed always paints the same picture. */
export function dice(seed: number) {
  let s = (Math.floor(seed) ^ 0x9e3779b9) >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const lattice = (i: number, seed: number) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v) }
function wave(x: number, seed: number) { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return mix(lattice(i, seed), lattice(i + 1, seed), k) }

export type Look = { ink: number; wet: number; dry: number; line: number; texture: number; relief: number; depth: number; near: number }
/** What the amount of water does to a brushful of ink. */
export function lookOf(water: number): Look {
  const w = clamp(water)
  return {
    ink: mix(1.15, .2, Math.pow(w, .62)),
    wet: mix(.03, 1, Math.pow(w, 1.15)),
    dry: 1 - smooth(.04, .62, w),
    /** The outline of the mountain, in half widths. */
    line: mix(1.7, 5, w),
    /** How many texture strokes (cun) go on the rock. */
    texture: Math.pow(1 - w, 1.5),
    relief: 1 - smooth(.35, .95, w) * .82,
    depth: mix(300, 190, w),
    near: 1 - w,
  }
}

/** Peaks and saddles added to the line a hand draws, so that a plain swipe still becomes a range of hills. */
export function lift(s: number, water: number, unit: number, seed: number) {
  const x = s / unit, near = 1 - water
  const big = Math.pow(wave(x / mix(120, 95, near), seed), 1.5) * mix(64, 88, near)
  const mid = Math.pow(1 - Math.abs(wave(x / 42, seed + 5) * 2 - 1), 1.6) * mix(9, 22, near)
  const small = wave(x / 11, seed + 9) * mix(1.5, 8, near)
  return smooth(0, 70, x) * (big + mid + small) * unit
}

/** Evenly spaced points along a path. */
export function walk(path: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = path.length ? [path[0]] : []
  let left = step
  for (let i = 1; i < path.length; i++) {
    let a = path[i - 1]
    const b = path[i]
    let d = Math.hypot(b.x - a.x, b.y - a.y)
    while (d >= left && d > 0) { a = { x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d }; out.push(a); d = Math.hypot(b.x - a.x, b.y - a.y); left = step }
    left -= d
  }
  return out
}

export type Brush = { ink: number; water: number; dry: number; seed: number; at: number; pace: number }
/** A brush stroke through points; `width` gives the half width at 0..1 along it. `pace` is px per second. */
export function stroke(points: readonly Pt[], width: (k: number) => number, brush: Brush): Dab[] {
  const out: Dab[] = [], reach = [0]
  for (let i = 1; i < points.length; i++) reach.push(reach[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  const all = reach[reach.length - 1] || 1
  const across = points.map((_, i): Pt => {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(points.length - 1, i + 1)], d = Math.hypot(q.x - p.x, q.y - p.y) || 1
    return { x: -(q.y - p.y) / d, y: (q.x - p.x) / d }
  })
  for (let i = 1; i < points.length; i++) out.push({
    a: points[i - 1], b: points[i], wa: width(reach[i - 1] / all), wb: width(reach[i] / all), sa: reach[i - 1], sb: reach[i], na: across[i - 1], nb: across[i],
    ink: brush.ink, water: brush.water, dry: brush.dry, seed: brush.seed, t: brush.at + reach[i - 1] / brush.pace,
  })
  return out
}
/** Presses in, thins out to a point. */
const nail = (w: number) => (k: number) => w * (k < .16 ? .45 + k * 3.4 : Math.pow(1 - (k - .16) / .84, .75) + .04)
const belly = (w: number) => (k: number) => w * (.25 + .85 * Math.sin(Math.PI * clamp(k * .92 + .06)))
const even = (w: number) => () => w

function dot(x: number, y: number, r: number, long: number, tilt: number, brush: Brush): Dab {
  const dx = Math.cos(tilt) * long / 2, dy = Math.sin(tilt) * long / 2
  return { a: { x: x - dx, y: y - dy }, b: { x: x + dx, y: y + dy }, wa: r * .8, wb: r, sa: 0, sb: long, round: true, ink: brush.ink, water: brush.water, dry: brush.dry, seed: brush.seed, t: brush.at }
}

/** A point of a ridge: how far along, how high above where the hand began, how strongly it is painted. */
export type Crest = Pt & { s: number; up: number; on: number }

/** The outline and the wash under it, for two neighbouring points of a ridge. `ground` is where a whole mountain stands; without it the foot fades into mist. */
export function ridgePiece(a: Crest, b: Crest, water: number, depth: number, unit: number, seed: number, t: number, ground?: number): Marks {
  const look = lookOf(water), hand = (s: number) => .55 + .75 * wave(s / unit / 34, seed + 3)
  const deep = (p: Crest) => ground === undefined ? (depth * (.8 + .4 * wave(p.s / unit / 90, seed + 7)) + p.up * .7) * mix(.35, 1, p.on) : Math.max(4, ground - p.y)
  return {
    dabs: [{ a, b, wa: look.line * unit * hand(a.s), wb: look.line * unit * hand(b.s), sa: a.s, sb: b.s, ink: look.ink * mix(1, .8, water), water: look.wet * .5, dry: look.dry * .75, seed, t }],
    falls: [{ a, b, ha: deep(a), hb: deep(b), oa: a.on, ob: b.on, sa: a.s, sb: b.s, ink: mix(.24, .2, water), water: Math.max(.22, look.wet), relief: look.relief, cover: mix(.96, .25, smooth(.1, .8, water)), foot: ground === undefined ? 0 : 1, seed, t, run: mix(1.1, 2.4, water) }],
  }
}

/** The rock itself: spurs run down from every peak and texture strokes hang off their shaded side. */
export function rock(ridge: readonly Crest[], water: number, deep: number, unit: number, seed: number, at: number, spread = 2.4, ground?: number): Marks {
  const roll = dice(seed * 7919 + 11), look = lookOf(water), out = none()
  if (ridge.length < 6 || look.texture < .02) return out
  const first = ridge[0].x, wide = Math.max(1, Math.abs(ridge[ridge.length - 1].x - first)), step = 6 * unit
  const when = (x: number, v: number) => at + spread * (.62 * Math.abs(x - first) / wide + .38 * v) + roll() * .12
  const peaks = ridge.map((p, i) => ({ p, i, high: ridge.slice(Math.max(0, i - 5), i + 6).every(q => q.y >= p.y - .01) }))
  let last = -99
  for (const { p, i, high } of peaks) {
    const gap = (i - last) * step / unit
    if (!(high && gap > 22) && gap < 50) continue
    last = i
    const spurs = high ? 2 : 1, depth = ground === undefined ? deep : Math.max(20 * unit, ground - p.y)
    for (let n = 0; n < spurs; n++) {
      const side = high ? (n ? 1 : -1) : (roll() < .5 ? -1 : 1)
      let lean = side * mix(.12, .3, roll())
      const reach = depth * mix(.42, .86, roll()) * (high ? 1 : .7), pts: Pt[] = [{ x: p.x, y: p.y + unit }]
      let { x, y } = p, gone = 0
      while (gone < reach) {
        lean = clamp(lean + side * .035 + (roll() - .5) * .5, -1.15, 1.15) * .97
        x += Math.sin(lean) * step; y += Math.cos(lean) * step; gone += step
        pts.push({ x, y })
      }
      const fade = (v: number) => ground === undefined ? Math.pow(clamp(1 - v), .9) : 1 - .25 * v
      // The spur's own edge, broken here and there.
      let run: Pt[] = []
      const flush = () => { if (run.length > 2) out.dabs.push(...stroke(run, nail(mix(1.1, 2, roll()) * unit), { ink: look.ink * mix(.5, .95, roll()) * fade((run[0].y - p.y) / depth), water: look.wet * .3, dry: clamp(look.dry * mix(.55, 1, roll())), seed: roll() * 99, at: when(run[0].x, (run[0].y - p.y) / depth), pace: 420 * unit })); run = [] }
      for (const q of pts) { run.push(q); if (roll() < .13) flush() }
      flush()
      // Shade the side away from the light with a soft grey, then texture strokes.
      const shade = pts.filter((_, k) => k % 2 === 0).map(q => ({ x: q.x + side * 9 * unit, y: q.y + 4 * unit }))
      if (shade.length > 2) out.dabs.push(...stroke(shade, k => mix(5, 15, k) * unit, { ink: .13 * mix(.6, 1.2, roll()), water: .4, dry: .1, seed: roll() * 99, at: when(p.x, .1), pace: 300 * unit }))
      const count = Math.round(pts.length * mix(1.1, 3.4, look.texture))
      for (let c = 0; c < count; c++) {
        const k = Math.pow(roll(), 1.15), at0 = pts[Math.min(pts.length - 1, Math.floor(k * pts.length))], v = (at0.y - p.y) / depth
        if (roll() > fade(v) + .12) continue
        const long = mix(12, 46, Math.pow(roll(), 1.4)) * unit, off = side * roll() * roll() * 26 * unit
        let bend = side * mix(.05, .62, roll())
        let qx = at0.x + off, qy = at0.y + Math.abs(off) * .5
        const pts2: Pt[] = [{ x: qx, y: qy }]
        for (let d = 0; d < long; d += 5 * unit) { bend += side * .06 + (roll() - .5) * .22; qx += Math.sin(bend) * 5 * unit; qy += Math.cos(bend) * 5 * unit; pts2.push({ x: qx, y: qy }) }
        const axe = roll() < .22
        out.dabs.push(...stroke(axe ? pts2.slice(0, 4) : pts2, nail((axe ? mix(3, 7.5, roll()) : mix(.5, 1.5, roll())) * unit), {
          ink: look.ink * (axe ? mix(.18, .5, roll()) : mix(.3, .95, roll())) * mix(1, .45, v), water: look.wet * .2, dry: clamp(look.dry * (axe ? mix(.75, 1.05, roll()) : mix(.35, .9, roll()))), seed: roll() * 99, at: when(at0.x, v) + .25, pace: 260 * unit }))
      }
    }
  }
  // Moss dots and small trees where the ridge is dark.
  for (let i = 2; i < ridge.length - 2; i++) {
    const p = ridge[i]
    if (roll() < .5 * look.texture) for (let n = 0; n < 3; n++) out.dabs.push(dot(p.x + (roll() - .5) * 11 * unit, p.y + (roll() - .15) * 7 * unit, mix(.7, 1.9, roll()) * unit, mix(1, 4, roll()) * unit, roll() * .5, { ink: look.ink * mix(.6, 1, roll()), water: .06, dry: .25, seed: roll() * 99, at: when(p.x, 1) + .2, pace: 1 }))
    if (roll() < .16 * look.texture) out.dabs.push(...shrub(p.x, p.y + unit, mix(9, 17, roll()) * unit, look.ink * mix(.6, 1, roll()), .1, roll() * 1e5, when(p.x, 1) + .3).dabs)
  }
  return out
}

/** A small tree far away: a stem and a few pressed dots. */
export function shrub(x: number, y: number, high: number, ink: number, water: number, seed: number, at: number): Marks {
  const roll = dice(seed), out = none(), lean = (roll() - .5) * .3
  out.dabs.push(...stroke([{ x, y }, { x: x + lean * high * .5, y: y - high * .5 }, { x: x + lean * high, y: y - high }], k => high * mix(.05, .025, k), { ink, water: water * .4, dry: .2, seed: roll() * 99, at, pace: high * 5 }))
  for (let i = 0; i < 11; i++) {
    const k = mix(.38, 1.08, i / 10), half = high * .34 * (1.15 - k * .8)
    out.dabs.push(dot(x + lean * high * k + (roll() - .5) * half * 2, y - high * k, high * mix(.05, .085, roll()), high * mix(.1, .26, roll()), (roll() - .5) * .3, { ink: ink * mix(.55, 1, roll()), water, dry: .15, seed: roll() * 99, at: at + .1 + i * .02, pace: 1 }))
  }
  return out
}

/** A pine: a bent trunk, level branches, needles in fans that open upwards. */
export function pine(x: number, y: number, high: number, water: number, seed: number, at: number, lean = .35): Marks {
  const roll = dice(seed), look = lookOf(water), out = none(), n = 13, trunk: Pt[] = []
  const swing = lean * high
  for (let i = 0; i <= n; i++) { const k = i / n; trunk.push({ x: x + swing * (Math.sin(k * 2.5) * .62 + k * k * .25) + (roll() - .5) * high * .028, y: y - high * (k * .97 - Math.sin(k * 3.1) * .02) }) }
  const thick = high * .036, brush = (ink: number, dry: number, t: number): Brush => ({ ink: look.ink * ink, water: look.wet * .4, dry: clamp(look.dry * dry), seed: roll() * 99, at: at + t, pace: high * 1.5 })
  // Two dark edges and a pale middle make it round.
  const side = (d: number) => trunk.map((p, i) => ({ x: p.x + d * thick * (1 - i / n * .75), y: p.y }))
  out.dabs.push(...stroke(trunk, k => thick * (1.05 - k * .78), { ...brush(.3, .55, 0), water: .12 }))
  out.dabs.push(...stroke(side(-.85), k => thick * .3 * (1.2 - k * .7), brush(.95, .7, .05)), ...stroke(side(.85), k => thick * .22 * (1.2 - k * .7), brush(.85, .85, .1)))
  for (let i = 0; i < 26; i++) { const k = Math.pow(roll(), .9) * .8, p = trunk[Math.floor(k * n)]; out.dabs.push(dot(p.x + (roll() - .5) * thick * 1.2, p.y - roll() * high / n, thick * .1, thick * mix(.3, .9, roll()), roll() * 3, brush(.7, .5, .2 + k * .4))) }
  const fan = (cx: number, cy: number, r: number, t: number) => {
    const needles = Math.round(mix(13, 20, roll())), open = mix(1.25, 1.55, roll()), tilt = (roll() - .5) * .5
    for (let i = 0; i < needles; i++) {
      const a = -Math.PI / 2 + tilt + mix(-open, open, (i + roll() * .6) / needles), l = r * mix(.75, 1.05, roll())
      out.dabs.push(...stroke([{ x: cx, y: cy }, { x: cx + Math.cos(a) * l * .55, y: cy + Math.sin(a) * l * .55 }, { x: cx + Math.cos(a) * l, y: cy + Math.sin(a) * l + l * .05 }], k => Math.max(.32, high * .0034) * (1.25 - k * .95), { ...brush(mix(.6, 1, roll()), .25, t), pace: r * 14 }))
    }
    if (water < .7) out.dabs.push(dot(cx, cy - r * .3, r * .42, r * .7, 0, { ink: .16, water: .3, dry: 0, seed: roll() * 99, at: at + t + .2, pace: 1 }))
  }
  const levels = 7
  for (let i = 0; i < levels; i++) {
    const k = mix(.42, .99, i / (levels - 1)), p = trunk[Math.min(n, Math.round(k * n))], dir = i % 2 ? 1 : -1
    const long = high * mix(.44, .13, (k - .42) / .57) * mix(.75, 1.15, roll()) * (Math.sign(lean) === dir ? 1.15 : .8), pts: Pt[] = [p]
    let a = dir > 0 ? .12 : Math.PI - .12
    for (let d = 1; d <= 6; d++) { a += (roll() - .5) * .75 - (d === 1 ? 0 : dir * .04); const q = pts[pts.length - 1]; pts.push({ x: q.x + Math.cos(a) * long / 6, y: q.y + Math.sin(a) * long / 6 * .7 - high * .004 }) }
    const t = .35 + i * .16
    out.dabs.push(...stroke(pts, w => thick * mix(.42, .1, w), brush(.95, .5, t)))
    const r = high * mix(.088, .066, k)
    for (let d = 2; d <= 6; d++) for (let m = 0; m < 2; m++) fan(pts[d].x + (roll() - .5) * r * 1.1, pts[d].y - (m ? r * .62 * roll() : 0), r * mix(.8, 1.1, roll()), t + d * .05)
  }
  const top = trunk[n]
  for (let m = 0; m < 4; m++) fan(top.x + (m - 1.5) * high * .055, top.y + Math.abs(m - 1.5) * high * .02, high * .066, 1.5)
  return out
}

/** A small boat with a mat roof and someone sitting at the stern. */
export function boat(x: number, y: number, long: number, water: number, seed: number, at: number, dir = 1): Marks {
  const roll = dice(seed), look = lookOf(water), out = none(), L = long, p = (dx: number, dy: number): Pt => ({ x: x + dx * L * dir, y: y + dy * L })
  const b = (ink: number, dry: number, t: number): Brush => ({ ink: look.ink * ink, water: look.wet * .3, dry: clamp(look.dry * dry), seed: roll() * 99, at: at + t, pace: L * 3 })
  out.dabs.push(...stroke([p(-.52, -.075), p(-.36, -.012), p(-.1, .022), p(.16, .02), p(.4, -.02), p(.56, -.1)], k => L * .019 * (.5 + Math.sin(k * 3.1) * .95), b(1, .35, 0)))
  out.dabs.push(...stroke([p(-.5, -.085), p(-.2, -.04), p(.2, -.042), p(.55, -.11)], even(L * .006), b(.9, .3, .1)))
  out.dabs.push(...stroke([p(-.2, -.05), p(-.16, -.15), p(-.03, -.185), p(.1, -.15), p(.14, -.05)], even(L * .008), b(.95, .3, .2)))
  for (let i = 0; i < 6; i++) { const k = -.15 + i * .048; out.dabs.push(...stroke([p(k, -.055), p(k + .012, -.16 + Math.abs(i - 2.5) * .012)], even(L * .011), b(.42, .7, .25 + i * .02))) }
  out.dabs.push(...stroke([p(.29, -.06), p(.295, -.12), p(.3, -.165)], k => L * mix(.024, .012, k), b(.8, .3, .4)), ...stroke([p(.245, -.165), p(.3, -.19), p(.355, -.165)], belly(L * .012), b(1, .2, .5)))
  out.dabs.push(...stroke([p(.2, -.32), p(.36, -.06), p(.47, .12)], even(L * .0055), b(.9, .2, .55)))
  for (let i = 0; i < 4; i++) out.dabs.push(...stroke([p(-.4 + roll() * .15, .07 + i * .032), p(0, .078 + i * .032), p(.3 + roll() * .2, .07 + i * .032)], belly(L * .006), { ink: .16, water: .12, dry: .35, seed: roll() * 99, at: at + .6, pace: L * 3 }))
  return out
}

/** A few birds going the same way. */
export function birds(x: number, y: number, size: number, water: number, seed: number, at: number, count = 5): Marks {
  const roll = dice(seed), look = lookOf(Math.min(.55, water)), out = none()
  for (let i = 0; i < count; i++) {
    const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1), cx = x + Math.abs(row) * size * 1.7 + roll() * size * .5, cy = y + row * size * .72 + roll() * size * .4, r = size * mix(.72, 1, roll()), up = mix(.28, .5, roll())
    const b: Brush = { ink: look.ink * .85, water: .05, dry: .15, seed: roll() * 99, at: at + i * .09, pace: size * 9 }
    out.dabs.push(...stroke([{ x: cx - r, y: cy - r * up * .7 }, { x: cx - r * .45, y: cy - r * up }, { x: cx, y: cy }], nail(size * .085), b), ...stroke([{ x: cx + r * .95, y: cy - r * up * .55 }, { x: cx + r * .4, y: cy - r * up * .95 }, { x: cx, y: cy }], nail(size * .075), b))
  }
  return out
}

/** Long pale strokes for still water. */
export function ripples(x: number, y: number, wide: number, unit: number, seed: number, at: number, rows = 5): Marks {
  const roll = dice(seed), out = none()
  for (let i = 0; i < rows; i++) {
    const long = wide * mix(.25, .8, roll()), x0 = x + (roll() - .5) * wide * .7 - long / 2, y0 = y + i * mix(9, 15, roll()) * unit, pts: Pt[] = []
    for (let k = 0; k <= 6; k++) pts.push({ x: x0 + long * k / 6, y: y0 + Math.sin(k * 1.3 + i) * unit })
    out.dabs.push(...stroke(pts, belly(mix(.6, 1.5, roll()) * unit), { ink: mix(.1, .22, roll()), water: .1, dry: mix(.3, .7, roll()), seed: roll() * 99, at: at + i * .1, pace: 700 * unit }))
  }
  return out
}

/** A hand-drawn line turned into a ridge with peaks. Points run left to right or right to left, as drawn. */
export function ridgeOf(path: readonly Pt[], water: number, unit: number, seed: number, done = true): Crest[] {
  const step = 6 * unit, out = walk(path, step).map((p, i): Crest => { const y = p.y - lift(i * step, water, unit, seed); return { x: p.x, y, s: i * step, up: Math.max(0, path[0].y - y), on: smooth(-12, 110, i * 6) } })
  if (!done || out.length < 3) return out
  // The hand stops anywhere; the hill still has to come down.
  const end = out[out.length - 1], base = path[path.length - 1].y, dir = Math.sign(end.x - out[Math.max(0, out.length - 6)].x) || 1, fall = base - end.y, n = Math.ceil(Math.max(20, fall / unit * 1.1) / 6)
  for (let i = 1; i <= n; i++) { const k = i / n; out.push({ x: end.x + dir * step * i * .8, y: end.y + fall * (k * .55 + k * k * .45) + (wave(i * .7, seed + 21) - .5) * 5 * unit, s: end.s + i * step, up: Math.max(0, end.up - fall * k), on: end.on * (1 - smooth(0, 1, k)) }) }
  return out
}

/** A whole mountain from one swipe. */
export function mountain(path: readonly Pt[], water: number, unit: number, seed: number, at: number, pace = 900, depth = lookOf(water).depth * unit, ground?: number): Marks {
  const ridge = ridgeOf(path, water, unit, seed), pieces: Marks[] = []
  for (let i = 1; i < ridge.length; i++) pieces.push(ridgePiece(ridge[i - 1], ridge[i], water, depth, unit, seed, at + ridge[i - 1].s / (pace * unit), ground))
  const drawn = (ridge.length ? ridge[ridge.length - 1].s : 0) / (pace * unit)
  return join(...pieces, rock(ridge, water, depth, unit, seed, at + drawn * .5, 2.4, ground))
}

export type Paper = { width: number; height: number }
/** Sizes follow the area of the paper: 1 on a paper of a million square pixels. */
export const unitOf = ({ width, height }: Paper) => Math.sqrt(width * height) / 1000

/** What a stroke of the visitor's becomes: across is a mountain, upright is a pine, a tap is a boat or birds. */
export type Kind = 'mountain' | 'pine' | 'boat' | 'birds'
export function kindOf(path: readonly Pt[], paper: Paper): Kind {
  const xs = path.map(p => p.x), ys = path.map(p => p.y), wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys)
  if (Math.hypot(wide, high) < 14) return path[0].y < paper.height * .45 ? 'birds' : 'boat'
  return high > wide * 1.35 ? 'pine' : 'mountain'
}

const at = (paper: Paper, ...points: [number, number][]): Pt[] => points.map(([x, y]) => ({ x: x * paper.width, y: y * paper.height }))
export const isTall = (paper: Paper) => paper.width < paper.height * .9

/** The picture on the opening page: three distances, one river. */
export function opening(paper: Paper): Marks {
  const u = unitOf(paper), { width: w, height: h } = paper
  if (isTall(paper)) return join(
    mountain(at(paper, [-.04, .47], [.5, .45], [1.06, .47]), 1, u, 3, 0, 1000, h * .14),
    mountain(at(paper, [.34, .54], [.7, .5], [1.06, .53]), .8, u, 8, .9, 1000, h * .15),
    mountain(at(paper, [-.05, .66], [.16, .655], [.34, .672]), .62, u, 21, 1.7, 900, h * .05),
    mountain(at(paper, [1.08, .69], [.8, .72], [.5, .8]), .05, u, 5, 2.4, 800, h * .24),
    pine(w * .7, h * .765, h * .27, .05, 12, 3.6, -.5),
    boat(w * .27, h * .755, 74 * u * 1.6, .1, 4, 4.6),
    ripples(w * .3, h * .74, w * .6, u, 2, 4.2, 4),
    birds(w * .28, h * .4, 13 * u, .3, 5, 5.4, 4),
  )
  return join(
    mountain(at(paper, [.3, .47], [.6, .43], [1.04, .45]), 1, u, 3, 0, 1100, h * .2),
    mountain(at(paper, [.56, .53], [.78, .49], [1.05, .52]), .8, u, 8, .9, 1000, h * .22),
    mountain(at(paper, [-.03, .66], [.12, .65], [.3, .675]), .7, u, 21, 1.6, 900, h * .06),
    mountain(at(paper, [1.05, .62], [.88, .66], [.66, .82]), .05, u, 5, 2.4, 800, h * .4),
    pine(w * .775, h * .77, h * .4, .05, 12, 3.6, -.5),
    boat(w * .4, h * .76, 120 * u, .1, 4, 4.6),
    ripples(w * .42, h * .74, w * .42, u, 2, 4.2, 6),
    birds(w * .5, h * .27, 13 * u, .3, 5, 5.4, 5),
  )
}

/** One thing the visitor painted: points as shares of the paper, so it fits any screen. */
export type Deed = { path: Pt[]; water: number; seed: number }
const DIGITS = 36, FULL = DIGITS * DIGITS - 1
const two = (v: number) => Math.round(clamp(v) * FULL).toString(DIGITS).padStart(2, '0')
/** Short enough for a link: water, seed, and up to nine points of the path. */
export function packDeed({ path, water, seed }: Deed): string {
  const reach = [0]
  for (let i = 1; i < path.length; i++) reach.push(reach[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y))
  const all = reach[reach.length - 1], n = all < .005 ? 1 : Math.min(9, Math.max(2, path.length))
  let i = 1, out = Math.round(clamp(water) * (DIGITS - 1)).toString(DIGITS) + (seed % (FULL + 1)).toString(DIGITS).padStart(2, '0')
  for (let k = 0; k < n; k++) {
    const want = n === 1 ? 0 : all * k / (n - 1)
    while (i < path.length - 1 && reach[i] < want) i++
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i)], gap = reach[Math.min(path.length - 1, i)] - reach[i - 1], t = n === 1 || !gap ? 0 : clamp((want - reach[i - 1]) / gap)
    out += two((mix(a.x, b.x, t) + .1) / 1.2) + two((mix(a.y, b.y, t) + .1) / 1.2)
  }
  return out
}
/** Null for anything that is not a stroke: links come from strangers. */
export function unpackDeed(text: string | undefined): Deed | null {
  if (!text || !/^[0-9a-z]{7,39}$/.test(text) || (text.length - 3) % 4) return null
  const path: Pt[] = [], read = (from: number) => parseInt(text.slice(from, from + 2), DIGITS) / FULL * 1.2 - .1
  for (let i = 3; i < text.length; i += 4) path.push({ x: read(i), y: read(i + 2) })
  return { path, water: parseInt(text[0], DIGITS) / (DIGITS - 1), seed: parseInt(text.slice(1, 3), DIGITS) }
}
