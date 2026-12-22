import { Kind, type Builder, type XYZ } from './builder'
import { SIGN, type SignId } from './signs'

/** Colours are those left on the silk: ash tile, raw timber, lime wash, mat, a little cinnabar and malachite. */
export const HUE = {
  tile: '#6d7a80', tileDark: '#56605f', ridge: '#4c4943', wood: '#76533a', old: '#5f4631', pale: '#a5815a', red: '#a5432b', plaster: '#ede4cd', lattice: '#ddc48f', mat: '#a98d58', thatch: '#a28a56',
  earth: '#c4a878', stone: '#a59a80', paper: '#c9a566', dark: '#33271c', blue: '#5e7378', green: '#6f8054', cloth: '#cbb98f', iron: '#46413a', inside: '#7c5b39', white: '#e6d9b8',
} as const
export type Lit = (x: number, y: number, z: number, r: number, k: number) => void

type RoofStyle = 'gable' | 'half' | 'hip'
export function roof(b: Builder, w: number, d: number, y: number, o: { rise?: number; over?: number; style?: RoofStyle; thatch?: boolean; tone?: string; grand?: boolean } = {}): void {
  const over = o.over ?? 0.85, D = d / 2 + over, rise = o.rise ?? d * 0.34 + 0.5, style = o.style ?? 'gable', X = w / 2 + (style === 'gable' ? 0.65 : over)
  const split = style === 'gable' ? 1 : style === 'half' ? 0.5 : 0, ridge = style === 'gable' ? X : style === 'half' ? w / 2 - d * 0.14 : w / 2 - d * 0.32
  const reach = (t: number) => t <= split ? ridge : ridge + (X - ridge) * (t - split) / (1 - split)
  const tall = (t: number, side: number) => y + rise * (0.62 * (1 - t) + 0.38 * (1 - t) ** 2.4) + (o.grand ? 0.5 : 0.22) * side ** 4 * t * t + 0.12 * side * side * (1 - t)
  const tone = o.thatch ? HUE.thatch : o.tone ?? HUE.tile, kind = o.thatch ? Kind.Mat : Kind.Tile, slope = Math.hypot(D, rise), nx = 12, nt = 6
  for (const s of [1, -1]) {
    b.ink(tone, kind)
    b.skin(nx, nt, (u, v) => { const t = 1 - v, x = (u * 2 - 1) * s * reach(t); return [x, tall(t, Math.abs(u * 2 - 1)), s * t * D] }, (u, v) => [(u - 0.5) * 2 * reach(1 - v) + 100, (1 - v) * slope + 100], (u, v) => 0.9 + 0.12 * v)
    b.ink(HUE.old, Kind.Wood, 0.62)
    b.skin(nx, 3, (u, v) => { const x = (u * 2 - 1) * s * reach(v); return [x, tall(v, Math.abs(u * 2 - 1)) - 0.17, s * v * D] }, (u, v) => [v * slope, (u - 0.5) * 2 * X])
    b.ink(HUE.ridge, Kind.Plain, 1.05); b.skin(nx, 1, (u, v) => { const x = (u * 2 - 1) * s * X; return [x, tall(1, Math.abs(u * 2 - 1)) - 0.17 * (1 - v), s * (D + 0.01)] })
  }
  const lift = o.thatch ? HUE.thatch : HUE.ridge
  b.ink(lift); b.tube(Array.from({ length: 7 }, (_, i): XYZ => { const u = i / 3 - 1; return [u * ridge, tall(0, Math.abs(u)) + 0.1, 0] }), o.grand ? 0.24 : 0.16, undefined, 5)
  if (style === 'gable') for (const s of [1, -1]) {
    b.ink(HUE.pale, Kind.Wood); for (const q of [1, -1]) b.skin(6, 1, (u, v) => [s * X, tall(u, 1) - 0.02 - v * 0.3, q * u * D], (u, v) => [u * slope, v * 0.27], () => 1)
    if (!o.thatch) { b.ink(HUE.ridge); for (const q of [1, -1]) b.tube(Array.from({ length: 5 }, (_, i): XYZ => [s * (X - 0.12), tall(i / 4, 1) + 0.05, q * i / 4 * D]), 0.09, undefined, 4) }
    b.ink(HUE.pale); b.box(s * X, tall(0, 1) - 0.62, 0, 0.06, 0.62, 0.24)
  } else {
    for (const s of [1, -1]) {
      b.ink(tone, kind)
      b.skin(8, 4, (u, v) => { const t = split + (1 - split) * (1 - v), z = -(u * 2 - 1) * s * t * D; return [s * reach(t), tall(t, Math.abs(u * 2 - 1)), z] }, (u, v) => [(u - 0.5) * 2 * D + 100, (1 - v) * (X - ridge) * 1.2 + 100])
      b.ink(HUE.old, Kind.Wood, 0.62); b.skin(8, 1, (u, v) => { const t = split + (1 - split) * v, z = -(u * 2 - 1) * s * t * D; return [s * reach(t), tall(t, Math.abs(u * 2 - 1)) - 0.17, z] })
      b.ink(HUE.ridge); b.skin(8, 1, (u, v) => [s * (X + 0.01), tall(1, Math.abs(u * 2 - 1)) - 0.17 * (1 - v), -(u * 2 - 1) * s * D])
      for (const q of [1, -1]) {
        b.ink(HUE.ridge); b.tube(Array.from({ length: 6 }, (_, i): XYZ => { const t = split + (1 - split) * i / 5; return [s * reach(t), tall(t, 1) + 0.08, q * t * D] }), o.grand ? 0.16 : 0.1, undefined, 5)
        if (split) b.tube(Array.from({ length: 4 }, (_, i): XYZ => { const t = split * i / 3; return [s * ridge, tall(t, 1) + 0.08, q * t * D] }), 0.1, undefined, 5)
      }
      if (split) { b.ink(HUE.plaster, Kind.Plaster, 0.95); const e = split * D, base = tall(split, 1), i = s * (ridge - 0.1), top = tall(0, 1) - 0.1; if (s > 0) b.quad([i, base, e], [i, base, -e], [i, top, -0.02], [i, top, 0.02]); else b.quad([i, base, -e], [i, base, e], [i, top, 0.02], [i, top, -0.02]); b.ink(HUE.wood); b.beam([i + s * 0.05, base + 0.25, -e], [i + s * 0.05, base + 0.25, e], 0.12, 0.16); b.beam([i + s * 0.05, base, 0], [i + s * 0.05, top, 0], 0.12); for (const q of [1, -1]) { b.ink(HUE.pale, Kind.Wood); b.skin(4, 1, (u, v) => [s * (ridge + 0.02), tall(u * split, 1) - 0.02 - v * 0.24, q * u * e]) } }
    }
    if (o.grand) for (const s of [1, -1]) { b.ink(HUE.ridge); b.tube([[s * (ridge + 0.05), tall(0, 1), 0], [s * (ridge + 0.12), tall(0, 1) + 0.7, 0], [s * (ridge - 0.18), tall(0, 1) + 1.1, 0], [s * (ridge - 0.42), tall(0, 1) + 0.95, 0]], 0.26, 0.08, 6) }
  }
}

export function table(b: Builder, x: number, z: number, turn = 0, w = 1.3, benches = true): void {
  b.place(x, 0, z, turn, () => {
    b.ink(HUE.pale, Kind.Wood); b.box(0, 0.72, 0, w, 0.07, 0.72); b.ink(HUE.old); for (const i of [-1, 1]) for (const k of [-1, 1]) b.beam([i * (w / 2 - 0.1), 0, k * 0.27], [i * (w / 2 - 0.14), 0.7, k * 0.25], 0.06)
    if (benches) for (const k of [-1, 1]) { b.ink(HUE.wood, Kind.Wood); b.box(0, 0.42, k * 0.68, w * 0.95, 0.06, 0.24); b.beam([-w * 0.36, 0, k * 0.68], [-w * 0.36, 0.4, k * 0.68], 0.07, 0.2); b.beam([w * 0.36, 0, k * 0.68], [w * 0.36, 0.4, k * 0.68], 0.07, 0.2) }
    b.ink(HUE.white); for (const i of [-0.3, 0.1, 0.35]) b.loft([[0.755, 0.04, 0.04, i * w, i * 0.4], [0.82, 0.085, 0.085, i * w, i * 0.4]], 7)
  })
}
export function basket(b: Builder, x: number, y: number, z: number, r = 0.28, fill = '#b98a43'): void {
  b.place(x, y, z, x * 7, () => { b.ink(HUE.mat, Kind.Mat); b.loft([[0, r * 0.75, r * 0.75], [r * 0.7, r, r], [r * 1.25, r * 0.94, r * 0.94]], 9); b.ink(fill); b.loft([[r * 1.12, r * 0.92, r * 0.92], [r * 1.42, r * 0.6, r * 0.6], [r * 1.55, 0.02, 0.02]], 8) })
}
export function sack(b: Builder, x: number, y: number, z: number, turn = 0, tone: string = HUE.cloth): void {
  b.place(x, y, z, turn, () => { b.ink(tone, Kind.Cloth); b.skin(8, 4, (u, w) => { const t = u * Math.PI * 2, k = Math.sin(Math.max(0.08, w) * Math.PI * 0.94) ** 0.5; return [(w - 0.5) * 0.92, 0.2 + Math.sin(t) * 0.19 * k, Math.cos(t) * 0.27 * k] }, undefined, undefined, true) })
}
export function jar(b: Builder, x: number, y: number, z: number, s = 1, tone: string = HUE.iron): void { b.ink(tone); b.place(x, y, z, 0, () => b.loft([[0, 0.12, 0.12], [0.18, 0.22, 0.22], [0.4, 0.2, 0.2], [0.5, 0.1, 0.1], [0.56, 0.13, 0.13]], 9, true), s) }
export function umbrella(b: Builder, x: number, z: number, y = 0, r = 1.5, h = 2.5, tiers = 1, sign?: SignId): void {
  b.place(x, y, z, x * 3.1, () => {
    b.ink(HUE.old); b.tube([[0, 0, 0], [0, h + 0.35, 0]], 0.045, 0.04, 5)
    for (let i = 0; i < tiers; i++) { b.ink(HUE.paper, Kind.Oilpaper, 0.92); b.cone(0, h - i * 0.52, 0, r * (1 - i * -0.12), 0.46, 18, 0.35); b.ink(HUE.old, Kind.Plain, 0.7); b.skin(18, 1, (u, w) => { const t = u * Math.PI * 2, q = r * (1 + i * 0.12) * (1 - w * 0.97); return [Math.cos(t) * q, h - i * 0.52 - 0.02 + w * 0.42, Math.sin(t) * q] }) }
    if (sign) { b.ink(HUE.white, Kind.Sign); b.sign(r * 0.72, h - 0.55 - (tiers - 1) * 0.5, 0, 0.3, 0.72, SIGN[sign], 0.3) }
  })
}
export function awning(b: Builder, x: number, z: number, turn: number, w = 3, d = 2.2, h = 2.4, tone: string = HUE.mat): void {
  b.place(x, 0, z, turn, () => {
    b.ink(HUE.old); for (const i of [-1, 1]) { b.tube([[i * w / 2, 0, d / 2], [i * w / 2, h - 0.2, d / 2]], 0.05, 0.045, 5); b.tube([[i * w / 2, 0, -d / 2], [i * w / 2, h + 0.35, -d / 2]], 0.05, 0.045, 5) }
    const fn = (s: number) => (u: number, v: number): XYZ => [s * (u - 0.5) * (w + 0.5), h + 0.3 - v * 0.62 - Math.sin(u * Math.PI) * 0.1 * Math.sin(v * Math.PI) + (s < 0 ? -0.05 : 0), (v - 0.5) * (d + 0.6)]
    b.ink(tone, Kind.Mat); b.skin(5, 4, (u, v) => fn(1)(u, 1 - v), (u, v) => [u * w, v * d]); b.ink(tone, Kind.Mat, 0.55); b.skin(5, 4, (u, v) => fn(-1)(u, 1 - v), (u, v) => [u * w, v * d])
  })
}
export type Goods = 'fruit' | 'bun' | 'pot' | 'cloth' | 'tool' | 'fish' | 'medicine' | 'fan'
export function stall(b: Builder, x: number, y: number, z: number, turn: number, goods: Goods, r: () => number, cover: 'awning' | 'umbrella' | 'none' = 'awning', sign?: SignId): void {
  b.place(x, y, z, turn, () => {
    if (cover === 'awning') awning(b, 0, -0.1, 0, 2.7, 1.9, 2.3)
    if (cover === 'umbrella') umbrella(b, 0, -0.4, 0, 1.45, 2.35, r() < 0.4 ? 2 : 1, sign)
    // A paper lamp for the evening trade; by day it is only a small pale drum.
    if (cover !== 'none') { b.ink(HUE.old); b.beam([0.85, 1.72, 0.1], [0.85, 2.2, 0.1], 0.02); b.ink('#d8b87c', Kind.Glow); b.loft([[1.42, 0.09, 0.09, 0.85, 0.1], [1.5, 0.13, 0.13, 0.85, 0.1], [1.66, 0.13, 0.13, 0.85, 0.1], [1.74, 0.08, 0.08, 0.85, 0.1]], 8, true) }
    b.ink(HUE.pale, Kind.Wood); b.box(0, 0.72, 0.2, 2.1, 0.06, 0.85); b.ink(HUE.old); for (const i of [-1, 1]) { b.beam([i * 0.9, 0, 0.5], [i * 0.9, 0.7, 0.5], 0.07); b.beam([i * 0.9, 0, -0.1], [i * 0.9, 0.7, -0.1], 0.07) }
    const at = (i: number, n: number) => (i + 0.5) / n * 1.9 - 0.95
    if (goods === 'fruit') for (let i = 0; i < 4; i++) basket(b, at(i, 4), 0.75, 0.25, 0.2, ['#b9542e', '#c79a3b', '#95935c', '#a8472f'][i])
    if (goods === 'bun') for (let i = 0; i < 3; i++) { b.ink(HUE.mat, Kind.Mat); b.loft([[0.75, 0.27, 0.27, at(i, 3), 0.2], [0.9, 0.28, 0.28, at(i, 3), 0.2]], 10); b.ink(HUE.white); for (let k = 0; k < 6; k++) { const t = k / 6 * 6.28; b.loft([[0.9, 0.08, 0.08, at(i, 3) + Math.cos(t) * 0.16, 0.2 + Math.sin(t) * 0.16], [0.97, 0.06, 0.06, at(i, 3) + Math.cos(t) * 0.16, 0.2 + Math.sin(t) * 0.16], [0.99, 0.01, 0.01, at(i, 3) + Math.cos(t) * 0.16, 0.2 + Math.sin(t) * 0.16]], 6) } }
    if (goods === 'pot' || goods === 'medicine') for (let i = 0; i < 6; i++) jar(b, at(i, 6), 0.75, 0.1 + (i % 2) * 0.25, 0.42 + r() * 0.2, ['#7e8a72', '#5b5446', '#b7a57d', '#6a4a35'][i % 4])
    if (goods === 'cloth') for (let i = 0; i < 6; i++) { b.ink(['#8a4a38', '#67787a', '#c3ab78', '#7d8259', '#a58b63', '#55606a'][i]!, Kind.Cloth); b.tube([[at(i, 6), 0.83, -0.05], [at(i, 6), 0.83, 0.5]], 0.09, 0.09, 7) }
    if (goods === 'tool') for (let i = 0; i < 9; i++) { b.ink(i % 2 ? HUE.iron : HUE.old); b.beam([at(i, 9), 0.79, -0.05 + r() * 0.1], [at(i, 9) + 0.05, 0.79, 0.45], 0.05, 0.04) }
    if (goods === 'fish') for (let i = 0; i < 7; i++) { b.ink('#8c8f86'); b.skin(6, 4, (u, w) => { const t = u * 6.283, k = Math.sin((0.06 + w * 0.9) * Math.PI) * 0.06 + (w > 0.9 ? 0.05 : 0); return [at(i, 7) + Math.cos(t) * k * 0.5, 0.8 + Math.sin(t) * k, w * 0.42] }, undefined, undefined, true) }
    if (goods === 'fan') for (let i = 0; i < 6; i++) { b.ink(HUE.white, Kind.Oilpaper); b.place(at(i, 6), 1, 0.1, 0.2, () => { b.loft([[0, 0.02, 0.01], [0.1, 0.11, 0.01], [0.2, 0.13, 0.01], [0.3, 0.09, 0.01], [0.34, 0.01, 0.01]], 9) }) }
  })
}
export function flag(b: Builder, x: number, y: number, z: number, h: number, sign: SignId, turn = 0, w = 0.75, tall = 2.2): void {
  b.place(x, y, z, turn, () => {
    b.ink(HUE.old); b.tube([[0, 0, 0], [0, h, 0]], 0.06, 0.04, 5); b.beam([0, h - 0.25, 0], [w + 0.3, h - 0.2, 0], 0.05)
    b.ink(HUE.white, Kind.Sign); const [u0, v0, u1, v1] = SIGN[sign], sag = (u: number, v: number): XYZ => [0.12 + u * w, h - 0.28 - tall * (1 - v), Math.sin(u * 5 + v * 4) * 0.07 * (1 - v)]
    b.skin(4, 5, sag, (u, v) => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v]); b.skin(4, 5, (u, v) => { const p = sag(1 - u, v); return [p[0], p[1], p[2] - 0.015] }, (u, v) => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v])
  })
}
/** A lit box with writing on its sides, standing at the door of the wine shops in the painting. */
export function lampSign(b: Builder, x: number, z: number, sign: SignId, lit: Lit, h = 2.1, w = 0.62, y = 0): void {
  b.place(x, y, z, 0, () => {
    b.ink(HUE.red); for (const i of [-1, 1]) for (const k of [-1, 1]) b.beam([i * w / 2, 0, k * w / 2], [i * w / 2, h + 0.12, k * w / 2], 0.06)
    for (const yy of [0.42, h]) { for (const k of [-1, 1]) { b.beam([-w / 2, yy, k * w / 2], [w / 2, yy, k * w / 2], 0.05); b.beam([k * w / 2, yy, -w / 2], [k * w / 2, yy, w / 2], 0.05) } }
    b.ink(HUE.white, Kind.Sign); for (let i = 0; i < 4; i++) b.place(0, 0, 0, i * Math.PI / 2, () => b.sign(0, (h + 0.42) / 2, w / 2, w - 0.06, h - 0.46, SIGN[sign], 0, false))
    const p = b.world(0, h * 0.6, 0); lit(p.x, p.y, p.z, 5, 0.5)
  })
}
/** Gardenia lamps: the oblong red lamps at the door of Sun's Inn. */
export function podLamp(b: Builder, x: number, y: number, z: number, lit: Lit): void {
  b.ink(HUE.old); b.tube([[x, y + 0.5, z], [x, y + 0.75, z]], 0.02, 0.02, 4); b.ink('#c25a34', Kind.Glow); b.place(x, y, z, 0, () => b.loft([[-0.42, 0.06, 0.06], [-0.25, 0.17, 0.17], [0.05, 0.21, 0.21], [0.32, 0.17, 0.17], [0.5, 0.06, 0.06]], 9, true)); const p = b.world(x, y, z); lit(p.x, p.y, p.z, 5.5, 0.55)
}

export type HouseOptions = {
  w: number; d: number; h?: number; style?: RoofStyle; thatch?: boolean; open?: boolean; floors?: 1 | 2; tables?: number; board?: SignId; standing?: SignId; plinth?: number; rise?: number; tone?: string; shop?: Goods; awning?: boolean; stilts?: number
}
/** One bay-built timber house. The front looks to +z. */
export function house(b: Builder, o: HouseOptions, r: () => number, lit: Lit): void {
  const { w, d } = o, h = o.h ?? 3, floors = o.floors ?? 1, base = o.plinth ?? 0.3, bays = Math.max(2, Math.round(w / 2.7)), step = w / bays
  if (o.stilts) { b.ink(HUE.old); for (let i = 0; i <= bays; i++) for (const k of [-0.5, 0, 0.5]) b.tube([[-w / 2 + i * step, -o.stilts, k * d], [-w / 2 + i * step, 0, k * d]], 0.11, 0.1, 6); b.ink(HUE.wood, Kind.Wood); b.box(0, base / 2, 0, w + 0.6, base, d + 0.6, true) } else { b.ink(HUE.stone, Kind.Brick); b.box(0, base / 2, 0, w + 0.7, base, d + 0.7) }
  for (let f = 0; f < floors; f++) {
    const y0 = base + f * (h + 0.45), open = o.open && f === 0, back = -d / 2, H = h
    for (let i = 0; i <= bays; i++) for (const k of [-1, 1]) { b.ink(HUE.wood, Kind.Wood); b.tube([[-w / 2 + i * step, y0, k * d / 2], [-w / 2 + i * step, y0 + H, k * d / 2]], 0.13, 0.12, 7) }
    b.ink(HUE.wood, Kind.Wood); for (const k of [-1, 1]) { b.beam([-w / 2 - 0.25, y0 + H - 0.1, k * d / 2], [w / 2 + 0.25, y0 + H - 0.1, k * d / 2], 0.2, 0.28); b.beam([k * w / 2, y0 + H - 0.1, -d / 2], [k * w / 2, y0 + H - 0.1, d / 2], 0.18, 0.26) }
    b.ink(HUE.pale); for (let i = 0; i <= bays; i++) b.box(-w / 2 + i * step, y0 + H + 0.1, d / 2 + 0.12, 0.34, 0.16, 0.42)
    // Walls: lime wash between the posts, with a rail.
    const wall = (from: XYZ, to: XYZ) => { b.ink(HUE.plaster, Kind.Plaster); const L = Math.hypot(to[0] - from[0], to[2] - from[2]); b.quad([from[0], y0, from[2]], [to[0], y0, to[2]], [to[0], y0 + H - 0.2, to[2]], [from[0], y0 + H - 0.2, from[2]], [0, 0, L, H], [0.78, 0.78, 1, 1]) }
    wall([w / 2, 0, back], [-w / 2, 0, back]); wall([w / 2, 0, d / 2], [w / 2, 0, back]); wall([-w / 2, 0, back], [-w / 2, 0, d / 2])
    b.ink(HUE.wood); for (const s of [1, -1]) { b.beam([s * (w / 2 + 0.03), y0 + H * 0.52, back], [s * (w / 2 + 0.03), y0 + H * 0.52, d / 2], 0.1, 0.13); b.beam([s * (w / 2 + 0.03), y0, 0], [s * (w / 2 + 0.03), y0 + H, 0], 0.1, 0.14) }
    b.beam([-w / 2, y0 + H * 0.52, back - 0.04], [w / 2, y0 + H * 0.52, back - 0.04], 0.1, 0.13)
    // Inside, seen through the open front.
    b.ink(HUE.inside, Kind.Glow); b.quad([-w / 2 + 0.1, y0, back + 0.12], [w / 2 - 0.1, y0, back + 0.12], [w / 2 - 0.1, y0 + H - 0.1, back + 0.12], [-w / 2 + 0.1, y0 + H - 0.1, back + 0.12], undefined, [0.6, 0.6, 0.8, 0.8])
    if (open) for (const s of [1, -1]) { b.ink(HUE.inside, Kind.Glow, 0.85); const x = s * (w / 2 - 0.1), z0 = back + 0.12, z1 = d / 2 - 0.15; if (s > 0) b.quad([x, y0, z0], [x, y0, z1], [x, y0 + H - 0.1, z1], [x, y0 + H - 0.1, z0]); else b.quad([x, y0, z1], [x, y0, z0], [x, y0 + H - 0.1, z0], [x, y0 + H - 0.1, z1]) }
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * step, door = !open && f === 0 && i === (bays >> 1)
      if (open) { if (o.shop && r() < 0.8) { b.place(x, y0, d / 2 - 0.35, 0, () => { b.ink(HUE.wood, Kind.Wood); b.box(0, 0.45, 0, step - 0.5, 0.9, 0.5) ; for (let k = 0; k < 3; k++) jar(b, (k - 1) * 0.5, 0.9, 0, 0.45, ['#7e8a72', '#5b5446', '#b7a57d'][k]) }) } }
      else if (door) { b.ink(HUE.old, Kind.Wood); b.quad([x - step * 0.36, y0, d / 2 - 0.02], [x, y0, d / 2 - 0.02], [x, y0 + H * 0.78, d / 2 - 0.02], [x - step * 0.36, y0 + H * 0.78, d / 2 - 0.02], [0, 0, H, step]); b.ink(HUE.inside, Kind.Glow, 0.6); b.quad([x, y0, d / 2 - 0.04], [x + step * 0.36, y0, d / 2 - 0.04], [x + step * 0.36, y0 + H * 0.78, d / 2 - 0.04], [x, y0 + H * 0.78, d / 2 - 0.04]) }
      else {
        b.ink(HUE.plaster, Kind.Plaster); b.quad([x - step / 2, y0, d / 2 - 0.04], [x + step / 2, y0, d / 2 - 0.04], [x + step / 2, y0 + H * 0.34, d / 2 - 0.04], [x - step / 2, y0 + H * 0.34, d / 2 - 0.04], undefined, [0.8, 0.8, 1, 1])
        b.ink(HUE.lattice, Kind.Lattice); b.quad([x - step / 2 + 0.1, y0 + H * 0.34, d / 2 - 0.05], [x + step / 2 - 0.1, y0 + H * 0.34, d / 2 - 0.05], [x + step / 2 - 0.1, y0 + H - 0.2, d / 2 - 0.05], [x - step / 2 + 0.1, y0 + H - 0.2, d / 2 - 0.05])
        b.ink(HUE.wood); b.beam([x - step / 2, y0 + H * 0.34, d / 2], [x + step / 2, y0 + H * 0.34, d / 2], 0.1, 0.12)
      }
    }
    if (open && o.tables) for (let i = 0; i < o.tables; i++) b.place(0, y0, 0, 0, () => table(b, ((i + 0.5) / o.tables! - 0.5) * (w - 1.2), r() * 0.8 - 0.2, r() * 0.2))
    if (f > 0) {
      // A gallery with a railing, and a skirt of tiles below it.
      b.ink(HUE.wood, Kind.Wood); b.box(0, y0 - 0.12, 0, w + 1.9, 0.14, d + 1.9, true)
      const e = 0.88, R = (p: XYZ, q: XYZ) => { rail(b, p, q, 0.85) }
      R([-w / 2 - e, y0, d / 2 + e], [w / 2 + e, y0, d / 2 + e]); R([w / 2 + e, y0, d / 2 + e], [w / 2 + e, y0, -d / 2 - e]); R([-w / 2 - e, y0, -d / 2 - e], [-w / 2 - e, y0, d / 2 + e])
      b.ink(HUE.tile, Kind.Tile); const Y = y0 - 0.22, W = w / 2, Q = d / 2, out = 1.5, drop = 0.62
      for (const [p, q, s, t] of [[[-W - out, Y - drop, Q + out], [W + out, Y - drop, Q + out], [W + 0.6, Y, Q + 0.6], [-W - 0.6, Y, Q + 0.6]], [[W + out, Y - drop, Q + out], [W + out, Y - drop, -Q - out], [W + 0.6, Y, -Q - 0.6], [W + 0.6, Y, Q + 0.6]], [[-W - out, Y - drop, -Q - out], [-W - out, Y - drop, Q + out], [-W - 0.6, Y, Q + 0.6], [-W - 0.6, Y, -Q - 0.6]]] as [XYZ, XYZ, XYZ, XYZ][]) { b.ink(HUE.tile, Kind.Tile); b.quad(p, q, s, t); b.ink(HUE.old, Kind.Wood, 0.6); const u = (k: XYZ): XYZ => [k[0], k[1] - 0.09, k[2]]; b.quad(u(q), u(p), u(t), u(s)) }
    }
  }
  const top = base + floors * h + (floors - 1) * 0.45
  roof(b, w, d, top + 0.1, { style: o.style, thatch: o.thatch, rise: o.rise, tone: o.tone })
  const p = b.world(0, base + 1.6, d / 2 + 0.6); lit(p.x, p.y, p.z, o.open ? 9 : 5, o.open ? 0.62 : 0.24)
  if (o.board) { b.ink(HUE.white, Kind.Sign); b.sign(0, base + h - 0.05, d / 2 + 0.75, Math.min(3.6, w * 0.4), 0.62, SIGN[o.board]) }
  if (o.standing) { b.ink(HUE.white, Kind.Sign); b.sign(w / 2 - 0.4, base + 1.55, d / 2 + 0.95, 0.52, 2.5, SIGN[o.standing]); b.ink(HUE.old); b.beam([w / 2 - 0.7, 0, d / 2 + 0.95], [w / 2 - 0.7, base + 2.9, d / 2 + 0.95], 0.07); b.beam([w / 2 - 0.1, 0, d / 2 + 0.95], [w / 2 - 0.1, base + 2.9, d / 2 + 0.95], 0.07) }
  if (o.awning) awning(b, 0, d / 2 + 1.9, 0, w * 0.8, 2, 2.5)
}
export function rail(b: Builder, p: XYZ, q: XYZ, h = 1, tone: string = HUE.wood): void {
  const L = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.round(L / 1.5)), at = (t: number, y: number): XYZ => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + y, p[2] + (q[2] - p[2]) * t]
  b.ink(tone); for (let i = 0; i <= n; i++) b.beam(at(i / n, 0), at(i / n, h + 0.12), 0.1); b.ink(tone); b.beam(at(0, h), at(1, h), 0.09); b.beam(at(0, h * 0.55), at(1, h * 0.55), 0.06); b.beam(at(0, h * 0.18), at(1, h * 0.18), 0.06)
}

/** The scaffold of poles, lattice and silk balls tied up over the door of every wine house. */
export function silkGate(b: Builder, w: number, d: number, h: number, r: () => number, rich = 0): void {
  const pole = (p: XYZ, q: XYZ, k = 0.055) => b.beam(p, q, k); const nx = Math.max(3, Math.round(w / 1.15)), low = h * 0.42
  b.ink(HUE.wood)
  for (const z of [0, -d]) for (let i = 0; i <= nx; i++) { if (i === 0 || i === nx || i === (nx >> 1) - 1 || i === (nx >> 1) + 2) pole([-w / 2 + i * w / nx, 0, z], [-w / 2 + i * w / nx, h * 0.62, z], 0.12) }
  // Skirt of red cloth and tiles over the door.
  b.ink(HUE.red, Kind.Cloth); b.skin(10, 2, (u, v) => [(u - 0.5) * (w + 0.9), low + v * 0.42, 0.45 - v * 0.38], (u, v) => [u * w, v * 0.3]); b.skin(3, 2, (u, v) => [w / 2 + 0.45 - v * 0.3, low + v * 0.42, 0.45 - u * (d + 0.5)]); b.skin(3, 2, (u, v) => [-w / 2 - 0.45 + v * 0.3, low + v * 0.42, 0.45 - (1 - u) * (d + 0.5)])
  b.ink(HUE.paper, Kind.Cloth); b.skin(12, 1, (u, v) => [(u - 0.5) * (w + 0.8), low - 0.32 + v * 0.34, 0.46 + Math.sin(u * 40) * 0.02], (u, v) => [u * w, v * 0.2])
  for (const y of [low + 0.45, low + 1.05, h * 0.62]) for (const z of [0, -d]) { b.ink(HUE.wood); pole([-w / 2 - 0.3, y, z], [w / 2 + 0.3, y, z], 0.08) }
  for (const y of [low + 0.45, h * 0.62]) for (const x of [-w / 2, w / 2]) pole([x, y, 0.2], [x, y, -d - 0.2], 0.08)
  b.ink(HUE.pale); for (let i = 0; i < nx * 2; i++) { const x = -w / 2 + i * w / nx / 2; pole([x, low + 0.45, 0], [x + w / nx / 2, low + 1.05, 0]); pole([x + w / nx / 2, low + 0.45, 0], [x, low + 1.05, 0]) }
  // Spires: lattice needles, tallest in the middle.
  const spire = (x: number, z: number, y: number, H: number, s: number) => {
    b.ink(HUE.wood); for (const i of [-1, 1]) for (const k of [-1, 1]) pole([x + i * s, y, z + k * s], [x + i * s * 0.12, y + H, z + k * s * 0.12], 0.045); pole([x, y + H * 0.8, z], [x, y + H * 1.28, z], 0.05)
    const m = Math.round(H / 0.5); for (let j = 1; j < m; j++) { const t = j / m, q = s * (1 - t * 0.88) * 1.18, Y = y + H * t; b.ink(j % 2 ? HUE.pale : HUE.wood); pole([x - q, Y, z + q], [x + q, Y, z + q], 0.04); pole([x + q, Y, z + q], [x + q, Y, z - q], 0.04); pole([x + q, Y, z - q], [x - q, Y, z - q], 0.04); pole([x - q, Y, z - q], [x - q, Y, z + q], 0.04) }
    if (rich) { const m2 = Math.round(H / 0.62); for (let j = 1; j < m2; j++) { b.ink([HUE.red, '#b9763c', '#718a6b'][j % 3]!); const t = j / m2, q = s * (1 - t * 0.8) * 1.3; for (const [i, k] of [[1, 1], [-1, 1]] as const) b.loft([[y + H * t - 0.1, 0.02, 0.02, x + i * q, z + k * q], [y + H * t, 0.1, 0.1, x + i * q, z + k * q], [y + H * t + 0.1, 0.02, 0.02, x + i * q, z + k * q]], 6) } }
  }
  for (let i = 0; i <= nx; i++) { const x = -w / 2 + i * w / nx, mid = 1 - Math.abs(i / nx * 2 - 1); spire(x, 0, h * 0.62, h * (0.2 + 0.2 * mid) * (0.86 + r() * 0.3), 0.24); if (i % 2 === 0) spire(x, -d, h * 0.62, h * (0.18 + 0.2 * mid), 0.22) }
}

/** A cart with two tall wheels; `load` is what it carries. */
export function cart(b: Builder, load: 'mat' | 'wood' | 'grain'): void {
  const wheel = (x: number) => { b.ink(HUE.old); const n = 16, R = 0.86; for (let i = 0; i < n; i++) { const t = i / n * 6.283, q = (i + 1) / n * 6.283; b.beam([x, R + Math.sin(t) * R * 0.94, Math.cos(t) * R * 0.94], [x, R + Math.sin(q) * R * 0.94, Math.cos(q) * R * 0.94], 0.1, 0.1) } b.ink(HUE.pale); for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283; b.beam([x, R, 0], [x, R + Math.sin(t) * R * 0.92, Math.cos(t) * R * 0.92], 0.05) } b.ink(HUE.iron); b.beam([x - 0.12, R, 0], [x + 0.12, R, 0], 0.24) }
  wheel(-0.92); wheel(0.92)
  b.ink(HUE.wood, Kind.Wood); b.box(0, 1.02, -0.1, 1.5, 0.12, 2.9, true); for (const s of [-1, 1]) { b.ink(HUE.wood); b.beam([s * 0.5, 1, 1], [s * 0.42, 0.95, 3.4], 0.1); b.beam([s * 0.72, 1.45, -1.4], [s * 0.72, 1.45, 1.2], 0.07) }
  if (load === 'mat') { b.ink(HUE.mat, Kind.Mat); b.skin(8, 4, (u, w) => { const t = u * Math.PI; return [Math.cos(t) * 0.98, 1.15 + Math.sin(t) * 1.15, (0.5 - w) * 3.3] }, (u, w) => [u * 3, w * 3.3]); b.ink(HUE.mat, Kind.Mat, 0.6); b.skin(8, 1, (u, w) => { const t = u * Math.PI; return [Math.cos(t) * 0.95, 1.13 + Math.sin(t) * 1.1, (w - 0.5) * 3.2] }) }
  if (load === 'wood') for (let i = 0; i < 26; i++) { b.ink(i % 3 ? HUE.old : HUE.wood); const a = i * 2.4, q = Math.sqrt(i / 26) * 0.7; b.beam([Math.cos(a) * q, 1.55 + Math.sin(a) * q * 0.7, -1.3 - (i % 4) * 0.09], [Math.cos(a) * q * 0.9, 1.55 + Math.sin(a) * q * 0.7, 1.1 + (i % 5) * 0.08], 0.13) }
  if (load === 'grain') for (let i = 0; i < 9; i++) sack(b, ((i % 3) - 1) * 0.5, 1.08 + (i > 5 ? 0.36 : 0), (i > 2 && i < 6 ? -0.6 : i > 5 ? -0.1 : 0.5), Math.PI / 2)
}
export function mast(b: Builder, x: number, z: number, h: number): void {
  b.ink(HUE.old); b.tube([[x, 0, z], [x, h, z]], 0.1, 0.05, 6); b.beam([x - 0.55, h * 0.86 - 0.3, z], [x + 0.55, h * 0.86 + 0.3, z], 0.07); b.beam([x - 0.55, h * 0.86 + 0.3, z], [x + 0.55, h * 0.86 - 0.3, z], 0.07)
  b.ink(HUE.white); b.loft([[h + 0.02, 0.03, 0.03, x, z], [h + 0.16, 0.1, 0.2, x, z], [h + 0.3, 0.06, 0.16, x, z + 0.05], [h + 0.44, 0.03, 0.05, x, z + 0.22]], 6); b.beam([x, h + 0.16, z - 0.15], [x, h + 0.3, z - 0.42], 0.1, 0.03); b.beam([x, h + 0.42, z + 0.22], [x, h + 0.42, z + 0.42], 0.03)
}

/** Gate tower: two leaning piers of earth, a doorway framed in timber, and one hall on top. */
export function gate(b: Builder, lit: Lit): void {
  const H = 9, w = 20, d = 13, lean = 1.6, gap = 3.6
  for (const s of [1, -1]) {
    const o = w / 2, i = gap, W = (x: number, y: number) => x - (x > i + 0.1 ? lean : 0) * y / H
    b.ink(HUE.stone, Kind.Hatch); const D = d / 2, q = (p: XYZ[], uv: readonly [number, number, number, number]) => { if (s > 0) b.quad(p[0]!, p[1]!, p[2]!, p[3]!, uv, [0.84, 0.84, 1, 1]); else b.quad([-p[1]![0], p[1]![1], p[1]![2]], [-p[0]![0], p[0]![1], p[0]![2]], [-p[3]![0], p[3]![1], p[3]![2]], [-p[2]![0], p[2]![1], p[2]![2]], uv, [0.84, 0.84, 1, 1]) }
    const top = (x: number) => W(x, H), Z = D - lean * 0.8
    q([[i, 0, D], [o, 0, D], [top(o), H, Z], [i - 1, H, Z]], [0, 0, o - i, H]); b.ink(HUE.stone, Kind.Hatch); q([[o, 0, -D], [i, 0, -D], [i - 1, H, -Z], [top(o), H, -Z]], [0, 0, o - i, H]); b.ink(HUE.stone, Kind.Hatch); q([[o, 0, D], [o, 0, -D], [top(o), H, -Z], [top(o), H, Z]], [0, 0, d, H])
    b.ink(HUE.pale, Kind.Wood, 0.8); q([[i, 0, -D], [i, 0, D], [i, 4.6, D * 0.94], [i, 4.6, -D * 0.94]], [0, 0, d, 4.6])
    for (let k = 0; k < 9; k++) { b.ink(HUE.wood); const z = -D + 0.3 + k * (d - 0.6) / 8; b.beam([s * (i - 0.1), 0, z], [s * (i - 0.1), 4.6, z * 0.95], 0.22); b.beam([s * (i - 0.1), 4.6, z * 0.95], [s * 1.5, 6.6, z * 0.95], 0.22) }
  }
  b.ink(HUE.pale, Kind.Wood, 0.55); b.quad([-1.6, 6.5, d / 2 - 0.6], [1.6, 6.5, d / 2 - 0.6], [1.6, 6.5, -d / 2 + 0.6], [-1.6, 6.5, -d / 2 + 0.6].map(x => x) as unknown as XYZ)
  for (const k of [1, -1]) { b.ink(HUE.stone, Kind.Hatch); const z = k * (d / 2 - 1.1), p = (x: number, y: number): XYZ => [x * k, y, z]; b.quad(p(-1.6, 6.6), p(1.6, 6.6), p(3, H), p(-3, H)); b.quad(p(1.6, 6.6), p(3.5, 4.6), p(3.6, H), p(3, H)); b.quad(p(-3.5, 4.6), p(-1.6, 6.6), p(-3, H), p(-3.6, H)); b.ink(HUE.wood); b.beam(p(-3.6, 4.6), p(-1.5, 6.6), 0.3); b.beam(p(-1.5, 6.6), p(1.5, 6.6), 0.3); b.beam(p(1.5, 6.6), p(3.6, 4.6), 0.3); b.beam(p(-3.6, 0), p(-3.6, 4.6), 0.3); b.beam(p(3.6, 0), p(3.6, 4.6), 0.3) }
  const Y = H, W2 = w - 2.6, D2 = d - 2
  b.ink(HUE.stone, Kind.Brick); b.box(0, Y + 0.1, 0, W2 + 0.6, 0.22, D2 + 0.6)
  for (const [p, q] of [[[-W2 / 2, Y + 0.2, D2 / 2], [W2 / 2, Y + 0.2, D2 / 2]], [[-W2 / 2, Y + 0.2, -D2 / 2], [W2 / 2, Y + 0.2, -D2 / 2]], [[W2 / 2, Y + 0.2, D2 / 2], [W2 / 2, Y + 0.2, -D2 / 2]], [[-W2 / 2, Y + 0.2, D2 / 2], [-W2 / 2, Y + 0.2, -D2 / 2]]] as [XYZ, XYZ][]) rail(b, p, q, 0.95, HUE.red)
  // Stairs up the inner face.
  const deck = Y + 1.5, hw = 13.4, hd = 7.6
  brackets(b, hw + 1.6, hd + 1.6, Y + 0.25, 1.1, 1); b.ink(HUE.wood, Kind.Wood); b.box(0, deck, 0, hw + 3, 0.2, hd + 3, true)
  for (const [p, q] of [[[-hw / 2 - 1.4, deck, hd / 2 + 1.4], [hw / 2 + 1.4, deck, hd / 2 + 1.4]], [[-hw / 2 - 1.4, deck, -hd / 2 - 1.4], [hw / 2 + 1.4, deck, -hd / 2 - 1.4]], [[hw / 2 + 1.4, deck, hd / 2 + 1.4], [hw / 2 + 1.4, deck, -hd / 2 - 1.4]], [[-hw / 2 - 1.4, deck, hd / 2 + 1.4], [-hw / 2 - 1.4, deck, -hd / 2 - 1.4]]] as [XYZ, XYZ][]) rail(b, p, q, 0.9, HUE.red)
  const wall = 3.1, bays = 5
  for (const side of [0, 1, 2, 3]) b.place(0, deck + 0.1, 0, side * Math.PI / 2, () => {
    const L = side % 2 ? hd : hw, Q = side % 2 ? hw : hd, n = side % 2 ? 3 : bays, st = L / n
    for (let i = 0; i <= n; i++) { b.ink(HUE.red); b.tube([[-L / 2 + i * st, 0, Q / 2], [-L / 2 + i * st, wall, Q / 2]], 0.17, 0.15, 8) }
    b.ink(HUE.red); b.beam([-L / 2, wall - 0.1, Q / 2], [L / 2, wall - 0.1, Q / 2], 0.24, 0.34)
    for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * st, mid = i === (n >> 1); b.ink(mid ? HUE.inside : HUE.lattice, mid ? Kind.Glow : Kind.Lattice); b.quad([x - st / 2 + 0.16, mid ? 0 : 0.9, Q / 2 - 0.05], [x + st / 2 - 0.16, mid ? 0 : 0.9, Q / 2 - 0.05], [x + st / 2 - 0.16, wall - 0.3, Q / 2 - 0.05], [x - st / 2 + 0.16, wall - 0.3, Q / 2 - 0.05]); if (!mid) { b.ink(HUE.plaster, Kind.Plaster); b.quad([x - st / 2, 0, Q / 2 - 0.04], [x + st / 2, 0, Q / 2 - 0.04], [x + st / 2, 0.9, Q / 2 - 0.04], [x - st / 2, 0.9, Q / 2 - 0.04]) } }
  })
  b.ink(HUE.red); b.loft([[deck + 0.9, 0.05, 0.05, 0, 0.6], [deck + 1.2, 0.75, 0.75, 0, 0.6], [deck + 1.9, 0.75, 0.75, 0, 0.6], [deck + 2.2, 0.05, 0.05, 0, 0.6]], 12)
  brackets(b, hw, hd, deck + wall + 0.15, 1.15, 1.35); roof(b, hw, hd, deck + wall + 1.15, { style: 'hip', over: 2.5, rise: 4.3, grand: true })
  const p = b.world(0, 12, 0); lit(p.x, p.y, p.z, 9, 0.3)
  for (const s of [1, -1]) { const q = b.world(0, 3, s * 7); lit(q.x, q.y, q.z, 8, 0.5) }
}
/** Rows of bracket sets, simplified to three stacked arms each. */
export function brackets(b: Builder, w: number, d: number, y: number, h: number, out: number): void {
  for (const side of [0, 1, 2, 3]) b.place(0, y, 0, side * Math.PI / 2, () => {
    const L = side % 2 ? d : w, Q = side % 2 ? w : d, n = Math.round(L / 1.45)
    for (let i = 0; i <= n; i++) { const x = -L / 2 + i * L / n; b.ink(HUE.pale); for (let k = 0; k < 3; k++) { const z = Q / 2 + k * out / 3, Y = h * (k + 0.4) / 3; b.box(x, Y, z, 0.3 + k * 0.3, h * 0.17, 0.2, true); b.box(x, Y + h * 0.05, Q / 2 + k * out / 6, 0.16, h * 0.17, k * out / 3 + 0.4, true) } }
    b.ink(HUE.red); b.beam([-L / 2 - out, h * 0.96, Q / 2 + out], [L / 2 + out, h * 0.96, Q / 2 + out], 0.18, 0.2)
  })
}

const O = (n: number) => Array.from({ length: n }, (_, i) => i)
/** A tree: a gnarled trunk and stubs; the fans of shoots are returned as cards for the twig material. */
export type Fan = { at: XYZ; tip: XYZ; size: number; roll: number; tone: number }
export function tree(b: Builder, r: () => number, kind: 'willow' | 'bare'): Fan[] {
  const fans: Fan[] = [], h = kind === 'willow' ? 2.9 + r() * 1.3 : 3.6 + r() * 1.8, thick = kind === 'willow' ? 0.3 + r() * 0.15 : 0.2 + r() * 0.09
  const lean = (r() - 0.5) * 1.6, sway = (r() - 0.5) * 0.9, path = O(6).map((i): XYZ => { const t = i / 5; return [lean * t * t + Math.sin(t * 5 + sway * 9) * 0.16, h * t - 0.3, sway * t + Math.cos(t * 4) * 0.12] })
  b.ink('#6d5b47', Kind.Bark); b.tube(path, thick * 1.3, thick * 0.8, 8)
  b.loft([[-0.5, thick * 2.1, thick * 1.9], [0.1, thick * 1.45, thick * 1.35], [0.8, thick * 1.15, thick * 1.12, path[1]![0], path[1]![2]]], 8)
  const top = path[5]!, limbs = kind === 'willow' ? 4 + (r() * 3 | 0) : 5
  for (let i = 0; i < limbs; i++) {
    const a = (i + r() * 0.7) / limbs * 6.283, len = kind === 'willow' ? 0.9 + r() * 1.5 : 1.6 + r() * 1.7, up = kind === 'willow' ? 0.5 + r() * 0.8 : 0.45 + r() * 0.8, start: XYZ = kind === 'willow' ? top : path[3 + (i % 3)]!
    const end: XYZ = [start[0] + Math.cos(a) * len, start[1] + up * len * 0.8 + 0.2, start[2] + Math.sin(a) * len], bend: XYZ = [(start[0] + end[0]) / 2 + (r() - 0.5) * 0.5, (start[1] + end[1]) / 2 + (r() - 0.7) * 0.4, (start[2] + end[2]) / 2 + (r() - 0.5) * 0.5]
    b.ink('#6d5b47', Kind.Bark); b.tube([start, bend, end], thick * 0.55, thick * 0.28, 6)
    const n = kind === 'willow' ? 5 : 3
    for (let k = 0; k < n; k++) { const t = a + (r() - 0.5) * 2.1, tilt = kind === 'willow' ? 0.15 + r() * 0.95 : 0.3 + r() * 0.9; fans.push({ at: end, tip: [Math.cos(t) * tilt, 1, Math.sin(t) * tilt], size: (kind === 'willow' ? 2.9 : 2.5) * (0.8 + r() * 0.5), roll: r() * 6.28, tone: 0.8 + r() * 0.4 }) }
  }
  return fans
}
