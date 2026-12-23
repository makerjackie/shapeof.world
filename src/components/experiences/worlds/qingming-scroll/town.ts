import * as T from 'three'
import { banksPiece, deckPiece } from './bridge'
import { boat, type BoatKind } from './boats'
import { Builder, Kind, seeded, type XYZ } from './builder'
import { Crowd, type Actor, type BeastKind, type FolkKind } from './folk'
import { BANK, blocked, CROSS, deckHeight, earth, footing, fromBridge, GATE_X, halfWidth, MOAT, MOAT_X, RIVER, smooth, STREET, TOWPATH, TURN, walkable, WHARF, type Block, type Way } from './land'
import type { Lamp } from './paint'
import { awning, cart, flag, gate, house, HUE, jar, lampSign, podLamp, rail, sack, silkGate, stall, table, tree, umbrella, basket, type Fan, type Goods, type HouseOptions } from './pieces'
import { SIGN } from './signs'
import { SIGHTS } from './content'

export type Walker = { actor: Actor; way: Way; s: number; dir: 1 | -1; side: number; speed: number }
/** Something with wheels or poles that goes along a way. */
export type Mover = { build: (b: Builder) => void; way: Way; s: number; dir: 1 | -1; side: number; speed: number }
export type Vessel = { kind: BoatKind; s: number; side: number; turn: number; speed: number; mast: 'up' | 'down' | 'tilt' | 'none'; load?: boolean; /** People pulling it from the bank. */ tow?: Actor[]; crew: { actor: Actor; x: number; y: number; z: number; turn: number }[]; seed: number }
export type Town = { chunks: Builder[]; deck: Builder; blocks: Block[]; lamps: Lamp[]; crowd: Crowd; walkers: Walker[]; movers: Mover[]; vessels: Vessel[]; /** Tufts and reeds, drawn without outlines of their own. */ grass: Builder[]; trees: { proto: number; x: number; y: number; z: number; turn: number; size: number; green: number }[]; protos: { trunk: Builder; fans: Fan[] }[] }

/** Would something this tall stand between a chosen viewpoint and what it looks at? */
const hides = (v: (typeof SIGHTS)[number], x: number, z: number, r: number, tall: number) => { const dx = v.at[0] - v.eye[0], dz = v.at[2] - v.eye[2], l = dx * dx + dz * dz, t = ((x - v.eye[0]) * dx + (z - v.eye[2]) * dz) / l; if (t < (tall > 8 ? -1.15 : -0.06) || t > (tall > 8 ? 0.87 : 0.8)) return false; const off = Math.hypot(x - v.eye[0] - dx * t, z - v.eye[2] - dz * t); if (tall > 8 && t < 0.5 && off < t * Math.sqrt(l) * 0.5 + 3) return true; return off < r + 1.5 + t * Math.sqrt(l) * (tall > 8 ? 0.27 : 0.16) && v.eye[1] + (v.at[1] - v.eye[1]) * t < tall + 3 }
/** The trodden square between the bridge foot and the wine house. */
const plaza = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x + 18) - 33), Math.max(0, Math.abs(z - 33) - 10)) * 1.2
const CHUNK = 44, CHUNKS = 15
export function buildTown(rich: number): Town {
  const F = Math.PI, r = seeded(1127), chunks = Array.from({ length: CHUNKS }, () => new Builder()), deck = new Builder(), blocks: Block[] = [], lamps: Lamp[] = [], crowd = new Crowd(), walkers: Walker[] = [], movers: Mover[] = [], vessels: Vessel[] = []
  const at = (x: number) => chunks[Math.min(CHUNKS - 1, Math.max(0, Math.floor((x + 340) / CHUNK)))]!
  const lit = (x: number, _y: number, z: number, reach: number, k: number) => { lamps.push({ x, z, r: reach * 1.5, k }) }
  const put = (x: number, z: number, turn: number, w: number, d: number, draw: (b: Builder) => void, solid = true, y = Math.max(BANK, earth(x, z)) - 0.02) => { const b = at(x); b.place(x, y, z, turn, () => draw(b)); if (solid) blocks.push({ x, z, w, d, turn }) }
  // Life leaks out of the door: water jars, firewood, baskets, a bench, washing on a pole.
  const clutter = (b: Builder, o: HouseOptions) => {
    const z = o.d / 2 + 1, side = r() < 0.5 ? 1 : -1, x = side * (o.w / 2 - 0.7), q = r()
    if (q < 0.26) { for (let i = 0; i < 3; i++) jar(b, x - side * i * 0.55, 0, z + (i % 2) * 0.3, 1 + r() * 0.5, ['#5b5446', '#6f6a58', '#46413a'][i]) }
    else if (q < 0.46) for (let i = 0; i < 15; i++) { b.ink(i % 3 ? HUE.old : HUE.pale, Kind.Bark); const row = i < 6 ? 0 : i < 11 ? 1 : 2, k = i - [0, 6, 11][row]!; b.tube([[x - side * (k + row * 0.5) * 0.2, 0.1 + row * 0.17, z - 0.55], [x - side * (k + row * 0.5) * 0.2, 0.1 + row * 0.17, z + 0.5 + (i % 4) * 0.05]], 0.09, 0.08, 6) }
    else if (q < 0.64) { basket(b, x, 0, z, 0.36, HUE.cloth); basket(b, x - side * 0.85, 0, z + 0.1, 0.3); if (r() < 0.6) basket(b, x - side * 0.4, 0, z + 0.65, 0.26, '#95935c') }
    else if (q < 0.8) { b.ink(HUE.pale, Kind.Wood); b.box(x - side * 0.4, 0.42, z, 1.5, 0.07, 0.3); for (const i of [-0.6, 0.6]) b.beam([x - side * 0.4 + i, 0, z], [x - side * 0.4 + i, 0.4, z], 0.07, 0.24) }
    else { b.ink(HUE.old); for (const i of [0, 1]) b.tube([[x - side * i * 2.6, 0, z + 0.5], [x - side * i * 2.6, 2.1, z + 0.5]], 0.045, 0.04, 5); b.beam([x, 2, z + 0.5], [x - side * 2.6, 2, z + 0.5], 0.04); for (const [i, c] of [[0.5, '#d9cba6'], [1.3, '#6d8088'], [2.05, '#a5674c']] as const) { b.ink(c, Kind.Cloth); for (const k of [1, -1]) b.quad([x - side * i - k * 0.3, 0.85, z + 0.5 + k * 0.02], [x - side * i + k * 0.3, 0.85, z + 0.5 + k * 0.02], [x - side * i + k * 0.3, 2, z + 0.5 + k * 0.02], [x - side * i - k * 0.3, 2, z + 0.5 + k * 0.02], [0, 1, 0.6, 0]) } }
  }
  const home = (x: number, z: number, turn: number, o: HouseOptions, extra?: (b: Builder) => void) => put(x, z, turn, o.w + 0.8, o.d + 0.8, b => { house(b, o, r, lit); if (!o.stilts && !extra && !o.awning) clutter(b, o); extra?.(b) })
  const stand = (kind: FolkKind | BeastKind, x: number, z: number, turn: number, dress = r() * 16 | 0, y = footing(x, z)): Actor => crowd.add(kind, x, y, z, turn, dress)

  // ---- The bridge and what stands on it.
  const chair = (b: Builder) => { b.ink(HUE.old); for (const s of [1, -1]) b.tube([[s * 0.42, 0.98, 1.9], [s * 0.42, 0.98, -1.9]], 0.035, 0.035, 5); b.ink(HUE.inside, Kind.Mat); b.box(0, 1.05, 0, 0.8, 1.15, 0.9, true); b.ink(HUE.dark); for (const s of [1, -1]) for (const k of [1, -1]) b.beam([s * 0.41, 0.45, k * 0.46], [s * 0.41, 1.66, k * 0.46], 0.05); b.ink(HUE.dark, Kind.Oilpaper); b.skin(4, 1, (u, w) => { const t = u * 6.283 + 0.785, q = (1 - w) * 0.78; return [-Math.cos(t) * q * 0.9, 1.66 + w * 0.34, Math.sin(t) * q] }) }
  const bridge = (b: Builder, draw: () => void) => b.place(0, 0, 0, -TURN, draw)
  bridge(at(0), () => banksPiece(at(0))); bridge(deck, () => {
    deckPiece(deck)
    const goods: Goods[] = ['fruit', 'tool', 'bun', 'pot', 'cloth', 'fish', 'fan']
    ;[[-17.6, 1], [-14.2, 1], [-10.6, 1], [-16.4, -1], [-12.4, -1], [-8.8, -1], [9.6, -1], [13, -1], [16.8, -1], [11.4, 1], [15.4, 1], [18.6, 1]].forEach(([s, k], i) => { const [lx, lz] = fromBridge(s!, k! * 3); lit(lx, 0, lz, 4, 0.6); stall(deck, k! * 3.35, deckHeight(s!) - 0.02, -s!, -k! * Math.PI / 2, goods[i % 7]!, r, i % 3 === 1 ? 'umbrella' : 'awning', i % 3 === 1 ? 'yinzi' : undefined) })
  })
  const onDeck = (s: number, t: number, kind: FolkKind | BeastKind, turn: number, dress?: number) => { const [x, z] = fromBridge(s, t); return stand(kind, x, z, turn - TURN, dress, deckHeight(s)) }
  // People hang over the downstream rail, watching the boat come in.
  for (let i = 0; i < 17; i++) { const s = -8 + i * 1 + r() * 0.4; if (r() < 0.86) onDeck(s, 3.98, r() < 0.62 ? 'lean' : r() < 0.6 ? 'wave' : 'child', Math.PI / 2 + (r() - 0.5) * 0.5) }
  for (let i = 0; i < 8; i++) onDeck(-7 + i * 2 + r(), -3.98, r() < 0.7 ? 'lean' : 'scholar', -Math.PI / 2 + (r() - 0.5) * 0.6)
  for (const [s, t] of [[-17.6, 2.3], [-14.2, 2.2], [-10.6, 2.2], [-16.4, -2.2], [-12.4, -2.3], [13, -2.3], [16.8, -2.2], [11.4, 2.3], [15.4, 2.2]] as const) { onDeck(s + 0.3, t, r() < 0.5 ? 'woman' : 'worker', t > 0 ? Math.PI / 2 : -Math.PI / 2); if (r() < 0.6) onDeck(s - 0.6, t * 0.92, r() < 0.4 ? 'child' : 'scholar', t > 0 ? Math.PI / 2 : -Math.PI / 2) }

  // The jam at the crown: a sedan chair going north meets a horseman going south.
  bridge(deck, () => deck.place(0, deckHeight(-4.6), 4.6, 0, () => chair(deck))); onDeck(-6.1, 0, 'worker', F, 4); onDeck(-3.1, 0, 'worker', F, 4); onDeck(-1.2, 0.9, 'wave', F, 1)
  onDeck(2.6, -0.2, 'horse', 0); onDeck(2.6, -0.2, 'rider', 0, 3); onDeck(0.6, -0.9, 'wave', 0, 9); onDeck(4.6, 0.4, 'worker', 0, 7)

  // ---- South bank: the plaza at the bridge foot and the wine house with its tied scaffold.
  home(-45, 46, F / 2, { w: 12, d: 8, h: 3, floors: 2, style: 'half', open: true, tables: 3 }, b => {
    b.place(0, 0, 6.6, 0, () => silkGate(b, 7.4, 1.5, 11.5, r)); lampSign(b, -2.6, 7.9, 'jiaodian', lit); lampSign(b, 2.6, 7.9, 'meilu', lit); flag(b, 6.6, 0, 6.4, 9.6, 'xinjiu', -0.3, 1.5, 3.1)
  })
  home(-46, 60, F / 2, { w: 9, d: 7, style: 'gable' }); home(-28, 62, F, { w: 13, d: 8, style: 'half' })
  home(1, 46, F, { w: 12, d: 8.4, style: 'half', open: true, tables: 3 }); home(17, 43, F, { w: 11, d: 7, open: true, tables: 3 }); home(32, 46, F, { w: 12, d: 8, style: 'half', open: true, tables: 2 }); home(9, 58, 0, { w: 12, d: 7 }); home(48, 56, F, { w: 9, d: 7, thatch: true, style: 'half' })
  for (const [x, z, turn, g, c, s] of [[-17, 25, 2.4, 'tool', 'awning', undefined], [-24.5, 22.5, 0.1, 'fruit', 'awning', undefined], [-3, 30.5, -2.6, 'bun', 'awning', undefined], [6, 32.5, F, 'fish', 'awning', undefined], [-22, 38.5, F, 'medicine', 'umbrella', 'xiangyin'], [-29.5, 23, 0, 'cloth', 'awning', undefined], [14, 34, F, 'pot', 'umbrella', 'yinzi']] as const) { lit(x, 0, z, 4.4, 0.55); put(x, z, turn, 2.2, 1.2, b => stall(b, 0, 0, 0, 0, g, r, c, s)); const c2 = Math.cos(turn), s2 = Math.sin(turn); stand('sit', x - s2 * 0.9, z - c2 * 0.9, turn); for (let k = 0; k < 3; k++) if (r() < 0.8) stand((['woman', 'worker', 'scholar', 'child'] as const)[r() * 4 | 0], x + s2 * (1.5 + r() * 0.7) + (k - 1) * 0.8 * c2, z + c2 * (1.5 + r() * 0.7) - (k - 1) * 0.8 * s2, turn + F + (r() - 0.5)) }
  put(-12.5, 40, 0, 1, 1, b => umbrella(b, 0, 0, 0, 2.1, 2.7, 2, 'yinzi')); stand('sit', -12.5, 39, F); stand('worker', -11.2, 38, -0.4); stand('scholar', -13.8, 38.2, 0.5)

  // North row of the market street: backs to the river.
  home(-43, 16, 0, { w: 11, d: 7, open: true, tables: 3, awning: true }); home(-57, 17, 0, { w: 12, d: 8, style: 'half', open: true, shop: 'pot' }); home(-72, 16, 0, { w: 11, d: 7.4, open: true, tables: 3 }, b => flag(b, 5, 0, 5, 7, 'xiaojiu', 0.2, 1, 2.3)); home(-88, 14, 0, { w: 13, d: 8, style: 'half', open: true, shop: 'cloth' }); home(-104, 12, 0, { w: 11, d: 7, open: true, tables: 2, awning: true }); home(-121, 10, 0, { w: 12, d: 8, thatch: true, open: true })
  // South row.
  home(-64, 47, F, { w: 12, d: 8, style: 'half', open: true, tables: 3 }); home(-79, 46, F, { w: 11, d: 7, open: true, shop: 'tool' }); home(-94, 46, F, { w: 13, d: 8, style: 'half' }); home(-110, 43, F, { w: 11, d: 7, open: true, tables: 2, awning: true }); home(-126, 42, F, { w: 11, d: 7, style: 'half' })
  put(-134, 14, 0.4, 3, 2, b => { awning(b, 0, 0, 0, 3, 2.4, 2.4); table(b, 0, 0); for (const [i, s] of [[-1, 'shenke'], [0, 'kanming'], [1, 'jueyi']] as const) { b.ink(HUE.white, Kind.Sign); b.sign(i * 0.72, 1.75, 1.4, 0.52, 1.1, SIGN[s]) } }); stand('sit', -134, 13.2, 0.4); stand('scholar', -133.2, 16.2, F); stand('worker', -135.2, 16.4, F - 0.4)

  // ---- Moat, its flat bridge, and the gate.
  put(MOAT_X, 26, 0, 0, 0, b => {
    b.ink('#b08f63', Kind.Wood); b.box(0, 0.12, 0, MOAT * 2 + 7, 0.24, 8.4, true); b.ink('#d9c393', Kind.Wood); for (const s of [1, -1]) { b.box(0, 0.05, s * 4.25, MOAT * 2 + 7, 0.45, 0.1, true); rail(b, [-MOAT - 3.4, 0.24, s * 4.1], [MOAT + 3.4, 0.24, s * 4.1], 1.05, HUE.wood) }
    for (const x of [-4, 0, 4]) for (const z of [-3.6, 0, 3.6]) { b.ink(HUE.old, Kind.Wood); b.tube([[x, -4.6, z], [x, 0, z]], 0.17, 0.15, 7) }
  }, false)
  for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1; stand(r() < 0.72 ? 'lean' : 'child', MOAT_X - 8 + i * 1.3, 26 + s * 3.7, s > 0 ? 0 : F, undefined, BANK + 0.25) }
  put(GATE_X, 26, F / 2, 0, 0, b => gate(b, lit), false); blocks.push({ x: GATE_X, z: 37.6, w: 14, d: 16, turn: 0 }, { x: GATE_X, z: 14.4, w: 14, d: 16, turn: 0 })
  stand('sit', GATE_X + 9, 19.4, 0.8); stand('sit', GATE_X + 11, 20.4, 2.2)

  // ---- Inside the gate: Sun's Inn, the crossroads, the physician's house at the end of the scroll.
  home(-222, 9, 0, { w: 16, d: 9, h: 3.4, floors: 2, style: 'half', open: true, tables: 4, rise: 4 }, b => {
    b.place(0, 0, 8, 0, () => silkGate(b, 12, 1.7, 12.5, r, 1)); lampSign(b, 2.6, 9.6, 'zhengdian', lit, 2.4, 0.72); lampSign(b, -2.6, 9.6, 'zhengdian', lit, 2.4, 0.72); for (const x of [-1.6, -0.5, 0.6, 1.6]) podLamp(b, x, 3.4, 8.8, lit); flag(b, -7.4, 0, 8.6, 9.5, 'sunyang', 0, 1, 3.4)
  })
  home(-203, 11, 0, { w: 11, d: 7, open: true, shop: 'pot' }); home(-236.8, 12, 0, { w: 9.4, d: 7, style: 'half', open: true, tables: 1 }); home(-261, 11, 0, { w: 13, d: 8, style: 'half', open: true, shop: 'medicine', standing: 'liujia' }, b => { b.place(0, 0, 5.2, 0, () => silkGate(b, 6.4, 1.1, 7.4, r)); b.ink(HUE.white, Kind.Sign); b.sign(-4.8, 2.4, 5.2, 0.8, 0.8, SIGN.xiang) })
  home(-277, 11, 0, { w: 11, d: 7, open: true, shop: 'cloth', board: 'wangjia' }); home(-296, 10, 0, { w: 13, d: 8, style: 'half', open: true, board: 'zhao', tables: 1 }, b => { b.ink(HUE.white, Kind.Sign); b.sign(-5.6, 2.1, 5.2, 0.56, 2.7, SIGN.jixiang); b.sign(5.6, 2.1, 5.2, 0.56, 2.7, SIGN.jixiang); b.ink(HUE.old); for (const x of [-5.6, 5.6]) for (const k of [-0.32, 0.32]) b.beam([x + k, 0, 5.2], [x + k, 3.6, 5.2], 0.07) })
  home(-206, 42, F, { w: 12, d: 8, style: 'half', open: true, tables: 2 }); home(-222, 41, F, { w: 12, d: 7, open: true, shop: 'tool', awning: true }); home(-236.4, 43, F, { w: 9, d: 7.4, style: 'half', open: true, tables: 1 }); home(-262, 43, F, { w: 13, d: 8, style: 'half', open: true, tables: 3, standing: 'wangyuanwai' }); home(-278, 42, F, { w: 11, d: 7, open: true, shop: 'pot' }); home(-294, 43, F, { w: 13, d: 8, style: 'half', open: true, tables: 2, standing: 'yangjia' })
  for (const [x, z, turn, g, c, s] of [[-212, 21, 0, 'fruit', 'umbrella', undefined], [-231, 20.5, 0, 'fan', 'umbrella', 'xiangyin'], [-252, 20, 0.4, 'bun', 'umbrella', undefined], [-268, 34, F, 'tool', 'awning', undefined], [-240, 33.5, F, 'medicine', 'awning', undefined], [-284, 20, 0, 'cloth', 'umbrella', undefined], [-216, 33, F, 'fish', 'awning', undefined]] as const) { lit(x, 0, z, 4.4, 0.55); put(x, z, turn, 2.2, 1.2, b => stall(b, 0, 0, 0, 0, g, r, c, s)); const k2 = Math.cos(turn); stand('sit', x, z - 0.9 * k2, turn); stand('woman', x - 0.7, z + 1.6 * k2, turn + F); stand('worker', x + 0.6, z + 1.5 * k2, turn + F) }
  // Pedlars wherever there is room along the street.
  const wares: Goods[] = ['fruit', 'cloth', 'bun', 'tool', 'pot', 'fish', 'fan', 'medicine']
  for (const [from, to] of [[-136, -52], [-300, -200], [22, 128]] as const) for (let x = from; x < to; x += 6.2 + r() * 2.5) for (const k of [1, -1]) {
    if (r() > 0.74) continue; const q = STREET.point(STREET.near(x, 26).s, 0), side = 5.3 + r() * 0.9, px = q.x + q.dz * side * k, pz = q.z - q.dx * side * k; if (x > 0 && k * -q.dx > 0 && r() < 0.5) continue
    if (blocks.some(b => Math.abs(b.x - px) < b.w / 2 + 1.8 && Math.abs(b.z - pz) < b.d / 2 + 1.5) || CROSS.near(px, pz).d < 6 || Math.abs(px + 239) < 8) continue
    const turn = Math.atan2(q.x - px, q.z - pz), c = Math.cos(turn), n = Math.sin(turn), kind = r(); lit(px + n, 0, pz + c, 4.4, 0.6); put(px, pz, turn, 2.2, 1.2, b => stall(b, 0, 0, 0, 0, wares[r() * 8 | 0]!, r, kind < 0.45 ? 'umbrella' : kind < 0.85 ? 'awning' : 'none', kind < 0.12 ? 'yinzi' : undefined)); stand(r() < 0.6 ? 'sit' : 'worker', px - n * 0.95, pz - c * 0.95, turn)
    for (let i = 0; i < 2; i++) if (r() < 0.6) stand((['woman', 'worker', 'scholar', 'child', 'hat'] as const)[r() * 5 | 0], px + n * 1.5 + (i - 0.5) * 1.1 * c, pz + c * 1.5 - (i - 0.5) * 1.1 * n, turn + F + (r() - 0.5) * 0.6)
  }
  // The storyteller's ring at the corner.
  for (let i = 0; i < 17; i++) { const a = i / 17 * 5.4 - 0.4, q = 2.6 + (i % 2) * 0.8; stand((['scholar', 'worker', 'child', 'woman', 'worker'] as const)[i % 5]!, -239 + Math.cos(a) * q, 22.6 + Math.sin(a) * q, Math.atan2(-Math.cos(a), -Math.sin(a))) } stand('wave', -239, 22.4, 0.5, 9)
  // The pawnshop sign is small and round.
  put(-254.6, 34, F, 0.4, 0.4, b => { b.ink(HUE.old); b.beam([0, 0, 0], [0, 3.6, 0], 0.09); b.ink(HUE.white, Kind.Sign); b.sign(0, 3.1, 0.06, 0.9, 0.9, SIGN.jie) })

  // ---- North bank: grain boats, houses on stilts over the water.
  for (const [x, z, w] of [[74, -4, 10], [58, -9, 11], [41, -12, 9]] as const) { const y = Math.max(BANK, 2.6); put(x, z, F, w + 0.6, 6.6, b => house(b, { w, d: 6, open: true, tables: 3, stilts: 3.4, plinth: 0.3 }, r, lit), true, y) }
  home(28, -42, 0, { w: 12, d: 8, style: 'half', open: true, tables: 2 }); home(44, -39, 0, { w: 12, d: 7.4, open: true, shop: 'pot', awning: true }); home(60, -36, 0, { w: 13, d: 8, style: 'half', open: true, tables: 3 }, b => { b.place(-1, 0, 5.4, 0, () => silkGate(b, 5, 1.1, 7.2, r)); flag(b, 5.6, 0, 5.2, 7.4, 'xiaojiu', 0.1, 1.1, 2.3) }); home(77, -32, 0, { w: 12, d: 7.4, open: true, tables: 2 }); home(93, -29, 0, { w: 11, d: 7, thatch: true, open: true }); home(110, -28, 0, { w: 13, d: 8, style: 'half', open: true, tables: 3, awning: true }); home(4, -45, 0.1, { w: 12, d: 8, style: 'half' }); home(-14, -47, 0.3, { w: 11, d: 7 }); home(-32, -56, 0.5, { w: 12, d: 8, style: 'half' }); home(-50, -72, 0.7, { w: 11, d: 7, thatch: true })
  // Grain on the wharf, checked in by a clerk.
  put(98, 4, -0.2, 5, 3, b => { for (let i = 0; i < 26; i++) { const row = i < 13 ? 0 : i < 21 ? 1 : 2, k = i - [0, 13, 21][row]!, n = [5, 4, 3][row]!; sack(b, (k % n - (n - 1) / 2) * 0.98, row * 0.34, (Math.floor(k / n) - 1) * 0.62, (r() - 0.5) * 0.3) } }); put(92, 1, 0, 1.6, 1, b => { umbrella(b, 0, -0.6, 0, 1.7, 2.5); table(b, 0, 0, 0, 1.4, false) }); stand('scholar', 92, -0.2, 0, 4); stand('sit', 93.2, 0.2, 0.2, 2)

  // ---- Out in the country: thatch, fields, a threshing floor.
  home(172, -42, 0.2, { w: 10, d: 6, thatch: true, h: 2.5 }); home(186, -47, -0.5, { w: 8, d: 5.4, thatch: true, h: 2.4 }); home(204, -44, 0.1, { w: 11, d: 6.4, thatch: true, h: 2.5 }); home(214, -56, 0.6, { w: 8, d: 5, thatch: true, h: 2.4 }); home(146, -36, 0, { w: 10, d: 6.4, thatch: true, open: true, tables: 2 }); home(131, -31, 0, { w: 10, d: 6.6, open: true, tables: 2 })
  put(179, -34, 0, 0, 0, b => { rail(b, [-12, 0, 3], [-3, 0, 3], 1); rail(b, [3, 0, 3], [15, 0, 2], 1); b.ink(HUE.stone); b.loft([[0, 0.62, 0.62, 6, -1], [0.3, 0.62, 0.62, 6, -1]], 12, true); jar(b, 8, 0, -1.5, 1.2); basket(b, 4, 0, -2, 0.36) }, false)

  // ---- Fill in the lanes behind the main street.
  const busy = (x: number, z: number, w: number, d: number) => { if (Math.abs(x - MOAT_X) < MOAT + 9 || Math.abs(x - GATE_X) < 19) return true; const q = RIVER.near(x, z); if (q.d < halfWidth(q.s) + 9 || STREET.near(x, z).d < 12 || CROSS.near(x, z).d < 9 || TOWPATH.near(x, z).d < 7 || WHARF.near(x, z).d < 7) return true; return blocks.some(b => Math.abs(b.x - x) < (Math.max(b.w, b.d) + Math.max(w, d)) / 2 + 1.2 && Math.abs(b.z - z) < (Math.max(b.w, b.d) + Math.max(w, d)) / 2 * 0.86 + 0.8) }
  for (let x = -310; x < 136; x += 13.5) for (const z of [-84, -68, -53, -38, -22, -7, 58, 73, 88]) {
    const q = x + (r() - 0.5) * 5, k = z + (r() - 0.5) * 5, w = 8 + r() * 5, d = 6 + r() * 2.4, town = x < 90 ? 0.84 : 0.5
    if (r() > town * rich || busy(q, k, w, d) || SIGHTS.some(v => hides(v, q, k, 6, 6.5))) continue
    home(q, k, k > 26 ? (r() < 0.7 ? F : 0) : r() < 0.75 ? 0 : F, { w, d, style: r() < 0.42 ? 'half' : 'gable', thatch: r() < 0.16, h: 2.7 + r() * 0.5, tone: r() < 0.3 ? HUE.tileDark : undefined })
  }

  // ---- Trees: pollarded willows along the water, bare trees in the country.
  const protos = Array.from({ length: 9 }, (_, i) => { const trunk = new Builder(), fans = tree(trunk, seeded(40 + i * 7), i < 6 ? 'willow' : 'bare'); return { trunk, fans } }), trees: Town['trees'] = []
  const plant = (x: number, z: number, proto: number, size = 0.85 + r() * 0.5) => {
    const y = earth(x, z); if (y < 1.4 || STREET.near(x, z).d < 5 || CROSS.near(x, z).d < 5 || blocks.some(b => Math.abs(b.x - x) < Math.max(b.w, b.d) / 2 + 1.6 && Math.abs(b.z - z) < Math.max(b.w, b.d) / 2 + 1.6)) return
    if (SIGHTS.some(v => hides(v, x, z, 1.6, 15))) return
    if (trees.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 14)) return
    trees.push({ proto, x, y, z, turn: r() * 6.28, size, green: 0.75 + r() * 0.5 }); blocks.push({ x, z, w: 0.7, d: 0.7, turn: 0 })
  }
  for (let s = 40; s < RIVER.length - 20; s += 9) for (const k of [1, -1]) { if (r() < 0.32) continue; const q = RIVER.point(s, 0), away = halfWidth(s) + 6.5 + r() * 2.5, p = { x: q.x + q.dz * k * away, z: q.z - q.dx * k * away }; if (Math.hypot(p.x, p.z) < 27) continue; plant(p.x, p.z, r() * 6 | 0, 1 + r() * 0.5) }
  for (let i = 0; i < 16; i++) { plant(GATE_X + (r() - 0.5) * 5, (i < 8 ? -8 - i * 11 : 50 + (i - 8) * 9) + r() * 3, 4 + (r() * 4 | 0)); plant(MOAT_X + (r() < 0.5 ? -1 : 1) * (MOAT + 5 + r() * 2), -70 + i * 11, r() * 6 | 0) }
  for (let i = 0; i < 150 * rich; i++) { const x = 100 + r() * 165, z = -92 + r() * 170; plant(x, z, r() < 0.6 ? 6 + (r() * 3 | 0) : r() * 6 | 0, 0.9 + r() * 0.6) }
  for (let i = 0; i < 130 * rich; i++) plant(-318 + r() * 420, r() < 0.5 ? -92 + r() * 90 : 40 + r() * 60, r() < 0.8 ? r() * 6 | 0 : 6 + (r() * 3 | 0))

  // ---- Grass at every edge people do not tread, reeds along the water.
  const grass = Array.from({ length: CHUNKS }, () => new Builder()), blade = (b: Builder, x: number, y: number, z: number, h: number, w: number) => { const a = r() * 6.28, dx = Math.cos(a) * w, dz = Math.sin(a) * w, lx = (r() - 0.5) * h * 0.7, lz = (r() - 0.5) * h * 0.7; for (const k of [1, -1]) { const p = [b.vertex([x - dx * k, y - 0.05, z - dz * k], [0, 1, 0], 0, 0, 0.72), b.vertex([x + dx * k, y - 0.05, z + dz * k], [0, 1, 0], 0, 0, 0.72), b.vertex([x + lx, y + h, z + lz], [0, 1, 0], 0, h * 2, 1.12)]; for (const q of p) b.kind[q * 4 + 3] = 0; b.idx.push(...p) } }
  const tuft = (x: number, z: number, h: number, n: number, tone: string) => { const y = earth(x, z); if (y < -0.4 || blocked(blocks, x, z, 0.3)) return; const b = grass[Math.min(CHUNKS - 1, Math.max(0, Math.floor((x + 340) / CHUNK)))]!; b.ink(tone, Kind.Cloth); for (let i = 0; i < n; i++) blade(b, x + (r() - 0.5) * h * 1.3, y, z + (r() - 0.5) * h * 1.3, h * (0.6 + r() * 0.7), 0.028 + h * 0.03) }
  const greens = ['#8d9a5e', '#7c8f5c', '#a3a067', '#6f8458']
  for (let i = 0; i < 5200 * rich; i++) { const x = -315 + r() * 575, z = -70 + r() * 150, way = Math.min(STREET.near(x, z).d - 1.5, plaza(x, z), CROSS.near(x, z).d, WHARF.near(x, z).d, TOWPATH.near(x, z).d); if (way < 3.4 || r() > 0.35 + way * 0.06 || Math.hypot(x, z) < 12) continue; tuft(x, z, 0.26 + r() * 0.34, 6, greens[r() * 4 | 0]!) }
  for (let s = 30; s < RIVER.length - 10; s += 0.8 / rich) for (const k of [1, -1]) { if (r() < 0.45) continue; const q = RIVER.point(s, 0), away = halfWidth(s) + 0.6 + r() * 4.4, x = q.x + q.dz * k * away, z = q.z - q.dx * k * away; if (Math.hypot(x, z) < 21 || WHARF.near(x, z).d < 4) continue; tuft(x, z, away < halfWidth(s) + 2 && Math.sin(s * 0.21 + k) > 0.1 ? 0.7 + r() * 0.5 : 0.3 + r() * 0.25, 6, greens[r() * 4 | 0]!) }
  for (const t of trees) for (let i = 0; i < 5; i++) { const a = r() * 6.28; tuft(t.x + Math.cos(a) * (0.6 + r()), t.z + Math.sin(a) * (0.6 + r()), 0.22 + r() * 0.2, 5, greens[r() * 4 | 0]!) }

  // ---- People and animals on the move.
  const walk = (kind: Actor['kind'], way: Way, s: number, dir: 1 | -1, side: number, speed: number, dress = r() * 16 | 0): Walker => { const w: Walker = { actor: crowd.add(kind, 0, 0, 0, 0, dress, 1), way, s, dir, side, speed }; walkers.push(w); return w }
  const pick = (): FolkKind => { const q = r(); return q < 0.34 ? 'worker' : q < 0.5 ? 'porter' : q < 0.66 ? 'scholar' : q < 0.8 ? 'woman' : q < 0.9 ? 'hat' : 'child' }
  const B0 = STREET.near(0, 0).s, wide = (s: number) => Math.abs(s - B0) < 24 ? 2.1 : 3.4
  for (let i = 0; i < 92; i++) { const s = B0 - 24 + r() * 48, k = r() < 0.5 ? 1 : -1; walk(pick(), STREET, s, k, k * (1 + r() * 1.4), 0.4 + r() * 0.5) }
  for (let i = 0; i < 230 * rich; i++) { const s = 96 + r() * (STREET.length - 110), k = r() < 0.5 ? 1 : -1; walk(pick(), STREET, s, k, k * (0.4 + r() * wide(s)), 0.6 + r() * 0.6) }
  for (let i = 0; i < 9; i++) walk(r() < 0.5 ? 'porter' : 'hat', STREET, 8 + r() * 95, r() < 0.7 ? 1 : -1, (r() - 0.5) * 2, 0.8 + r() * 0.3)
  for (let i = 0; i < 34 * rich; i++) { const k = r() < 0.5 ? 1 : -1; walk(pick(), CROSS, 30 + r() * 120, k, k * (0.5 + r() * 2.4), 0.6 + r() * 0.5) }
  // Donkeys bringing charcoal into town; camels going out.
  for (let i = 0; i < 5; i++) walk('donkey', STREET, 58 - i * 3.1, 1, 0.3 + (i % 2) * 0.3, 0.85); walk('worker', STREET, 61, 1, 0.2, 0.85, 3); walk('hat', STREET, 37, 1, 0.6, 0.85, 5)
  for (let i = 0; i < 4; i++) walk('camel', STREET, STREET.near(-168, 26).s + i * 4.2, -1, -0.6, 0.62); walk('worker', STREET, STREET.near(-161, 26).s, -1, -0.9, 0.62, 2)
  for (let i = 0; i < 5; i++) walk('pig', STREET, STREET.near(-66, 33).s + i * 0.9, 1, 2.6 + (i % 3) * 0.7, 0.5); walk('worker', STREET, STREET.near(-63, 33).s, 1, 3, 0.5, 8)
  const team = (s: number, dir: 1 | -1, side: number, load: 'mat' | 'wood' | 'grain', beasts: BeastKind[], speed: number) => { movers.push({ build: b => cart(b, load), way: STREET, s, dir, side, speed }); beasts.forEach((k, i) => walk(k, STREET, s + dir * (3.9 + (i >> 1) * 2.3), dir, side + (beasts.length > 1 ? (i % 2 ? 0.45 : -0.45) : 0), speed)); walk('worker', STREET, s + dir * 3.4, dir, side + 1.3, speed, 1) }
  team(STREET.near(-96, 30).s, 1, 1.4, 'mat', ['ox', 'ox'], 0.55); team(STREET.near(-30, 32).s, -1, -1.6, 'wood', ['donkey'], 0.6); team(STREET.near(-206, 26).s, 1, 1.4, 'grain', ['ox', 'ox'], 0.5); team(STREET.near(80, -17).s, 1, 1, 'grain', ['donkey', 'donkey'], 0.6); team(STREET.near(-270, 27).s, -1, -1.4, 'mat', ['ox'], 0.5)
  for (const [x, z, d] of [[-218, 26, 1], [-14, 26, -1], [-256, 27, -1]] as const) { const s = STREET.near(x, z).s, side = d * -1.2; movers.push({ build: chair, way: STREET, s, dir: d, side, speed: 0.72 }); walk('worker', STREET, s + 1.5, d, side, 0.72, 4); walk('worker', STREET, s - 1.5, d, side, 0.72, 4) }
  for (const [x, d] of [[-52, 1], [-140, -1], [-232, 1]] as const) { const s = STREET.near(x, 30).s; walk('horse', STREET, s, d, d * 0.8, 0.8); walk('rider', STREET, s, d, d * 0.8, 0.8, 3); walk('worker', STREET, s + d * 1.9, d, d * 1.5, 0.8, 9) }
  // Rice from boat to shore, one sack at a time.
  for (let i = 0; i < 9; i++) walk(i % 2 ? 'worker' : 'sack', WHARF, 16 + i * 4.6, i % 2 ? 1 : -1, i % 2 ? 0.8 : -0.8, 0.7, i)
  // Loose groups talking.
  for (let i = 0; i < 40 * rich; i++) { const q = STREET.point(110 + r() * (STREET.length - 125), (r() < 0.5 ? 1 : -1) * (3.6 + r() * 2)); if (!walkable(blocks, q.x, q.z) || Math.hypot(q.x, q.z) < 23) continue; const a = r() * 6.28; stand(r() < 0.5 ? 'scholar' : 'worker', q.x, q.z, a); stand(r() < 0.5 ? 'woman' : 'scholar', q.x + Math.sin(a) * 1.05, q.z + Math.cos(a) * 1.05, a + F) }

  // The square is where people stop: to buy, to wait, to stare at the river.
  for (let i = 0; i < 46 * rich; i++) { const x = -36 + r() * 58, z = 25 + r() * 15; if (!walkable(blocks, x, z)) continue; const a = r() * 6.28; stand(pick(), x, z, a); if (r() < 0.55) stand(pick(), x + Math.sin(a) * 1.05, z + Math.cos(a) * 1.05, a + F) }

  // ---- Boats.
  const mid = RIVER.near(0, 0).s, crew = (list: readonly (readonly [FolkKind, number, number, number, number, number?])[]) => list.map(([kind, x, y, z, turn, dress]) => { const actor = crowd.add(kind, 0, 0, 0, 0, dress ?? r() * 16 | 0); actor.ride = true; return { actor, x, y, z, turn } })
  vessels.push(
    // Coming up to the bridge with the mast going down: the scene everyone on the bridge is watching.
    { kind: 'grain', s: mid + 25, side: 1.5, turn: 1, speed: -0.32, mast: 'tilt', seed: 5, crew: crew([['wave', -1.4, 2.9, 6.4, 0.2, 0], ['wave', 1.3, 2.9, 6.9, -0.3, 2], ['lean', 1.9, 1.2, 8.3, 1.2, 1], ['lean', -1.9, 1.2, 8.4, -1.2, 5], ['worker', 0.6, 1.3, 7.7, 0.5, 3], ['worker', -0.7, 1.4, 8.6, 2.8, 6], ['wave', 0, 1.9, 9.8, 0, 4], ['haul', 1.1, 1.3, -8.4, 0.4, 7], ['haul', -1.1, 1.3, -8.2, -0.4, 1], ['worker', 0, 1.6, -9.4, 0, 2]]) },
    { kind: 'passenger', s: mid - 40, side: 3, turn: 1, speed: -0.42, mast: 'up', seed: 8, tow: Array.from({ length: 5 }, (_, i) => { const a = crowd.add('haul', 0, 0, 0, 0, i * 2, 1); a.ride = true; return a }), crew: crew([['worker', 1.2, 1.1, 8, 0], ['scholar', -0.9, 1.2, 8.8, 0.3], ['haul', 0.7, 1.4, -9.6, 0], ['haul', -0.7, 1.4, -9.6, 0]]) },
    { kind: 'grain', s: mid - 66, side: 6, turn: -1, speed: 0.36, mast: 'none', load: true, seed: 11, crew: crew([['lean', 1, 1.6, 9.2, 0.2], ['lean', 0.3, 1.6, 9.5, 0], ['lean', -0.4, 1.6, 9.5, 0], ['lean', -1.1, 1.6, 9.2, -0.2], ['haul', 0.8, 1.5, 8.2, 0], ['haul', -0.6, 1.5, 8.2, 0], ['worker', 0, 1.6, -9.3, 0]]) },
    { kind: 'grain', s: mid + 87, side: 11.4, turn: 1, speed: 0, mast: 'up', load: true, seed: 2, crew: crew([['sack', 0.4, 1.3, 7.2, 1.6], ['worker', -1, 1.3, 7.8, 1]]) }, { kind: 'grain', s: mid + 113, side: 11.6, turn: 1, speed: 0, mast: 'up', load: true, seed: 3, crew: crew([['worker', 0.4, 1.3, 7.6, 1.6]]) }, { kind: 'grain', s: mid + 99, side: 5.2, turn: 1, speed: 0, mast: 'up', seed: 4, crew: crew([['sit', 0.8, 1.2, 7.6, 2]]) },
    { kind: 'passenger', s: mid + 54, side: 11.4, turn: 1, speed: 0, mast: 'none', seed: 6, crew: crew([['woman', 1.6, 1.1, 7.6, 1.2], ['scholar', 0.4, 1.1, 8.2, 0.6]]) },
    { kind: 'passenger', s: mid - 44, side: 11, turn: 1, speed: 0, mast: 'none', seed: 7, crew: crew([['woman', -1.2, 1.1, 7.4, 4]]) }, { kind: 'grain', s: mid - 74, side: -11.5, turn: 1, speed: 0, mast: 'none', load: true, seed: 9, crew: [] },
    { kind: 'skiff', s: mid + 40, side: -11.6, turn: 1, speed: 0, mast: 'none', seed: 12, crew: crew([['sit', 0, 0.5, 2.9, 0]]) }, { kind: 'skiff', s: mid - 24, side: -5, turn: -1, speed: 0.3, mast: 'none', seed: 13, crew: crew([['haul', 0, 0.55, -3.9, 0], ['hat', 0, 0.5, 3, 0]]) },
  )
  return { chunks, deck, blocks, grass, lamps, crowd, walkers, movers, vessels, trees, protos }
}

/** Ground in strips from east to west, tinted by use: bare street, grass by the water, ploughed field. */
export function groundPiece(x0: number, x1: number, step: number): Builder {
  const b = new Builder(), nx = Math.round((x1 - x0) / step), sx = (x1 - x0) / nx, z0 = -190, z1 = 150, nz = Math.round((z1 - z0) / step), base = [new T.Color('#d3c2a0'), new T.Color('#aeab80'), new T.Color('#849468'), new T.Color('#8f7f64')] as const, c = new T.Color(), e = 0.6
  b.ink('#ffffff', Kind.Ground)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * sx, z = z0 + j * step, y = earth(x, z), n: XYZ = [(earth(x - e, z) - earth(x + e, z)) / (2 * e), 1, (earth(x, z - e) - earth(x, z + e)) / (2 * e)], q = RIVER.near(x, z), road = STREET.near(x, z), way = Math.min(road.d, plaza(x, z), CROSS.near(x, z).d + (x > -170 ? 99 : 0), WHARF.near(x, z).d + 2, TOWPATH.near(x, z).d + 3), field = x > 130 && way > 14 && q.d > 30 && Math.sin(x * 0.045) * Math.cos(z * 0.06) > 0.05
    c.copy(base[1]).lerp(base[2], smooth(9, 30, way) * 0.8).lerp(base[0], 1 - smooth(4, 13, way)); if (field) c.lerp(base[3], 0.35 + 0.35 * (Math.sin((z + x * 0.2) * 1.9) > 0 ? 1 : 0)); if (y < BANK - 0.5) c.lerp(base[3], smooth(BANK - 0.5, 0.2, y) * 0.75); if (Math.abs(x - GATE_X) < 13 && y > BANK + 0.6) c.lerp(base[2], 0.7)
    b.vertex([x, y, z], n, Math.min(30, road.d) * road.side, road.s); const k = b.col.length - 3; b.col[k] = c.r; b.col[k + 1] = c.g; b.col[k + 2] = c.b; b.kind[b.kind.length - 1] = 0
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; b.idx.push(k, k + nx + 1, k + nx + 2, k, k + nx + 2, k + 1) }
  return b
}
/** The water as a ribbon that carries its own direction of flow. */
export function waterPiece(): T.BufferGeometry {
  const pos: number[] = [], flow: number[] = [], idx: number[] = [], n = 150, m = 8
  for (let i = 0; i <= n; i++) { const s = i / n * RIVER.length, p = RIVER.point(s), w = halfWidth(s) + 4; for (let k = 0; k <= m; k++) { const o = (k / m * 2 - 1) * w; pos.push(p.x + p.dz * o, 0, p.z - p.dx * o); flow.push(s, o) } }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k; idx.push(a, a + 1, a + m + 2, a, a + m + 2, a + m + 1) }
  const at = pos.length / 3; for (let i = 0; i <= 20; i++) for (const o of [-1, 1]) { const z = -190 + i * 17; pos.push(MOAT_X + o * (MOAT + 3), -0.02, z); flow.push(z, o * (MOAT + 3)) }
  for (let i = 0; i < 20; i++) { const a = at + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new T.Float32BufferAttribute(flow, 2)); g.setIndex(idx); return g
}
export function vesselPiece(v: Vessel): Builder { const b = new Builder(); boat(b, v.kind, seeded(v.seed), { mastDown: v.mast === 'down', mast: v.mast === 'up' || v.mast === 'down', load: v.load }); return b }
export { blocked }
