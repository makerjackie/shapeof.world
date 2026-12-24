/**
 * The step nobody sees: what quantum theory adds up between the slits and the screen. A level slice through the
 * space behind the slits, and the two ways to one place. The bands of the slice meet the stripes on the screen
 * exactly; the crests are drawn far apart so that they can be seen (see SOURCE.md).
 */
import * as T from 'three'
import { ACROSS_SCREEN, BEAM, FAR } from './bench'
import { WAYS } from './exposure'
import { adding } from './stage'

/** Height of the slice; still inside the slits. */
export const SLICE = BEAM - 3.6
const CREST = 2.3
/** Waves drawn along each way when both are equally long. */
const DRAWN = 9

const field = /* glsl */`
uniform float uTime, uHalf, uStripe, uSpread; const float FAR = ${FAR.toFixed(1)}, K = ${(2 * Math.PI / CREST).toFixed(5)};
float lobe(float v) { v = abs(v) * 3.14159265; return v < 1e-3 ? 1. : sin(v) / v; }
/** Height of the wave now, its strength, and how far the two ways are apart in waves. */
vec3 wave(vec2 p) {
  float s = max(p.y, .02), r1 = length(vec2(p.x + uHalf, s)), r2 = length(vec2(p.x - uHalf, s)), q = clamp((r1 - r2) / (2. * uHalf), -.9999, .9999);
  float at = q * uHalf * sqrt(1. + FAR * FAR / (uHalf * uHalf * (1. - q * q))), apart = at / uStripe;
  float a1 = lobe((p.x + uHalf) / s * FAR / uSpread) / pow(r1 + 5., .32), a2 = lobe((p.x - uHalf) / s * FAR / uSpread) / pow(r2 + 5., .32);
  float mean = K * (r1 + r2) * .5 - uTime * 3.4, half_ = 3.14159265 * apart;
  return vec3(a1 * cos(mean + half_) + a2 * cos(mean - half_), sqrt(max(0., a1 * a1 + a2 * a2 + 2. * a1 * a2 * cos(2. * half_))), apart);
}`

export class Waves {
  readonly group = new T.Group()
  private slice: T.ShaderMaterial
  private way: T.ShaderMaterial[] = []
  private shared = { uTime: { value: 0 }, uHalf: { value: 1.5 }, uStripe: { value: 3 }, uSpread: { value: 16 }, uTint: { value: new T.Color() }, uOn: { value: 0 } }

  constructor(light: boolean) {
    const n = light ? 150 : 230, sheet = new T.PlaneGeometry(1, 1, n, Math.round(n * 1.2))
    this.slice = new T.ShaderMaterial({ ...adding, side: T.DoubleSide, uniforms: this.shared, vertexShader: `${field} varying vec2 vP; varying float vUp;
void main() { vec2 p = vec2(position.x * 56., (position.y + .5) * FAR); vP = p; float up = wave(p).x * 1.7 * smoothstep(0., 3., p.y) * smoothstep(0., 5., FAR - p.y); vUp = up; gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, up, -p.y, 1.); }`, fragmentShader: `${field} uniform vec3 uTint; uniform float uOn; varying vec2 vP; varying float vUp;
void main() { vec3 w = wave(vP); float e = .06, dx = (wave(vP + vec2(e, 0.)).x - w.x) / e, dz = (wave(vP + vec2(0., e)).x - w.x) / e;
  vec3 n = normalize(vec3(-dx * 1.7, 1., dz * 1.7)); float sheen = pow(clamp(dot(n, normalize(vec3(-.35, .72, .6))), 0., 1.), 26.);
  float crest = clamp(w.x * .5 + .5 * w.y, 0., 2.), side = smoothstep(27.5, 20., abs(vP.x)), near = smoothstep(0., 1.2, vP.y);
  float m = w.y * 2.3, k = crest * 2.3, dim = mix(.42, 1., smoothstep(2., 30., vP.y));
  vec3 c = (uTint * (m * m * .05 + k * k * .34) + mix(uTint, vec3(1.), .5) * sheen * m * .42) * dim;
  gl_FragColor = vec4(c * side * near * uOn, 1.); }` })
    const mesh = new T.Mesh(sheet, this.slice); mesh.position.y = SLICE; mesh.frustumCulled = false; mesh.renderOrder = 3; this.group.add(mesh)

    const steps = 420, place = new Float32Array((steps + 1) * 2 * 3), index: number[] = []
    for (let i = 0; i <= steps; i++) for (const s of [0, 1]) place.set([i / steps, s * 2 - 1, 0], (i * 2 + s) * 3)
    for (let i = 0; i < steps; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const strip = new T.BufferGeometry(); strip.setAttribute('position', new T.BufferAttribute(place, 3)); strip.setIndex(index)
    for (const k of [0, 1]) {
      const m = new T.ShaderMaterial({ ...adding, side: T.DoubleSide, uniforms: { uTime: this.shared.uTime, uOn: { value: 0 }, uFrom: { value: new T.Vector3() }, uTo: { value: new T.Vector3() }, uWaves: { value: DRAWN }, uShape: { value: new T.Vector2(1, 1) }, uWide: { value: 3 }, uColor: { value: WAYS[k].clone() } }, vertexShader: /* glsl */`uniform vec3 uFrom, uTo; uniform float uTime, uWaves, uWide; uniform vec2 uShape; varying float vT, vS;
vec3 way(float t) { vec3 p = mix(uFrom, uTo, t); p.y += 1.5 * cos(6.2831853 * uWaves * t - uTime * 3.4) * smoothstep(0., .03, t); return p; }
void main() { float t = position.x; vec4 a = projectionMatrix * modelViewMatrix * vec4(way(t), 1.), b = projectionMatrix * modelViewMatrix * vec4(way(t + .002), 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uShape + 1e-6); a.xy += vec2(-d.y, d.x) * position.y * uWide / uShape * a.w; vT = t; vS = position.y; gl_Position = a; }`, fragmentShader: /* glsl */`uniform vec3 uColor; uniform float uOn; varying float vT, vS; void main() { float e = exp(-vS * vS * 5.); gl_FragColor = vec4((uColor * 2.6 + .12) * e * uOn * smoothstep(0., .02, vT), 1.); }` })
      const ribbon = new T.Mesh(strip, m); ribbon.frustumCulled = false; ribbon.renderOrder = 5; this.way.push(m); this.group.add(ribbon)
    }
    this.group.visible = false
  }
  /** `apart` is the true difference between the two ways, in waves; the drawing keeps it. */
  update(now: number, on: number, tint: T.Color, slits: { half: number; stripe: number; spread: number }, spot: { x: number; apart: number }, size: { width: number; height: number; line: number }) {
    this.group.visible = on > 0.003; if (!this.group.visible) return
    const s = this.shared; s.uTime.value = now; s.uHalf.value = slits.half; s.uStripe.value = slits.stripe; s.uSpread.value = slits.spread; s.uTint.value.copy(tint); s.uOn.value = on
    this.way.forEach((m, k) => { const u = m.uniforms, side = k ? 1 : -1; u.uOn.value = on; u.uFrom.value.set(side * slits.half, SLICE + 1.6, -0.6); u.uTo.value.set(spot.x * ACROSS_SCREEN, SLICE + 1.6, -FAR + 0.2); u.uWaves.value = DRAWN - (side * spot.apart) / 2; u.uShape.value.set(size.width, size.height); u.uWide.value = size.line })
  }
  dispose() { this.group.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}
