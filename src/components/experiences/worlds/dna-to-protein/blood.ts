/**
 * Blood in a small vessel: red cells flow, squeeze into capillaries narrower than themselves, and, where both copies
 * of the letter are changed and oxygen is short, turn into stiff sickles that get stuck. Thousandths of a millimetre.
 */
import * as T from 'three'
import type { Growth } from './growth'
import { SLANT } from './packed'
import { dyes } from './palette'
import { knife, pigment, sharpen } from './press'
import { clamp, mix, rgb, soft } from './strand'
import { CUT, MOUTH, outside, outsideGl, pieces, ways } from './vessel'

/** The cell that is followed out of the world of molecules, and the spot inside it where that happens. */
const lies = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), SLANT + Math.PI)
export const STAR = new T.Vector3(-31, 0.5, 0.05), CORE = new T.Vector3(2.55, -0.66, 0).applyQuaternion(lies).add(STAR)
/** Speed in a capillary here and in life (about half a millimetre a second), and how much slower that makes the picture. */
const PACE = 12; export const SLOWED = 40
type Cell = { p: T.Vector3; q: T.Quaternion; way: number; s: number; sick: number; bent: number; seed: number; spin: T.Vector3; stuck: number; ill: number; slip: number; squeeze: number; v: number; room: number }
const rolls = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** The resting shape is the measured one (Evans and Fung 1972), 7.8 across; the sickle is drawn after photographs. */
const shapes = /* glsl */`uniform float uPale;
vec3 disc(vec3 d) { float r2 = clamp(d.x * d.x + d.z * d.z, 0., 1.); return vec3(d.x * 3.91, d.y * 1.955 * (.207 + 2.003 * r2 - 1.123 * r2 * r2), d.z * 3.91); }
vec3 sickle(vec3 d, float s) { float t = d.x, thin = pow(clamp(1. - t * t, 0., 1.), .22), long_ = 5.7 + 1.1 * s, a = atan(d.z, d.y); vec3 p = vec3(t * long_, d.y * (1. + .7 * fract(s * 7.3)) * thin, d.z * (1.45 + .7 * fract(s * 3.1)) * thin); p *= vec3(1., 1. + .055 * sin(a * 7. + s * 9.) * thin, 1. + .055 * sin(a * 7. + s * 9.) * thin); p.y += (1.2 + 2.4 * fract(s * 5.7)) * (t * t - .38) + .35 * sin(t * 3. + s * 5.); return p; }
/* m: how far it has turned into a sickle; w: how hard it is squeezed along the direction f. */
vec3 body(vec3 d, float m, float s, float wave) { vec3 p = disc(d); p.y += .16 * sin(s * 40. + d.x * 2.) * (d.x * d.x - d.z * d.z) * wave; return mix(p, sickle(d, s), m) * (1. - .2 * uPale); }
vec3 squeezed(vec3 p, float w) { if (w <= 0.) return p; float r = length(p.yz), k = mix(1., min(1., 2.75 / 3.9), w); p.yz *= k; p.x = p.x / mix(1., k, .8) - w * .13 * r * r * k + w * .6; return p; }`

export class Blood {
  readonly scene = new T.Scene(); ready = false
  /** How many of the two copies carry the changed letter, how much oxygen there is, and whether the parasite is about. */
  copies = 2; oxygen = 1; malaria = false; /** Too little haemoglobin: the cells are small and pale. */ pale = 0
  /** 0: the followed cell floats freely; 1: it is held in place, cut open. */
  hold = 0; cut = 0; /** Share of the usual speed. */ pace = 1; /** Shape of the followed cell while it is held: 0 round, 1 a sickle. */ star = 0; /** Does it turn its face to the eye while it is round? */ face = 0; readonly knife = knife(1)
  /** How far the others keep from the followed cell: 0 as it comes, 1 behind it, 2 aside as well. */ apart = 0; /** Does every cell turn, whatever its nature? */ all = false
  /** The share of cells that have turned, and of those that have caught the parasite. */
  turned = 0; infected = 0
  private cells: Cell[] = []; private bin: { dispose(): void }[] = []; private lines = ways.map(w => new T.CatmullRomCurve3(w.map(p => new T.Vector3(p[0], p[1], p[2])), false, 'centripetal')); private along: { p: T.Vector3[]; t: T.Vector3[]; r: number[]; mouth: number; long: number }[]
  private spot!: T.InstancedBufferAttribute; private turn!: T.InstancedBufferAttribute; private how!: T.InstancedBufferAttribute; private way!: T.InstancedBufferAttribute; private g!: T.InstancedBufferGeometry; private one!: T.Mesh; private u = { uStarve: { value: new T.Vector3() }, uAir: { value: 1 }, uMix: { value: new T.Vector2() }, uPale: { value: 0 } }; private flow = [1, 1, 1]; private random = rolls(23); private gone = false; private bugs: { p: T.Vector3; v: T.Vector3; q: T.Quaternion; s: number }[] = []; private bugSpot!: T.InstancedBufferAttribute; private bugTurn!: T.InstancedBufferAttribute; private bugGeo!: T.InstancedBufferGeometry; private starved = [0, 0, 0]
  constructor(private growth: Growth, private small: boolean) {
    this.along = this.lines.map((c, k) => { const long = c.getLength(), n = Math.round(long * 2), p = c.getSpacedPoints(n), t = p.map((_, i) => c.getTangentAt(i / n)), w = ways[k], m = new T.Vector3(...w[MOUTH].slice(0, 3)), near = p.reduce((b, v, i) => v.distanceTo(m) < p[b].distanceTo(m) ? i : b, 0); return { p, t, r: p.map(v => -outside(v.x, v.y, v.z)), mouth: near / 2, long } })
    const many = small ? 54 : 78, r = this.random
    for (let i = 0; i < many; i++) { const way = i % 3, s = 20 + (this.along[way].long - 30) * ((i + r() * 0.7) / many), c: Cell = { p: new T.Vector3(), q: new T.Quaternion(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(), way, s, sick: 0, bent: 0, seed: r(), spin: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.8), stuck: 0, ill: 0, slip: 0, squeeze: 0, v: 0, room: 99 }; this.enter(c, s); this.cells.push(c) }
    this.cells[0].p.copy(STAR); this.cells[0].s = STAR.x + 150; this.cells[0].seed = 0.35; void this.build().catch(e => console.error(e))
  }
  /** Fetches the followed cell back to its place: whichever cell is nearest to it takes the part. */
  call() { const [one] = this.cells; let best = one; for (const c of this.cells) if (c.p.distanceToSquared(STAR) < best.p.distanceToSquared(STAR)) best = c; if (best === one) return; const mine = { p: one.p, q: one.q, way: one.way, s: one.s, sick: one.sick, squeeze: one.squeeze, v: one.v, stuck: one.stuck, slip: one.slip, ill: one.ill }; const { p, q, way, s, sick, squeeze, v, stuck, slip, ill } = best; Object.assign(one, { p, q, way, s, sick, squeeze, v, stuck, slip, ill }); Object.assign(best, mine) }
  /** Has everything as it is asked for, without the time it takes to get there. */
  settle() { for (const c of this.cells) c.sick = this.oxygen < this.limit(c) ? 1 : 0; this.cells[0].sick = this.star; this.u.uPale.value = this.pale; this.u.uAir.value = this.oxygen }
  /** Where the followed cell is. */
  get followed() { return this.cells[0].p }
  private enter(c: Cell, s: number) { const { p, r } = this.along[c.way], i = clamp(Math.round(s * 2), 0, p.length - 1), a = this.random() * 6.28, o = Math.max(0, r[i] - 3) * Math.sqrt(this.random()); c.s = s; c.p.copy(p[i]).add(this.w.set(0, Math.cos(a) * o, Math.sin(a) * o)); c.stuck = 0; c.slip = 0; c.ill = 0 }
  private async build() {
    const { small, scene } = this, S = pigments
    // ---- the cells
    const orb = new T.IcosahedronGeometry(1, small ? 14 : 24); orb.deleteAttribute('uv'); const n = orb.getAttribute('position').count, marks = new Uint8Array(n * 4); for (let i = 0; i < n; i++) marks[i * 4] = 255; orb.setAttribute('aMark', new T.BufferAttribute(marks, 4))
    const g = this.g = new T.InstancedBufferGeometry(); for (const k of Object.keys(orb.attributes)) g.setAttribute(k, orb.getAttribute(k)); g.index = orb.index; const most = this.cells.length, list = () => { const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(T.DynamicDrawUsage); return a }; this.spot = list(); this.turn = list(); this.how = list(); this.way = list(); g.setAttribute('iSpot', this.spot); g.setAttribute('iTurn', this.turn); g.setAttribute('iHow', this.how); g.setAttribute('iWay', this.way)
    const place = /* glsl */`vec3 d = normalize(position), a = normalize(abs(d.y) < .9 ? cross(d, vec3(0., 1., 0.)) : cross(d, vec3(1., 0., 0.))), b = cross(d, a); float s = iSpot.w, m = iHow.x, w = iHow.y * (1. - m); vec4 q = iTurn;
      #define AT(v) spin(iWay, squeezed(spin(q, body(normalize(v), m, s, 1. - w)), w))
      vec3 p0 = AT(d), p1 = AT(d + a * .02), p2 = AT(d + b * .02); out_ = normalize(cross(p1 - p0, p2 - p0)); at = iSpot.xyz + p0; vOwn = d; vHue = vec4(m, iHow.z, s, iHow.w); vId = 10. + floor(s * 3000.);`
    const skin = pigment({ uniforms: this.u, attrs: 'in vec4 iSpot, iTurn, iHow, iWay;', head: `${shapes}${S.head}`, place, dye: S.cell }), mesh = new T.Mesh(g, skin); mesh.frustumCulled = false; scene.add(mesh); this.bin.push(orb, g, skin)
    // ---- the one that can be cut open
    this.one = new T.Mesh(orb, pigment({ uniforms: { ...this.u, uSpot: this.uSpot, uTurn: this.uTurn, uHow: this.uHow }, cut: this.knife, head: `uniform vec4 uSpot, uTurn, uHow; ${shapes}${S.head}${S.inside}`, place: place.replaceAll('iSpot', 'uSpot').replaceAll('iTurn', 'uTurn').replaceAll('iHow', 'uHow').replaceAll('iWay', 'vec4(0., 0., 0., 1.)'), dye: S.cell, face: 'float px = length(fwidth(spot.xy)); col = within(spot, px);' })); this.one.frustumCulled = false; scene.add(this.one); this.bin.push(this.one.material as T.Material)
    // ---- the wall and the cut through the tissue around it
    const wall = await this.growth.grow({ vessel: small ? 1 : 0.62 }); if (this.gone) return
    const lining = pigment({ uniforms: this.u, head: S.head, place: 'vId = 3.;', dye: S.lining }), tube = new T.Mesh(wall, lining); tube.frustumCulled = false; scene.add(tube)
    const face = new T.PlaneGeometry(900, 700); face.deleteAttribute('uv'); face.setAttribute('aMark', new T.BufferAttribute(new Uint8Array(16).fill(255), 4)); const meat = pigment({ uniforms: { ...this.u, uFrom: { value: pieces.map(p => new T.Vector4(p[0], p[1], p[2], p[3])) }, uTo: { value: pieces.map(p => new T.Vector4(p[4], p[5], p[6], p[7])) } }, head: S.head + outsideGl, place: 'vId = 4.;', dye: S.tissue }), sheet = new T.Mesh(face, meat); sheet.position.z = CUT; sheet.frustumCulled = false; scene.add(sheet); this.bin.push(lining, face, meat)
    // ---- the parasite between cells
    const pod = new T.SphereGeometry(1, 14, 10); pod.deleteAttribute('uv'); const pn = pod.getAttribute('position').count, pm = new Uint8Array(pn * 4); for (let i = 0; i < pn; i++) pm[i * 4] = 255; pod.setAttribute('aMark', new T.BufferAttribute(pm, 4))
    const count = small ? 26 : 46, bg = this.bugGeo = new T.InstancedBufferGeometry(); for (const k of Object.keys(pod.attributes)) bg.setAttribute(k, pod.getAttribute(k)); bg.index = pod.index; const row = () => { const a = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4); a.setUsage(T.DynamicDrawUsage); return a }; this.bugSpot = row(); this.bugTurn = row(); bg.setAttribute('iSpot', this.bugSpot); bg.setAttribute('iTurn', this.bugTurn); bg.instanceCount = 0
    const paint = pigment({ attrs: 'in vec4 iSpot, iTurn;', place: 'at = at * vec3(.95, .52, .52) * (1. - .35 * at.x) * iSpot.w; at = iSpot.xyz + spin(iTurn, at); out_ = spin(iTurn, normalize(out_ * vec3(.55, 1., 1.))); vId = 20000. + float(gl_InstanceID);', dye: 'col = mix(vec3(.42, .3, .66), vec3(.74, .62, .86), smoothstep(-.2, .9, vOwn.x));' }), swarm = new T.Mesh(bg, paint); swarm.frustumCulled = false; scene.add(swarm); this.bin.push(pod, bg, paint)
    for (let i = 0; i < count; i++) { const k = i % 3, s = 40 + this.random() * 120, at = this.along[k].p[Math.round(s * 2)] ?? STAR; this.bugs.push({ p: at.clone().add(new T.Vector3(0, this.random() * 6 - 3, this.random() * 2 - 1)), v: new T.Vector3(), q: new T.Quaternion(), s: this.random() }) }
    this.ready = true
  }
  private uSpot = { value: new T.Vector4() }; private uTurn = { value: new T.Vector4(0, 0, 0, 1) }; private uHow = { value: new T.Vector4() }
  /** The share of oxygen below which a cell turns. With one plain copy it does not happen at what the body offers. */
  private limit(c: Cell) { return this.copies < 2 ? -1 : this.all ? 2 : c.seed < 0.08 ? 2 : 0.12 + c.seed * 0.66 }
  step(dt: number, camera: T.PerspectiveCamera | null) {
    if (camera) sharpen(this.knife, camera); const { cells, along, v, w } = this, k = Math.min(dt, 0.05); this.clock += k; let turned = 0, ill = 0; const blocked = [0, 0, 0]
    this.knife.uKnife.value[0].set(0, 0, 1, CORE.z + (1 - this.cut) * 6.2)
    for (const c of cells) if (c.stuck > 0) blocked[c.way] = 1
    for (let i = 0; i < 3; i++) { this.flow[i] = mix(this.flow[i], blocked[i] ? 0.03 : 1, 1 - Math.exp(-k * 3)); this.starved[i] = clamp(this.starved[i] + (blocked[i] ? k * 0.22 : -k * 0.3)) } this.u.uStarve.value.set(this.starved[0], this.starved[1], this.starved[2]); this.u.uAir.value = mix(this.u.uAir.value, this.oxygen, 1 - Math.exp(-k * 2)); this.u.uMix.value.set(this.copies, cells[0].bent); this.u.uPale.value = mix(this.u.uPale.value, this.pale, 1 - Math.exp(-k * 2.4))
    // Near a mouth and inside a capillary they go one behind the other: how much room each has ahead.
    const rows: Cell[][] = [[], [], []]; cells.forEach((c, i) => { if ((i || this.hold < 0.5) && c.s > along[c.way].mouth - 9) rows[c.way].push(c) }); for (const row of rows) { row.sort((a, b) => b.s - a.s); row.forEach((c, i) => { c.room = i ? row[i - 1].s - c.s - 2.6 * (row[i - 1].bent + c.bent) : 99 }) }
    cells.forEach((c, i) => {
      const held = i === 0 ? this.hold : 0, a = along[c.way], j = clamp(Math.floor(c.s * 2), 0, a.p.length - 2), t = a.t[j], r = a.r[j], goal = this.oxygen < this.limit(c) ? 1 : 0; c.sick = held > 0 ? clamp(c.sick + clamp(this.star - c.sick, -k * 0.8, k * 0.8)) : clamp(c.sick + Math.sign(goal - c.sick) * k * (goal ? 0.75 : 0.6) * (0.6 + c.seed * 0.8)); c.bent = soft(c.sick); if (c.sick > 0.5) turned++
      if (held > 0) { c.p.lerp(STAR, 1 - Math.exp(-k * 14 * held)); if (held > 0.97) c.p.copy(STAR); c.s = STAR.x + 150; c.v = 0; c.ill = Math.max(0, c.ill - k * 2); return }
      // A stiff cell cannot fold itself into the narrow mouth: it catches there for a while.
      const mouth = a.mouth, narrow = clamp((5.8 - r) / 2); c.squeeze = mix(c.squeeze, c.sick < 0.5 && c.s > mouth - 9 ? narrow : 0, 1 - Math.exp(-k * 5))
      if (c.sick > 0.6 && !c.slip && c.s > mouth - 3.2 && c.s < mouth + 6) { c.stuck += k; if (c.stuck > 7 + c.seed * 16) { c.slip = 1; c.stuck = 0 } } else c.stuck = 0; if (c.s <= mouth - 9) c.room = 99
      const near_ = clamp((c.s - mouth + 9) / 5), wait = mix(1, clamp((c.room - 5) / 1.6), near_), wide = clamp((r - 3.4) / 7), fast = wait * PACE * this.pace * mix(1, 0.42, wide) * (c.stuck > 0 ? 0 : wide > 0.35 ? (this.flow[0] + this.flow[1] + this.flow[2]) / 3 : this.flow[c.way]) * (0.85 + 0.3 * c.seed) * (c.slip && c.sick > 0.5 ? 0.45 : 1) * (this.malaria && c.ill > 0.6 && this.copies === 0 ? 0.6 : 1)
      c.v = mix(c.v, fast, 1 - Math.exp(-k * 4)); c.p.addScaledVector(t, c.v * k); if (near_ > 0) { v.copy(a.p[j]).sub(c.p); v.addScaledVector(t, -v.dot(t)); c.p.addScaledVector(v, 1 - Math.exp(-k * 5 * near_)) }
      // Its turn: tumbling in the wide part, lined up with the way in the narrow one.
      this.e.set(c.spin.x * k * (0.25 + c.v * 0.06), c.spin.y * k * (0.25 + c.v * 0.06), c.spin.z * k * (0.25 + c.v * 0.06)); this.q.set(this.e.x, this.e.y, this.e.z, 1).normalize(); c.q.premultiply(this.q)
      const lie = narrow * (c.sick > 0.5 ? 1.6 : 2.6); if (lie > 0) { if (c.sick > 0.5) this.q.setFromUnitVectors(X, w.copy(t).applyAxisAngle(Z, c.stuck > 0 ? (c.seed - 0.5) * 1.3 : 0)).multiply(this.r.setFromAxisAngle(X, (c.seed * 7.7 % 1) * 6.283)); else this.q.setFromUnitVectors(Y, t); if (this.q.dot(c.q) < 0) this.q.set(-this.q.x, -this.q.y, -this.q.z, -this.q.w); c.q.slerp(this.q, 1 - Math.exp(-k * lie)) }
      if (c.s > a.long - 6) { c.way = (c.way + 1 + Math.floor(this.random() * 2)) % 3; this.enter(c, 8 + this.random() * 14) }
      // The parasite moves in from time to time. In a cell with one changed copy it hardly gets on, and such cells are cleared away.
      if (this.malaria && c.ill === 0 && this.random() < k * 0.045) c.ill = 0.02; if (c.ill > 0) c.ill = this.malaria ? Math.min(this.copies === 1 ? 0.3 + 0.12 * c.seed : 1, c.ill + k * 0.12) : Math.max(0, c.ill - k * 0.5); if (this.malaria && this.copies === 1 && c.ill > 0.29 && this.random() < k * 0.25) c.ill = 0; if (c.ill > 0.25) ill++
    })
    // ---- neighbours and walls keep them where they can be
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const a = cells[i], b = cells[j]; v.subVectors(b.p, a.p); if (i === 0 && this.apart && this.hold > 0.5) { const l = Math.hypot(v.x * 0.8, v.y, v.z * 0.35), f = 1 - l / 12; if (f > 0) { b.p.z -= f * k * 16; b.p.y += (v.y < 0 ? -1 : 1) * f * k * 4; b.p.x += (v.x < 0 ? -1 : 1) * f * k * (this.apart > 1 ? 11 : 3); v.subVectors(b.p, a.p) } } if (Math.abs(v.x) > 8 || (a.squeeze > 0.25 && b.squeeze > 0.25 && a.way === b.way)) continue; const held = i === 0 && this.hold > 0.5; if (held) { v.z *= 1.7; v.x *= 0.8 } const need = held ? 9.2 : 5.1 + 0.7 * (a.bent + b.bent) + 0.9 * Math.min(a.squeeze, b.squeeze) - 1.4 * Math.max(a.squeeze, b.squeeze), l = v.length() || 1; if (l >= need) continue; v.multiplyScalar((need - l) / l * 0.32); if (held) { v.x *= 0.1; v.z *= 0.6; v.y = (v.y || 0.1) * 1.6 } const ha = i === 0 && this.hold > 0.5 ? 0 : a.stuck > 0 ? 0.08 : 1, hb = b.stuck > 0 ? 0.08 : 1; a.p.addScaledVector(v, -ha); b.p.addScaledVector(v, hb) }
      cells.forEach((c, i) => { if (i === 0 && this.hold > 0.5) return; const need = mix(3.1, 2.4, c.bent), room = -outside(c.p.x, c.p.y, c.p.z), gap = Math.min(need, 0.98 * (this.along[c.way].r[clamp(Math.round(c.s * 2), 0, this.along[c.way].r.length - 1)])) - room; if (gap > 0) { const h = 0.3, gx = outside(c.p.x + h, c.p.y, c.p.z) - outside(c.p.x - h, c.p.y, c.p.z), gy = outside(c.p.x, c.p.y + h, c.p.z) - outside(c.p.x, c.p.y - h, c.p.z), gz = outside(c.p.x, c.p.y, c.p.z + h) - outside(c.p.x, c.p.y, c.p.z - h), l = Math.hypot(gx, gy, gz) || 1; c.p.addScaledVector(v.set(gx / l, gy / l, gz / l), -gap * 0.6) } if (c.p.z > 0.9) c.p.z = mix(c.p.z, 0.9, 0.3) })
    }
    for (const c of cells) { const a = along[c.way]; let best = c.s, d = 1e9; for (let s = c.s - 1.5; s <= c.s + 3; s += 0.5) { const j = Math.round(s * 2); if (j < 0 || j >= a.p.length) continue; const l = a.p[j].distanceToSquared(c.p); if (l < d) { d = l; best = s } } c.s = Math.max(c.s - 0.5, best) }
    this.turned = turned / cells.length; this.infected = ill / cells.length; if (!this.g) return
    let at = 0; cells.forEach((c, i) => {
      if (i === 0 && this.cut > 0.001) { this.uSpot.value.set(c.p.x, c.p.y, c.p.z, c.seed); this.uTurn.value.set(lies.x, lies.y, lies.z, lies.w); this.uHow.value.set(c.bent, 0, 0, 1); return }
      const a = along[c.way], t = a.t[clamp(Math.round(c.s * 2), 0, a.t.length - 1)]; this.q.setFromUnitVectors(X, t); if (i === 0 && this.hold > 0) c.q.slerp(this.pose.copy(lies).multiply(this.r.setFromAxisAngle(X, this.face * (1.02 + 0.07 * Math.sin(this.clock * 0.7)) * (1 - c.bent))), 1 - Math.exp(-k * (this.face ? 5 : 12) * this.hold)); this.r.copy(this.q).invert().multiply(c.q); this.spot.setXYZW(at, c.p.x, c.p.y, c.p.z, c.seed); this.turn.setXYZW(at, this.r.x, this.r.y, this.r.z, this.r.w); this.how.setXYZW(at, c.bent, c.squeeze, c.ill, 1); this.way.setXYZW(at, this.q.x, this.q.y, this.q.z, this.q.w); at++
    })
    this.g.instanceCount = at; for (const l of [this.spot, this.turn, this.how, this.way]) l.needsUpdate = true; if (this.one) this.one.visible = this.cut > 0.001
    // ---- parasites drift along and wriggle
    if (this.bugGeo) { this.bugGeo.instanceCount = this.malaria ? this.bugs.length : 0; if (this.malaria) { this.bugs.forEach((b, i) => { const a = along[i % 3]; let j = Math.round((b.p.x + 150) * 2 * 0.98); j = clamp(j, 0, a.p.length - 2); this.time += k * 0.02; b.p.addScaledVector(a.t[j], k * (3 + b.s * 3)); b.p.y += Math.sin(this.time * 9 + b.s * 40) * k * 1.4; const over = outside(b.p.x, b.p.y, b.p.z) + 1.3; if (over > 0) { v.copy(a.p[j]).sub(b.p); v.x = 0; b.p.addScaledVector(v, Math.min(1, over / (v.length() || 1))) } b.p.z = Math.min(1.1, Math.max(b.p.z, 0.1)); if (b.p.x > 60) b.p.copy(a.p[Math.round((40 + b.s * 60) * 2)]); this.q.setFromUnitVectors(X, w.copy(a.t[j]).add(v.set(Math.sin(this.time * 7 + i), Math.cos(this.time * 6 + i * 2), 0).multiplyScalar(0.8)).normalize()); this.bugSpot.setXYZW(i, b.p.x, b.p.y, b.p.z, 0.8 + b.s * 0.3); this.bugTurn.setXYZW(i, this.q.x, this.q.y, this.q.z, this.q.w) }); this.bugSpot.needsUpdate = true; this.bugTurn.needsUpdate = true } }
  }
  private time = 0; private clock = 0; private pose = new T.Quaternion(); private v = new T.Vector3(); private w = new T.Vector3(); private e = new T.Vector3(); private q = new T.Quaternion(); private r = new T.Quaternion()
  dispose() { this.gone = true; for (const b of this.bin) b.dispose() }
}
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1)

/** How cells, lining and tissue are coloured. */
const pigments = (() => {
  const c = (hex: string) => { const q = rgb(hex); return `vec3(${q.r.toFixed(3)}, ${q.g.toFixed(3)}, ${q.b.toFixed(3)})` }
  return {
    head: /* glsl */`uniform vec3 uStarve; uniform float uAir; uniform vec2 uMix;
      vec3 worley(vec2 p) { vec2 i = floor(p); float a = 9., b = 9., who = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 k = i + vec2(x, y); vec2 h = k + .5 + .38 * (vec2(hash31(vec3(k, 1.)), hash31(vec3(k, 7.))) * 2. - 1.) - p; float l = length(h); if (l < a) { b = a; a = l; who = hash31(vec3(k, 3.)); } else if (l < b) b = l; } return vec3(a, b, who); }`,
    // vHue: how much of a sickle, how far the parasite has got, its own number.
    cell: /* glsl */`float m = vHue.x, ill = vHue.y; col = mix(${c('#a92638')}, ${c('#db3b2c')}, clamp(uAir * 1.15 - m * .35, 0., 1.)) * (.88 + .14 * vHue.z + .1 * cloud3(vOwn * 4. + vHue.z * 40.) + .08 * cloud3(vOwn * vec3(13., 13., 22.)));
      // The middle is thinner, so more light comes through.
      col = mix(col, ${c('#f0866a')}, (1. - m) * .55 * smoothstep(.62, .1, length(vOwn.xz))); col = mix(col, ${c('#a3233a')}, m * .35); col = mix(col, ${c('#f3a98f')}, uPale * (.35 + .6 * smoothstep(.95, .35, length(vOwn.xz))));
      // Under a sickle's skin the fibres show as ridges.
      if (m > .02) { float a = atan(vOwn.z, vOwn.y); col *= 1. - .2 * m * smoothstep(.25, .9, sin(a * 7. + vHue.z * 9.) * .5 + .5) * smoothstep(1., .7, abs(vOwn.x)); }
      if (ill > 0.) { vec3 at_ = normalize(vec3(.45, .8, .35)); if (vOwn.y < 0.) at_.y = -at_.y; float l = length(vOwn - at_), big = mix(.16, .62, ill), ring = smoothstep(.05, .02, abs(l - big * .8) - .05 * (1. + ill)); vec3 dark_ = vec3(.31, .2, .5); col = mix(col, mix(col, vec3(.62, .46, .74), .75), smoothstep(big, big - .06, l)); col = mix(col, dark_, ring * .9); col = mix(col, dark_ * .7, smoothstep(.1, .06, length(vOwn - at_ - vec3(big * .75, 0., 0.)))); if (ill > .7) col = mix(col, vec3(.22, .12, .2), smoothstep(.09, .05, l)); }`,
    /** Inside a red cell: haemoglobin, loose or hooked into fibres; the same picture the molecules give when seen from as far. */
    inside: /* glsl */`
      vec3 within(vec3 p, float px) {
        float wash_ = cloud3(p * 2.2) * .5 + cloud3(p * 6.1) * .3 + cloud3(p * 17.) * .2; vec3 a = ${c(dyes.alpha)}, b = ${c(dyes.beta)}, flat_ = mix(${c('#c23a35')}, ${c('#e0594a')}, wash_);
        float near = smoothstep(.0045, .0012, px); vec3 col = flat_;
        if (uMix.y < .999 && near > 0.) { vec3 w = worley(p.xy / .0066); vec3 dot_ = mix(a, b, step(.5, fract(w.z * 7.))) * (.85 + .3 * w.z); dot_ = mix(dot_, vec3(.35, .08, .15), smoothstep(.16, .02, w.y - w.x) * .7); col = mix(col, dot_, near * (1. - uMix.y)); }
        if (uMix.y > 0.) {
          vec2 q = vec2(cos(${SLANT.toFixed(2)}) * p.x + sin(${SLANT.toFixed(2)}) * p.y, -sin(${SLANT.toFixed(2)}) * p.x + cos(${SLANT.toFixed(2)}) * p.y); q.y += .16 * sin(q.x * .8) + .05 * sin(q.x * 1.9 + 1.) + .012 * cloud3(vec3(q.x * 3., q.y * 2., 1.));
          float f = q.y / .029, id = floor(f), x = fract(f) - .5, streak = 0., amp = .5, size = 1.; for (int i = 0; i < 5; i++) { float s = q.y / (.05 * size), k = hash31(vec3(floor(s), float(i), 5.)); streak += (k - .5) * amp * smoothstep(.0, .3, .05 * size / px - .8); size *= 2.7; }
          // Strands of molecules winding round each fibre, from as near as they can still be told apart.
          float strand = x * 5.4 + sin(q.x / .27 * 6.283 + id * 1.7) * .9, row_ = floor(strand), bead = q.x / .0063 + .5 * mod(row_, 2.) + hash1(id) * 3.; vec2 inn = vec2(fract(bead) - .5, fract(strand) - .5); float round_ = smoothstep(.62, .3, length(inn)), fine_ = smoothstep(.0021, .0007, px);
          vec3 rod = mix(mix(a, b, .5 + .5 * sin(q.x / .27 * 12.566 + x * 9. + hash1(id) * 6.)), mix(a, b, step(0., inn.x)) * (.8 + .25 * hash1(floor(bead) + row_ * 7.)), fine_ * .75) * (.86 + .3 * sqrt(max(0., 1. - x * x * 4.))); rod *= mix(1., .62 + .42 * round_, fine_); rod = mix(rod, vec3(.42, .1, .16), smoothstep(.38, .5, abs(x)) * mix(.8, .55, fine_));
          vec3 far_ = flat_ * (.93 + streak * .75); rod *= .96 + streak * .55; col = mix(col, mix(far_, rod, smoothstep(.013, .005, px)), uMix.y);
        }
        return col;
      }`,
    lining: /* glsl */`vec3 w = worley(vec2(vAt.x * .055 + 2., vAt.y * .1 + vAt.z * .07)); col = mix(${c('#f3bf98')}, ${c('#f7d2ab')}, w.z); col = mix(col, ${c('#c97b72')}, smoothstep(.09, .02, w.y - w.x) * .6); col = mix(col, ${c('#e39a92')}, smoothstep(.2, .1, w.x) * .7);`,
    tissue: /* glsl */`float d = outside(vAt); if (d < 0.) discard; matt = 1.; open = clamp(.72 + d * .1, 0., 1.);
      vec3 w = worley(vAt.xy / 11. + 20.); col = mix(${c('#eeaa92')}, ${c('#f6c6a6')}, w.z); col = mix(col, ${c('#d98f86')}, smoothstep(.1, .03, w.y - w.x) * .75); col = mix(col, ${c('#a874a0')}, smoothstep(.25, .22, w.x) * .8); col = mix(col, ${c('#8a5a90')}, smoothstep(.05, .0, abs(w.x - .235)) * .4);
      // The thin wall of the vessel, and what goes without oxygen behind a stopper.
      col = mix(col, ${c('#c9625f')}, smoothstep(1.25, 1., d) * .85); float mid = exp(-pow((vAt.y + 2.) / 9., 2.)), up_ = smoothstep(7., 15., vAt.y), low_ = smoothstep(-7., -15., vAt.y), lost = dot(uStarve, vec3(mid, up_, low_)) * smoothstep(-6., 16., vAt.x) * smoothstep(120., 80., vAt.x); col = mix(col, col * vec3(.62, .62, .95) + vec3(.02, .02, .06), clamp(lost, 0., 1.) * .85);`,
  }
})()
