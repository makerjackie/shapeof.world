/** The picture as the network paints it now, made of small tiles. Where a tile is wrong it rises and glows; the more wrong, the higher. */
import * as T from 'three'
import { Fill, linear, smooth } from './stage'

/** Embers: deep red for a small error, yellow-white for a large one. */
const heat = /* glsl */`vec3 heat(float e) { return mix(vec3(.75, .045, .02), vec3(1.9, .62, .12), smoothstep(.04, .3, e)) + vec3(.9, .9, .7) * smoothstep(.3, .75, e); }`

export class Skyline {
  readonly mesh: T.InstancedMesh
  readonly dots: T.Points
  /** How far off each tile is, smoothed over a few frames so that the tiles sink instead of flicker. */
  private wrong: [T.WebGLRenderTarget, T.WebGLRenderTarget]
  private compare: Fill
  readonly look: T.ShaderMaterial
  private speck: T.ShaderMaterial
  private flip = 0
  constructor(readonly paint: T.Texture, readonly truth: T.Texture, readonly wide: number, readonly high: number, readonly columns: number, readonly rows: number) {
    const small = () => new T.WebGLRenderTarget(columns, rows, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false })
    this.wrong = [small(), small()]
    this.compare = new Fill(/* glsl */`uniform sampler2D uPaint, uTruth, uBefore; uniform float uKeep; uniform vec2 uCell; varying vec2 vUv;
void main() {
  float e = 0.; for (int k = 0; k < 4; k++) { vec2 p = vUv + (vec2(k & 1, k >> 1) - .5) * .5 * uCell; vec3 d = clamp(textureLod(uPaint, p, 0.).rgb, 0., 1.) - textureLod(uTruth, p, 0.).rgb; e += dot(d, d) / 3.; }
  gl_FragColor = vec4(mix(sqrt(e / 4.), texture2D(uBefore, vUv).r, uKeep));
}`, { uPaint: { value: paint }, uTruth: { value: truth }, uBefore: { value: null }, uKeep: { value: 0 }, uCell: { value: new T.Vector2(1 / columns, 1 / rows) } })
    // One tile: a top and four sides, standing on the sheet.
    const g = new T.InstancedBufferGeometry(), p: number[] = [], n: number[] = []
    const quad = (a: number[], b: number[], c: number[], d: number[], up: number[]) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) n.push(...up) }
    quad([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]); quad([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, -1, 0]); quad([1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1], [0, 1, 0]); quad([1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1], [1, 0, 0]); quad([0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1], [-1, 0, 0])
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.instanceCount = columns * rows
    this.look = new T.ShaderMaterial({
      uniforms: { uPaint: { value: paint }, uTruth: { value: truth }, uWrong: { value: null }, uCells: { value: new T.Vector2(columns, rows) }, uSize: { value: new T.Vector2(wide, high) }, uRise: { value: 0 }, uHeat: { value: 0 }, uEdge: { value: 0 }, uCompare: { value: 0 } },
      vertexShader: /* glsl */`uniform sampler2D uWrong; uniform vec2 uCells, uSize; uniform float uRise; varying vec2 vUv; varying float vWrong, vUp; varying vec3 vN;
void main() {
  int i = gl_InstanceID, w = int(uCells.x); ivec2 c = ivec2(i % w, i / w); vWrong = texelFetch(uWrong, c, 0).r; vUp = position.z; vN = normal;
  float gap = uRise > 0. ? .06 * smoothstep(.01, .05, vWrong) : 0.; vec2 q = (vec2(c) + mix(vec2(gap), vec2(1. - gap), position.xy)) / uCells; vUv = q;
  gl_Position = projectionMatrix * modelViewMatrix * vec4((q - .5) * uSize * vec2(1., -1.), position.z * uRise * vWrong, 1.);
}`,
      fragmentShader: /* glsl */`uniform sampler2D uPaint, uTruth; uniform float uHeat, uEdge, uRise, uCompare; varying vec2 vUv; varying float vWrong, vUp; varying vec3 vN; ${linear} ${smooth} ${heat}
void main() {
  vec3 c = linear(smoothly(uPaint, vUv).rgb); if (uCompare > 0.) c = mix(c, linear(textureLod(uTruth, vUv, 0.).rgb), uCompare);
  float e = max(0., vWrong - .025), hot = smoothstep(0., .1, e) * uHeat; vec3 h = heat(e);
  if (vN.z > .5) c = mix(c, c * .35 + h * (.35 + 1.5 * e), hot);
  else c = mix(c * .25, h * (.06 + 1.15 * vUp * vUp) * (.62 + .3 * vN.x - .12 * vN.y), hot);
  vec2 m = smoothstep(vec2(0.), vec2(.09, .06), vUv) * smoothstep(vec2(0.), vec2(.09, .06), 1. - vUv); c *= mix(1., m.x * m.y, uEdge);
  gl_FragColor = vec4(c, 1.);
}`, side: T.DoubleSide })
    this.mesh = new T.Mesh(g, this.look) as unknown as T.InstancedMesh; this.mesh.frustumCulled = false
    // The places the last step looked at, as sparks over the tiles.
    const spots = new T.BufferGeometry(); spots.setAttribute('position', new T.BufferAttribute(new Float32Array(1024 * 3), 3).setUsage(T.DynamicDrawUsage))
    this.speck = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uShown: { value: 0 }, uScale: { value: 1 } }, vertexShader: /* glsl */`uniform float uScale; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, -position.y, .012, 1.); gl_PointSize = uScale / gl_Position.w; }`, fragmentShader: /* glsl */`uniform float uShown; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.75, .9, 1.) * uShown * smoothstep(1., .2, d), 1.); }` })
    this.dots = new T.Points(spots, this.speck); this.dots.frustumCulled = false; this.mesh.add(this.dots)
  }
  /** Compares the two pictures again. `keep` is how much of the last look stays. */
  measure(gl: T.WebGLRenderer, keep: number) {
    const to = this.wrong[1 - this.flip], u = this.compare.material.uniforms; u.uBefore.value = this.wrong[this.flip].texture; u.uKeep.value = keep
    gl.setRenderTarget(to); this.compare.draw(gl); gl.setRenderTarget(null); this.flip = 1 - this.flip; this.look.uniforms.uWrong.value = to.texture
  }
  spark(looked: Float32Array | null, shown: number, scale: number) {
    this.dots.visible = !!looked && shown > 0; if (!looked) return
    const a = this.dots.geometry.getAttribute('position') as T.BufferAttribute, p = a.array as Float32Array; for (let i = 0; i < 1024; i++) { p[3 * i] = looked[2 * i]; p[3 * i + 1] = looked[2 * i + 1] } a.needsUpdate = true
    this.speck.uniforms.uShown.value = shown; this.speck.uniforms.uScale.value = scale
  }
  dispose() { this.mesh.geometry.dispose(); this.look.dispose(); this.speck.dispose(); this.dots.geometry.dispose(); this.wrong.forEach(w => w.dispose()); this.compare.dispose() }
}
