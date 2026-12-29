/**
 * Inside the nucleus: the gene as a double helix, the machine that writes a copy of it in RNA, spools of DNA all
 * around, and the gate through which the finished copy leaves. Lengths are nanometres; the machine stands at the origin.
 */
import * as T from 'three'
import { chromosome, FLANK } from './chromosome'
import { message } from './gene'
import type { Growth } from './growth'
import type { Pose, Vec } from './molecules'
import { dyes } from './palette'
import { knife, pigment, sharpen } from './press'
import { GAP, GATE, HELD, RIGHT, road } from './road'
import { clamp, helix, Letters, Many, mix, rgb, RISE, soft, Spot, TURN, Way } from './strand'

type Plan = { strands: Record<'T' | 'N' | 'P', Record<string, Pose>>; reelEnds: Vec[] }
const other: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' }, rest = () => new Promise(r => setTimeout(r))
/** Letters behind and ahead of the machine that are kept ready. */
const BACK = 330, FRONT = 1960
const rolls = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

export class Nucleus {
  readonly group = new T.Group(); readonly gate = new T.Group(); ready = false; readonly letters: Letters; readonly knife = knife(2)
  /** The letter of the gene that has just been copied, counted from 1. */
  wrote = -26; open = 1; /** How far the letter that is looked at is drawn out of its row. */ lift = 1
  /** Length of RNA between its first letter and the place where it is written. */
  readonly rna = new Way(road, 0.3); readonly toYard = this.rna.long / GAP
  /** Where the exchanged letter is printed, in the DNA or later in the copy. */
  readonly seal = new T.Vector3(); sealed = false
  /** The exchanged letter: its place in the gene from 1, what stood there and what does now, and how far it has turned over. */
  private spot = 0; private was = ''; private now = ''; private turned = 1
  private pull = new T.Vector3(); private gene: Spot[] = []; private mate: Spot[] = []; private short: Spot[] = []; private bin: { dispose(): void }[] = []; private gone = false; private cutTo = 1
  constructor(private growth: Growth, files: { nucleus: string; pore: string }, private small: boolean) {
    this.letters = new Letters(growth, files.nucleus, 700, small); this.group.add(this.letters.group)
    void this.build(files).catch(e => console.error(e))
  }
  private async build(files: { nucleus: string; pore: string }) {
    const { growth, small } = this, url = files.nucleus, plan = await growth.facts<Plan>(url); if (this.gone) return
    // ---- letters in the grip of the machine stand as measured, the others in a plain double helix
    const { T: temp, N: coding, P: copy } = plan.strands, at = (s: Record<string, Pose>, k: number) => s[k] && Spot.of(s[k]), n39 = at(coding, 39), n1 = at(coding, 1), z = new T.Vector3(0, 0, 1)
    const front = new Way([n39.p, n39.p.clone().addScaledVector(z.clone().applyQuaternion(n39.q), 4), new T.Vector3(17, 2.2, 0.6), new T.Vector3(32, 3.6, 2.4), new T.Vector3(56, 1.4, -1.5), new T.Vector3(90, 4, 2), new T.Vector3(135, 0, -3), new T.Vector3(185, 5, 3), new T.Vector3(240, 1, -2), new T.Vector3(310, 5, 4), new T.Vector3(390, 0, -3), new T.Vector3(480, 4, 2), new T.Vector3(570, 1, 0), new T.Vector3(660, 4, -8)], 0.5)
    const back = new Way([n1.p, n1.p.clone().addScaledVector(z.clone().applyQuaternion(n1.q), -4), new T.Vector3(-1.4, 14, -3.6), new T.Vector3(-6, 21, -7), new T.Vector3(-16, 29, -13), new T.Vector3(-34, 36, -24), new T.Vector3(-60, 40, -44), new T.Vector3(-110, 46, -80)], 0.5)
    const lay = (way: Way, from: Spot, sign: number) => { const probe = helix(way, 0, 0, false, new Spot()), y = new T.Vector3(0, 1, 0).applyQuaternion(from.q), a = new T.Vector3(0, 1, 0).applyQuaternion(probe.q), b = new T.Vector3(1, 0, 0).applyQuaternion(probe.q), start = Math.atan2(-y.dot(b), y.dot(a)); return (k: number, partner: boolean) => helix(way, k * RISE, start * sign + sign * 0 + k * Math.PI * 2 / TURN, partner, new Spot()) }
    // Behind the machine the way runs against the coding strand: turned over, and wound the other way about.
    const over = new T.Quaternion(0, 1, 0, 0), ahead = lay(front, n39, 1), turned = new Spot().copy(n1); turned.q.multiply(over); const behind = lay(back, turned, 1)
    for (let d = -BACK; d <= FRONT; d++) {
      const j = 23 + d, t = 17 - d; let own: Spot | undefined, mate: Spot | undefined
      if (d > 16) { own = ahead(d - 16, false); mate = ahead(d - 16, true) } else if (d < -22) { own = behind(-22 - d, false); own.q.multiply(over); mate = behind(-22 - d, true); mate.q.multiply(over) } else { own = at(coding, j); mate = at(temp, t) }
      this.gene.push(own ?? new Spot()); this.mate.push(mate ?? new Spot())
    }
    // The strand that is not read goes round the outside of the bubble; no structure shows it there.
    { const a = this.gene[BACK - 10], b = this.gene[BACK + 3], way = new T.CatmullRomCurve3([a.p, new T.Vector3(2.5, 3.9, 0.3), new T.Vector3(3.5, 2.6, 0.9), b.p], false, 'centripetal'); for (let d = -9; d <= 2; d++) { const s = this.gene[BACK + d], k = (d + 10) / 13; way.getPointAt(k, s.p); s.q.copy(a.q).slerp(b.q, k) } }
    for (let k = 20; k >= 7; k--) this.short.push(at(copy, k))
    // ---- the machine, open along the strands
    const line = [...Object.entries(temp).filter(([k]) => +k > 12 && +k < 29), ...Object.entries(copy)].flatMap(([, p]) => [p[4], p[5], p[6], 0.95]), wide = Object.entries(coding).flatMap(([, p]) => [p[4], p[5], p[6], 1.25])
    const paint = pigment({ uniforms: { uOwn: { value: dyes.writer.map(rgb) } }, cut: this.knife, head: 'uniform vec3 uOwn[5];', place: 'vId = 900. + vMore;', dye: 'col = uOwn[int(vTone)] * (.93 + .14 * hash1(vMore * 3.1));' }), look = small ? { step: 0.4, blur: 0.28, level: 0.95 } : { step: 0.24, blur: 0.215, level: 0.85 }
    const [body, reel] = await Promise.all([growth.grow({ url, group: 'writer', look: { ...look, hollow: [...line, ...wide] } }), growth.grow({ url, group: 'reel', look: small ? { step: 1.1, blur: 0.62, level: 1.9 } : { step: 0.7, blur: 0.42, level: 1.5 } })]); if (this.gone) return
    const mesh = new T.Mesh(body, paint); mesh.frustumCulled = false; this.group.add(mesh); this.bin.push(paint); this.ready = true; await rest()
    this.spools(reel, plan.reelEnds); await rest(); await this.wall(files.pore)
  }
  /** Spools of DNA with the thread that runs from one to the next. */
  private spools(shape: T.BufferGeometry, ends: Vec[]) {
    const random = rolls(11), list: Spot[] = [], lines: T.Vector3[][] = [], [e0, e1] = ends.map(v => new T.Vector3(...v)), chains = this.small ? 20 : 52
    for (let c = 0; c < chains; c++) {
      const near = c < chains * 0.24, p = new T.Vector3(-230 + random() * 800, -80 + random() * 200, near ? 34 + random() * 34 : -34 - random() * 100), way = new T.Vector3(random() - 0.5, random() - 0.5, (random() - 0.5) * 0.5).normalize(), line: T.Vector3[] = []; if (near) p.y = random() < 0.5 ? -30 - random() * 40 : 46 + random() * 50
      for (let k = 0; k < 13; k++) {
        const s = new Spot(); s.p.copy(p); s.q.set(random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5).normalize(); if (Math.hypot(p.y - 3, p.z) > 24 && !(near && p.z < 26) && p.x > GATE[0] + 40) { list.push(s); line.push(e0.clone().applyQuaternion(s.q).add(p), e0.clone().multiplyScalar(0.2).applyQuaternion(s.q).add(p), e1.clone().applyQuaternion(s.q).add(p)) } else if (line.length) { lines.push(line.splice(0)) }
        way.add(new T.Vector3(random() - 0.5, random() - 0.5, (random() - 0.5) * 0.6).multiplyScalar(1.3)).normalize(); p.addScaledVector(way, 15 + random() * 5)
      }
      if (line.length > 3) lines.push(line)
    }
    const many = new Many(shape, list.length, { uniforms: { uOwn: { value: dyes.reel.map(rgb) } }, head: 'uniform vec3 uOwn[3];', dye: 'col = uOwn[int(vTone)] * (.92 + .16 * hash1(vHue.w));' }, '6000. + iHue.w * 3. + vTone'), grey = new T.Color(); list.forEach((s, i) => many.set(i, s.p, s.q, 1, grey, i)); many.send(list.length); this.group.add(many.mesh); this.bin.push(many)
    const rope = pigment({ uniforms: { uOwn: { value: rgb(dyes.reel[0]) } }, head: 'uniform vec3 uOwn;', place: 'vId = 5000. + vTone;', dye: 'col = uOwn;' }), tube = tubes(lines.filter(l => l.length > 3), 1, this.small ? 5 : 7), m = new T.Mesh(tube, rope); m.frustumCulled = false; this.group.add(m); this.bin.push(rope, tube)
  }
  /** The double wall of the nucleus with a gate in it. The file holds one spoke; x runs out of the nucleus, here to the left. */
  private async wall(url: string) {
    const { growth, small, gate } = this; gate.position.set(...GATE); gate.rotation.y = Math.PI; this.group.add(gate)
    const pore = await growth.grow({ url, group: 'pore', look: small ? { step: 2.1, blur: 1.25, level: 1.1 } : { step: 1.25, blur: 0.95, level: 0.95 } }); if (this.gone) return
    const paint = pigment({ uniforms: { uOwn: { value: dyes.pore.map(rgb) } }, head: 'uniform vec3 uOwn[5];', place: 'vId = 7000. + vMore;', dye: 'col = uOwn[int(vTone)] * (.92 + .16 * hash1(vMore));' }), mesh = new T.Mesh(pore, paint); mesh.frustumCulled = false; gate.add(mesh)
    // Outline of the wall from far out on the inner side, round the edge of the hole, to far out on the other side.
    const edge: T.Vector2[] = [], rim = 52, half = 15; for (let i = 0; i <= 16; i++) edge.push(new T.Vector2(420 - (420 - rim - half) * (i / 16) ** 0.6, -half)); for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; edge.push(new T.Vector2(rim + half - Math.sin(a) * half, -Math.cos(a) * half)) } for (let i = 16; i >= 0; i--) edge.push(new T.Vector2(420 - (420 - rim - half) * (i / 16) ** 0.6, half))
    const g = new T.LatheGeometry(edge, small ? 72 : 144); g.rotateZ(-Math.PI / 2); g.deleteAttribute('uv'); const n = g.getAttribute('position').count, marks = new Uint8Array(n * 4); for (let i = 0; i < n; i++) marks[i * 4] = 255; g.setAttribute('aMark', new T.BufferAttribute(marks, 4))
    const skin = pigment({ uniforms: { uOwn: { value: rgb(dyes.wall) } }, head: 'uniform vec3 uOwn;', extra: { side: T.DoubleSide }, place: 'vId = 4990.;', dye: /* glsl */`if (!gl_FrontFacing) n = -n; vec3 q = vOwn / 1.25, c = floor(q); float near = 9.; vec3 to; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 k = c + vec3(x, y, z), h = k + .5 + .32 * (vec3(hash31(k), hash31(k + 7.), hash31(k + 13.)) - .5) - q; float l = dot(h, h); if (l < near) { near = l; to = h; } }
        n = normalize(n - to * .75 * smoothstep(1.2, .2, near)); open = 1. - smoothstep(.25, .75, near) * .75; col = uOwn * (.93 + .14 * hash31(floor(q + to)));` }), sheet = new T.Mesh(g, skin); sheet.frustumCulled = false; gate.add(sheet); this.bin.push(paint, g, skin)
  }
  /** Puts `letter` at place `at` of the gene; it turns over on its spot unless `quick`. */
  exchange(at: number, letter: string, quick = false) { if (at === this.spot && letter === this.now) return; const same = at === this.spot; this.was = same ? this.now : chromosome[at - 1 + FLANK]; this.spot = at; this.now = letter; this.turned = quick || this.was === letter ? 1 : 0 }
  /** Where letter `i` of the gene (from 1) stands now. */
  letterAt(i: number, to = new T.Vector3()) { const d = clamp(i - this.wrote + BACK, 0, this.gene.length - 2), k = Math.floor(d); return this.gene.length ? to.copy(this.gene[k].p).lerp(this.gene[k + 1].p, d - k) : to.set((i - this.wrote) * RISE, 1.5, 0) }
  /** `focus` is the point the eye rests on, `lead` how far the first letter of the message has gone from where it was written, `freed` whether it has been let go. `mark` lights up a letter of the gene, and the exchanged one stays lit in the copy. */
  step(time: number, dt: number, camera: T.PerspectiveCamera, focus: T.Vector3, lead: number, still: boolean, mark = 0) {
    if (!this.ready) return
    this.cutTo = still ? this.open : mix(this.cutTo, this.open, 1 - Math.exp(-dt * 2.6)); const away = 12 * (1 - soft(this.cutTo)), l = Math.hypot(1, 0.24); this.knife.uKnife.value[0].set(0, 0, 1, 0.35 + away); this.knife.uKnife.value[1].set(0, 0.24 / l, 1 / l, (0.55 + away) / l); sharpen(this.knife, camera)
    this.turned = still ? 1 : Math.min(1, this.turned + dt / 0.6); const flip = this.turned, small_ = 0.25 + 0.75 * Math.abs(Math.cos(flip * Math.PI)), over = Math.PI * (flip < 0.5 ? flip : flip - 1)
    const { letters: L, a, b } = this, U = this.wrote, reach = this.small ? 42 : 66; L.begin(time); this.sealed = false
    const base = Math.floor(U), part = U - base, x = focus.x, from = x > 20 ? Math.floor((x - reach) / RISE) : -190, to = Math.min(FRONT - 2, x > -60 ? Math.ceil((Math.max(x, 0) + reach) / RISE) : -999)
    if (x > -70) for (let d = Math.max(-BACK + 1, from); d <= to; d++) {
      const g = base + d, i = g - 1 + FLANK; if (i < 0 || i >= chromosome.length) continue
      const k = d + BACK, w = clamp(part, 0, 0.9999), own = g === this.spot, letter = own ? flip < 0.5 ? this.was : this.now : chromosome[i], lit = mark ? soft(1 - Math.abs(g - mark)) : 0, hot = lit * this.lift, size = own ? small_ : 1; a.between(this.gene[k], this.gene[k - 1], w); b.between(this.mate[k], this.mate[k - 1], w)
      const near = Math.hypot(a.p.x - camera.position.x, a.p.y - camera.position.y, a.p.z - camera.position.z), sign = near < 34 ? 0.3 : 0; if (hot > 0) a.p.add(this.pull.copy(camera.position).sub(a.p).normalize().multiplyScalar(hot * 1.35)); if (own) this.stamp(a, 1 + lit * 0.6); if (own && flip < 1) { a.q.multiply(this.tip.setFromAxisAngle(this.z.set(0, 1, 0), over)); b.q.multiply(this.tip) } L.put(letter, a, 0, g * 2 + 20, sign * (1 + lit * 0.7) * size, lit, (1 + lit * 0.6) * size); L.put(other[letter], b, 0, g * 2 + 21, sign * size, lit * 0.35, size)
    }
    // ---- the copy: held by the machine while it is written, on its own way out afterwards
    const free = lead > U + 0.5, first = this.short.length, end = this.rna.long - (RIGHT - HELD) * GAP
    if (U > 0) for (let i = 0; i < (free ? message.length : base); i++) {
      const D = free ? lead - i : base - 1 - i + part; if (D < 0) break
      if (!free && D < first - 1) { const k = Math.floor(D); a.between(this.short[k], this.short[k + 1], D - k) }
      else { const s = (D - first + 1) * GAP; if (s > end) continue; this.onRna(s, a, i); if (!free && D < first + 5) a.q.slerp(this.short[first - 1].q, 1 - (D - first + 1) / 6) }
      if (Math.abs(a.p.x - x) > reach + 40) continue
      const own = i + 1 === this.spot, letter = own ? this.now : message[i]; if (own) this.stamp(a, 1.6); L.put(letter === 'T' ? 'U' : letter, a, 1, i + 3200, a.p.distanceTo(camera.position) < 30 ? own ? 0.55 : 0.36 : 0, own ? 1 : 0, own ? 1.6 : 1)
    }
    L.end()
  }
  /** Letters on the way out: `s` nanometres from the machine. */
  private onRna(s: number, out: Spot, i: number) { const lean = Math.sin(i * 0.21) * 0.35; this.rna.at(s, out.p, this.z); this.z.negate(); out.face(this.z, this.y.set(Math.sin(lean) * 0.4, -0.72, -0.7 + lean * 0.3)); return out }
  private stamp(at: Spot, size: number) { this.seal.set(0, 0.33 * size, 0).applyQuaternion(at.q).add(at.p); this.sealed = true }
  private tip = new T.Quaternion(); private z = new T.Vector3(); private y = new T.Vector3(); private a = new Spot(); private b = new Spot()
  dispose() { this.gone = true; this.letters.dispose(); for (const b of this.bin) b.dispose() }
}
/** Many round ropes in one piece. */
function tubes(lines: T.Vector3[][], thick: number, sides: number) {
  const at: number[] = [], out: number[] = [], marks: number[] = [], index: number[] = [], p = new T.Vector3(), t = new T.Vector3(), n = new T.Vector3(), s = new T.Vector3()
  lines.forEach((l, c) => { const w = new Way(l, 1.5), k = Math.ceil(w.long / 1.5); for (let i = 0; i <= k; i++) { w.at(i / k * w.long, p, t, n); s.crossVectors(t, n); const base = at.length / 3; for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, x = n.x * Math.cos(a) + s.x * Math.sin(a), y = n.y * Math.cos(a) + s.y * Math.sin(a), z = n.z * Math.cos(a) + s.z * Math.sin(a); at.push(p.x + x * thick, p.y + y * thick, p.z + z * thick); out.push(x, y, z); marks.push(255, c % 250, 0, 0); if (i < k) { const u = base + j, v = base + (j + 1) % sides; index.push(u, u + sides, v, v, u + sides, v + sides) } } } })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(out, 3)); g.setAttribute('aMark', new T.BufferAttribute(new Uint8Array(marks), 4)); g.setIndex(index); return g
}
