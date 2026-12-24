/** Three shadow pictures side by side, one per sun. A wider sun gives a softer edge. */
import * as T from 'three'

/** Metres covered by one picture, and how far along the light it looks. */
const WIDE = 34, DEEP = 90
export const shadeGlsl = /* glsl */`
uniform highp sampler2D uShade; uniform mat4 uShadeAt[3]; uniform vec3 uHalf; uniform float uTaps;
float speckle(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 spiral(float i, float n, float turn) { float a = i * 2.399963 + turn; return vec2(cos(a), sin(a)) * sqrt((i + .5) / n); }
float shadeOf(int k, vec3 p, float turn) {
  vec3 s = (uShadeAt[k] * vec4(p, 1.)).xyz; if (min(s.x, min(s.y, 1. - max(s.x, s.y))) < .01 || s.z > 1.) return 1.;
  float wide = tan(uHalf[k]), hop = min(.05, wide * 12. / ${WIDE.toFixed(1)}) + .0006, sum = 0., many = 0., tile = float(k), slack = .0006;
  for (float i = 0.; i < 9.; i++) { vec2 o = clamp(s.xy + spiral(i, 9., turn) * hop, .002, .998); float z = textureLod(uShade, vec2((o.x + tile) / 3., o.y), 0.).r; if (z < s.z - slack) { sum += z; many++; } }
  if (many < .5) return 1.;
  float gap = (s.z - sum / many) * ${DEEP.toFixed(1)}, r = min(.05, max(.012, gap * wide) / ${WIDE.toFixed(1)}), lit = 0.;
  for (float i = 0.; i < uTaps; i++) { vec2 o = clamp(s.xy + spiral(i, uTaps, turn * 1.7) * r, .002, .998); lit += step(s.z - slack, textureLod(uShade, vec2((o.x + tile) / 3., o.y), 0.).r); }
  return lit / uTaps;
}`

export class Shades {
  readonly uniforms
  readonly scene = new T.Scene()
  private target: T.WebGLRenderTarget
  private camera = new T.OrthographicCamera(-WIDE / 2, WIDE / 2, WIDE / 2, -WIDE / 2, 0, DEEP)
  private size: number
  private drawn = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  readonly caster = new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', side: T.DoubleSide, colorWrite: false })

  constructor(size: number, taps: number) {
    this.size = size; const depth = new T.DepthTexture(size * 3, size, T.UnsignedIntType); depth.minFilter = depth.magFilter = T.NearestFilter
    this.target = new T.WebGLRenderTarget(size * 3, size, { depthTexture: depth, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
    this.uniforms = { uShade: { value: depth }, uShadeAt: { value: [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()] }, uTaps: { value: taps } }
  }
  /** `ways` point at the suns: east, up, south. */
  draw(gl: T.WebGLRenderer, ways: readonly T.Vector3[], middle: T.Vector3) {
    const { camera, target, size } = this
    ways.forEach((way, k) => {
      // A sun that has moved less than a hundredth of a degree keeps the picture it has.
      if (way.y < -0.12 || this.drawn[k].distanceToSquared(way) < 3e-8) return
      this.drawn[k].copy(way)
      camera.up.set(0, 1, 0); if (Math.abs(way.y) > 0.99) camera.up.set(1, 0, 0)
      camera.position.copy(middle).addScaledVector(way, DEEP * 0.5); camera.lookAt(middle); camera.updateMatrixWorld()
      target.viewport.set(k * size, 0, size, size); target.scissor.copy(target.viewport); target.scissorTest = true; gl.setRenderTarget(target); gl.clear(false, true, false); gl.render(this.scene, camera)
      this.uniforms.uShadeAt.value[k].set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
    })
  }
  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.caster.dispose() }
}
