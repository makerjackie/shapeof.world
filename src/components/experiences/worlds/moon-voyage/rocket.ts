/** The Saturn V and the Apollo ship on top of it, in metres, nozzles at 0. Sizes: SOURCE.md. */
import * as T from 'three'
import { Kit, looks, put, type Look } from './kit'
import { dice, mix, RAD, vec } from './math'

/** Heights of the joints above the nozzle ends. */
export const joints = { s1: 0, ring: 42.06, s2: 47.6, cone: 66.9, s3: 72.6, unit: 84.75, shroud: 85.66, sm: 94.2, cm: 98.35, les: 101.4, top: 110.6 } as const
export type PartId = 's1' | 'ring' | 's2' | 'cone' | 's3' | 'unit' | 'shroud' | 'lm' | 'sm' | 'cm' | 'les'
const R1 = 5.03, R3 = 3.3, RC = 1.955, TAU = Math.PI * 2

type Pen = (c: CanvasRenderingContext2D, w: number, h: number, y: (metre: number) => number) => void
/** Paint around a stage: `tall` metres high, unrolled. */
function wrap(tall: number, draw: Pen, bump = false) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 1024
  const c = canvas.getContext('2d')!; c.fillStyle = bump ? '#808080' : '#e9e8e4'; c.fillRect(0, 0, 1024, 1024); draw(c, 1024, 1024, m => 1024 * (1 - m / tall))
  const map = new T.CanvasTexture(canvas); map.colorSpace = bump ? T.NoColorSpace : T.SRGBColorSpace; map.wrapS = T.RepeatWrapping; map.anisotropy = 8; return map
}
const ribs = (c: CanvasRenderingContext2D, top: number, bottom: number, count: number, tone: [string, string]) => { for (let i = 0; i < count; i++) { c.fillStyle = tone[0]; c.fillRect((i / count) * 1024, top, 1024 / count / 2, bottom - top); c.fillStyle = tone[1]; c.fillRect(((i + 0.5) / count) * 1024, top, 1024 / count / 2, bottom - top) } }
const quarters = (c: CanvasRenderingContext2D, top: number, bottom: number, shift = 0) => { c.fillStyle = '#15161a'; for (let i = 0; i < 4; i++) c.fillRect(((i / 4 + shift + 1) % 1) * 1024, top, 128, bottom - top) }
const seams = (c: CanvasRenderingContext2D, y: (m: number) => number, at: number[]) => { c.fillStyle = '#0000002e'; for (const m of at) c.fillRect(0, y(m) - 1, 1024, 2.4) }
function grime(c: CanvasRenderingContext2D, seed: number) { const roll = dice(seed); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${roll() < 0.5 ? '90,84,74' : '255,255,255'},${0.02 + roll() * 0.045})`; c.fillRect(roll() * 1024, roll() * 1024, 2 + roll() * 26, 20 + roll() * 190) } }
/** Letters down the side, one under another. */
function letters(c: CanvasRenderingContext2D, text: string, x: number, top: number, size: number, step: number, squeeze: number) { c.fillStyle = '#c3202c'; c.font = `700 ${size}px Arial, Helvetica, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top';[...text].forEach((l, i) => { c.save(); c.translate(x, top + i * step); c.scale(squeeze, 1); c.fillText(l, 0, 0); c.restore() }) }
function flag(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) { for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#f2f0ea' : '#b22234'; c.fillRect(x, y + (i * h) / 13, w, h / 13 + 0.5) } c.fillStyle = '#2b2f63'; c.fillRect(x, y, w * 0.4, (h * 7) / 13); c.fillStyle = '#f2f0ea'; for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) c.fillRect(x + w * 0.4 * ((k + (r % 2 ? 1 : 0.5)) / 6) - 1, y + ((h * 7) / 13) * ((r + 0.8) / 10) - 1, 2, 2) }

const paints = {
  s1: (bump: boolean): Pen => (c, _w, _h, y) => {
    if (bump) { ribs(c, y(27), y(20.6), 108, ['#b8b8b8', '#484848']); ribs(c, y(42.06), y(39.4), 108, ['#b8b8b8', '#484848']); ribs(c, y(10), y(4), 72, ['#a0a0a0', '#606060']); return }
    grime(c, 1); quarters(c, y(10.6), y(3)); quarters(c, y(27), y(20.6), 0.125); quarters(c, y(42.06), y(39.4)); seams(c, y, [7, 10.6, 13.6, 16.8, 20.6, 27, 30.2, 33.4, 36.5, 39.4]); ribs(c, y(27), y(20.6), 108, ['#ffffff12', '#00000024'])
    for (const u of [0.1875, 0.6875]) letters(c, 'USA', u * 1024, y(19.8), 74, 74, 0.9); for (const u of [0.3125, 0.8125]) flag(c, u * 1024 - 48, y(26), 96, 62)
  },
  ring: (bump: boolean): Pen => (c, w, h) => { if (bump) { ribs(c, 0, h, 108, ['#b8b8b8', '#484848']); return } quarters(c, 0, h); ribs(c, 0, h, 108, ['#ffffff10', '#0000002a']); c.fillStyle = '#e9e8e4'; c.fillRect(0, 0, w, h * 0.05) },
  s2: (bump: boolean): Pen => (c, _w, _h, y) => {
    if (bump) { ribs(c, y(2.6), y(0), 108, ['#b8b8b8', '#484848']); ribs(c, y(19.3), y(16.2), 108, ['#b0b0b0', '#505050']); return }
    grime(c, 2); ribs(c, y(2.6), y(0), 108, ['#ffffff10', '#00000020']); ribs(c, y(19.3), y(16.2), 108, ['#ffffff10', '#00000020']); seams(c, y, [2.6, 5.4, 8.1, 10.8, 13.5, 16.2]); c.fillStyle = '#15161a'; c.fillRect(0, y(0.5), 1024, 60)
    for (const u of [0.1875, 0.6875]) letters(c, 'UNITED', u * 1024 - 26, y(15.6), 64, 66, 0.62), letters(c, 'STATES', u * 1024 + 26, y(15.6), 64, 66, 0.62)
  },
  cone: (bump: boolean): Pen => (c, _w, h) => { if (bump) { ribs(c, 0, h, 80, ['#b0b0b0', '#505050']); return } quarters(c, h * 0.42, h, 0.125); ribs(c, 0, h, 80, ['#ffffff10', '#00000020']) },
  s3: (bump: boolean): Pen => (c, _w, _h, y) => {
    if (bump) { ribs(c, y(2.2), y(0), 80, ['#b0b0b0', '#505050']); ribs(c, y(12.15), y(9.1), 80, ['#b0b0b0', '#505050']); return }
    grime(c, 3); ribs(c, y(12.15), y(9.1), 80, ['#ffffff10', '#00000020']); quarters(c, y(2.2), y(0)); seams(c, y, [2.2, 4.6, 6.9, 9.1]); c.fillStyle = '#15161a'; c.fillRect(0, y(11.9), 1024, 46)
  },
  unit: (bump: boolean): Pen => (c, w, h) => { if (bump) return; c.fillStyle = '#d9d8d2'; c.fillRect(0, 0, w, h); quarters(c, 0, h, 0.06) },
  shroud: (bump: boolean): Pen => (c, w, _h, y) => { if (bump) return; grime(c, 4); c.fillStyle = '#d8d9da'; c.fillRect(0, y(8.6), w, y(6.6) - y(8.6)); c.fillStyle = '#0000003a'; for (let i = 0; i < 4; i++) c.fillRect((i / 4) * w + 126, 0, 3, y(1.9)); seams(c, y, [1.9, 6.6]) },
  sm: (bump: boolean): Pen => (c, w, h) => { if (bump) return; c.fillStyle = '#c9cbce'; c.fillRect(0, 0, w, h); c.fillStyle = '#ecebe6'; for (const [x, v] of [[90, 0.45], [600, 0.45]] as const) c.fillRect(x, h * v, 210, h * 0.42); c.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) c.fillRect((i / 8) * w + 20, h * 0.06, 88, h * 0.17); c.fillStyle = '#00000040'; for (let i = 0; i < 6; i++) c.fillRect((i / 6) * w, 0, 3, h); c.fillRect(0, h * 0.27, w, 3); c.fillStyle = '#9c1f28'; c.font = '700 60px Arial'; for (const x of [370, 880]) c.fillText('UNITED STATES', x - 60, h * 0.37, 210) },
}

/** A bell nozzle: throat at the top, exit at the bottom, seen from both sides. */
function bell(k: Kit, look: Look, exit: number, throat: number, tall: number, at: T.Matrix4, sides = 28, bands = 0) {
  const line = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [mix(exit, throat, t ** 1.75), t * tall] as const }); k.turned(look, line, sides, at); k.turned(looks.dark, line.map(([r, y]) => [r * 0.965, y] as const).reverse(), sides, at)
  for (let i = 0; i < bands; i++) { const t = (i + 0.5) / bands; k.add(look, new T.TorusGeometry(mix(exit, throat, t ** 1.75) * 1.015, 0.035, 5, sides), at.clone().multiply(put(0, t * tall, 0, Math.PI / 2))) }
}
/** F-1: 5.8 m long, 3.7 m across. */
function f1(k: Kit, x: number, z: number, sides = 32) {
  const at = put(x, 0, z), m = (l: T.Matrix4) => at.clone().multiply(l); bell(k, looks.bell, 1.86, 0.55, 3.9, at, sides, 9)
  k.add(looks.blanket, new T.TorusGeometry(1.24, 0.2, 8, sides), m(put(0, 1.95, 0, Math.PI / 2))); k.turned(looks.blanket, [[0.6, 3.8], [0.72, 4.1], [0.72, 4.75], [0.5, 5.3], [0.5, 5.9]], 16, at)
  k.add(looks.dark, new T.CylinderGeometry(0.38, 0.42, 2.3, 12), m(put(1.05, 4.5, 0.2, 0, 0, 0.12))); k.add(looks.blanket, new T.TorusGeometry(0.75, 0.13, 6, 14, Math.PI), m(put(0.3, 5.1, 0, 0, 0.4)))
}
const j2 = (k: Kit, x: number, z: number, tall = 3.4) => { bell(k, looks.bell, 1.0, 0.2, tall * 0.66, put(x, 0, z), 22, 5); k.turned(looks.steel, [[0.2, tall * 0.66], [0.38, tall * 0.72], [0.38, tall * 0.86], [0.2, tall]], 12, put(x, 0, z)); k.add(looks.dark, new T.CylinderGeometry(0.2, 0.2, 1, 8), put(x + 0.5, tall * 0.75, z)) }

/** Liquids inside, by colour. */
export const fuels = { kerosene: 0xe08a24, oxygen: 0x5fa4dc, hydrogen: 0xdfeefb } as const
type Fuel = keyof typeof fuels
export type Rocket = { parts: Record<PartId, T.Group>; root: T.Group; petals: T.Group[]; legs: (out: boolean) => void; dispose: () => void }

/** `open`: the skin is cut away so the tanks show. */
export function buildRocket(ship: T.Material, eagle: T.BufferGeometry, folded: T.BufferGeometry, open: boolean): Rocket {
  const root = new T.Group(), made: { dispose: () => void }[] = [], parts = {} as Record<PartId, T.Group>, cut = 0.34, from = open ? -Math.PI * 0.12 : 0, sweep = open ? TAU * (1 - cut) : TAU
  const part = (id: PartId, y: number) => { const g = new T.Group(); g.position.y = y; g.name = id; root.add(g); parts[id] = g; return g }
  const skin = (g: T.Group, id: keyof typeof paints, line: readonly (readonly [number, number])[], tall: number, whole = false) => {
    const f = whole ? 0 : from, s = whole ? TAU : sweep, shape = new T.LatheGeometry(line.map(p => new T.Vector2(...p)), 96, f, s), uv = shape.attributes.uv, at = shape.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * s + f) / TAU, at.getY(i) / tall)
    const map = wrap(tall, paints[id](false)), bump = wrap(tall, paints[id](true), true), m = new T.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: 0.5, metalness: 0.04, side: open && !whole ? T.DoubleSide : T.FrontSide })
    const mesh = new T.Mesh(shape, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); made.push(shape, map, bump, m); return mesh
  }
  const join = (g: T.Group, k: Kit) => { const m = k.mesh(ship); g.add(m); made.push(m.geometry); return m }
  const tank = (g: T.Group, fuel: Fuel, line: readonly (readonly [number, number])[]) => { const shape = new T.LatheGeometry(line.map(p => new T.Vector2(...p)), 56), m = new T.MeshStandardMaterial({ color: fuels[fuel], roughness: 0.32, metalness: 0.02, emissive: fuels[fuel], emissiveIntensity: 0.1 }), mesh = new T.Mesh(shape, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); made.push(shape, m) }
  const dome = (r: number, y: number, tall: number, up: boolean, n = 9) => Array.from({ length: n }, (_, i) => { const a = ((up ? i : n - 1 - i) / (n - 1)) * (Math.PI / 2); return [Math.max(0.001, r * Math.cos(a)), y + (up ? 1 : -1) * tall * Math.sin(a)] as const })

  // First stage
  let g = part('s1', joints.s1), k = new Kit()
  f1(k, 0, 0); for (let i = 0; i < 4; i++) { const a = (i * 90 + 45) * RAD; f1(k, Math.cos(a) * 4.62, Math.sin(a) * 4.62) }
  skin(g, 's1', [[R1, 5.2], [R1, 7], [R1, 20.6], [R1 + 0.05, 20.62], [R1 + 0.05, 27], [R1, 27.02], [R1, 42.06]], 42.06)
  for (let i = 0; i < 4; i++) {
    // Fairing over each outer engine, and its fin.
    const a = (i * 90 + 45) * RAD, white = looks.white, m = (l: T.Matrix4) => put(0, 0, 0, 0, -a, 0).multiply(l); if (open && i === 0) continue
    k.turned(white, [[2.35, 2.5], [2.3, 4.4], [1.5, 8.2], [0.55, 11.6], [0.02, 12.4]], 20, m(put(4.45, 0, 0)), 0, Math.PI)
    const fin = new T.Shape(); fin.moveTo(0, 0); fin.lineTo(3.7, -1.2); fin.lineTo(3.7, 0.9); fin.lineTo(0, 4.6); fin.closePath(); k.add(white, new T.ExtrudeGeometry(fin, { depth: 0.24, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }), m(put(6.1, 3.4, -0.12)))
  }
  k.turned(looks.grey, [[0.01, 5.7], [4.4, 5.6], [R1 - 0.03, 5.25]], 48); for (const u of [0.02, 0.27, 0.52, 0.77]) { const a = u * TAU; if (open && u < 0.1) continue; k.box(looks.white, 0.3, 28, 0.36, Math.sin(a) * (R1 + 0.12), 25, Math.cos(a) * (R1 + 0.12), 0, a) }
  if (open) { tank(g, 'kerosene', [...dome(4.86, 11.0, 3.3, false), ...dome(4.86, 17.4, 2.8, true)]); tank(g, 'oxygen', [...dome(4.86, 24.6, 3.1, false), ...dome(4.86, 37.4, 3.2, true)]); k.turned(looks.steel, [[4.9, 20.9], [4.9, 21.15]], 48) }
  join(g, k)

  g = part('ring', joints.ring); skin(g, 'ring', [[R1, 0], [R1, 5.54]], 5.54)

  // Second stage
  g = part('s2', joints.s2); k = new Kit(); for (let i = 0; i < 5; i++) { const a = (i * 90 + 45) * RAD, r = i ? 2.67 : 0; j2(k, Math.cos(a) * r, Math.sin(a) * r) }
  // Engines hang below the joint, inside the ring.
  { const m = k.mesh(ship); m.position.y = -3.3; g.add(m); made.push(m.geometry) } k = new Kit()
  skin(g, 's2', [[R1, 0], [R1, 19.3]], 19.3); k.turned(looks.grey, [[0.01, -0.5], [3.4, -0.35], [R1 - 0.05, 0.4]], 48)
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 2.2; k.turned(looks.white, [[0.001, 0.2], [0.26, 0.6], [0.26, 5], [0.001, 6]], 10, put(Math.sin(a) * R1, 0.4, Math.cos(a) * R1)) }
  if (open) { tank(g, 'oxygen', [...dome(4.86, 3.4, 3, false), ...dome(4.86, 3.4, 2.5, true)]); tank(g, 'hydrogen', [[4.86, 4.3], [4.86, 15.4], ...dome(4.86, 15.4, 2.9, true)]) }
  join(g, k)

  g = part('cone', joints.cone); skin(g, 'cone', [[R1, 0], [R3, 5.7]], 5.7)

  // Third stage
  g = part('s3', joints.s3); k = new Kit(); j2(k, 0, 0); { const m = k.mesh(ship); m.position.y = -3.5; g.add(m); made.push(m.geometry) } k = new Kit()
  skin(g, 's3', [[R3, 0], [R3, 12.15]], 12.15); k.turned(looks.grey, [[0.01, -0.6], [2, -0.5], [R3 - 0.04, 0.3]], 40)
  for (const a of open ? [2.4] : [0.6, 0.6 + Math.PI]) { k.turned(looks.white, [[0.001, 0], [0.45, 0.5], [0.45, 1.7], [0.001, 2.4]], 12, put(Math.sin(a) * (R3 + 0.12), 0.2, Math.cos(a) * (R3 + 0.12))); k.box(looks.white, 0.24, 9.4, 0.2, Math.sin(a + 0.8) * (R3 + 0.08), 6.4, Math.cos(a + 0.8) * (R3 + 0.08), 0, a + 0.8) }
  if (open) { tank(g, 'oxygen', [...dome(3.16, 2.5, 2.1, false), ...dome(3.16, 2.5, 1.6, true)]); tank(g, 'hydrogen', [[3.16, 3.2], [3.16, 9], ...dome(3.16, 9, 2.1, true)]) }
  join(g, k)

  g = part('unit', joints.unit); skin(g, 'unit', [[R3, 0], [R3, 0.91]], 0.91); k = new Kit(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; if (open && a > TAU * 0.66 + from && a < TAU + from) continue; k.box(i % 3 ? looks.grey : looks.orange, 0.7, 0.55, 0.2, Math.sin(a) * (R3 - 0.2), 0.45, Math.cos(a) * (R3 - 0.2), 0, a) } join(g, k)

  // The shroud over the lunar module: four panels that open and fly away.
  g = part('shroud', joints.shroud); const petals: T.Group[] = []
  if (open) skin(g, 'shroud', [[R3, 0], [RC, 8.54]], 8.54)
  else {
    skin(g, 'shroud', [[R3, 0], [mix(R3, RC, 1.9 / 8.54), 1.9]], 8.54, true)
    for (let i = 0; i < 4; i++) { const hinge = new T.Group(), a = (i + 0.5) * 90 * RAD, r = mix(R3, RC, 1.9 / 8.54); hinge.position.set(Math.sin(a) * r, 1.9, Math.cos(a) * r); hinge.rotation.y = a; const inner = new T.Group(); inner.rotation.y = -a; inner.position.set(0, -1.9, -r).applyAxisAngle(vec(0, 1, 0), 0); const m = new T.LatheGeometry([new T.Vector2(r, 1.9), new T.Vector2(RC, 8.54)], 24, i * 90 * RAD, 90 * RAD), mat = new T.MeshStandardMaterial({ color: 0xe3e2dd, roughness: 0.55, side: T.DoubleSide }), mesh = new T.Mesh(m, mat); mesh.castShadow = mesh.receiveShadow = true; inner.add(mesh); hinge.add(inner); g.add(hinge); petals.push(hinge); made.push(m, mat) }
  }

  g = part('lm', joints.shroud + 0.5); const eagles = [eagle, folded].map(e => { const m = new T.Mesh(e, ship); m.castShadow = m.receiveShadow = true; g.add(m); return m }), gear = (out: boolean) => { eagles[0].visible = out; eagles[1].visible = !out }; gear(false)

  g = part('sm', joints.sm); skin(g, 'sm', [[RC, 0], [RC, 3.94], [RC - 0.12, 4.05]], 3.94, true); k = new Kit(); k.turned(looks.grey, [[0.01, 0.02], [RC - 0.02, 0.01]], 40); k.turned(looks.grey, [[RC - 0.12, 4.05], [0.01, 4.1]], 40)
  bell(k, looks.brown, 1.24, 0.32, 2.75, put(0, -2.85, 0), 32, 0); k.turned(looks.blanket, [[0.34, -0.1], [1.5, 0]], 24)
  for (let i = 0; i < 4; i++) { const a = (i * 90 + 7) * RAD, q = (l: T.Matrix4) => put(0, 0, 0, 0, a, 0).multiply(l); k.box(looks.white, 0.7, 0.85, 0.14, ...tuple(q(put(0, 2.75, RC + 0.03))), 0, a); for (const [dx, dy, rx, rz] of [[0, 0.34, 0, 0], [0, -0.34, Math.PI, 0], [0.34, 0, 0, -Math.PI / 2], [-0.34, 0, 0, Math.PI / 2]] as const) k.add(looks.dark, new T.CylinderGeometry(0.15, 0.05, 0.32, 10, 1, true), q(put(dx, 2.75 + dy, RC + 0.24, rx, 0, rz))) }
  // High-gain antenna: four dishes on a boom.
  k.rod(looks.steel, vec(0.9, -0.1, 1.4), vec(1.9, -1.5, 2.5), 0.05); for (const [x, y] of [[-0.42, 0.42], [0.42, 0.42], [-0.42, -0.42], [0.42, -0.42]] as const) k.turned(looks.white, [[0.001, 0], [0.24, 0.05], [0.4, 0.17]], 16, put(1.9 + x * 0.8, -1.55 + y, 2.55 + x * -0.55, 1.2, 0.6, 0))
  join(g, k)

  // The command module: the only part that comes home.
  g = part('cm', joints.cm); k = new Kit(); k.turned(looks.dark, [[0.01, -0.28], [0.9, -0.22], [1.6, -0.06], [1.9, 0.12]], 48); k.turned(looks.silver, [[1.9, 0.12], [1.955, 0.3], [1.9, 0.46], [1.05, 2.1], [0.62, 2.72], [0.42, 2.86], [0.42, 3.1], [0.001, 3.12]], 48)
  for (const [a, y, w, h] of [[0, 1.55, 0.34, 0.36], [0.75, 1.3, 0.3, 0.34], [-0.75, 1.3, 0.3, 0.34], [0.32, 1.95, 0.22, 0.3], [-0.32, 1.95, 0.22, 0.3]] as const) { const r = mix(1.9, 1.05, (y - 0.46) / 1.64) + 0.012; k.box(looks.glass, w, h, 0.03, Math.sin(a) * r, y, Math.cos(a) * r, -0.476, 0, 0); void a }
  for (let i = 0; i < 6; i++) { const a = i * 60 * RAD + 0.4; k.add(looks.black, new T.SphereGeometry(0.075, 8, 6), put(Math.sin(a) * 1.78, 0.72, Math.cos(a) * 1.78)) } join(g, k)

  // The escape tower with the cover it pulls off.
  g = part('les', joints.les); k = new Kit(); if (!open) k.turned(looks.white, [[1.97, -3.05], [1.95, -2.6], [1.1, -0.9], [0.66, -0.2], [0.5, 0]], 40)
  const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const; legs.forEach(([x, z], i) => { const a = vec(x * 0.52, -0.6, z * 0.52), b = vec(x * 0.3, 2.6, z * 0.3), [u, w] = legs[(i + 1) % 4]; k.rod(looks.white, a, b, 0.055); for (let j = 0; j < 3; j++) { const s = j / 3, t = (j + 1) / 3; k.rod(looks.white, a.clone().lerp(b, s), vec(u * 0.52, -0.6, w * 0.52).lerp(vec(u * 0.3, 2.6, w * 0.3), t), 0.035, 5) } })
  k.turned(looks.white, [[0.5, 2.5], [0.42, 3.1], [0.33, 3.3], [0.33, 7.7], [0.3, 8], [0.12, 8.9], [0.02, 9.2]], 24); k.turned(looks.black, [[0.335, 6.6], [0.335, 6.9]], 24); for (let i = 0; i < 4; i++) { const a = i * 90 * RAD; k.add(looks.dark, new T.CylinderGeometry(0.1, 0.24, 0.6, 12, 1, true), put(Math.cos(a) * 0.52, 2.55, Math.sin(a) * 0.52, Math.sin(a) * 0.6, 0, -Math.cos(a) * -0.6)) } join(g, k)
  return { parts, root, petals, legs: gear, dispose: () => made.forEach(m => m.dispose()) }
}
function tuple(m: T.Matrix4): [number, number, number] { const e = m.elements; return [e[12], e[13], e[14]] }

/** Launch pad 39A: the platform, the red tower with its arms, and the pit that takes the flames. */
export function buildPad(ship: T.Material) {
  const root = new T.Group(), k = new Kit(), red = looks.red, grey: Look = [0.2, 0.2, 0.2, 0.2, 0.75, 0], top = -5.6 + 4.2
  // Platform with a square hole under the engines.
  const wide = 24, deep = 20, hole = 7.6, h = 7.4; k.box(grey, wide - hole, h, deep * 2, -(wide + hole) / 2, top - h / 2, 0); k.box(grey, wide * 1.55 - hole, h, deep * 2, (wide * 1.55 + hole) / 2, top - h / 2, 0); k.box(grey, hole * 2, h, deep - hole, 0, top - h / 2, -(deep + hole) / 2); k.box(grey, hole * 2, h, deep - hole, 0, top - h / 2, (deep + hole) / 2)
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { k.box(looks.grey, 1.7, 4.6, 1.7, x * 5.5, top + 2, z * 5.5, 0, 0.785); k.box(looks.steel, 1.1, 1.2, 2.2, x * 4.9, top + 4.4, z * 4.9, 0, 0.785) }
  for (let i = 0; i < 3; i++) k.box(looks.grey, 1.4, 5.4, 1.6, 7.6, top + 2.6, 3.4 - i * 3.3, 0, 0.2)
  // Tower: 13 m square, standing 13 m from the rocket.
  const cx = 17.5, s = 6.1, floor = 6.1, n = 18, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
  for (const [x, z] of legs) k.box(red, 0.62, floor * n, 0.62, cx + x * s, top + (floor * n) / 2, z * s)
  for (let i = 0; i <= n; i++) {
    const y = top + i * floor; for (let j = 0; j < 4; j++) { const a = legs[j], b = legs[(j + 1) % 4], p = vec(cx + a[0] * s, y, a[1] * s), q = vec(cx + b[0] * s, y, b[1] * s); k.rod(red, p, q, 0.24, 4); if (i < n) { const mid = p.clone().lerp(q, 0.5).setY(y + floor); k.rod(red, p, mid, 0.13, 4); k.rod(red, q, mid, 0.13, 4) } }
    k.box(red, s * 2, 0.12, s * 2, cx, y, 0); k.rod(looks.grey, vec(cx - s, y + 1.1, -s), vec(cx - s, y + 1.1, s), 0.04, 4)
  }
  k.box(looks.grey, 3.4, floor * n, 3.4, cx + 0.8, top + (floor * n) / 2, 0)
  k.box(red, 27, 1.5, 1.8, cx - 3, top + floor * n + 4.4, 0); k.box(red, 3, 5, 3, cx, top + floor * n + 2, 0)
  root.add(k.mesh(ship))
  // Nine arms that let go one after another and swing back.
  const arms = [13.6, 23.4, 43.5, 47, 60.8, 66.6, 79.4, 89, 97.6].map((y, i) => { const a = new T.Group(), q = new Kit(), long = 6.1 + (i > 5 ? 1.9 : 0); for (const dz of [-0.8, 0.8]) for (const dy of [0, 1.7]) q.rod(red, vec(0, dy, dz), vec(-long, dy, dz * 0.8), 0.11, 4); for (let j = 0; j < 5; j++) for (const dz of [-0.8, 0.8]) q.rod(red, vec((-long * j) / 5, 0, dz), vec((-long * (j + 1)) / 5, 1.7, dz * 0.9), 0.07, 4); q.box(looks.grey, long, 0.08, 1.5, -long / 2, 0, 0); q.box(looks.white, 0.7, 1.5, 1.5, -long + 0.2, 0.8, 0); a.add(q.mesh(ship)); a.position.set(cx - s, y, 0); root.add(a); return a })
  return { root, arms, dispose: () => root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() }) }
}
