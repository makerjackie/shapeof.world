import * as T from 'three'
import { Builder, Kind, type XYZ } from './builder'
import { deckHeight, FEET, TURN } from './land'
import { BEAM, FOUR, onArch, RADIUS, RIB, RIBS, RISE, SEATS, SPAN, THREE as ROW3, WIDTH, type P } from './model'
import { HUE, mast } from './pieces'

const archTop = (s: number) => Math.abs(s) < SPAN / 2 ? FEET + RISE - RADIUS + Math.sqrt(RADIUS * RADIUS - s * s) : FEET
/** Everything on top of the timbers: deck, fascia, posts, railings. Drawn in bridge space: x across, -z to the north. */
export function deckPiece(b: Builder): void {
  const half = WIDTH / 2, R = 20.8, n = 40, at = (w: number) => (w * 2 - 1) * R
  b.ink('#b08f63', Kind.Wood); b.skin(6, n, (u, w) => [(u * 2 - 1) * half, deckHeight(at(w)), -at(w)], (u, w) => [u * WIDTH, at(w)])
  b.ink(HUE.old, Kind.Wood, 0.5); b.skin(2, n, (u, w) => [(1 - u * 2) * half, deckHeight(at(w)) - 0.3, -at(w)], (u, w) => [u * WIDTH, at(w)])
  for (const s of [1, -1]) {
    const x = s * (half + 0.06), side = (lo: (q: number) => number, hi: (q: number) => number, out: number) => b.skin(1, n, (u, w) => { const q = at(s > 0 ? w : 1 - w); return [x + s * out, (u ? hi : lo)(q), -q] }, (u, w) => [w * R * 2, u * 0.27])
    void side
    const band = (lo: (q: number) => number, hi: (q: number) => number, out: number, reach = R) => { const q = (w: number) => (w * 2 - 1) * reach; b.skin(n, 1, (u, w) => { const k = q(s > 0 ? u : 1 - u); return [x + s * out, (w ? hi : lo)(k), -k] }, (u, w) => [u * reach * 2, w * 0.26]) }
    // A pale bent board along the deck and the vermilion one that follows the arch.
    b.ink('#d9c393', Kind.Wood); band(q => deckHeight(q) - 0.42, q => deckHeight(q) + 0.05, 0.05)
    b.ink(HUE.old, Kind.Wood); band(q => deckHeight(q) - 0.62, q => deckHeight(q) - 0.42, 0.02)
    b.ink('#8a5a3a', Kind.Wood, 0.8); for (let k = -10; k <= 10; k++) { const q = k * 1.02; if (Math.abs(q) > 10.4) continue; const lo = archTop(q) + 0.35, hi = deckHeight(q) - 0.4; if (hi - lo > 0.15) b.beam([x - s * 0.1, lo, -q], [x - s * 0.1, hi, -q], 0.16, 0.16) }
    // Railing with leaning struts, as painted.
    const posts = 27; for (let i = 0; i <= posts; i++) { const q = (i / posts * 2 - 1) * 19.6, y = deckHeight(q); b.ink(HUE.red, Kind.Plain, 0.9); b.beam([x, y - 0.1, -q], [x, y + 1.22, -q], 0.12); b.beam([x + s * 0.45, y - 0.35, -q], [x, y + 0.7, -q], 0.07); if (i % 9 === 0) { b.ink(HUE.dark); b.box(x, y + 1.3, -q, 0.17, 0.14, 0.17) } }
    for (const [h, w] of [[1.1, 0.1], [0.72, 0.06], [0.34, 0.06]] as const) { b.ink(HUE.red, Kind.Plain, 0.95); b.tube(Array.from({ length: 33 }, (_, i): XYZ => { const q = (i / 32 * 2 - 1) * 19.6; return [x, deckHeight(q) + h, -q] }), w * 0.6, undefined, 5) }
  }
  // Cross joists under the deck.
  for (let k = -9; k <= 9; k++) { b.ink(HUE.old, Kind.Wood, 0.85); const q = k * 1.05; b.beam([-half, deckHeight(q) - 0.42, -q], [half, deckHeight(q) - 0.42, -q], 0.2, 0.22) }
}
/** Stone feet on both banks, the ledge for the towing path, and the four tall poles with a crane on top. */
export function banksPiece(b: Builder): void {
  for (const s of [1, -1]) {
    b.ink(HUE.stone, Kind.Brick); b.box(0, (FEET - 2.6) / 2, -s * (SPAN / 2 + 2.4), WIDTH + 3.4, FEET + 2.6, 4.6)
    b.ink(HUE.stone, Kind.Brick); b.box(0, -0.15, -s * 13.6, WIDTH + 0.6, 6.2, 5.2)
    b.ink(HUE.stone, Kind.Brick); for (const x of [-1, 1]) b.box(x * (WIDTH / 2 + 7.2), 0.25, -s * 10.5, 12, 4.9, 1.3)
    b.ink(HUE.old, Kind.Wood); b.beam([-WIDTH / 2 - 0.4, FEET + 0.02, -s * (SPAN / 2 + 0.05)], [WIDTH / 2 + 0.4, FEET + 0.02, -s * (SPAN / 2 + 0.05)], 0.5, 0.34)
    for (const x of [-1, 1]) b.place(x * (WIDTH / 2 + 1.3), 2.5, -s * 17.4, 0, () => mast(b, 0, 0, 10.5))
  }
}

/** The woven timbers. They can be laid out, dropped or put back one by one. */
export class Truss {
  readonly group = new T.Group(); readonly beams: T.Mesh[] = []; private rows: { three: T.InstancedMesh; four: T.InstancedMesh }; private m = new T.Matrix4(); private q = new T.Quaternion(); private e = new T.Euler()
  /** 0..1, how much of each row is in place; the rest hangs above, waiting. */
  constructor(material: T.Material, beamMaterial: T.Material) {
    const stick = (tone: string) => { const b = new Builder(); b.ink(tone, Kind.Wood); b.box(0, 0, 0, RIB.wide - 0.03, RIB.high, 1, true); return b.geometry() }, odd = (RIBS + 1) / 2, even = (RIBS - 1) / 2
    this.rows = { three: new T.InstancedMesh(stick('#9d5d3c'), material, odd * 3), four: new T.InstancedMesh(stick('#b98d58'), material, even * 4) }
    for (const r of [this.rows.three, this.rows.four]) { r.castShadow = r.receiveShadow = true; r.frustumCulled = false; this.group.add(r) }
    for (let i = 0; i < SEATS.length; i++) {
      const b = new Builder(); b.ink('#6d4128', Kind.Wood); b.box(0, 0, 0, WIDTH + 0.9, BEAM, 0.34, true)
      for (const s of [1, -1]) { b.ink('#c9a566'); b.box(s * (WIDTH / 2 + 0.47), 0, 0, 0.05, 0.52, 0.52); b.ink(HUE.dark); for (const k of [-1, 1]) b.box(s * (WIDTH / 2 + 0.5), 0.08, k * 0.11, 0.04, 0.09, 0.11); b.ink(HUE.red); b.box(s * (WIDTH / 2 + 0.5), -0.1, 0, 0.04, 0.1, 0.26) }
      const mesh = new T.Mesh(b.geometry(), beamMaterial); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.beam = i; this.beams.push(mesh); this.group.add(mesh)
    }
    this.group.position.y = FEET; this.group.rotation.y = -TURN; this.pose(ROW3, FOUR)
  }
  /** Lays every timber along its row's joints. `up3`, `up4` lift a row clear; `count` leaves some out. */
  pose(three: readonly P[], four: readonly P[], up3 = 0, up4 = 0, count3 = 99, count4 = 99, beamUp: readonly number[] = [0, 0, 0, 0, 0], thin = 0): void {
    const lay = (mesh: T.InstancedMesh, list: readonly P[], slots: number, first: number, up: number, count: number) => {
      const bars = list.length - 1; let n = 0
      for (let r = 0; r < slots; r++) {
        // `thin` keeps only the outermost pair of rows, so the pattern can be read.
        if (thin && r > 0) break
        for (let i = 0; i < bars; i++) {
          if (n >= count) break
          const a = list[i]!, c = list[i + 1]!, len = Math.hypot(c.x - a.x, c.y - a.y), x = -WIDTH / 2 + (first + r * 2 + 0.5) * WIDTH / RIBS
          this.q.setFromEuler(this.e.set(Math.atan2(c.y - a.y, c.x - a.x), 0, 0)); mesh.setMatrixAt(n++, this.m.compose(new T.Vector3(x, (a.y + c.y) / 2 + up, -(a.x + c.x) / 2), this.q, new T.Vector3(1, 1, len + 0.12)))
        }
      }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true
    }
    lay(this.rows.three, three, (RIBS + 1) / 2, 0, up3, count3); lay(this.rows.four, four, (RIBS - 1) / 2, 1, up4, count4)
    SEATS.forEach((seat, i) => {
      const list = seat.joint[0] === 'three' ? three : four, j = list[seat.joint[1]]!, bar = seat.bar[0] === 'three' ? three : four, a = bar[seat.bar[1]]!, c = bar[seat.bar[1] + 1]!, slope = Math.atan2(c.y - a.y, c.x - a.x), low = RIB.high / 2 + BEAM / 2
      const mesh = this.beams[i]!; mesh.position.set(0, j.y - Math.cos(slope) * low + beamUp[i]!, -(j.x + Math.sin(slope) * low)); mesh.rotation.x = slope
    })
  }
  dispose(): void { this.rows.three.geometry.dispose(); this.rows.four.geometry.dispose(); this.beams.forEach(b => b.geometry.dispose()) }
}
export { onArch }
