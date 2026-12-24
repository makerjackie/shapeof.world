/** Things to measure an eruption against, all at their true size: a mountain, an airliner's trail, and the rock that came out, stacked as a cube. Kilometres. */
import * as T from 'three'
import { skyGlsl } from './dusk'
import { AIRLINER, EVEREST } from './model'
import { rockGlsl } from './rock'
import { adding } from './stage'

export const PEAK = { x: -19, z: -7 } as const, TRAIL = { from: -41, to: -11, z: 5 } as const, CUBE = { x: 10.5, z: 9 } as const
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b }
/** A steep pyramid with three ridges, like the real one from the north. */
function peak(x: number, z: number) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), ridge = Math.max(0, Math.cos(1.5 * (a - 0.5)) ** 6), low = noise(x * 0.35 + 5, z * 0.35 + 9), sharp = [0.55, 1.2, 2.6, 5.3].reduce((s, f, k) => s + (0.5 - Math.abs(noise(x * f + k * 17, z * f + k * 31) - 0.5)) * [0.95, 0.5, 0.26, 0.13][k], 0)
  const h = EVEREST - r ** 0.9 * (1.02 - 0.42 * ridge) + (sharp - 0.92) * Math.min(2.2, r * 1.1) + (low - 1) * Math.min(1.4, r * 0.3); return Math.max(0, Math.min(EVEREST, h)) * Math.min(1, Math.max(0, (12.5 - r) / 3))
}
export class Rulers {
  readonly group = new T.Group()
  readonly cube: T.Mesh
  private free: { dispose(): void }[] = []
  constructor(shared: Record<string, T.IUniform>) {
    const keep = <X extends { dispose(): void }>(x: X) => { this.free.push(x); return x }
    const make = (vertexShader: string, fragmentShader: string, extra: Partial<T.ShaderMaterialParameters> = {}) => keep(new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: `precision highp float; uniform mat4 projectionMatrix, viewMatrix, modelMatrix; ${vertexShader}`, fragmentShader: `precision highp float; precision highp sampler2D; precision highp sampler3D; out vec4 o; uniform vec3 uEye, uFire; ${skyGlsl}${rockGlsl}
uniform float uAir; vec3 hazy(vec3 c, vec3 p) { vec3 d = p - uEye; float far = length(d) / uAir; return mix(c, skyClear(normalize(vec3(d.x, max(d.y, 0.) + .03 * far, d.z))) * .92, 1. - exp(-pow(max(far - 9., 0.) / 34., 1.4))); }
vec3 dusk(vec3 p, vec3 n) { vec3 c = vec3(.045, .070, .155) * (.55 + .45 * n.y) * 2.3 + vec3(.105, .150, .290) * 1.25 * pow(max(dot(n, vec3(-.72, .42, .55)), 0.), 1.5); vec3 west = normalize(vec3(SUN.x, .16, SUN.z)); c += vec3(.62, .235, .125) * max(dot(n, west), 0.) + SUNLIGHT * max(dot(n, west) * .8 + .2, 0.) * sunHeight(p.y) * 1.2; vec3 v = vec3(0., 3., 0.) - p; c += uFire * max(dot(n, normalize(v)), 0.) * .9 / (dot(v, v) * .05 + 1.); return c; }
${fragmentShader}`, uniforms: shared, ...extra }))
    const n = 170, wide = 27, g = keep(new T.BufferGeometry()), at: number[] = [], up: number[] = [], index: number[] = []
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, w = (j / n) * 2 - 1, x = Math.sign(u) * Math.abs(u) ** 1.35 * wide * 0.5, z = Math.sign(w) * Math.abs(w) ** 1.35 * wide * 0.5, e = 0.05, h = peak(x, z), v = new T.Vector3(peak(x - e, z) - peak(x + e, z), 2 * e, peak(x, z - e) - peak(x, z + e)).normalize(); at.push(PEAK.x + x, h - 0.02, PEAK.z + z); up.push(v.x, v.y, v.z); if (i < n && j < n) { const a = j * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2) } }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(up, 3)); g.setIndex(index)
    const add = (geometry: T.BufferGeometry, material: T.Material) => { const m = new T.Mesh(geometry, material); m.frustumCulled = false; this.group.add(m); return m }
    add(g, make('in vec3 position, normal; out vec3 p, n; void main() { p = position; n = normal; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', `in vec3 p, n; void main() { vec3 v = normalize(n + (vec3(rn(p * .5), rn(p * .5 + .3), rn(p * .5 + .6)) - .5) * .7); float snow = smoothstep(4.4, 6.4, p.y + (rn(p * .3) - .5) * 3.) * smoothstep(.38, .62, v.y + (rn(p * .9) - .5) * .4); vec3 c = mix(mix(vec3(.10, .095, .09), vec3(.16, .13, .115), rn(p * vec3(.3, 1.4, .3))), vec3(.74, .80, .92), snow); c = mix(c, vec3(.05, .07, .045), smoothstep(2.8, 1.2, p.y) * .7); if (p.y < .015) discard; o = vec4(hazy(c * dusk(p, v), p), 1.); }`))
    // The airliner itself is far too small to see, so it is a dot of light at the head of its trail.
    const trail = keep(new T.PlaneGeometry(1, 1, 1, 1)); trail.deleteAttribute('normal')
    add(trail, make(`in vec2 uv; out vec2 q; void main() { q = uv; vec3 p = vec3(mix(${TRAIL.from.toFixed(1)}, ${TRAIL.to.toFixed(1)}, uv.x), ${AIRLINER.toFixed(1)} + (uv.y - .5) * .9, ${TRAIL.z.toFixed(1)}); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, `in vec2 q; void main() { float y = (q.y - .5) * .9, old = 1. - q.x, w = .035 + .16 * old, t = texture(uNoise, vec3(q.x * 2.2, y * .5, .3)).g; float body = exp(-y * y / (w * w)) * (.35 + .9 * t) * exp(-old * 1.6) * smoothstep(1., .985, q.x) * smoothstep(0., .25, q.x); float dot_ = exp(-((q.x - .992) * (q.x - .992) * 783. + y * y) / .0035); o = vec4(vec3(1.5, .72, .42) * body * .9 + vec3(4., 3.4, 2.6) * dot_, 0.); }`, { ...adding, side: T.DoubleSide }))
    const box = keep(new T.BoxGeometry(1, 1, 1)); box.translate(0, 0.5, 0)
    this.cube = add(box, make('in vec3 position, normal; out vec3 p, n, q; void main() { q = position; n = mat3(modelMatrix) * normal; p = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', `in vec3 p, n, q; void main() { vec3 f = normalize(n), a = abs(f), e = .5 - abs(vec3(q.x, q.y - .5, q.z)); float rim = min(e.x + a.x, min(e.y + a.y, e.z + a.z)); vec3 v = normalize(f + (vec3(rn(p * 1.1), rn(p * 1.1 + .3), rn(p * 1.1 + .6)) - .5) * .8 + (vec3(rn(p * 3.7), rn(p * 3.7 + .3), rn(p * 3.7 + .6)) - .5) * .5); vec3 c = mix(vec3(.34, .31, .30), vec3(.60, .55, .51), rn(p * .9)) * (.7 + .6 * rn(p * 4.1)); vec4 k = texture(uCells, p * .23); c *= .72 + .28 * smoothstep(.0, .12, k.g); o = vec4(hazy(c * (dusk(p, v) * 1.35 + vec3(.05, .045, .06)) + vec3(.9, .55, .32) * smoothstep(.022, .0, rim) * .34, p), 1.); }`)) as T.Mesh
  }
  /** Side of the cube, and the ground under it. */
  set(side: number, ground: number) { this.cube.visible = side > 0.05; this.cube.position.set(CUBE.x, ground, CUBE.z); this.cube.rotation.y = 0.5; this.cube.scale.setScalar(Math.max(side, 0.01)); this.cube.updateMatrixWorld() }
  dispose() { this.free.forEach(f => f.dispose()) }
}
