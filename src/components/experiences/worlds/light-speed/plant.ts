/** The seedling on the sill. It grows with the years on board, toward the window: that is both where the light is and which way is up while the ship pushes. */
import * as T from 'three'
import { looseGlsl, type CabinLight } from './lamplight'

type Shoot = { from: number[]; way: number[]; bend: number[]; born: number; grown: number; thick: number }
const POT = new T.Vector3(0.325, -0.292, -0.92)
const vertexShader = /* glsl */`
attribute vec3 aFrom, aWay, aBend, aLeaf; attribute vec4 aTime; attribute vec3 aTurn; uniform float uAge, uSway; varying vec3 vN, vP; varying vec2 vKind;
mat3 about(vec3 a, float t) { float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s, a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
void main() {
  // aTime: born, full grown, place along the shoot, thickness (a stem) or length (a leaf, negative)
  float reach = smoothstep(0., 1., (uAge - aTime.x) / (aTime.y - aTime.x)), u = min(aTime.z, reach); vec3 p = aFrom + aWay * u + aBend * u * u, t = normalize(aWay + 2. * aBend * u);
  vec3 side = normalize(cross(t, vec3(0., .3, 1.))), out_ = cross(side, t);
  if (aTime.w > 0.) {
    float thick = aTime.w * (.35 + .65 * smoothstep(0., 1., (uAge - aTime.x) / 1.3)) * (1. - .55 * aTime.z); vec3 r = side * cos(aTurn.x) + out_ * sin(aTurn.x); p += r * thick; vN = r; vKind = vec2(0., aTime.z);
  } else {
    float open = smoothstep(0., .16, uAge - mix(aTime.x, aTime.y, aTime.z * .92)), size = -aTime.w * open, lift = mix(1.35, aTurn.y, open);
    vec3 r = side * cos(aTurn.x) + out_ * sin(aTurn.x), y = normalize(t * sin(lift) + r * cos(lift)), z = normalize(t - y * dot(t, y)), x = cross(y, z);
    // Leaves turn their faces to the window a little.
    float w = aLeaf.y * (1. - aLeaf.y) , wave = uSway * sin(aTurn.z) * .03; vec3 l = vec3(aLeaf.x, aLeaf.y, abs(aLeaf.x) * .35 - aLeaf.y * aLeaf.y * .30 + wave * aLeaf.y);
    p += (x * l.x + y * (l.y + .10) + z * l.z) * size; vN = normalize(z + x * -sign(aLeaf.x) * .32 + y * (aLeaf.y * .55)); vKind = vec2(1., aLeaf.x * 6. + 10.); if (open <= 0.) p = aFrom;
  }
  vP = p + vec3(${POT.toArray().map(v => v.toFixed(4)).join(', ')}); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const fragmentShader = /* glsl */`
varying vec3 vN, vP; varying vec2 vKind; ${looseGlsl}
void main() {
  vec3 v = normalize(vP), n = normalize(vN); if (dot(n, v) > 0.) n = -n;
  bool leaf = vKind.x > .5; float rib = leaf ? smoothstep(.16, .0, abs(vKind.y - 10.)) : 0.;
  vec3 paint = leaf ? mix(vec3(.045, .125, .028), vec3(.13, .21, .07), rib) : mix(vec3(.10, .070, .035), vec3(.07, .12, .035), vKind.y); gl_FragColor = vec4(loose(vP, n, v, paint, leaf ? 1. : .15, leaf ? .5 : .1), 1.);
}`

export class Plant {
  readonly mesh: T.Mesh
  readonly u
  constructor(light: CabinLight) {
    let seed = 11; const some = (a: number, b: number) => a + (b - a) * ((seed = seed * 48271 % 2147483647) / 2147483647)
    // The main shoot, then side shoots that start once it has passed their height.
    const main: Shoot = { from: [0, 0, 0], way: [0.012, 0.275, -0.01], bend: [-0.02, 0, -0.055], born: 0, grown: 1, thick: 0.0032 }, on = (u: number) => [0, 1, 2].map(i => main.from[i] + main.way[i] * u + main.bend[i] * u * u)
    const shoots: Shoot[] = [main]
    for (const [u, turn, long] of [[0.46, 0.5, 0.13], [0.58, 2.9, 0.12], [0.70, 4.7, 0.10], [0.80, 1.4, 0.08], [0.86, 3.7, 0.07]] as const) shoots.push({ from: on(u), way: [Math.cos(turn) * long * 0.8, long * 0.62, Math.sin(turn) * long * 0.55], bend: [-Math.cos(turn) * long * 0.15, long * 0.35, -long * 0.25], born: 0.30 + u * 0.55, grown: 0.62 + u * 0.55, thick: 0.0017 })
    const names = ['aFrom', 'aWay', 'aBend', 'aLeaf', 'aTime', 'aTurn'] as const, data: Record<(typeof names)[number], number[]> = { aFrom: [], aWay: [], aBend: [], aLeaf: [], aTime: [], aTurn: [] }, index: number[] = []; let n = 0
    const put = (s: Shoot, leaf: number[], time: number[], turn: number[]) => { data.aFrom.push(...s.from); data.aWay.push(...s.way); data.aBend.push(...s.bend); data.aLeaf.push(...leaf); data.aTime.push(...time); data.aTurn.push(...turn); return n++ }
    const outline = (t: number) => 0.235 * Math.sin(Math.PI * t ** 0.82) ** 0.85
    shoots.forEach((s, k) => {
      const steps = 14, sides = 6, start = n
      for (let i = 0; i <= steps; i++) for (let j = 0; j < sides; j++) put(s, [0, 0, 0], [s.born, s.grown, i / steps, s.thick], [j / sides * 2 * Math.PI, 0, 0])
      for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) { const a = start + i * sides + j, b = start + i * sides + (j + 1) % sides; index.push(a, b, a + sides, b, b + sides, a + sides) }
      const leaves = k ? 7 : 13
      for (let i = 0; i < leaves; i++) {
        const u = k ? 0.22 + 0.78 * i / (leaves - 1) : 0.13 + 0.87 * i / (leaves - 1), turn = i * 2.39996 + k, length = (k ? some(0.036, 0.050) : 0.034 + 0.026 * Math.sin(Math.PI * Math.min(1, u + 0.1))) * (i === leaves - 1 ? 0.7 : 1), lift = some(0.25, 0.7), phase = some(0, 6.28), rows = 7, first = n
        for (let r = 0; r <= rows; r++) for (const side of [-1, 0, 1]) put(s, [side * outline(r / rows), r / rows, 0], [s.born, s.grown, u, -length], [turn, lift, phase])
        for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) { const a = first + r * 3 + c; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3) }
      }
    })
    const g = new T.BufferGeometry(); for (const name of names) g.setAttribute(name, new T.Float32BufferAttribute(data[name], name === 'aTime' ? 4 : 3)); g.setAttribute('position', g.getAttribute('aLeaf')); g.setIndex(index)
    this.u = { ...light, uAge: { value: 0.42 }, uSway: { value: 0 } }
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, side: T.DoubleSide })); this.mesh.frustumCulled = false
  }
  /** Years on board to how far it has grown; it starts as a seedling a few weeks old. */
  age(years: number) { this.u.uAge.value = 0.42 + 0.9 * (1 - Math.exp(-years / 6)) }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose() }
}

/** The throttle's lever: a steel rod with an orange grip, turning around an axle inside its box. */
export function lever(light: CabinLight) {
  const group = new T.Group(), done: (() => void)[] = []
  const part = (g: T.BufferGeometry, paint: [number, number, number], shine: number) => { const m = new T.ShaderMaterial({ uniforms: { ...light, uPaint: { value: new T.Vector3(...paint) }, uShine: { value: shine } }, vertexShader: 'varying vec3 vN, vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `varying vec3 vN, vP; uniform vec3 uPaint; uniform float uShine; ${looseGlsl} void main() { vec3 v = normalize(vP), n = normalize(vN); gl_FragColor = vec4(loose(vP, n, v, uPaint, 0., uShine), 1.); }` }); group.add(new T.Mesh(g, m)); done.push(() => { g.dispose(); m.dispose() }) }
  const rod = new T.CylinderGeometry(0.0058, 0.0072, 0.115, 20); rod.translate(0, 0.0575, 0); part(rod, [0.42, 0.42, 0.41], 1.2)
  const neck = new T.CylinderGeometry(0.0095, 0.0095, 0.014, 24); neck.translate(0, 0.112, 0); part(neck, [0.06, 0.06, 0.065], 0.6)
  const grip = new T.CapsuleGeometry(0.0165, 0.052, 10, 28); grip.rotateZ(Math.PI / 2); grip.translate(0, 0.130, 0); part(grip, [0.72, 0.155, 0.02], 0.7)
  group.position.set(0.573, -0.325, -0.80)
  return { group, set: (share: number) => { group.rotation.x = 0.62 - 1.24 * share }, dispose: () => done.forEach(f => f()) }
}
