/** A ribosome cut open: the message runs through the gap, the new chain climbs the tunnel and folds outside. */
import * as T from 'three'
import { crowdLook, type Crowd } from './crowd'
import { BUILD_RATE, FOLDED, HEAD_ENDS, message, read, WEAK, words } from './code'
import { bare, geometry, grow, skin, unpack, type Part, type Vec } from './molecules'
import { airs, dyes } from './palette'
import type { Frame, Live, Place, View } from './place'
import { light, pigment } from './press'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace), clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }, mix = (a: number, b: number, t: number) => a + (b - a) * t
type Plate = { mesh: T.Mesh; spot: T.InstancedBufferAttribute; turn: T.InstancedBufferAttribute; hue: T.InstancedBufferAttribute; g: T.InstancedBufferGeometry }
/** The tape beyond the ribosome bends towards the eye, so its letters can be read. */
function smooth(points: Vec[], every: number) { const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'centripetal'), long = curve.getLength(), n = Math.floor(long / every); return { points: curve.getSpacedPoints(n), ways: Array.from({ length: n + 1 }, (_, i) => curve.getTangentAt(i / n)) } }

export class Factory implements Place {
  readonly scene = new T.Scene(); readonly air = airs.cell; ready = false
  /** Amino acids joined so far, with the part of the next one. */
  made = 266; playing = true;
  /** At the pace of a living cell; otherwise slow enough to follow. */
  real = false; word: string
  /** 1 when it met a stop too early. */
  halted = false
  private gone = false; private bin: { dispose(): void }[] = []; private trnas: T.Mesh[] = []; private tape!: Plate; private beads!: Plate; private loads!: Plate
  private track!: ReturnType<typeof smooth>; private zero = 0; private tunnel!: ReturnType<typeof smooth>; private native: T.Vector3[] = []; private chain: T.Vector3[] = []; private tip = new T.Vector3(); private stand: { p: T.Matrix4; a: T.Matrix4; e: T.Matrix4 } | null = null; private free = 0
  constructor(url: string, private frame: Frame, word: string, private crowd: Crowd) { this.word = word; void this.build(url) }

  private plate(shape: T.BufferGeometry, most: number, dye = 'col = vHue.rgb;'): Plate {
    const g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
    const list = (n: number) => { const a = new T.InstancedBufferAttribute(new Float32Array(most * n), n); a.setUsage(T.DynamicDrawUsage); return a }, spot = list(4), turn = list(4), hue = list(4); g.setAttribute('iSpot', spot); g.setAttribute('iTurn', turn); g.setAttribute('iHue', hue); g.instanceCount = 0
    const m = pigment({ attrs: 'in vec4 iSpot, iTurn, iHue;', place: 'at = iSpot.xyz + spin(iTurn, at) * iSpot.w; out_ = spin(iTurn, out_); vHue.rgb = iHue.rgb; vId = iHue.w; vMoves = 0.;', dye }), mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.scene.add(mesh); this.bin.push(shape, g, m); return { mesh, spot, turn, hue, g }
  }
  private async build(url: string) {
    const { small } = this.frame, rest = () => new Promise(r => setTimeout(r)), parts = await unpack(url); if (this.gone) return
    const trna = parts.get('trna')![0], line = trna.message as Vec[], up = trna.tunnel as Vec[]
    // ---- the body, cut along the tunnel and, lower down, along the message
    const floor = (y: number) => y > 0 ? 0.35 : Math.max(0.35 + y * 0.8, -7), end = line.at(-1)!, start = line[0]
    const way: Vec[] = [[-19, -1.5, 3], [-13, -3.2, 0.5], [-8, -4.6, -3.2], [-5.4, -5.1, -5], start, ...line.slice(1, 13), [2.6, -8.6, -7], [6, -9.6, -5.2], [10, -9.6, -2.4], [15, -8.2, 0.6], [22, -5.6, 2.6]]; void end
    this.track = smooth(way, 0.66); const near = this.track.points, climb = smooth(up, 0.7).points.filter(p => p.y > -1.5)
    // Room is made around the two adapters as well, down to where the chain is joined.
    const middle = new T.Vector3(...trna.middle as Vec), turn = new T.Quaternion(...trna.turn as [number, number, number, number]), one = new T.Vector3(1, 1, 1), toA = new T.Matrix4().compose(new T.Vector3(...trna.move as Vec), turn, one), arms: T.Vector3[] = []
    for (let i = 0; i < trna.count; i += 9) { const v = new T.Vector3(trna.points[i * 3], trna.points[i * 3 + 1], trna.points[i * 3 + 2]).add(middle); arms.push(v, v.clone().applyMatrix4(toA)) }
    const cut = (x: number, y: number, z: number) => { let a = floor(y) - z; if (y < 0) { let d = 1e9, mz = 0; for (const p of near) { const e = (x - p.x) ** 2 + (y - p.y) ** 2; if (e < d) { d = e; mz = p.z } } a = Math.min(a, Math.max(Math.sqrt(d) - 1.5, mz - 0.9 - z)) } if (y < 1) { let d = 1e9, mz = 0; for (const p of arms) { const e = (x - p.x) ** 2 + (y - p.y) ** 2; if (e < d) { d = e; mz = p.z } } a = Math.min(a, Math.max(Math.sqrt(d) - 1.15, mz - 0.7 - z)) } if (y > -3) for (const p of climb) { const rise = z - p.z + 0.75, d = Math.max(Math.hypot(x - p.x, y - p.y) - 0.8 - Math.max(rise, 0) * 0.35, -rise); if (d < a) a = d } return a }
    const tones = ['#8d86cf', '#b3a3e0', '#5f64b8', '#7d8fd6', '#d08a86', '#eab4a0', '#a8506a', '#d08098'], material = pigment({ uniforms: { uTones: { value: tones.map(rgb) } }, head: 'uniform vec3 uTones[8];', place: 'vId = 40. + vTone;', dye: 'col = uTones[int(vTone) * 2 + int(step(.5, vHue.w))]; if (vHue.w > .5) matt = 1.;' }); this.bin.push(material)
    for (const part of parts.get('body')!) {
      const into = bare(), rna = part.name.includes('rna'); skin(part.points, { step: small ? 0.58 : 0.4, blur: small ? 0.42 : 0.34, level: rna ? 0.62 : 0.5, cut: rna ? cut : (x, y, z) => cut(x, y, z) - 0.05 }, into, part.tone); const g = geometry(into), mesh = new T.Mesh(g, material); mesh.frustumCulled = false; this.scene.add(mesh); this.bin.push(g); await rest(); if (this.gone) return
    }
    // ---- the adapters
    const shape = geometry(grow([trna], { step: small ? 0.4 : 0.3, blur: 0.24, level: 1.2 }))
    const p = new T.Matrix4().makeTranslation(middle), a = toA.clone().multiply(p), e = toA.clone().invert().multiply(p); this.stand = { p, a, e }; this.tip.set(...trna.tip as Vec); this.bin.push(shape)
    for (let i = 0; i < 3; i++) { const m = pigment({ uniforms: { uDye: { value: rgb(['#8fc45a', '#b4cf5e', '#6fb36a'][i]) } }, head: 'uniform vec3 uDye;', place: `vId = ${50 + i}.; vMoves = 0.;`, dye: 'col = uDye;' }), mesh = new T.Mesh(shape, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.scene.add(mesh); this.trnas.push(mesh); this.bin.push(m) }
    // ---- the tape: a sugar knot and a flat base for each letter
    const letter = bare(), dots: number[] = []; for (const [x, y, z] of [[0, -0.42, 0], [0.12, -0.3, 0.1], [-0.12, -0.34, -0.1]]) dots.push(x, y, z); for (let k = 0; k < 5; k++) for (const w of [-0.16, 0, 0.16]) dots.push(0, -0.1 + k * 0.17, w)
    skin(dots, { step: 0.1, blur: 0.15, level: 0.85 }, letter); this.tape = this.plate(geometry(letter), near.length + 4)
    // ---- the chain
    this.beads = this.plate(ball(small ? 2 : 3), words + 8); this.loads = this.plate(ball(3), 4)
    this.tunnel = smooth(up, 0.33); const fold = parts.get('fold')![0].points; for (let i = 0; i < HEAD_ENDS; i++) this.native.push(new T.Vector3(fold[i * 3], fold[i * 3 + 1], fold[i * 3 + 2]))
    // Turned so that the last amino acid of the foot hangs lowest, next to the tunnel.
    const last = this.native[HEAD_ENDS - 1].clone().normalize(), q = new T.Quaternion().setFromUnitVectors(last, new T.Vector3(0.1, -1, 0.1).normalize()); this.native.forEach(v => v.applyQuaternion(q))
    let best = 1e9; near.forEach((v, i) => { const d = v.distanceTo(new T.Vector3(...line[8])); if (d < best) { best = d; this.zero = i } })
    this.ready = true; void (null as unknown as Part)
  }
  aim(_: Live, { tall, width, height }: Frame): View {
    const low = height < 520 && !tall; if (tall) return { yaw: 0.05, pitch: 0.14, far: 80, at: [0, 1.5, -1], fov: 48, x: 0, y: -0.045 }
    return { yaw: 0.06, pitch: 0.13, far: low ? 40 : 38, at: [0, 2, -1], fov: 46, x: low ? 0.02 : width / height > 1.9 ? 0.06 : 0.04, y: -0.02 }
  }
  /** What the ribosome is reading now, with the changed word in place. */
  at(n: number) { return n === WEAK ? this.word : message.slice((n - 1) * 3, n * 3) }
  jump(n: number) { this.made = clamp(n, 1, words - 1); this.halted = false; this.free = 0; if (read(this.word) === '*' && this.made > WEAK - 1) this.made = WEAK - 1 }
  step(dt: number, time: number, live: Live) {
    this.word = live.letters; for (const m of this.crowd.fill) m.visible = false; crowdLook.uJolt.value = 0; crowdLook.uClear.value = 1; crowdLook.uBall.value.set(0, 1e4, 0, 1); light.uShadow.value.set(0, 1e4, 0, 1)
    const stop = read(this.word) === '*', before = Math.floor(this.made)
    if (this.playing && !this.halted) {
      // Slowly past the word that matters, then quickly on until the foot has folded.
      const pace = this.real ? BUILD_RATE : this.made > WEAK + 5 ? 13 : 1.25; this.made = Math.min(this.made + dt * pace, words - 1); if (this.made > FOLDED && before < FOLDED && !this.real) { this.made = FOLDED; this.playing = false } if (stop && this.made >= WEAK - 0.35 && before < WEAK + 1) { this.halted = true; this.made = Math.min(this.made, WEAK - 0.35) }
    }
    if (!stop) this.halted = false
    this.free = this.halted ? Math.min(1, this.free + dt * 0.22) : 0
    const n = Math.floor(this.made), f = this.made - n, come = soft(f / 0.36), join = f > 0.42 ? 1 : 0, move = soft((f - 0.5) / 0.42), v = new T.Vector3(), q = new T.Quaternion(), hue = new T.Color()
    // ---- the tape slides three letters for each word
    const { points, ways } = this.track, shift = (n + move) * 3 - 3; let k = 0
    // The word in the middle site is `n`; its middle letter stands at `zero`.
    for (let i = 0; i < points.length - 1; i++) {
      const place = i - (move * 3 % 1), index = Math.floor(shift) + 1 + (i - this.zero), t = clamp(place / (points.length - 1)) * (points.length - 1), j = Math.min(points.length - 2, Math.floor(t)), w = t - j; if (index < 0) continue
      v.copy(points[j]).lerp(points[j + 1], w); const way = ways[j], stem = new T.Vector3(0.1, 0.75, 0.66).addScaledVector(way, -new T.Vector3(0.1, 0.75, 0.66).dot(way)).normalize(), side = new T.Vector3().crossVectors(way, stem); q.setFromRotationMatrix(new T.Matrix4().makeBasis(way, stem, side))
      const own = Math.floor(index / 3) + 1, c = own === WEAK ? this.word[index % 3] : message[index]; hue.copy(rgb(dyes.letters[c as keyof typeof dyes.letters] ?? '#999')); if (own !== WEAK && Math.abs(own - n) > 1) hue.lerp(rgb('#e9e4d4'), 0.12)
      const big = own === WEAK ? 1.32 : 1.1; this.tape.spot.setXYZW(k, v.x, v.y, v.z, big); this.tape.turn.setXYZW(k, q.x, q.y, q.z, q.w); this.tape.hue.setXYZW(k, hue.r, hue.g, hue.b, 60 + index % 90); k++
    }
    sent(this.tape, k)
    // ---- the adapters come in from the right, move over twice and leave to the left
    const { p, a, e } = this.stand!, far = new T.Matrix4().makeTranslation(15 * (1 - come), 5 * (1 - come), 11 * (1 - come)).multiply(a), out = new T.Matrix4().makeTranslation(-9 * soft((f - 0.05) / 0.35), 1, 9 * soft((f - 0.05) / 0.35)).multiply(e)
    this.trnas[0].matrix.copy(between(far, p, move)); this.trnas[1].matrix.copy(between(p, e, move)); this.trnas[2].matrix.copy(out); this.trnas[2].visible = f < 0.4; for (const t of this.trnas) t.matrixWorld.copy(t.matrix)
    if (this.halted) this.trnas[0].visible = false; else this.trnas[0].visible = true
    // ---- the chain
    const home = this.tunnel.points, count = n + (join ? 1 : 0), slide = join ? 1 - soft((f - 0.42) / 0.4) : 0, outside = home.length + 2, exit = home[home.length - 1], loose = 1 - soft((count - outside - 200) / (HEAD_ENDS - 190)), size = mix(1.25, 1, soft((count - outside) / HEAD_ENDS))
    const free = this.free, grown = clamp((count - outside) / HEAD_ENDS), centre = new T.Vector3(exit.x + 0.2 + free * 8, exit.y + 1.9 + 2.2 * Math.cbrt(grown) - free * 2.5, exit.z + 0.6 + free * 6)
    for (let i = 0; i < count; i++) {
      const back = count - 1 - i - slide, c = this.chain[i] ??= new T.Vector3().copy(exit)
      if (back < outside && !free) { const t = clamp(back, 0, home.length - 1.001), j = Math.floor(t); v.copy(home[j]).lerp(home[j + 1], t - j); if (back >= home.length - 1) v.addScaledVector(this.tunnel.ways[home.length - 1], (back - home.length + 1) * 0.33); c.copy(v); continue }
      const s = i * 0.105, r = 2.5 * Math.cbrt(Math.max(grown, 0.02)) * (1 + loose * 0.25), drift = time * 0.5
      v.set(Math.sin(s * 1.9 + 1.3 + drift * 0.6) * 0.7 + Math.sin(s * 3.7 + drift) * 0.5, Math.sin(s * 2.3 + 4.1 - drift * 0.5) * 0.7 + Math.sin(s * 4.3 + 2 - drift * 0.9) * 0.45, Math.sin(s * 2.05 + 2.2 + drift * 0.4) * 0.7 + Math.sin(s * 3.9 + 5 + drift * 0.8) * 0.45)
      v.multiplyScalar(r * Math.tanh(v.length() * 1.1) / Math.max(v.length(), 0.01))
      if (i < HEAD_ENDS) v.lerp(q3.copy(this.native[i]).multiplyScalar(size), 1 - loose); else v.set((i - HEAD_ENDS) * -0.02, -2.6 - (i - HEAD_ENDS) * 0.05, 0)
      v.add(centre); const edge = soft((back - outside) / 14); if (edge < 1 && !free) v.lerp(q3.copy(exit).addScaledVector(this.tunnel.ways[home.length - 1], 0.7 + (back - outside) * 0.2), 1 - edge)
      c.lerp(v, 1 - Math.exp(-dt * 6)); if (dt > 0.3 || live.still) c.copy(v)
    }
    // Neighbours stay an arm's length apart.
    for (let round = 0; round < 3; round++) for (let i = 1; i < count - (free ? 0 : outside); i++) { const a_ = this.chain[i - 1], b = this.chain[i]; v.subVectors(b, a_); const d = v.length() || 1; if (d < 0.34 || d > 0.42) { v.multiplyScalar((d - clamp(d, 0.34, 0.42)) / d * 0.5); a_.add(v); b.sub(v) } }
    for (let i = 0; i < count; i++) { const c = this.chain[i], changed = i + 1 === WEAK && read(this.word) !== 'R'; hue.copy(shades[(message.charCodeAt(i * 3) + message.charCodeAt(i * 3 + 1) * 3) % 4]); if (i + 1 === WEAK) hue.copy(rgb(changed ? '#ffe14a' : '#ffd9a8')); this.beads.spot.setXYZW(i, c.x, c.y, c.z, i + 1 === WEAK ? 0.42 : 0.275); this.beads.turn.setXYZW(i, 0, 0, 0, 1); this.beads.hue.setXYZW(i, hue.r, hue.g, hue.b, 100 + i % 600) }
    this.chain.length = Math.max(count, 0); sent(this.beads, count)
    // The next amino acid rides in on its adapter.
    v.copy(this.tip).applyMatrix4(this.trnas[0].matrix); const next = n + 1 === WEAK && read(this.word) !== 'R' ? rgb('#ffe14a') : shades[(message.charCodeAt(n * 3) + message.charCodeAt(n * 3 + 1) * 3) % 4]; this.loads.spot.setXYZW(0, v.x, v.y, v.z, n + 1 === WEAK ? 0.42 : 0.3); this.loads.turn.setXYZW(0, 0, 0, 0, 1); this.loads.hue.setXYZW(0, next.r, next.g, next.b, 99); sent(this.loads, join || this.halted ? 0 : 1)
  }
  dispose() { this.gone = true; for (const b of this.bin) b.dispose() }
}
const q3 = new T.Vector3(), shades = ['#ea3f2a', '#f4623c', '#d8352f', '#ff7d4a'].map(rgb)
function sent(p: Plate, count: number) { p.g.instanceCount = count; for (const l of [p.spot, p.turn, p.hue]) { l.clearUpdateRanges(); l.addUpdateRange(0, count * l.itemSize); l.needsUpdate = true } }
function ball(detail: number) { const g = new T.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.setAttribute('aMark', new T.BufferAttribute(new Uint8Array(g.getAttribute('position').count * 2).fill(255).map((v, i) => i % 2 ? 0 : v), 2)); return g }
const pa = new T.Vector3(), pb = new T.Vector3(), qa = new T.Quaternion(), qb = new T.Quaternion(), one = new T.Vector3()
function between(a: T.Matrix4, b: T.Matrix4, t: number) { a.decompose(pa, qa, one); b.decompose(pb, qb, one); return new T.Matrix4().compose(pa.lerp(pb, t), qa.slerp(qb, t), one) }
