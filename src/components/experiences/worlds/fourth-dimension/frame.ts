/** Brass rods and panes of tinted glass, placed anew every frame: shadows of a cube and a hypercube, and their nets. */
import * as T from 'three'
import { multiply } from './glass'
import { lightGlsl, type Light } from './light'

type Spot = readonly number[]
const rodVertex = /* glsl */`attribute vec4 aA, aB; attribute vec3 aGlow; uniform vec3 uAt; varying vec3 vP, vN;
void main() { vec3 a = aA.xyz + uAt, b = aB.xyz + uAt, d = normalize(b - a), s = normalize(cross(d, abs(d.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), t = cross(d, s);
#ifdef KNOT
  vN = normalize(position); vP = a + position * aA.w * 1.35;
#else
  vN = s * position.x + t * position.z; vP = mix(a, b, position.y) + vN * mix(aA.w, aB.w, position.y);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
const rodFragment = /* glsl */`varying vec3 vP, vN; uniform vec3 uMetal;
${lightGlsl}
void main() { vec3 n = normalize(vN), v = normalize(vP - cameraPosition); float sun = windowLight(vP) * uDay; vec3 f = uMetal + (1. - uMetal) * grazing(n, v), near = uCandleAt - vP; float d2 = max(dot(near, near), .004);
  vec3 c = around(vP, reflect(v, n), 2.4) * f + ambient(n) * uMetal * .5 + uSunColour * sun * f * (max(dot(n, -uSunWay), 0.) * .10 + min(shiny(n, v, -uSunWay, .3), 12.) * .5);
  c += uCandleColour * uCandle * f / d2 * (max(dot(n, normalize(near)), 0.) * .02 + min(shiny(n, v, normalize(near), .3), 12.) * .025);
  gl_FragColor = vec4(min(c, vec3(5.)), 1.); }`
const paneVertex = /* glsl */`attribute vec3 aNormal, aTint; attribute vec2 aIn; uniform vec3 uAt; varying vec3 vP, vN, vTint; varying vec2 vIn; void main() { vP = position + uAt; vN = aNormal; vTint = aTint; vIn = aIn; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`

export class Frame {
  readonly group = new T.Group()
  readonly shade = new T.Group()
  readonly at = new T.Vector3()
  private rods = new T.InstancedBufferGeometry()
  private knots = new T.InstancedBufferGeometry()
  private panes = new T.BufferGeometry()
  private a: T.InstancedBufferAttribute
  private b: T.InstancedBufferAttribute
  private made: T.Material[] = []
  constructor(light: Light, private mostRods: number, private mostPanes: number) {
    const tube = new T.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0), ball = new T.SphereGeometry(1, 16, 12)
    this.a = new T.InstancedBufferAttribute(new Float32Array(mostRods * 4), 4).setUsage(T.DynamicDrawUsage); this.b = new T.InstancedBufferAttribute(new Float32Array(mostRods * 4), 4).setUsage(T.DynamicDrawUsage)
    for (const [g, from] of [[this.rods, tube], [this.knots, ball]] as const) { g.index = from.index; g.setAttribute('position', from.getAttribute('position')); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = 0 }
    const u = { ...light.uniforms, uAt: { value: this.at }, uMetal: { value: new T.Vector3(0.93, 0.66, 0.31) } }
    const make = (extra: T.ShaderMaterialParameters) => { const m = new T.ShaderMaterial({ uniforms: u, ...extra }); this.made.push(m); return m }
    const add = (to: T.Group, g: T.BufferGeometry, m: T.Material, order = 0) => { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; to.add(mesh) }
    const black = 'void main() { gl_FragColor = vec4(.03, .03, .03, 1.); }'
    add(this.group, this.rods, make({ vertexShader: rodVertex, fragmentShader: rodFragment })); add(this.group, this.knots, make({ vertexShader: rodVertex, fragmentShader: rodFragment, defines: { KNOT: 1 } }))
    add(this.shade, this.rods, make({ vertexShader: rodVertex, fragmentShader: black, depthTest: false, depthWrite: false })); add(this.shade, this.knots, make({ vertexShader: rodVertex, fragmentShader: black, defines: { KNOT: 1 }, depthTest: false, depthWrite: false }))
    for (const [name, size] of [['position', 3], ['aNormal', 3], ['aTint', 3], ['aIn', 2]] as const) this.panes.setAttribute(name, new T.BufferAttribute(new Float32Array(mostPanes * 6 * size), size).setUsage(T.DynamicDrawUsage))
    const pane = { vertexShader: paneVertex, side: T.DoubleSide, transparent: true, depthWrite: false }
    add(this.group, this.panes, make({ ...pane, ...multiply, depthTest: true, fragmentShader: 'varying vec3 vTint; void main() { gl_FragColor = vec4(mix(vec3(1.), vTint, .90), 1.); }' }), 2)
    add(this.group, this.panes, make({ ...pane, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, fragmentShader: /* glsl */`varying vec3 vP, vN, vTint; varying vec2 vIn;
${lightGlsl}
void main() { vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.) n = -n; float f = .05 + .95 * grazing(n, v), sun = windowLight(vP) * uDay; vec3 near = uCandleAt - vP; float d2 = max(dot(near, near), .004), rim = 1. - smoothstep(0., .10, min(min(vIn.x, vIn.y), min(1. - vIn.x, 1. - vIn.y)));
  vec3 c = around(vP, reflect(v, n), 1.4) * f * .45 + vTint * vTint * (uSunColour * sun * (.030 + .055 * abs(dot(n, uSunWay)) + rim * .06) + ambient(n) * .32 + uCandleColour * uCandle / d2 * abs(dot(n, normalize(near))) * .012);
  c += uSunColour * sun * min(shiny(n, v, -uSunWay, .14), 8.) * .035; gl_FragColor = vec4(c, 1.); }` }), 3)
    add(this.shade, this.panes, make({ vertexShader: paneVertex, ...multiply, fragmentShader: 'varying vec3 vTint; void main() { gl_FragColor = vec4(sqrt(vTint) * .6 + vTint * .4, 1.); }' }), 1)
  }
  /** Rods as pairs of ends with a thickness at each, panes as four corners with a tint. */
  set(rods: readonly (readonly [Spot, number, Spot, number])[], panes: readonly { corners: readonly Spot[]; tint: readonly number[] }[]) {
    let n = 0; for (const [a, ra, b, rb] of rods) { if (n >= this.mostRods) break; this.a.setXYZW(n, a[0], a[1], a[2], ra); this.b.setXYZW(n, b[0], b[1], b[2], rb); n++ }
    this.rods.instanceCount = this.knots.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true
    const [p, m, t, i] = ['position', 'aNormal', 'aTint', 'aIn'].map(k => this.panes.getAttribute(k) as T.BufferAttribute), at = [[0, 0], [1, 0], [1, 1], [0, 1]]; let k = 0
    const u = new T.Vector3(), w = new T.Vector3(), c = new T.Vector3()
    for (const { corners, tint } of panes.slice(0, this.mostPanes)) {
      const q = corners.map(x => c.set(x[0], x[1], x[2]).clone()); u.subVectors(q[2], q[0]); w.subVectors(q[3], q[1]); const normal = u.clone().cross(w).normalize()
      for (const j of [0, 1, 2, 0, 2, 3]) { p.setXYZ(k, q[j].x, q[j].y, q[j].z); m.setXYZ(k, normal.x, normal.y, normal.z); t.setXYZ(k, tint[0], tint[1], tint[2]); i.setXY(k, at[j][0], at[j][1]); k++ }
    }
    this.panes.setDrawRange(0, k); for (const x of [p, m, t, i]) x.needsUpdate = true
  }
  dispose() { this.rods.dispose(); this.knots.dispose(); this.panes.dispose(); this.made.forEach(m => m.dispose()) }
}
