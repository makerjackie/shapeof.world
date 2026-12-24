/**
 * What is on the sheet: the ink of one line, how fresh it is, a pencil line, and the paint that follows the line.
 * All of it is drawn again every frame into two pictures seen straight from above; the sheet reads them.
 */
import * as T from 'three'
import { target } from './stage'

export const POINTS = 4096
const head = /* glsl */`uniform vec4 uRect; vec4 onSheet(vec2 p) { return vec4((p - uRect.xy) / uRect.zw, 0., 1.); }`
/** One line of up to POINTS pieces, shared by the ink, the pencil and the paint. */
export class Line {
  readonly data = new Float32Array((POINTS + 1) * 2)
  readonly buffer = new T.InstancedInterleavedBuffer(this.data, 2, 1)
  readonly from = new T.InterleavedBufferAttribute(this.buffer, 2, 0)
  readonly to = new T.InterleavedBufferAttribute(this.buffer, 2, 2)
  count = 0
  constructor() { this.buffer.setUsage(T.DynamicDrawUsage) }
  changed(count: number) { this.count = count; this.buffer.needsUpdate = true }
}
function pieces(line: Line, corners: number[], index: number[]) {
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(corners), 3)); g.setIndex(index); g.setAttribute('a', line.from); g.setAttribute('b', line.to); return g
}
const mesh = (g: T.BufferGeometry, m: T.Material) => { const o = new T.Mesh(g, m); o.frustumCulled = false; return o }

export type Sheet = { ink: T.WebGLRenderTarget; paint: T.WebGLRenderTarget; rect: T.Vector4 }
export class Ink {
  readonly line = new Line()
  readonly pencil = new Line()
  /** Half the width of the line, in sheet units. */
  wide = { value: 0.0085 }
  readonly uniforms = {
    uRect: { value: new T.Vector4() }, uWide: this.wide, uCount: { value: POINTS }, uPen: { value: 0 }, uDrawn: { value: 1 }, uRound: { value: 1 }, uDry: { value: 5 }, uEven: { value: 0 },
    uBase: { value: 0 }, uMiddle: { value: new T.Vector2() },
  }
  private inkScene = new T.Scene()
  private paintScene = new T.Scene()
  private camera = new T.Camera()
  private inkMesh: T.Mesh
  private pencilMesh: T.Mesh
  private fan: T.Mesh
  private curtain: T.Mesh
  private patches: T.Mesh
  private patchAt = new T.BufferAttribute(new Float32Array(3 * 3 * 3000), 3)
  private patchKind = new T.BufferAttribute(new Float32Array(3 * 3000), 1)

  constructor() {
    const quad = [0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], order = [0, 2, 1, 1, 2, 3]
    const stroke = (pencil: boolean) => new T.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, transparent: true, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      vertexShader: /* glsl */`${head} attribute vec2 a, b; uniform float uWide, uCount, uPen, uDrawn, uRound, uDry, uEven; varying vec2 vP; varying vec2 vA, vB; varying float vW, vFresh;
void main() {
  float at = (float(gl_InstanceID) + .5) / uCount; vec2 d = b - a; float len = length(d); d = len > 1e-6 ? d / len : vec2(1., 0.);
  // A pen that lingers leaves more ink.
  float speed = len * uCount / 14.; vW = ${pencil ? 'uWide * .5' : 'uWide * mix(1.3 / (.75 + .8 * speed), 1., uEven)'};
  float age = uRound > .5 ? fract(uPen - at) : max(0., 1. - at); vFresh = exp(-age * uDry);
  ${pencil ? '' : 'if (at > uDrawn) vW = 0.;'}
  float r = vW * 2. + .0005; vec2 p = mix(a, b, position.x) + d * (position.x * 2. - 1.) * r + vec2(-d.y, d.x) * position.y * r;
  vP = p; vA = a; vB = b; gl_Position = vW > 0. ? onSheet(p) : vec4(2., 2., 2., 1.);
}`,
      fragmentShader: /* glsl */`varying vec2 vP; varying vec2 vA, vB; varying float vW, vFresh;
void main() { vec2 e = vB - vA, q = vP - vA; float t = clamp(dot(q, e) / max(dot(e, e), 1e-12), 0., 1.), f = max(0., 1. - length(q - e * t) / (vW * 2.)); gl_FragColor = ${pencil ? 'vec4(0., 0., f, 0.)' : 'vec4(f, vFresh * smoothstep(.3, .62, f), 0., 0.)'}; }`,
    })
    this.inkMesh = mesh(pieces(this.line, quad, order), stroke(false)); this.pencilMesh = mesh(pieces(this.pencil, quad, order), stroke(true)); this.inkScene.add(this.pencilMesh, this.inkMesh)
    // How often the line goes round a place: every triangle from one point to a piece of the line counts +1 or -1.
    const add = { depthTest: false, depthWrite: false, transparent: true, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor } as const
    this.fan = mesh(pieces(this.line, [0, 0, 0, 1, 0, 0, 2, 0, 0], [0, 1, 2]), new T.ShaderMaterial({ ...add, uniforms: this.uniforms,
      vertexShader: `${head} attribute vec2 a, b; uniform vec2 uMiddle; void main() { gl_Position = onSheet(position.x < .5 ? uMiddle : position.x < 1.5 ? a : b); }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(gl_FrontFacing ? 1. : -1., 0., 0., 0.); }' }))
    // Everything between the line and a level.
    this.curtain = mesh(pieces(this.line, [0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0], order), new T.ShaderMaterial({ ...add, blendEquation: T.MaxEquation, uniforms: this.uniforms,
      vertexShader: `${head} attribute vec2 a, b; uniform float uBase; void main() { vec2 p = position.x < .5 ? a : b; if (position.y < .5) p.y = uBase; gl_Position = onSheet(p); }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(1., 0., 0., 0.); }' }))
    const g = new T.BufferGeometry(); g.setAttribute('position', this.patchAt); g.setAttribute('kind', this.patchKind); g.setDrawRange(0, 0)
    this.patches = mesh(g, new T.ShaderMaterial({ ...add, uniforms: this.uniforms, vertexShader: `${head} attribute float kind; varying float vKind; void main() { vKind = kind; gl_Position = onSheet(position.xy); }`,
      fragmentShader: 'varying float vKind; void main() { float s = gl_FrontFacing ? 1. : -1.; gl_FragColor = vec4(0., vKind < .5 ? s : 0., vKind > .5 && vKind < 1.5 ? s : 0., vKind > 1.5 ? s : 0.); }' }))
    this.paintScene.add(this.fan, this.curtain, this.patches)
  }
  sheet(w: number, h: number): Sheet { return { ink: target(w, h), paint: target(Math.round(w * 0.75), Math.round(h * 0.75), 4, false, true), rect: new T.Vector4() } }
  /** Closed shapes of paint, each with its kind: 0 black, 1 red, 2 eye. */
  paint(shapes: readonly { kind: number; points: readonly (readonly [number, number])[] }[]) {
    const p = this.patchAt.array as Float32Array, k = this.patchKind.array as Float32Array; let n = 0
    for (const { kind, points } of shapes) {
      const [mx, my] = points[0]
      for (let i = 1; i < points.length - 1 && n < k.length - 3; i++) for (const q of [[mx, my], points[i], points[i + 1]]) { p[n * 3] = q[0]; p[n * 3 + 1] = q[1]; p[n * 3 + 2] = 0; k[n++] = kind }
    }
    this.patches.geometry.setDrawRange(0, n); this.patchAt.needsUpdate = true; this.patchKind.needsUpdate = true; this.patches.visible = n > 0
  }
  /** Draws what lies inside `rect` (left, bottom, width, height) into the two pictures of a sheet. */
  draw(gl: T.WebGLRenderer, sheet: Sheet, rect: readonly [number, number, number, number], fill: 'inside' | 'below' | 'none') {
    const u = this.uniforms; u.uRect.value.set(rect[0] + rect[2] / 2, rect[1] + rect[3] / 2, rect[2] / 2, rect[3] / 2); sheet.rect.set(...rect); u.uCount.value = Math.max(1, this.line.count)
    const n = this.line.count; (this.inkMesh.geometry as T.InstancedBufferGeometry).instanceCount = n; (this.pencilMesh.geometry as T.InstancedBufferGeometry).instanceCount = this.pencil.count; (this.fan.geometry as T.InstancedBufferGeometry).instanceCount = n; (this.curtain.geometry as T.InstancedBufferGeometry).instanceCount = n
    this.inkMesh.visible = n > 0; this.pencilMesh.visible = this.pencil.count > 0; this.fan.visible = fill === 'inside' && n > 0; this.curtain.visible = fill === 'below' && n > 0
    gl.setClearColor(0, 0); gl.setRenderTarget(sheet.ink); gl.clear(); gl.render(this.inkScene, this.camera)
    gl.setRenderTarget(sheet.paint); gl.clear(); gl.render(this.paintScene, this.camera)
  }
  dispose() { for (const m of [this.inkMesh, this.pencilMesh, this.fan, this.curtain, this.patches]) { m.geometry.dispose(); (m.material as T.Material).dispose() } }
}
export const forget = (s: Sheet) => { s.ink.dispose(); s.paint.dispose() }
