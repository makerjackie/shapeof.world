/** The parcel: a bubble of fat, 70 nm across, studded with proteins. */
import * as T from 'three'
import { geometry, grow, type Part } from './molecules'
import { dyes } from './palette'
import { pigment } from './press'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
export const BALL = 34
/** The ball is never quite round. */
const wobble = /* glsl */`uniform float uR; uniform vec3 uPull;
float dent(vec3 n) { return sin(n.x * 3.1 + uTime * .9) * sin(n.y * 2.7 - uTime * .7 + 1.) * .9 + sin(n.z * 4.3 + uTime * .6 + n.x * 2.) * .6; }
vec3 skinAt(vec3 n) { return n * (uR + dent(n)) + uPull * pow(max(dot(n, normalize(uPull + 1e-5)), 0.), 6.); }
`
export class Parcel {
  readonly group = new T.Group()
  /** A tug on the bubble where it is held, in nanometres. */
  readonly pull = new T.Vector3()
  private made: { dispose(): void }[] = []
  constructor(parts: Map<string, Part[]>, detail: number, fine: number, readonly radius = BALL) {
    const uniforms = { uR: { value: radius }, uPull: { value: this.pull }, uFat: { value: rgb(dyes.skin) }, uFat2: { value: rgb(dyes.skinPale) } }
    const ball = new T.IcosahedronGeometry(1, detail); ball.deleteAttribute('uv'); ball.setAttribute('aMark', new T.BufferAttribute(new Uint8Array(ball.getAttribute('position').count * 2).fill(255), 2))
    // Heads of the fat molecules, 0.8 nm apart: a cell pattern in the ball's own space.
    const fat = pigment({
      uniforms, head: `${wobble}uniform vec3 uFat, uFat2;`, place: 'vec3 n = normalize(at); at = skinAt(n); out_ = n; vOwn = n; vId = 14.; vTone = 0.; vMoves = 0.; cutFace = 0.;',
      dye: /* glsl */`vec3 p = normalize(vOwn) * uR / .92, base = floor(p); float best = 9., second = 9.; vec3 who = vec3(0.);
        for (int i = 0; i < 27; i++) { vec3 c = base + vec3(i % 3, (i / 3) % 3, i / 9) - 1.; vec3 h = hash3(c + 40.); vec3 q = c + .5 + (h - .5) * .7; float e = abs(length(q) - uR / .92); if (e > .62) continue; float f = distance(q, p); if (f < best) { second = best; best = f; who = h; } else second = min(second, f); }
        float dot_ = smoothstep(.62, .36, best), near = smoothstep(260., 60., -vSeen.z); col = mix(uFat, uFat2, .22 + .5 * who.x * dot_); col *= mix(1., mix(.66, 1.06, dot_), near); if (who.y > .86) col = mix(col, vec3(.93, .47, .3), .55 * dot_ * near);`,
    })
    const mesh = new T.Mesh(ball, fat); mesh.frustumCulled = false; this.group.add(mesh); this.made.push(ball, fat)
    // The studs, spread evenly and dealt out by kind.
    const kinds: { name: string; tones: readonly string[]; spots: T.Vector3[]; sink: number }[] = [{ name: 'pump', tones: dyes.pump, spots: [], sink: 0 }, { name: 'gate', tones: dyes.gate, spots: [], sink: 0 }, { name: 'rab', tones: dyes.rab, spots: [], sink: 0.5 }, { name: 'syt', tones: dyes.syt, spots: [], sink: 0 }]
    const count = Math.round(170 * (radius / 34) ** 2), deal = [1, 2, 1, 3, 1, 2, 3, 1, 2, 1, 3, 1, 2, 1, 1, 2, 3]
    const pumps = [new T.Vector3(0.62, 0.42, 0.66), new T.Vector3(-0.74, 0.3, 0.6), new T.Vector3(0.1, 0.95, 0.1), new T.Vector3(-0.35, -0.55, 0.75), new T.Vector3(0.8, -0.1, -0.5)].map(p => p.normalize())
    kinds[0].spots = pumps
    for (let i = 0; i < count; i++) { const y = 1 - 2 * (i + 0.5) / count, a = i * 2.39996 + Math.sin(i * 7.3) * 0.12, r = Math.sqrt(1 - y * y), p = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); if (pumps.some(q => q.angleTo(p) < 8 / radius) || (y < -0.9)) continue; kinds[deal[i % deal.length]].spots.push(p) }
    for (const { name, tones, spots, sink } of kinds) {
      const shape = geometry(grow(parts.get(name)!, { step: fine, blur: 0.36, level: 0.85 }, part => part.tone % tones.length)), g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
      const data = new Float32Array(spots.length * 4); spots.forEach((p, i) => data.set([p.x, p.y, p.z, (i * 2.4) % 6.283], i * 4)); g.setAttribute('iStud', new T.InstancedBufferAttribute(data, 4)); g.instanceCount = spots.length
      const m = pigment({
        uniforms: { ...uniforms, uTones: { value: Array.from({ length: 4 }, (_, i) => rgb(tones[i % tones.length])) }, uBase: { value: 3000 + kinds.findIndex(k => k.name === name) * 1000 } }, attrs: 'in vec4 iStud;', head: `${wobble}uniform vec3 uTones[4]; uniform float uBase;`,
        place: /* glsl */`vec3 n = iStud.xyz; float a = iStud.w + sin(uTime * .6 + a_(iStud)) * .25; vec3 x = normalize(cross(vec3(.31, .2, .93), n)), z = cross(x, n); vec3 u = x * cos(a) + z * sin(a), w = cross(u, n);
          vec3 lean = normalize(n + .14 * vec3(sin(uTime * .8 + a * 3.), 0., cos(uTime * .7 + a * 5.))); at = skinAt(n) + u * at.x + lean * (at.y - ${sink.toFixed(1)}) + w * at.z; out_ = normalize(u * out_.x + n * out_.y + w * out_.z); vId = uBase + mod(floor(iStud.w * 97.), 240.) * 4. + vTone; vMoves = 0.; vHue.rgb = uTones[int(vTone)] * (.94 + .12 * hash1(iStud.w));`,
        dye: 'col = vHue.rgb;',
      }); m.vertexShader = m.vertexShader.replace('void main() {', 'float a_(vec4 s) { return s.x * 17. + s.y * 31.; }\nvoid main() {')
      const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh); this.made.push(shape, g, m)
    }
  }
  dispose() { for (const m of this.made) m.dispose() }
}
