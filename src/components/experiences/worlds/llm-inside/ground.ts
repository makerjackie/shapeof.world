/** The flat land and its water. Channels are ribbons; each writes how far a point is from its bank, and the nearest bank wins. */
import * as T from 'three'
import { skyGlsl, type Light } from './light'
import { Fill } from './stage'

/** One stretch of water from one word to the next. Half-widths in the same units as places. */
export type Channel = { x0: number; z0: number; turn0: number; x1: number; z1: number; turn1: number; wide0: number; wide1: number; /** How much of the walked road it is, 0 to 1. */ warm: number }
/** How far beyond the water's edge the distance is still known. */
export const MARGIN = 1.7
const PER = 12, STEPS = 18

const ribbon = /* glsl */`
in vec3 position; in vec4 aPlace, aShape; in float aWarm; uniform mat4 uSee; uniform float uSwell; out vec4 vOut;
vec2 way(float a) { return vec2(sin(a), -cos(a)); }
void main() {
  float t = position.x, side = position.y; vec2 a = aPlace.xy, b = aPlace.zw; float l = length(b - a) * 1.05;
  vec2 m0 = way(aShape.x) * l, m1 = way(aShape.y) * l; float q = t * t, c = q * t;
  vec2 p = (2. * c - 3. * q + 1.) * a + (c - 2. * q + t) * m0 + (3. * q - 2. * c) * b + (c - q) * m1;
  vec2 v = (6. * q - 6. * t) * a + (3. * q - 4. * t + 1.) * m0 + (6. * t - 6. * q) * b + (3. * q - 2. * t) * m1;
  float turn = atan(v.x, -v.y), phase = dot(a, vec2(1.7, 2.3)) + dot(b, vec2(.9, 1.3));
  vec2 across = vec2(-v.y, v.x) / max(length(v), 1e-4);
  p += across * sin(t * 6.2832 + phase) * t * (1. - t) * l * .16;
  float w = mix(aShape.z, aShape.w, smoothstep(0., 1., t)) * uSwell, reach = w + ${MARGIN.toFixed(1)};
  p += across * side * reach; vOut = vec4(abs(side) * reach - w, turn, w, aWarm);
  gl_Position = uSee * vec4(p.x, 0., p.y, 1.);
}`
const nearest = /* glsl */`precision highp float; in vec4 vOut; layout(location = 0) out vec4 o; void main() { o = vOut; gl_FragDepth = clamp((vOut.x + 8.) / 16., 0., 1.); }`
/** For land that comes as a picture of distances instead of ribbons. */
const chartVertex = /* glsl */`in vec3 position; uniform mat4 uSee; uniform vec3 uChartAt; out vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = uSee * vec4(uChartAt.x + position.x * uChartAt.z, 0., uChartAt.y + position.y * uChartAt.z, 1.); }`
const chartFragment = /* glsl */`precision highp float; in vec2 vAt; uniform sampler2D uChart; layout(location = 0) out vec4 o; void main() { o = vec4(texture(uChart, vAt).r, 0., .3, 0.); gl_FragDepth = .5; }`

export class Ground {
  /** Distance to the bank for every point of the picture, and the same seen from straight above. */
  readonly field = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: true })
  readonly map: T.WebGLRenderTarget
  readonly uniforms: Record<string, T.IUniform>
  /** Middle and half-width of the land seen from above. */
  readonly frame = { value: new T.Vector3(0, 0, 40) }
  private geometry = new T.InstancedBufferGeometry()
  private places: T.InstancedBufferAttribute
  private shapes: T.InstancedBufferAttribute
  private warms: T.InstancedBufferAttribute
  private water: T.Mesh
  private chart: T.Mesh | null = null
  private laid: object | null = null
  private scene = new T.Scene()
  private above = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100)
  private look: Fill
  private see = new T.Matrix4()
  private old = { colour: new T.Color(), alpha: 1 }

  constructor(readonly light: Light, readonly most: number, fine: boolean) {
    this.map = new T.WebGLRenderTarget(fine ? 768 : 512, fine ? 768 : 512, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: true })
    const at: number[] = [], index: number[] = []; for (let i = 0; i <= STEPS; i++) at.push(i / STEPS, -1, 0, i / STEPS, 0, 0, i / STEPS, 1, 0)
    for (let i = 0; i < STEPS; i++) for (const k of [0, 1]) { const a = i * 3 + k; index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4) }
    this.geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3)); this.geometry.setIndex(index)
    const many = (n: number) => { const a = new T.InstancedBufferAttribute(new Float32Array(most * n), n); a.setUsage(T.DynamicDrawUsage); return a }
    this.geometry.setAttribute('aPlace', this.places = many(4)); this.geometry.setAttribute('aShape', this.shapes = many(4)); this.geometry.setAttribute('aWarm', this.warms = many(1)); this.geometry.instanceCount = 0
    this.water = new T.Mesh(this.geometry, new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'precision highp float;' + ribbon, fragmentShader: nearest, side: T.DoubleSide, uniforms: { uSee: { value: this.see }, uSwell: { value: 1 } } })); this.water.frustumCulled = false; this.scene.add(this.water)
    this.uniforms = { ...light.uniforms, uField: { value: this.field.texture }, uMap: { value: this.map.texture }, uFrame: this.frame, uBack: { value: new T.Matrix4() }, uBoat: { value: new T.Vector4(0, 0, 0, 0) }, uIslands: { value: 0 }, uPool: { value: null } }
    this.look = new Fill(groundGlsl, this.uniforms, { glslVersion: null })
  }
  resize(width: number, height: number) { this.field.setSize(width, height) }
  /** Hands over all channels of this moment. */
  pour(channels: readonly Channel[]) {
    const n = Math.min(this.most, channels.length), p = this.places.array as Float32Array, s = this.shapes.array as Float32Array, w = this.warms.array as Float32Array
    for (let i = 0; i < n; i++) { const c = channels[i]; p[i * 4] = c.x0; p[i * 4 + 1] = c.z0; p[i * 4 + 2] = c.x1; p[i * 4 + 3] = c.z1; s[i * 4] = c.turn0; s[i * 4 + 1] = c.turn1; s[i * 4 + 2] = c.wide0; s[i * 4 + 3] = c.wide1; w[i] = c.warm }
    this.geometry.instanceCount = n; for (const a of [this.places, this.shapes, this.warms]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }
  /** Shows land from a picture of distances, or water again with null. */
  lay(chart: { texture: T.Texture; x: number; z: number; half: number } | null) {
    if (this.laid === chart) return; this.laid = chart
    if (this.chart) { this.scene.remove(this.chart); this.chart.geometry.dispose(); (this.chart.material as T.Material).dispose(); this.chart = null }
    this.water.visible = !chart; if (!chart) return
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3])
    this.chart = new T.Mesh(g, new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'precision highp float;' + chartVertex, fragmentShader: chartFragment, side: T.DoubleSide, uniforms: { uSee: { value: this.see }, uChart: { value: chart.texture }, uChartAt: { value: new T.Vector3(chart.x, chart.z, chart.half) } } })); this.chart.frustumCulled = false; this.scene.add(this.chart)
  }
  set swell(v: number) { (this.water.material as T.RawShaderMaterial).uniforms.uSwell.value = v }
  /** Measures the land: once from the eye, once from above. */
  survey(gl: T.WebGLRenderer, camera: T.PerspectiveCamera) {
    gl.getClearColor(this.old.colour); this.old.alpha = gl.getClearAlpha(); const { x, y, z: half } = this.frame.value, c = this.above, open = this.chart ? -9 : MARGIN
    this.see.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.scene.background = null; gl.setClearColor(new T.Color(open, 0, .3), 0)
    gl.setRenderTarget(this.field); clear(gl, open); gl.render(this.scene, camera)
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.position.set(x, 50, y); c.up.set(0, 0, 1); c.lookAt(x, 0, y); c.updateProjectionMatrix(); c.updateMatrixWorld()
    // Row 0 of the map is the smallest z, column 0 the smallest x.
    this.see.set(1 / half, 0, 0, -x / half, 0, 0, 1 / half, -y / half, 0, 0, 0, 0, 0, 0, 0, 1)
    gl.setRenderTarget(this.map); clear(gl, open); gl.render(this.scene, c); gl.setClearColor(this.old.colour, this.old.alpha)
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera) { (this.uniforms.uBack.value as T.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); this.look.draw(gl) }
  dispose() { this.lay(null); this.field.dispose(); this.map.dispose(); this.geometry.dispose(); (this.water.material as T.Material).dispose(); this.look.dispose() }
}
/** Clears to numbers outside 0 to 1, which the ordinary clear colour cannot hold. */
function clear(gl: T.WebGLRenderer, open: number) { const g = gl.getContext() as WebGL2RenderingContext; gl.state.buffers.color.setMask(true); gl.state.buffers.depth.setMask(true); g.clearBufferfv(g.COLOR, 0, [open, 0, .3, 0]); g.clearBufferfv(g.DEPTH, 0, [1]) }

/** Reads the land, and the lamplight on it, from above anywhere in a shader. */
export const mapGlsl = /* glsl */`uniform sampler2D uMap, uPool; uniform vec3 uFrame; float bank(vec2 p) { vec2 q = (p - uFrame.xy) / uFrame.z * .5 + .5; return q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. ? ${MARGIN.toFixed(1)} : texture(uMap, q).r; }
vec3 poolAt(vec2 p) { return texture(uPool, (p - uFrame.xy) / uFrame.z * .5 + .5).rgb; }`

const groundGlsl = /* glsl */`
uniform sampler2D uField, uRipple; uniform mat4 uBack; uniform vec4 uBoat; uniform vec3 uLampAt, uDeep, uShallow, uSoil, uMoss, uSand, uReed, uFoot, uEdge; uniform float uLamp, uIslands; varying vec2 vUv;
${skyGlsl}${mapGlsl}
vec2 ripple(vec2 p) { return texture2D(uRipple, p).rg * 2. - 1.; }
void main() {
  vec4 q = uBack * vec4(vUv * 2. - 1., 1., 1.); vec3 ray = normalize(q.xyz / q.w - uEye);
  if (ray.y > -.0012) { gl_FragColor = vec4(sky(vec3(ray.x, max(ray.y, 0.), ray.z)), 1.); return; }
  float l = uEye.y / -ray.y; vec2 p = uEye.xz + ray.xz * l; vec4 f = texture2D(uField, vUv);
  float n1 = texture2D(uNoise, p * .019).r - .5, n2 = texture2D(uNoise, p * .083).g - .5, n3 = texture2D(uNoise, p * .31).b - .5;
  // Banks are never smooth, but a thin channel must not break.
  float d = f.x + (n1 * 1.5 + n2 * .9 + n3 * .28) * min(f.z * 1.1, .55) * (1. + uIslands * 2.), px = fwidth(d) + .012;
  vec3 view = -ray; float near = exp(-l * .03);

  // Land.
  float grain = texture2D(uNoise, p * .9).b, patches = smoothstep(.36, .64, texture2D(uNoise, p * .027 + .37).g);
  vec3 land = mix(uSoil, uMoss, patches) * (.55 + .9 * grain) * (.7 + .8 * (n2 + .5));
  float above = uAbove, clump = texture2D(uNoise, p * .11).b * .6 + texture2D(uNoise, p * .047 + .5).b * .4; land *= mix(1., .30 + .8 * smoothstep(.35, .75, clump), above); land += uEdge * .035 * above * smoothstep(.55, .8, clump);
  float beach = 1. - smoothstep(.02, .16 + .3 * (n2 + .5) + uIslands * .5, d); land = mix(land, uSand * (.72 + .5 * grain), beach * .85); land *= mix(.38, 1., smoothstep(-.02, .10, d));
  // Low light catches the side of the ground that faces it.
  float slope = texture2D(uNoise, p * .16).r - texture2D(uNoise, p * .16 - uSun.xz * .012).r; land *= 1. + clamp(slope * 9., -.6, 1.6) * near;
  land += uSunColour * uSand * .35 * max(uSun.y, .05);

  // Water: two shifts of the same ripples, carried along by the current, take turns.
  vec2 way = vec2(sin(f.y), -cos(f.y)) * (1. - uIslands); float t = uTime * .22, a = fract(t), b = fract(t + .5), k = abs(a * 2. - 1.);
  vec2 rough = mix(ripple(p * .17 - way * a * .26), ripple(p * .17 - way * b * .26 + .37), k) + .6 * mix(ripple(p * .43 - way * a * .5 + .1), ripple(p * .43 - way * b * .5 + .71), k) + uIslands * .5 * ripple(p * .09 + uTime * .006);
  vec2 off = p - uBoat.xy; float back = -dot(off, vec2(sin(uBoat.z), -cos(uBoat.z))), aside = abs(dot(off, vec2(cos(uBoat.z), sin(uBoat.z))));
  float wake = smoothstep(.16, 0., abs(aside - .22 - max(back, 0.) * .30)) * step(-.4, back) * exp(-max(back, 0.) * .32) * uBoat.w; rough += wake * vec2(.9, .5);
  vec3 n = normalize(vec3(rough.x * (.045 + .10 * near), 1., rough.y * (.045 + .10 * near))), r = reflect(ray, n); r.y = abs(r.y) + .004;
  float up = clamp(dot(view, n), 0., 1.), glass = mix(.18, 1., power(1. - up, 2.6)), depth = smoothstep(0., .9 + uIslands * 3.2, -d);
  vec3 body = mix(uShallow, uDeep, depth) * (1. + .5 * (n1 + n2)), mirror = sky(r);
  // Whatever grows on the far bank stands in the water upside down.
  vec2 on = normalize(r.xz); float rise = r.y / length(r.xz), hidden = 0.;
  for (int i = 0; i < 5; i++) { float s = .22 * pow(1.95, float(i)); float g = bank(p + on * s); hidden = max(hidden, smoothstep(.04, .5, g) * smoothstep(1., .35, rise * s / (.95 * (1. - uIslands * .6)))); }
  mirror = mix(mirror, mix(uFoot, uReed, .45) * 1.4 + air(vec3(r.x, .05, r.z)) * .05, hidden * .86);
  float glint = power(max(dot(r, uSun), 0.), 260.);
  vec3 water = mix(body, mirror, glass) + uSunColour * glint * 2.2 * (1. - hidden) + wake * air(vec3(ray.x, .3, ray.z)) * .30;
  // From high up the whole delta mirrors the bright sky; the road taken shines most.
  vec3 thread = (uMid * .50 + uLow * .34) * (.85 + .5 * n2 + .35 * rough.x), road = (uSunColour + uLow * .25) * (1.02 + .45 * rough.x + .35 * n2);
  water = mix(water, mix(thread, road, clamp(f.w, 0., 1.)), above * .92);
  float foam = smoothstep(.10, 0., abs(d + .05 + .05 * sin(uTime * .8 + n1 * 30.))) * uIslands; water = mix(water, vec3(.9), foam * .5);

  // The lamp on the boat.
  float lamp = uLamp / (1. + 1.6 * dot(p - uLampAt.xz, p - uLampAt.xz)); vec3 warm = vec3(1., .56, .20);
  water += warm * lamp * (.25 + .4 * max(rough.x + rough.y, 0.)); land += land * warm * lamp * 26.;
  vec3 pool = poolAt(p); water += pool * (.16 + .85 * max(rough.x * .6 + rough.y, 0.) + .22 * glass); land += (land * 34. + .015) * pool;
  vec3 c = mix(water, land, smoothstep(-px, px, d)); gl_FragColor = vec4(far(c, vec3(p.x, 0., p.y)), 1.);
}`
