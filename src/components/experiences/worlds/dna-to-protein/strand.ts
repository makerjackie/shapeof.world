/** Strands of letters: every nucleotide is a real one, set down wherever a rule puts it. */
import * as T from 'three'
import type { Growth } from './growth'
import type { Pose, Vec } from './molecules'
import { dyes } from './palette'
import { pigment } from './press'

export const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }, mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Where something stands and how it is turned. */
export class Spot {
  readonly p = new T.Vector3(); readonly q = new T.Quaternion()
  static of(pose: Pose) { const s = new Spot(); s.q.set(pose[0], pose[1], pose[2], pose[3]).normalize(); s.p.set(pose[4], pose[5], pose[6]); return s }
  copy(o: Spot) { this.p.copy(o.p); this.q.copy(o.q); return this }
  toward(o: Spot, t: number) { this.p.lerp(o.p, t); this.q.slerp(o.q, t); return this }
  between(a: Spot, b: Spot, t: number) { return this.copy(a).toward(b, t) }
  /** `y` up, `z` ahead. */
  face(z: T.Vector3, y: T.Vector3) { zz.copy(z).normalize(); yy.copy(y).addScaledVector(zz, -y.dot(zz)).normalize(); xx.crossVectors(yy, zz); this.q.setFromRotationMatrix(m4.makeBasis(xx, yy, zz)); return this }
  matrix(to: T.Matrix4, size = 1) { return to.compose(this.p, this.q, one.setScalar(size)) }
}
const xx = new T.Vector3(), yy = new T.Vector3(), zz = new T.Vector3(), one = new T.Vector3(), m4 = new T.Matrix4()

/** A smooth way through some points, asked by length. */
export class Way {
  private p: T.Vector3[]; private t: T.Vector3[]; private n: T.Vector3[] = []; readonly long: number; private step: number
  constructor(points: (Vec | T.Vector3)[], step = 0.4, up = new T.Vector3(0, 1, 0)) {
    const c = new T.CatmullRomCurve3(points.map(v => v instanceof T.Vector3 ? v.clone() : new T.Vector3(...v)), false, 'centripetal'); c.arcLengthDivisions = 1200; this.long = c.getLength(); const k = Math.max(2, Math.ceil(this.long / step)); this.step = this.long / k
    this.p = c.getSpacedPoints(k); this.t = this.p.map((_, i) => c.getTangentAt(i / k)); let n = up.clone().addScaledVector(this.t[0], -up.dot(this.t[0])).normalize(); for (const t of this.t) { n = n.clone().addScaledVector(t, -n.dot(t)).normalize(); this.n.push(n) }
  }
  at(s: number, p: T.Vector3, t?: T.Vector3, n?: T.Vector3) { const f = clamp(s / this.step, 0, this.p.length - 1.001), i = Math.floor(f), k = f - i; p.copy(this.p[i]).lerp(this.p[i + 1], k); if (s < 0) p.addScaledVector(this.t[0], s); if (s > this.long) p.addScaledVector(this.t[this.t.length - 1], s - this.long); t?.copy(this.t[i]).lerp(this.t[i + 1], k).normalize(); n?.copy(this.n[i]).lerp(this.n[i + 1], k).normalize(); return p }
}
/** Half a turn about the line that swaps the two strands: where the partner of a letter stands. */
const flip = new T.Quaternion(1, 0, 0, 0), roll = new T.Quaternion(), ahead = new T.Vector3(0, 0, 1)
/** Letters in one turn of the double helix, and nanometres from one to the next. */
export const TURN = 10.5, RISE = 0.332
/** The letter `s` nanometres along a way, `turns` around it; `partner` is the one across. */
export function helix(way: Way, s: number, angle: number, partner: boolean, out: Spot) { way.at(s, out.p, zz, yy); out.face(zz2.copy(zz), yy2.copy(yy)); out.q.multiply(roll.setFromAxisAngle(ahead, angle)); if (partner) out.q.multiply(flip); return out }
const zz2 = new T.Vector3(), yy2 = new T.Vector3()

type Kind = 'A' | 'T' | 'G' | 'C'
const kinds: Kind[] = ['A', 'T', 'G', 'C'], signs = ['A', 'T', 'G', 'C', 'U'] as const
let sheet: T.CanvasTexture | null = null
/** The five signs side by side. */
function writing() {
  if (sheet) return sheet
  const c = document.createElement('canvas'), n = 128; c.width = n * 5; c.height = n; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.font = `800 ${n * 0.86}px Inter, Manrope, "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; signs.forEach((s, i) => g.fillText(s, n * (i + 0.5), n * 0.54))
  sheet = new T.CanvasTexture(c); sheet.generateMipmaps = true; sheet.minFilter = T.LinearMipmapLinearFilter; sheet.anisotropy = 4; return sheet
}
type Row = { g: T.InstancedBufferGeometry; spot: T.InstancedBufferAttribute; turn: T.InstancedBufferAttribute; hue: T.InstancedBufferAttribute; used: number }
export class Letters {
  readonly group = new T.Group(); ready = false
  private rows: Partial<Record<Kind, Row>> = {}; private signs!: Row; private bin: { dispose(): void }[] = []; private uGlow = { value: 0 }
  constructor(growth: Growth, url: string, private most: number, small: boolean) { void this.build(growth, url, small) }
  private row(shape: T.BufferGeometry, material: T.Material): Row {
    const g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
    const list = () => { const a = new T.InstancedBufferAttribute(new Float32Array(this.most * 4), 4); a.setUsage(T.DynamicDrawUsage); return a }, spot = list(), turn = list(), hue = list(); g.setAttribute('iSpot', spot); g.setAttribute('iTurn', turn); g.setAttribute('iHue', hue); g.instanceCount = 0
    const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; this.group.add(mesh); this.bin.push(g, material); return { g, spot, turn, hue, used: 0 }
  }
  private async build(growth: Growth, url: string, small: boolean) {
    const uInk = { value: signs.map(s => rgb(dyes.letters[s])) }, uSpine = { value: dyes.spine.map(rgb) }
    // iHue: which sign, which backbone, its number, and how brightly it is lit.
    const paint = () => pigment({ uniforms: { uInk, uSpine, uGlow: this.uGlow }, attrs: 'in vec4 iSpot, iTurn, iHue;', head: 'uniform vec3 uInk[5], uSpine[2]; uniform float uGlow;', place: 'at = iSpot.xyz + spin(iTurn, at) * iSpot.w; out_ = spin(iTurn, out_); vHue = iHue; vId = 1000. + mod(iHue.z, 4000.) * 2. + vTone;', dye: 'col = vTone > .5 ? uSpine[int(vHue.y)] : uInk[int(vHue.x)]; if (vHue.w > 0. && vTone < .5) { col = mix(col, vec3(1., .97, .82), (.12 + .12 * uGlow) * vHue.w); open = 1.; }' })
    const card = new T.PlaneGeometry(1, 1), marks = new Uint8Array(16).fill(255); card.setAttribute('aMark', new T.BufferAttribute(marks, 4)); this.bin.push(card)
    this.signs = this.row(card, pigment({ uniforms: { uSheet: { value: writing() } }, attrs: 'in vec4 iSpot, iTurn, iHue;', head: 'uniform sampler2D uSheet;', extra: { side: T.DoubleSide },
      place: /* glsl */`vec3 c = (modelMatrix * vec4(iSpot.xyz, 1.)).xyz, to = normalize(cameraPosition - c), right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), up = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])), axis = mat3(modelMatrix) * iTurn.xyz;
        // Printed on whichever edge or face of the letter is turned to the eye.
        float along = dot(to, axis); vec3 w = c + (to - axis * along) * .46 * iTurn.w + axis * along * .24 + to * .06 + (right * position.x + up * position.y) * iSpot.w; at = (inverse(modelMatrix) * vec4(w, 1.)).xyz; out_ = to; vHue = vec4((position.x + .5 + iHue.x) / 5., position.y + .5, 0., 0.); vId = -2.;`,
      dye: 'if (texture(uSheet, vHue.xy).a < .5) discard; col = vec3(.09, .07, .17); matt = 1.; open = 1.;' }))
    await Promise.all(kinds.map(async k => { this.rows[k] = this.row(await growth.grow({ url, group: 'letter', only: `^${k} `, look: small ? { step: 0.1, blur: 0.115, level: 0.75 } : { step: 0.07, blur: 0.105, level: 0.72 } }), paint()) })); this.ready = true
  }
  begin(time: number) { this.uGlow.value = Math.sin(time * 4.2); for (const k of kinds) if (this.rows[k]) this.rows[k]!.used = 0; if (this.signs) this.signs.used = 0 }
  /** `sign` 0 hides the printed letter; otherwise its size. */
  put(letter: string, at: Spot, spine: 0 | 1, id: number, sign = 0.3, glow = 0, size = 1) {
    const kind = (letter === 'U' ? 'T' : letter) as Kind, r = this.rows[kind]; if (!r || r.used >= this.most) return
    const k = r.used++; r.spot.setXYZW(k, at.p.x, at.p.y, at.p.z, size); r.turn.setXYZW(k, at.q.x, at.q.y, at.q.z, at.q.w); r.hue.setXYZW(k, signs.indexOf(letter as typeof signs[number]), spine, ((id % 4000) + 4000) % 4000, glow)
    if (sign > 0 && this.signs.used < this.most) { const s = this.signs, j = s.used++; xx.set(0, 0.33 * size, 0).applyQuaternion(at.q); yy.set(0, 0, 1).applyQuaternion(at.q); s.spot.setXYZW(j, at.p.x + xx.x, at.p.y + xx.y, at.p.z + xx.z, sign); s.turn.setXYZW(j, yy.x, yy.y, yy.z, size); s.hue.setXYZW(j, signs.indexOf(letter as typeof signs[number]), 0, 0, 0) }
  }
  end() { for (const r of [...kinds.map(k => this.rows[k]), this.signs]) if (r) { r.g.instanceCount = r.used; for (const l of [r.spot, r.turn, r.hue]) { l.clearUpdateRanges(); l.addUpdateRange(0, r.used * 4); l.needsUpdate = true } } }
  dispose() { for (const b of this.bin) b.dispose() }
}
/** The same shape many times over, each with a place, a turn and a colour. */
export class Many {
  readonly mesh: T.Mesh; readonly spot: T.InstancedBufferAttribute; readonly turn: T.InstancedBufferAttribute; readonly hue: T.InstancedBufferAttribute; private g: T.InstancedBufferGeometry
  constructor(shape: T.BufferGeometry, readonly most: number, recipe: Partial<Parameters<typeof pigment>[0]> & { dye: string }, id = 'iHue.w') {
    const g = this.g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
    const list = () => { const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(T.DynamicDrawUsage); return a }; this.spot = list(); this.turn = list(); this.hue = list(); g.setAttribute('iSpot', this.spot); g.setAttribute('iTurn', this.turn); g.setAttribute('iHue', this.hue); g.instanceCount = 0
    this.mesh = new T.Mesh(g, pigment({ ...recipe, attrs: `in vec4 iSpot, iTurn, iHue;${recipe.attrs ?? ''}`, place: `at = iSpot.xyz + spin(iTurn, at) * iSpot.w; out_ = spin(iTurn, out_); vHue = iHue; vId = ${id};${recipe.place ?? ''}` })); this.mesh.frustumCulled = false
  }
  set(i: number, p: T.Vector3, q: T.Quaternion | null, size: number, c: T.Color, id: number) { this.spot.setXYZW(i, p.x, p.y, p.z, size); if (q) this.turn.setXYZW(i, q.x, q.y, q.z, q.w); else this.turn.setXYZW(i, 0, 0, 0, 1); this.hue.setXYZW(i, c.r, c.g, c.b, id) }
  send(count: number) { this.g.instanceCount = count; for (const l of [this.spot, this.turn, this.hue]) { l.clearUpdateRanges(); l.addUpdateRange(0, count * 4); l.needsUpdate = true } }
  dispose() { this.g.dispose(); (this.mesh.material as T.Material).dispose() }
}
/** A plain ball with the marks every material here expects. */
export function ball(detail: number) { const g = new T.IcosahedronGeometry(1, detail), n = g.getAttribute('position').count, marks = new Uint8Array(n * 4); for (let i = 0; i < n; i++) marks[i * 4] = 255; g.deleteAttribute('uv'); g.setAttribute('aMark', new T.BufferAttribute(marks, 4)); return g }
