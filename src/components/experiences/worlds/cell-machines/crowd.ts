/** The neighbours. They stand in a box that repeats along the road, so the walker never runs out of them. */
import * as T from 'three'
import { geometry, grow, type Part } from './molecules'
import { crowds } from './palette'
import { light, pigment } from './press'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
const rolls = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

/** Turns a molecule at random and lets it drift a little; `uJolt` shakes everything as hard as it can be shown. */
export const tumble = /* glsl */`
vec4 someTurn(float s) { vec3 u = vec3(hash1(s), hash1(s + 1.3), hash1(s + 2.7)); return vec4(sqrt(1. - u.x) * sin(6.2832 * u.y), sqrt(1. - u.x) * cos(6.2832 * u.y), sqrt(u.x) * sin(6.2832 * u.z), sqrt(u.x) * cos(6.2832 * u.z)); }
vec4 times(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec4 roll(float s, float t) { float a = t * (.12 + .3 * hash1(s + 5.)) + hash1(s + 9.) * 6.; vec3 way = normalize(vec3(hash1(s + 3.), hash1(s + 4.), hash1(s + 6.)) - .5); return vec4(way * sin(a), cos(a)); }
vec3 drift(float s, float t) { return vec3(sin(t * (.5 + hash1(s)) + s), sin(t * (.4 + hash1(s + 1.)) + s * 2.), sin(t * (.45 + hash1(s + 2.)) + s * 3.)); }
`
export const crowdLook = { uClear: { value: 1 }, uJolt: { value: 0 }, uTick: { value: 0 }, uBall: { value: new T.Vector4(0, 100, 0, 36) } }
export class Crowd {
  readonly group = new T.Group()
  private made: { dispose(): void }[] = []
  private material: T.ShaderMaterial
  private random = rolls(7)
  /** Those that stand where the view is usually kept clear. */
  readonly fill: T.Mesh[] = []
  static readonly long = 420
  constructor() {
    this.material = pigment({
      uniforms: { ...crowdLook, uTones: { value: Array.from({ length: 4 }, () => rgb('#888')) }, uLong: { value: Crowd.long } }, attrs: 'in vec4 iSpot;', head: `uniform vec3 uTones[4]; uniform vec4 uBall; uniform float uClear, uJolt, uTick, uLong;${tumble}`,
      place: /* glsl */`float s = iSpot.w; vec4 q = times(roll(s, uTime + uJolt * uTick * 2.), someTurn(s)); vec3 c = iSpot.xyz; c.x = mod(c.x - uScroll, uLong) - uLong * .5;
        c += drift(s, uTime) * 1.6 + uJolt * (vec3(hash1(s + uTick), hash1(s * 1.7 + uTick * 1.3), hash1(s * 2.3 + uTick * 1.9)) - .5) * 9.;
        // The road and the parcel always need their place. With the view cleared, so does the space in front of them.
        float room = min(length(c.yz) - 13., min(length(c - uBall.xyz) - uBall.w, length(vec2(max(abs(c.x) - 8., 0.), c.z)) + max(c.y - 60., 0.) - 6.));
        float open = min(max(-c.z - 34., max(-46. - c.y + clamp(c.z, 0., 40.) * .62, c.y - 158.)), length((c.yz - vec2(52., 10.)) * vec2(.9, 1.)) - 62.);
        float size = smoothstep(4., 8., room) * mix(1., smoothstep(0., 7., open), uClear);
        at = c + spin(q, at) * size; out_ = spin(q, out_); if (size < .02) at = vec3(0., -1e5, 0.); vId = 300. + mod(floor(s * 7.), 400.) * 4. + mod(vTone, 4.); vHue.rgb = uTones[int(mod(vTone, 4.))] * (.9 + .2 * hash1(s + 8.));`,
      dye: 'col = vHue.rgb;',
    })
    this.made.push(this.material)
  }
  /** One kind at a time, so the picture never waits for all of them. */
  add(name: string, parts: Part[], count: number, where: 'front' | 'middle' | 'back' | 'fill') {
    const look = crowds[name], big = name === 'tric' || name === 'proteasome' || name === 'ferritin'
    const shape = geometry(grow(parts, { front: { step: 0.62, blur: big ? 0.55 : 0.42, level: big ? 0.9 : 1.1 }, middle: { step: 1, blur: 0.75, level: big ? 1.8 : 3 }, back: { step: 1.75, blur: 1.1, level: big ? 5 : 8 }, fill: { step: 0.95, blur: 0.7, level: big ? 1.6 : 2.6 } }[where], (part, copy) => part.copies.length > 1 && look.tones.length < 3 ? copy % 2 : part.tone % look.tones.length))
    const g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
    const r = this.random, spots = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      if (where === 'fill') { spots.set([r() * 190, -34 + r() * 150, -44 + r() * 66, 1 + r() * 900], i * 4); continue }
      spots.set([r() * Crowd.long, where === 'front' ? (r() < 0.62 ? -38 - r() * 60 : 96 + r() * 90) : -130 + r() * 380, where === 'front' ? 42 - r() * 80 : where === 'middle' ? -34 - r() * 60 : -94 - r() * 170, 1 + r() * 900], i * 4)
    }
    g.setAttribute('iSpot', new T.InstancedBufferAttribute(spots, 4)); g.instanceCount = count
    const material = this.material.clone(); Object.assign(material.uniforms, light, crowdLook); material.uniforms.uLong = { value: where === 'fill' ? 190 : Crowd.long }; material.uniforms.uTones = { value: Array.from({ length: 4 }, (_, i) => rgb(look.tones[i % look.tones.length])) }
    const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; this.group.add(mesh); this.made.push(shape, g, material); if (where === 'fill') this.fill.push(mesh); return shape.index!.count / 3 * count
  }
  dispose() { for (const m of this.made) m.dispose() }
}
