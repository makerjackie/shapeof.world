/** The home, the way it came, and the place where it is today: gold on the ground. */
import * as T from 'three'
import type { Scene } from './globe'
import type { V3 } from './plates'

/** The picture side of a point: where it is on the screen, and how squarely it faces the eye (below 0 it is behind the globe). */
function seen(s: Scene, p: V3): [number, number, number] {
  const v = [p[0] - s.eye[0], p[1] - s.eye[1], p[2] - s.eye[2]], dot = (a: number[], b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dot(v, s.ahead), long = Math.hypot(v[0], v[1], v[2])
  return [dot(v, s.right) / z / s.lens[0] + s.lens[2], dot(v, s.up) / z / s.lens[1] + s.lens[3], -dot(v, p) / long]
}
const MOST = 300

export class Marks {
  private geometry = new T.BufferGeometry()
  private material: T.RawShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private way = new T.BufferGeometry()
  private corners = new Float32Array(MOST * 2 * 4)
  private paint: T.RawShaderMaterial
  private road = new T.Scene()
  constructor() {
    const v3 = () => ({ value: new T.Vector3() }), over = { glslVersion: T.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const; this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3))
    this.material = new T.RawShaderMaterial({
      ...over, uniforms: { uEye: v3(), uRight: v3(), uUp: v3(), uAhead: v3(), uHome: v3(), uLook: v3(), uLens: { value: new T.Vector4() }, uTime: { value: 0 } },
      vertexShader: `precision highp float; in vec3 position; uniform vec3 uEye, uRight, uUp, uAhead, uHome, uLook; uniform vec4 uLens; out float vShown;
void main() { vec3 v = uHome * 1.003 + position - uEye; vec2 k = vec2(dot(v, uRight), dot(v, uUp)) / dot(v, uAhead) / uLens.xy + uLens.zw;
  vShown = uLook.x * smoothstep(.02, .16, dot(uHome, normalize(-v))); gl_Position = vShown > 0. ? vec4(k, 0., 1.) : vec4(9., 9., 9., 1.); gl_PointSize = uLook.y; }`,
      fragmentShader: `precision highp float; in float vShown; uniform vec3 uLook; uniform float uTime; out vec4 o;
void main() { float r = length(gl_PointCoord - .5) * uLook.y, s = uLook.y / 60., sure = uLook.z; vec3 gold = vec3(1.5, .92, .24);
  float core = smoothstep(6.4 * s + .7, 6.4 * s - .7, r) * sure, rim = smoothstep(9.4 * s + .7, 9.4 * s - .7, r) * sure, ring = smoothstep(1.5 * s + .8, 1.5 * s - .3, abs(r - 13. * s)) * (1. - sure * .55), beat = fract(uTime * .42), wave = smoothstep(1.6 * s, 0., abs(r - (13. + 15. * beat) * s)) * (1. - beat) * .8, glow = exp(-r * r / (s * s * 120.)) * .5 * sure;
  float dark = max(rim, smoothstep(3.6 * s, 0., abs(r - 13. * s))) * .5, a = clamp(core + ring + wave, 0., 1.); vec3 c = mix(gold, vec3(2.4, 1.9, 1.05), core); o = vec4(c * a + gold * glow, clamp(a + dark * (1. - a), 0., 1.)) * vShown; }`,
    })
    const point = new T.Points(this.geometry, this.material); point.frustumCulled = false; this.scene.add(point)
    // The way: a ribbon laid out on the screen. x, y, how clearly it is seen, and which edge.
    this.way.setAttribute('position', new T.BufferAttribute(this.corners, 4)); const index: number[] = []; for (let k = 0; k + 1 < MOST; k++) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); this.way.setIndex(index)
    this.paint = new T.RawShaderMaterial({ ...over, side: T.DoubleSide,
      vertexShader: 'precision highp float; in vec4 position; out float vShown, vEdge; void main() { gl_Position = vec4(position.xy, 0., 1.); vShown = position.z; vEdge = position.w; }',
      fragmentShader: 'precision highp float; in float vShown, vEdge; out vec4 o; void main() { float r = abs(vEdge), line = smoothstep(.46, .3, r), halo = exp(-r * r * 5.) * .34; o = vec4(vec3(1.38, .82, .2) * (line + halo * .5), clamp(line + halo * .7, 0., 1.)) * clamp(vShown, 0., 1.); }' })
    const ribbon = new T.Mesh(this.way, this.paint); ribbon.frustumCulled = false; this.road.add(ribbon)
  }
  /** `points` run from where the home is today to where it was; `width` is in pixels of the target. */
  trail(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, s: Scene, points: V3[], shown: number, width: number) {
    const n = Math.min(MOST, points.length); if (n < 2 || shown <= 0) return
    const at = points.slice(0, n).map(p => seen(s, p)), w = target.width / 2, h = target.height / 2, c = this.corners
    for (let k = 0; k < n; k++) {
      const a = at[Math.max(0, k - 1)], b = at[Math.min(n - 1, k + 1)], x = (b[0] - a[0]) * w, y = (b[1] - a[1]) * h, long = Math.hypot(x, y) || 1, far = k / (n - 1), wide = width * (0.55 + 0.45 * far), nx = (-y / long) * wide / w, ny = (x / long) * wide / h, clear = shown * (0.42 + 0.58 * far) * Math.max(0, Math.min(1, (at[k][2] - 0.01) / 0.14))
      c.set([at[k][0] + nx, at[k][1] + ny, clear, 1, at[k][0] - nx, at[k][1] - ny, clear, -1], k * 8)
    }
    this.way.setDrawRange(0, (n - 1) * 6); this.way.attributes.position.needsUpdate = true; gl.setRenderTarget(target); gl.render(this.road, this.camera)
  }
  /** `sure`: a known place gets a full dot, a guess or a memory only a ring. */
  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, s: Scene, home: V3, shown: number, size: number, sure: boolean, still = false) {
    const u = this.material.uniforms; u.uEye.value.set(...s.eye); u.uRight.value.set(...s.right); u.uUp.value.set(...s.up); u.uAhead.value.set(...s.ahead); u.uLens.value.set(...s.lens); u.uTime.value = still ? 0.99 / 0.42 : s.time; u.uHome.value.set(...home); u.uLook.value.set(shown, size, +sure)
    gl.setRenderTarget(target); gl.render(this.scene, this.camera)
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); this.way.dispose(); this.paint.dispose() }
}
