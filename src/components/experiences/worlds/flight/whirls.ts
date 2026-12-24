/** Threads of white vapour that show how the air turns behind the wing tips. Each one follows the same flow that shapes the clouds. */
import * as T from 'three'
import { WAKE } from './clouds'

const STRANDS = 6
export class Whirls {
  private mesh: T.Mesh
  private scene = new T.Scene()
  constructor(along: number) {
    const at: number[] = [], edge: number[] = [], index: number[] = []
    for (const side of [-1, 1]) for (let s = 0; s < STRANDS; s++) for (let k = 0; k < along; k++) { const n = at.length / 3; at.push(side, s, k / (along - 1), side, s, k / (along - 1)); edge.push(-1, 1); if (k < along - 1) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('edge', new T.Float32BufferAttribute(edge, 1)); g.setIndex(index)
    const long = WAKE.over.toFixed(1)
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uShape: { value: 1.6 }, uPixel: { value: 0.001 }, uDepth: { value: null } }, vertexShader: /* glsl */`uniform float uTime, uShow, uShape, uPixel; uniform sampler2D uDepth; attribute float edge; varying float vA, vEdge;
vec3 thread(float side, float seed, float s, float t) {
  float z = t * t * 330., r = 1.2 + seed * 5.6 + z * .006, grown = 1. - exp(-z / 26.);
  // Turning rate per metre flown, as in the clouds.
  float a = seed * 6.2832 + s * 2.1 + ${((WAKE.apart * WAKE.sink) / WAKE.over).toFixed(3)} / (r * r + ${(WAKE.core ** 2).toFixed(2)}) * ${long} * (1. - exp(-z / ${long})) * .62; r *= .2 + .8 * grown;
  float y = ${(WAKE.height + 6.8).toFixed(1)} * exp(-z / 40.) + (1. - exp(-z / 40.)) * ${(WAKE.height + 1.5).toFixed(1)} - ${WAKE.sink.toFixed(1)} * (1. - exp(-z / ${long})) * .8;
  return vec3(side * (mix(32.2, ${(WAKE.apart / 2).toFixed(1)}, grown) + cos(a) * r), y + sin(a) * r, 13. + z);
}
void main() {
  float side = position.x, s = position.y, seed = fract(s * .618 + .13), t = position.z; vec4 q = modelViewMatrix * vec4(thread(side, seed, s, t), 1.), n = modelViewMatrix * vec4(thread(side, seed, s, t + .002), 1.), p = projectionMatrix * q, o = projectionMatrix * n;
  vec2 e = (o.xy / o.w - p.xy / p.w) * vec2(uShape, 1.); e = length(e) > 1e-7 ? normalize(e) : vec2(1., 0.); float far = length(q.xyz), z = t * t * 330., run = fract(z / 47. - uTime * 1.1 + seed * 5.), hidden = textureLod(uDepth, p.xy / p.w * .5 + .5, 0.).r, wide = max((.14 + .13 * uShow + z * .0014) / far * projectionMatrix[1][1], uPixel * 1.6);
  p.xy += vec2(-e.y / uShape, e.x) * edge * wide * p.w; gl_Position = p; vEdge = edge;
  vA = uShow * smoothstep(0., .05, t) * smoothstep(1., .4, t) * (.35 + .65 * smoothstep(0., .3, run) * smoothstep(1., .5, run)) * smoothstep(-16., 6., hidden - far) * smoothstep(12., 40., far);
}`, fragmentShader: 'varying float vA, vEdge; void main() { float a = (1. - vEdge * vEdge); a = a * vA * .62; gl_FragColor = vec4(vec3(1.08, .98, .9) * a, a); }' })
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.scene.add(this.mesh)
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, time: number, show: number, height: number, depth: T.Texture) { const u = (this.mesh.material as T.ShaderMaterial).uniforms; u.uTime.value = time; u.uShow.value = show; u.uShape.value = camera.aspect; u.uPixel.value = 2 / height; u.uDepth.value = depth; gl.render(this.scene, camera) }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose() }
}
