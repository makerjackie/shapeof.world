/** Copying the plans: a fork that opens the double helix and fills in both halves, and a writer that takes a short copy in RNA. */
import * as T from 'three'
import { message } from './code'
import { Crowd, crowdLook } from './crowd'
import { bare, geometry, skin, unpack, type Part, type Vec } from './molecules'
import { airs, dyes } from './palette'
import type { Frame, Letter, Live, Place, View } from './place'
import { light, pigment } from './press'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace), clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }, mix = (a: number, b: number, t: number) => a + (b - a) * t
/** One step along the double helix in nanometres, and letters in one turn of it. */
export const RISE = 0.332, TURN = 10.5
/** Letters a second at a human fork (1 to 2 thousand a minute), and for RNA polymerase II (about 2 thousand). */
export const FORK_RATE = 25, WRITE_RATE = 33
/** Pieces of the other strand, shortened from about 200 letters so that a whole one fits the picture. */
const PIECE = 74, GAP = 16
const other: Record<string, 'A' | 'T' | 'G' | 'C'> = { A: 'T', U: 'A', T: 'A', G: 'C', C: 'G' }
/** One strand of the plan: the same letters the ribosome reads, with T for U. */
export const plan = (u: number) => { const c = message[((u % message.length) + message.length) % message.length]; return (c === 'U' ? 'T' : c) as 'A' | 'T' | 'G' | 'C' }

class Path {
  private p: T.Vector3[]; private t: T.Vector3[]; private n: T.Vector3[] = []; readonly long: number
  constructor(points: Vec[], private step = 0.4) {
    const c = new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v)), false, 'centripetal'); this.long = c.getLength(); const k = Math.ceil(this.long / step); this.step = this.long / k
    c.arcLengthDivisions = 600; c.updateArcLengths(); this.p = c.getSpacedPoints(k); this.t = this.p.map((_, i) => c.getTangentAt(i / k))
    let n = new T.Vector3(0, 1, 0).addScaledVector(this.t[0], -this.t[0].y).normalize(); for (const t of this.t) { n = n.clone().addScaledVector(t, -n.dot(t)).normalize(); this.n.push(n) }
  }
  at(s: number, out: { p: T.Vector3; t: T.Vector3; n: T.Vector3 }) { const f = clamp(s / this.step, 0, this.p.length - 1.001), i = Math.floor(f), k = f - i; out.p.copy(this.p[i]).lerp(this.p[i + 1], k); if (s < 0) out.p.addScaledVector(this.t[0], s); if (s > this.long) out.p.addScaledVector(this.t[this.t.length - 1], s - this.long); out.t.copy(this.t[i]).lerp(this.t[i + 1], k).normalize(); out.n.copy(this.n[i]).lerp(this.n[i + 1], k).normalize(); return out }
}
const inks = { A: rgb(dyes.letters.A), U: rgb(dyes.letters.U), T: rgb(dyes.letters.T), G: rgb(dyes.letters.G), C: rgb(dyes.letters.C) }, white = rgb('#fffbe8')
const spot = { p: new T.Vector3(), t: new T.Vector3(), n: new T.Vector3() }, side = new T.Vector3(), stem = new T.Vector3(), q = new T.Quaternion(), m4 = new T.Matrix4(), hue = new T.Color()

export class Copier implements Place {
  readonly scene = new T.Scene(); readonly air = airs.nucleus; ready = false
  /** Letters opened so far. */
  opened = 220; wrote = 260; real = false; playing = true
  /** The visitor is matching letters by hand: how many are right, and when it began. */
  hand = false; right = 0; wrong = 0; since = 0; took = 0; slip = 0
  readonly crowd = new Crowd()
  private aimed = 220; private gone = false; private bin: { dispose(): void }[] = []; private fork = new T.Group(); private pen = new T.Group(); private leader = new T.Group(); private lagger = new T.Group(); private opener = new T.Group(); private writer = new T.Group()
  private bits!: { mesh: T.Mesh; spot: T.InstancedBufferAttribute; turn: T.InstancedBufferAttribute; hue: T.InstancedBufferAttribute; g: T.InstancedBufferGeometry }; private used = 0; private wrongAt = -9; private guess = 'A'
  private ahead = new Path([[0, 0, 0], [12, 0.2, 0], [24, 1.5, -2], [44, 6, -10]]); private lead = new Path([[0, 0, 0], [-2.2, 0.2, 2.4], [-3.4, -1.6, 2.8], [-6, -5, 5], [-8.4, -9.4, 6.6], [-13, -12.4, 6.4], [-22, -12.8, 5], [-36, -13.6, 0], [-64, -13, -10]]); private lag = new Path([[0, 0, 0], [0.4, 2.4, 4], [-1, 6.4, 7.6], [-6, 10.6, 8], [-14, 12.4, 6], [-26, 12.4, 2], [-42, 10.4, -4], [-70, 7, -14]])
  private front = new Path([[0, 0, 0], [14, 0.4, 0], [30, 3, -3], [50, 8, -12]]); private behind = new Path([[0, 0, 0], [-3, 0.5, 0.6], [-6, 2.6, 1.2], [-12, 5, 0], [-24, 6, -4], [-50, 9, -14]]); private ribbon = new Path([[0, 0.6, 0.6], [-1.4, 2.4, 1.2], [-0.6, 5.2, 2.6], [-2.2, 9, 5.4], [0.5, 12.6, 8], [6, 13.6, 9.4], [11.5, 11.6, 9], [17, 12.6, 7], [24, 18, 4], [32, 27, 0]])
  readonly site = 19.4
  constructor(url: string, private frame: Frame) { void this.build(url) }

  private async build(url: string) {
    const { small } = this.frame, rest = () => new Promise(r => setTimeout(r)), parts = await unpack(url); if (this.gone) return
    // ---- one letter with its piece of backbone
    const bit = bare(), slab: number[] = []; for (let k = 0; k < 5; k++) for (const w of [-0.15, 0, 0.15]) slab.push(0, -0.68 + k * 0.145, w); skin(slab, { step: 0.095, blur: 0.14, level: 0.85 }, bit, 0); skin([0, -0.98, 0, 0.13, -0.93, 0.1, -0.13, -0.96, -0.1, 0.02, -0.85, 0], { step: 0.095, blur: 0.165, level: 0.9 }, bit, 1)
    const shape = geometry(bit), most = 1500, g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
    const list = () => { const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(T.DynamicDrawUsage); return a }, a = list(), b = list(), c = list(); g.setAttribute('iSpot', a); g.setAttribute('iTurn', b); g.setAttribute('iHue', c); g.instanceCount = 0
    const paint = pigment({ uniforms: { uSpine: { value: dyes.spine.map(rgb) } }, attrs: 'in vec4 iSpot, iTurn, iHue;', head: 'uniform vec3 uSpine[3];', place: 'at = iSpot.xyz + spin(iTurn, at) * iSpot.w; out_ = spin(iTurn, out_); vMoves = 0.; vHue.rgb = vTone > .5 ? uSpine[int(floor(iHue.w / 1000.))] : iHue.rgb; vId = 60. + mod(iHue.w, 1000.) * 2. + vTone;', dye: 'col = vHue.rgb;' }), mesh = new T.Mesh(g, paint); mesh.frustumCulled = false; this.bits = { mesh, spot: a, turn: b, hue: c, g }; this.scene.add(mesh); this.bin.push(shape, g, paint)
    // ---- the machines, some of them cut open in front of the strand that runs through
    const look = small ? { step: 0.56, blur: 0.42, level: 0.62 } : { step: 0.38, blur: 0.34, level: 0.55 }
    const raise = async (name: 'opener' | 'leader' | 'lagger' | 'writer', into: T.Group, id: number, cut?: (part: Part) => ((x: number, y: number, z: number) => number) | undefined) => {
      const tones = dyes[name], paint = pigment({ uniforms: { uTones: { value: tones.map(rgb) } }, head: `uniform vec3 uTones[${tones.length}];`, place: 'vId = ' + id + '. + vTone; vMoves = 0.;', dye: 'col = uTones[int(vTone)]; if (vHue.w > .5) { col = mix(col, vec3(1., .93, .84), .42); matt = 1.; }' }); this.bin.push(paint)
      for (const part of parts.get(name)!) { const s = bare(); skin(part.points, { ...look, cut: cut?.(part) }, s, part.tone); const g = geometry(s), mesh = new T.Mesh(g, paint); mesh.frustumCulled = false; into.add(mesh); this.bin.push(g); await rest(); if (this.gone) return }
    }
    // A valley is cut along each strand, wider towards the eye, so that its letters can be followed all the way through.
    const valley = (lines: T.Vector3[][], wide = 1.3, deep = 1.15, lean = 0.42) => { const all = lines.flat(); return (x: number, y: number, z: number) => { let keep = 99; for (const p of all) { const up = z - p.z + deep, d = up > -keep ? Math.max(Math.hypot(x - p.x, y - p.y) - wide - Math.max(up, 0) * lean, -up) : keep; if (d < keep) keep = d } return keep } }
    const along = (path: Path, from: number, to: number) => { const line: T.Vector3[] = []; for (let s = from; s <= to; s += 0.6) line.push(path.at(s, spot).p.clone()); return line }, straight = (from: number, to: number) => { const line: T.Vector3[] = []; for (let x = from; x <= to; x += 0.6) line.push(new T.Vector3(x, 0, 0)); return line }
    const seat = (g: T.Group, path: Path, s: number, turned: boolean) => { path.at(s, spot); const x = spot.t.clone().multiplyScalar(turned ? 1 : -1), z = new T.Vector3(0, 0, 1).addScaledVector(x, -x.z).normalize(), y = new T.Vector3().crossVectors(z, x); g.position.copy(spot.p); g.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z)) }; this.seat = seat; seat(this.leader, this.lead, this.site, false); this.leader.updateMatrix()
    const back = this.leader.matrix.clone().invert(), through = valley([along(this.lead, 0, 12), along(this.lag, 0, 10), along(this.ahead, 0, 12)])
    await raise('opener', this.opener, 1000, () => through); if (this.gone) return
    await raise('leader', this.leader, 1100, () => valley([along(this.lead, 6, 34).map(p => p.applyMatrix4(back))])); await raise('lagger', this.lagger, 1200, () => valley([straight(-14, 9)])); if (this.gone) return
    await raise('writer', this.writer, 1300, () => valley([along(this.front, 0, 14), along(this.behind, 0, 12), along(this.ribbon, 0, 9)], 1.4)); if (this.gone) return
    this.fork.add(this.opener, this.leader, this.lagger); this.pen.add(this.writer); this.scene.add(this.fork, this.pen, this.crowd.group); this.ready = true; await rest()
    // Reels of DNA fill the nucleus.
    for (const [where, n] of [['middle', small ? 60 : 150], ['back', small ? 170 : 460], ['front', small ? 10 : 22]] as const) { this.crowd.add('reel', parts.get('reel')!, n, where); await rest(); if (this.gone) return }
  }
  private seat: (g: T.Group, path: Path, s: number, turned: boolean) => void = () => {}
  aim(live: Live, { tall, height }: Frame): View {
    const low = height < 520 && !tall
    if (live.copy === 'short') return { yaw: 0.02, pitch: 0.1, far: tall ? 54 : low ? 38 : 36, at: [tall ? 1 : -1, 4, 1], fov: 46, x: tall ? 0 : 0.08, y: tall ? 0.02 : 0 }
    if (this.hand) { const p = this.leader.position; return { yaw: 0.06, pitch: 0.06, far: tall ? 15 : 11.5, at: [p.x + 0.8, p.y + 0.2, p.z], fov: 46, x: tall ? 0 : 0.03, y: tall ? 0.08 : 0.04 } }
    return { yaw: 0.03, pitch: 0.08, far: tall ? 84 : low ? 60 : 58, at: [tall ? -7 : -11, tall ? 0.5 : 2.6, 2], fov: 46, x: tall ? 0 : 0.07, y: tall ? 0.02 : 0 }
  }
  /** The letter on the old strand that waits for its partner. */
  get waiting() { return plan(Math.floor(this.aimed) - Math.round(this.site / RISE)) }
  begin() { this.hand = true; this.right = this.wrong = 0; this.took = 0; this.since = 0; this.aimed = this.opened = Math.ceil(this.opened) }
  match(letter: Letter) {
    if (!this.hand || Math.abs(this.aimed - this.opened) > 0.6) return null
    if (!this.since) this.since = performance.now()
    if (other[this.waiting] === (letter === 'U' ? 'T' : letter)) { this.right++; this.aimed += 1; this.took = (performance.now() - this.since) / 1000; return true }
    this.wrong++; this.guess = letter === 'U' ? 'T' : letter; this.slip = 1; return false
  }
  private put(path: Path, s: number, turns: number, letter: string, spine: 0 | 1 | 2, id: number, twist = 0, size = 1, off?: T.Vector3, lit = 0) {
    if (this.used >= 1500) return
    path.at(s, spot); const a = turns * Math.PI * 2 + twist; side.crossVectors(spot.t, spot.n); stem.copy(spot.n).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); side.crossVectors(spot.t, stem); q.setFromRotationMatrix(m4.makeBasis(spot.t, stem, side)); if (off) spot.p.add(off)
    hue.copy(inks[letter as keyof typeof inks]); if (lit) hue.lerp(white, lit); const k = this.used++, { spot: s_, turn, hue: h } = this.bits; s_.setXYZW(k, spot.p.x, spot.p.y, spot.p.z, size); turn.setXYZW(k, q.x, q.y, q.z, q.w); h.setXYZW(k, hue.r, hue.g, hue.b, spine * 1000 + ((id % 900) + 900) % 900)
  }
  step(dt: number, time: number, live: Live) {
    light.uShadow.value.set(0, 1e4, 0, 1); crowdLook.uClear.value = 1; crowdLook.uJolt.value = 0; crowdLook.uBall.value.set(0, 1e4, 0, 1); light.uScroll.value = time * 0.6; for (const m of this.crowd.fill) m.visible = false
    const all = live.copy === 'all'; this.fork.visible = all; this.pen.visible = !all; this.used = 0
    if (all) this.drawFork(dt, time); else this.drawPen(dt)
    const { g, spot, turn, hue } = this.bits; g.instanceCount = this.used; for (const l of [spot, turn, hue]) { l.clearUpdateRanges(); l.addUpdateRange(0, this.used * 4); l.needsUpdate = true }
  }
  private drawFork(dt: number, time: number) {
    if (this.hand) this.opened = mix(this.opened, this.aimed, 1 - Math.exp(-dt * 13)); else { if (this.playing) this.opened += dt * (this.real ? FORK_RATE : 6); this.aimed = this.opened }
    this.slip = Math.max(0, this.slip - dt * 1.3)
    const U = this.opened, half = 2.7, round = 1 / TURN, site = this.site / RISE
    for (let u = Math.floor(U) + 1; u < U + 46 / RISE; u++) { const d = u - U; this.put(this.ahead, d * RISE, d * round, plan(u), 0, u); this.put(this.ahead, d * RISE, d * round, other[plan(u)], 0, u + 450, half) }
    // The leading side: an old strand slides back to its copier and leaves as a double helix.
    const wait = this.hand ? Math.floor(this.aimed) - Math.round(site) : NaN, glow = 0.5 + 0.5 * Math.sin(time * 5.5)
    for (let u = Math.floor(U); u > U - 62 / RISE; u--) { const d = U - u; this.put(this.lead, d * RISE, -d * round, plan(u), 0, u, 0, u === wait ? 1.16 + glow * 0.1 : 1, undefined, u === wait ? 0.25 + glow * 0.5 : 0); if (d > site - 0.35) this.put(this.lead, d * RISE, -d * round, other[plan(u)], 1, u + 450, half) }
    if (this.slip > 0) { const k = Math.sin(Math.PI * Math.min(1, this.slip * 1.05)); this.put(this.lead, this.site - RISE * 0.6, -site * round, this.guess, 1, 777, half + 0.5 * (1 - k), 1, new T.Vector3(1.6 * (1 - k), -1.5 * (1 - k), 1.7 * (1 - k))) }
    // The other side runs the other way, so it is filled in piece by piece, backwards.
    const k = Math.floor((U - GAP) / PIECE) - 1, start = (k + 1) * PIECE, now = start - (U - start - GAP), fresh = U - start - GAP
    for (let u = Math.floor(U); u > U - 78 / RISE; u--) { const d = U - u; this.put(this.lag, d * RISE, -d * round, other[plan(u)], 0, u + 450, half); if (u < k * PIECE || (u < start && u >= now)) this.put(this.lag, d * RISE, -d * round, plan(u), 1, u) }
    this.seat(this.lagger, this.lag, (U - now) * RISE, true); const come = 1 - soft(fresh / 9); this.lagger.position.y += come * 16; this.lagger.position.z += come * 14
    const beat = Math.sin(U * Math.PI * 2) * 0.05; this.opener.position.set(beat, Math.sin(time * 0.7) * 0.12, 0); this.opener.rotation.x = Math.sin(time * 0.5) * 0.02
  }
  private drawPen(dt: number) {
    if (this.playing) this.wrote += dt * (this.real ? WRITE_RATE : 5)
    const U = this.wrote, half = 2.7, round = 1 / TURN, bubble = 9
    for (let u = Math.floor(U) + 1; u < U + 50 / RISE; u++) { const d = u - U; this.put(this.front, d * RISE, d * round, plan(u), 0, u + 450, half); this.put(this.front, d * RISE, d * round, other[plan(u)], 0, u) }
    for (let u = Math.floor(U); u > U - 52 / RISE; u--) { const d = U - u, open = Math.sin(Math.PI * clamp(d / (bubble + 3))) * (d < bubble + 3 ? 1 : 0); this.put(this.behind, d * RISE, -d * round, other[plan(u)], 0, u); this.put(this.behind, d * RISE, -d * round, plan(u), 0, u + 450, half, 1, open > 0 ? new T.Vector3(0, 0.9 * open, 1.6 * open) : undefined) }
    for (let u = Math.floor(U); u > U - this.ribbon.long / 0.46; u--) { const d = U - u, c = message[((u % message.length) + message.length) % message.length]; this.put(this.ribbon, d * 0.46, -d * round * (d < 9 ? 1 : 0.5) - (d >= 9 ? 9 * round * 0.5 : 0), c, 2, u + 200, half) }
  }
  dispose() { this.gone = true; this.crowd.dispose(); for (const b of this.bin) b.dispose() }
}
