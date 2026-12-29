/**
 * The machine that joins the chain. Its two halves, the tRNAs, both helpers and every letter in its grip stand where
 * they were measured in five states of a working human ribosome; between those states they are led from one to the next.
 */
import * as T from 'three'
import { changed, letterAt, LONG, message, outcome, read, START, type Change } from './gene'
import type { Growth } from './growth'
import type { Pose, Vec } from './molecules'
import { dyes } from './palette'
import { GAP, HELD, RIGHT, road, YARD } from './road'
import { knife, pigment, sharpen } from './press'
import { ball, clamp, Letters, Many, mix, rgb, soft, Spot, Way } from './strand'

type Told = { turn: number[]; move: Vec }
type Plan = { tunnel: Vec[]; halves: Record<'6Y57' | '6Y2L' | '8G5Z' | '6Z6M', { body: Told; head: Told }>; tapes: Record<'pre' | 'hybrid' | 'post' | 'new', { zero: number; poses: Pose[] }> }
type Seat = 'p' | 'a' | 'ap' | 'pe' | 'post' | 't' | 'e'
const spotOf = (t: Told) => Spot.of([...t.turn, ...t.move]), rest = () => new Promise(r => setTimeout(r))
/** Slots of the tape kept ready on either side of the first letter in the middle place. */
const LEFT = 170
/** How the message leaves: laid by hand. */
const out: Vec[] = [[-5.6, -4.6, -8], [-9, -3.4, -8], [-14, -3, -4], [-20, -3.4, 1.5], [-31, -1.5, 3.5], [-50, 4, -2], [-78, 10, -16], [-110, 14, -36]]

/** One chain of amino acids per ribosome; `n` counts from the first methionine. */
export class Ribosome {
  readonly group = new T.Group(); ready = false
  /** Amino acids joined, with the part of the next one. */
  made = 1; pace = 0; change: Change = null
  /** 0 shows it whole, 1 cut open. */
  open = 0
  /** How many letters the message still has to come before it lies in place. */
  late = 0
  /** Nothing is being made: the first word is missing. */
  empty = false
  /** Seconds since the finished chain was let go; -1 while it is still being made. */
  freed = -1; private shorted = false
  readonly knife = knife(2); readonly tape: Letters
  /** Middle of the part of the chain that is already outside, and how far it has folded. */
  readonly heap = new T.Vector3(0, 12, 1); folded = 0; /** Turn of the fold, shared with the skin that takes over from the beads. */ readonly lay = new T.Quaternion(); /** 1 hides the beads. */ skinned = 0
  private bin: { dispose(): void }[] = []; private body = new T.Mesh(); private head = new T.Mesh(); private large = new T.Mesh(); private bodies: T.Mesh[] = []; private heads: T.Mesh[] = []
  private trnas: T.Mesh[] = []; private carrier = new T.Mesh(); private pusher = new T.Mesh(); private seats!: Record<Seat, Spot>; private halves!: Record<string, { body: Spot; head: Spot }>; private tapes!: Record<'pre' | 'hybrid' | 'post' | 'new', Spot[]>
  private tip = new T.Vector3(); private home!: Way; private beads!: Many; private native: T.Vector3[] = []; private chain: T.Vector3[] = []; /** The other ribosomes on the same message. */ readonly others: T.Mesh[] = []; private carried = new Spot(); private pushed = new Spot(); private gone = false
  constructor(private growth: Growth, files: { ribosome: string; nucleus: string; blood: string }, private small: boolean) { this.tape = new Letters(growth, files.nucleus, 420, small); this.group.add(this.tape.group); void this.build(files).catch(e => console.error(e)) }

  private async build(files: { ribosome: string; blood: string }) {
    const { growth, small } = this, url = files.ribosome, plan = await growth.facts<Plan>(url), trna = await growth.facts<{ tip: Vec; places: Record<Seat, Told> }>(url, 'trna'), fold = await growth.facts<object>(files.blood); if (this.gone) return
    this.seats = Object.fromEntries(Object.entries(trna.places).map(([k, v]) => [k, spotOf(v)])) as Record<Seat, Spot>; this.tip.set(...trna.tip)
    const still = { body: new Spot(), head: new Spot() }; this.halves = { pre: still, hybrid: { body: spotOf(plan.halves['6Y57'].body), head: spotOf(plan.halves['6Y57'].head) }, post: { body: spotOf(plan.halves['6Y2L'].body), head: spotOf(plan.halves['6Y2L'].head) }, new: { body: spotOf(plan.halves['8G5Z'].body), head: spotOf(plan.halves['8G5Z'].head) } }
    this.tapes = Object.fromEntries(Object.entries(plan.tapes).map(([k, v]) => [k, this.lead(v.zero, v.poses.map(Spot.of))])) as typeof this.tapes
    const tunnel = plan.tunnel.map(v => new T.Vector3(...v)); this.home = new Way(tunnel, 0.1); const hollow = tunnel.flatMap(v => [v.x, v.y, v.z, v.y > 6 ? 0.9 : 0.68])
    // The fold of the finished chain, turned so that its end hangs lowest, next to the tunnel.
    for (let i = 0; i < LONG; i++) this.native.push(new T.Vector3(fold.points[i * 3], fold.points[i * 3 + 1], fold.points[i * 3 + 2]))
    const m = this.native.reduce((s, v) => s.add(v), new T.Vector3()).divideScalar(LONG); this.native.forEach(v => v.sub(m)); this.lay.setFromUnitVectors(this.native[LONG - 1].clone().normalize(), new T.Vector3(0.1, -1, 0.1).normalize())
    // ---- both halves
    const look = small ? { step: 0.42, blur: 0.3, level: 0.95 } : { step: 0.27, blur: 0.225, level: 0.85 }, uLarge = { value: dyes.large.map(rgb) }, uSmall = { value: dyes.small.map(rgb) }
    const skin = (own: T.IUniform, base: number, cut = true) => { const p = pigment({ uniforms: { uOwn: own }, cut: cut ? this.knife : undefined, head: 'uniform vec3 uOwn[5];', place: `vId = ${base}. + vMore + (mod(vTone, 2.) < .5 ? 0. : 1.);`, dye: 'float r = hash1(vMore * 1.7 + 3.); col = mod(vTone, 2.) < .5 ? uOwn[0] : uOwn[1 + int(r * 3.999)]; col *= .94 + .12 * hash1(vMore * 2.3);', face: 'col = mix(col, vec3(1., .96, .9), .34);' }); this.bin.push(p); return p }
    const one = skin(uLarge, 100), two = skin(uSmall, 300), three = skin(uSmall, 500)
    const raise = async (group: string, only: string, paint: T.Material, to: T.Mesh[]) => { const g = await growth.grow({ url, group, only, look: { ...look, ...(group === 'large' ? { hollow } : {}) } }); if (this.gone) return; const mesh = new T.Mesh(g, paint); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.group.add(mesh); to.push(mesh); await rest() }
    const larges: T.Mesh[] = []; await Promise.all([raise('large', 'rna', one, larges), raise('large', '^L', one, larges), raise('body', 'rna', two, this.bodies), raise('body', '^S', two, this.bodies), raise('head', 'rna', three, this.heads), raise('head', '^S', three, this.heads)]); if (this.gone) return; void this.large; void this.body; void this.head
    // ---- the adapters and the two helpers
    const plain = (hex: string, id: number) => { const p = pigment({ uniforms: { uDye: { value: rgb(hex) } }, head: 'uniform vec3 uDye;', place: `vId = ${id}.;`, dye: 'col = uDye;' }); this.bin.push(p); return p }, near = small ? { step: 0.28, blur: 0.2, level: 1.5 } : { step: 0.2, blur: 0.17, level: 1.2 }
    const [t, c, p] = await Promise.all([growth.grow({ url, group: 'trna', look: near }), growth.grow({ url, group: 'carrier', look: { ...near, level: 0.8 } }), growth.grow({ url, group: 'pusher', look: { ...near, level: 0.8 } })]); if (this.gone) return
    for (let i = 0; i < 3; i++) this.trnas.push(new T.Mesh(t, plain(dyes.trna, 700 + i))); this.carrier = new T.Mesh(c, plain(dyes.carrier, 710)); this.pusher = new T.Mesh(p, plain(dyes.pusher, 711))
    const [cm, pm] = await Promise.all([growth.facts<{ middle: Vec }>(url, 'carrier'), growth.facts<{ middle: Vec }>(url, 'pusher')]); this.carried.p.set(...cm.middle); this.pushed.p.set(...pm.middle)
    for (const mesh of [...this.trnas, this.carrier, this.pusher]) { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.group.add(mesh) }
    // ---- the chain: a ball for each amino acid, larger or smaller as they are
    const orb = ball(small ? 2 : 3); this.beads = new Many(orb, LONG + 2, { dye: 'col = vHue.rgb;' }); this.group.add(this.beads.mesh); this.bin.push(orb, this.beads); this.ready = true
    // ---- others at work on the same message
    const far = await growth.grow({ url, group: 'large|body|head', whole: true, look: small ? { step: 1.3, blur: 0.8, level: 3.2 } : { step: 0.8, blur: 0.52, level: 2 } }); if (this.gone) return
    const dull = pigment({ uniforms: { uA: uLarge, uB: uSmall }, head: 'uniform vec3 uA[5], uB[5];', place: 'vId = 800. + vTone;', dye: 'col = vTone < .5 ? uA[0] : vTone < 1.5 ? uA[1] : vTone < 2.5 ? uB[0] : uB[1];' }); this.bin.push(dull)
    for (const slot of [-150, -76, 76]) { const mesh = new T.Mesh(far, dull), s = this.tapes.pre[slot + LEFT], to = new T.Vector3(0, 0, 1).applyQuaternion(s.q); mesh.position.copy(s.p); mesh.quaternion.copy(new Spot().face(new T.Vector3(1, 0, 0).cross(new T.Vector3(0, 1, 0)).applyAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(-to.z, to.x) * 0.8), new T.Vector3(0.1 * Math.sin(slot), 1, 0.1)).q); mesh.position.add(new T.Vector3(1.2, 6.4, 5).applyQuaternion(mesh.quaternion)); mesh.frustumCulled = false; this.group.add(mesh); this.others.push(mesh) }
  }
  /** Continues the measured letters to both sides. `zero` is the first letter of the middle place. */
  private lead(zero: number, own: Spot[]) {
    const all: Spot[] = [], z = new T.Vector3(), down = new T.Vector3(), first = own[0], last = own[own.length - 1], gone = new T.Vector3()
    for (let s = -LEFT; s <= RIGHT; s++) {
      const i = s + zero; if (i >= 0 && i < own.length) { all.push(own[i]); continue }
      // Far from the machine a letter's place depends on its number alone, whatever the machine is doing.
      const left = i < 0, k = left ? -i : i - own.length + 1, w = left ? this.leave : this.enter, from = left ? first : last, spot = new Spot(), edge = left ? -zero : own.length - 1 - zero, length = (q: number) => (left ? -4 - q : q - HELD) * GAP
      w.at(length(s), spot.p, z); if (left) z.negate(); spot.p.add(gone.copy(from.p).sub(w.at(length(edge), this.w)).multiplyScalar(1 - soft(k / 12)))
      // Beyond the grip of the machine the letters turn their faces up and towards the eye.
      const lean = Math.sin(s * 0.21) * 0.35; spot.face(z, down.set(Math.sin(lean) * 0.4, -0.72, -0.7 + lean * 0.3)); if (k < 9) spot.q.slerp(from.q, 1 - soft(k / 9)); all.push(spot)
    }
    return all
  }
  private leave = new Way([[-3.9, -5.5, -6.3], ...out], 0.2); private enter = new Way([...road].reverse().map(v => v.clone().sub(new T.Vector3(...YARD))), 0.3)
  /** Goes to amino acid `n`. */
  jump(n: number) { this.made = clamp(n, 1, LONG); this.freed = -1; this.shorted = false; this.skinned = 0 }
  get halted() { return this.shorted }
  /** What is read next: its three letters. */
  get word() { return changed(Math.min(LONG + 1, Math.floor(this.made) + 1), this.change) }
  private cutTo = 0
  step(dt: number, time: number, camera: T.PerspectiveCamera, still: boolean) {
    if (!this.ready) return
    // ---- the knife: down the tunnel, and lower down slanting back along the tRNAs
    this.cutTo = still ? this.open : mix(this.cutTo, this.open, 1 - Math.exp(-dt * 2.6)); const { x, y, z } = this.group.position, away = 17 * (1 - soft(this.cutTo)), lean = 0.76, l = Math.hypot(1, lean); this.knife.uKnife.value[0].set(0, 0, 1, z + 0.1 + away); this.knife.uKnife.value[1].set(0, -lean / l, 1 / l, (z - lean * y + 0.1 + away * 1.6) / l); sharpen(this.knife, camera); void x
    const what = outcome(this.change), stop = what === 'stub' ? Math.floor(this.change!.at / 3) + 1 : LONG + 1
    if (this.pace > 0 && this.freed < 0) { this.made = Math.min(this.made + dt * this.pace, stop - 1 + 0.2) }
    if (this.freed < 0 && this.made >= stop - 1 + 0.19) { this.freed = 0; this.shorted = stop <= LONG } if (this.freed >= 0) this.freed += dt
    const n = Math.floor(this.made + 1e-6), f = this.freed >= 0 ? 0 : this.made - n, v = this.v, q = this.q, c = this.c
    // ---- where in the round it is
    const come = soft(f / 0.24), settle = soft((f - 0.3) / 0.1), join = f > 0.46 ? 1 : 0, twist = soft((f - 0.5) / 0.14), push = soft((f - 0.7) / 0.17), idle = this.freed >= 0
    const lead = (k: 'body' | 'head', to: Spot) => { const h = this.halves; to.between(h.post[k], h.new[k], come).toward(h.pre[k], settle).toward(h.hybrid[k], twist).toward(h.post[k], push); return to }
    lead('body', this.a).matrix(this.bodies[0].matrix); this.bodies[1].matrix.copy(this.bodies[0].matrix); lead('head', this.a).matrix(this.heads[0].matrix); this.heads[1].matrix.copy(this.heads[0].matrix)
    // ---- the tape
    const base = START + (n - 1) * 3, tape = this.tape, t = this.tapes; tape.begin(time); this.sealed = false
    const late = Math.floor(this.late), some = this.late - late, on = this.b
    for (let s = -LEFT + 3; s < RIGHT; s++) {
      const i = base + s - late; if (i < 0 || i >= message.length) continue
      const k = s + LEFT, a = this.a.between(t.post[k], t.new[k], come).toward(t.pre[k], settle).toward(t.hybrid[k], twist).toward(t.post[k - 3], push), word = i - START, own = word >= 0 && word < LONG * 3 + 3, letter = own ? letterAt(word, this.change) : message[i], hot = own && this.change?.at === word ? 1 : 0
      if (some > 0) a.toward(on.copy(t.post[k + 1]), some); const near = Math.abs(s - 2) < 60 ? 0.36 : 0; tape.put(letter === 'T' ? 'U' : letter, a, 1, i + 1200, near * (hot ? 1.6 : 1), hot, hot ? 1.6 : 1); if (hot) { this.seal.set(0, 0.53, 0).applyQuaternion(a.q).add(a.p); this.sealed = true }
    }
    tape.end()
    // ---- the adapters: one comes in with its helper, moves over twice and leaves
    const S = this.seats, [one, two, three] = this.trnas, far = this.b.copy(S.t); far.p.add(v.set(17, 3, 15).multiplyScalar(1 - come)); far.q.multiply(q.setFromAxisAngle(v.set(0.3, 1, 0.2).normalize(), (1 - come) * 1.4))
    const newcomer = this.a.copy(far).toward(S.a, settle).toward(S.ap, twist).toward(S.post, push); newcomer.matrix(one.matrix); one.visible = !idle && f > 0.02; const end = this.last.copy(this.tip).applyMatrix4(one.matrix)
    const holder = this.b.between(S.post, S.p, settle).toward(S.pe, twist).toward(S.e, push); holder.matrix(two.matrix); two.visible = !(idle && this.freed > 1.6 && !this.shorted) && !(this.shorted && this.freed > 1.2); const held = v.copy(this.tip).applyMatrix4(two.matrix); if (join) held.copy(end)
    const off = soft(f / 0.3); three.visible = n > 1 && off < 1 && !idle; if (three.visible) { const g = this.b.copy(S.e); g.p.x -= 15 * off; g.p.y -= 1 * off; g.p.z += 13 * off; g.q.multiply(q.setFromAxisAngle(this.w.set(0.2, 1, 0), off * 1.3)); g.matrix(three.matrix) }
    // The first helper lets go once the letters match; the second pushes the step through.
    { const go = soft((f - 0.3) / 0.17), m = this.b; m.p.copy(this.carried.p).add(this.w.set(17, 3, 15).multiplyScalar(1 - come)).add(this.w.set(15, 5, 12).multiplyScalar(go)); m.q.setFromAxisAngle(this.w.set(0.3, 1, 0.2).normalize(), (1 - come) * 1.4 - go); m.matrix(this.carrier.matrix); this.carrier.visible = !idle && f > 0.02 && go < 1 }
    { const inn = soft((f - 0.55) / 0.14), go = soft((f - 0.86) / 0.14), m = this.b; m.p.copy(this.pushed.p).add(this.w.set(16, -4, 15).multiplyScalar(1 - inn)).add(this.w.set(16, 2, 14).multiplyScalar(go)); m.q.setFromAxisAngle(this.w.set(0.2, 1, 0).normalize(), (1 - inn) * 0.9 - go); m.matrix(this.pusher.matrix); this.pusher.visible = !idle && inn > 0 && go < 1 }
    for (const m of [...this.trnas, this.carrier, this.pusher, ...this.bodies, ...this.heads]) m.matrixWorldNeedsUpdate = true
    if (this.empty) for (const m of [...this.trnas, this.carrier, this.pusher]) m.visible = false
    // ---- the chain
    const count = this.empty ? 0 : Math.min(n, LONG) + join, slide = join ? 1 - soft((f - 0.46) / 0.42) : 0, first = held.clone(), hold = this.home.long / 0.33, release = idle ? this.freed : 0, slip = release > 0 ? soft(release / 1.8) * (hold + 3) : 0, short = this.shorted
    const grown = clamp((count - hold + slip) / LONG), nat = short ? 0 : soft((count - hold - 60 + slip * 2) / 100), exit = this.home.at(this.home.long, this.exit); this.folded = short ? 0 : soft((release - 0.4) / 2)
    const lift = soft(release / 3.2), heap = this.heap.set(exit.x + 0.1 + lift * (short ? 9 : 0.4), exit.y + 1.3 + 2 * Math.cbrt(grown) + lift * (short ? 3 : 2.6), exit.z + 0.5 + lift * (short ? 8 : 1.4)); const loose = 1 - Math.max(nat * 0.8, this.folded)
    for (let i = 0; i < count; i++) {
      const back = count - 1 - i - slide + slip, b = this.chain[i] ??= new T.Vector3().copy(exit)
      if (back < hold) { if (back <= 0) v.copy(first); else { this.home.at(back * 0.33, v); if (back < 2) v.lerp(first, 1 - back / 2) } b.copy(v); continue }
      const s = i * 0.23, r = 2 * Math.cbrt(Math.max(grown, 0.03)) * (1 + loose * 0.35), d = time * 0.5
      v.set(Math.sin(s * 1.9 + 1.3 + d * 0.6) * 0.7 + Math.sin(s * 3.7 + d) * 0.5, Math.sin(s * 2.3 + 4.1 - d * 0.5) * 0.7 + Math.sin(s * 4.3 + 2 - d * 0.9) * 0.45, Math.sin(s * 2.05 + 2.2 + d * 0.4) * 0.7 + Math.sin(s * 3.9 + 5 + d * 0.8) * 0.45); v.multiplyScalar(r * Math.tanh(v.length() * 1.1) / Math.max(v.length(), 0.01))
      v.lerp(this.w.copy(this.native[i]).applyQuaternion(this.lay), 1 - loose).add(heap); const edge = soft((back - hold) / 12); if (edge < 1) v.lerp(this.w.copy(exit).add(this.last2.set(0.05, 0.5 + (back - hold) * 0.22, 0.1)), 1 - edge)
      b.lerp(v, still || dt > 0.3 ? 1 : 1 - Math.exp(-dt * (6 + this.pace * 2)))
    }
    if (this.folded < 1) for (let round = 0; round < 3; round++) for (let i = 1; i < count - Math.max(0, hold - slip); i++) { const a = this.chain[i - 1], b = this.chain[i]; v.subVectors(b, a); const d = v.length() || 1; if (d < 0.34 || d > 0.42) { v.multiplyScalar((d - clamp(d, 0.34, 0.42)) / d * 0.5); a.add(v); b.sub(v) } }
    this.chain.length = Math.max(0, count); const hot = what === 'none' || what === 'same' || what === 'start' || what === 'stub' ? 0 : Math.floor(this.change!.at / 3) + 1, size = 1 - this.skinned
    for (let i = 0; i < count; i++) this.bead(i, i + 1, this.chain[i], hot, size)
    const rider = !join && !idle && f > 0.02 && !this.empty; if (rider) this.bead(count, n + 1, end, hot, 1); this.beads.send(count + (rider ? 1 : 0))
    void c
  }
  /** Where the exchanged letter is, and once it has been read, the amino acid it brought; seen from the ribosome. */
  readonly seal = new T.Vector3(); sealed = false
  private bead(k: number, n: number, at: T.Vector3, hot: number, size: number) { if (n === hot) { this.seal.copy(at); this.sealed = size > 0.5 } const a = n === hot ? read(changed(n, this.change)) : read(message.slice(START + n * 3 - 3, START + n * 3)); this.beads.set(k, at, null, (n === hot ? 0.36 : 0.19 + bulk.indexOf(a) * 0.0045) * size, n === hot ? gold : reds[kinds[a] ?? 0], 2000 + n) }
  private v = new T.Vector3(); private w = new T.Vector3(); private q = new T.Quaternion(); private c = new T.Color(); private a = new Spot(); private b = new Spot(); private last = new T.Vector3(); private last2 = new T.Vector3(); private exit = new T.Vector3()
  dispose() { this.gone = true; this.tape.dispose(); for (const b of this.bin) b.dispose() }
}
/** From the smallest side chain to the largest. */
const bulk = 'GASCTPDNVEQHILMKRFYW', gold = rgb(dyes.gold), reds = dyes.chain.map(rgb)
/** Greasy, plain, carrying a charge, with a ring. */
const kinds: Record<string, number> = { D: 3, E: 3, K: 3, R: 3, H: 3, F: 2, Y: 2, W: 2, P: 2, S: 1, T: 1, N: 1, Q: 1, G: 1, C: 1 }
export type { Change }
