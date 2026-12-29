/** Seen from space: suns, planets, the paths they leave. Used for the view from above, for two worlds at once, for a crowd of planets and for the perfect dances. */
import * as T from 'three'
import { suns } from './course'
import { starColour } from './colour'
import type { Moment, Vec } from './moment'
import { Fill, adding } from './stage'

export type Colour = readonly [number, number, number]
const hot = suns.map(s => starColour(s.heat)), top = (c: Colour): Colour => { const m = Math.max(...c); return [c[0] / m, c[1] / m, c[2] / m] }
/** Colours of the three suns on their paths, a little stronger than the light itself, so the lines can be told apart. */
export const pathColours: Colour[] = [[1, 0.9, 0.72], [1, 0.56, 0.16], [1, 0.2, 0.1]]
export const planetColour: Colour = [0.35, 0.72, 1]
const POINTS = 4096

/** A glowing line through many points; each point carries its own strength. */
class Ribbon {
  readonly data = new Float32Array(POINTS * 4)
  readonly mesh: T.Mesh
  private buffer = new T.InstancedInterleavedBuffer(this.data, 4, 1)
  private geometry = new T.InstancedBufferGeometry()
  readonly material: T.ShaderMaterial
  constructor(size: { value: T.Vector2 }) {
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3)); this.geometry.setIndex([0, 1, 2, 1, 3, 2])
    this.geometry.setAttribute('from', new T.InterleavedBufferAttribute(this.buffer, 4, 0)); this.geometry.setAttribute('to', new T.InterleavedBufferAttribute(this.buffer, 4, 4))
    this.material = new T.ShaderMaterial({
      transparent: true, depthTest: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      uniforms: { uSize: size, uColour: { value: new T.Vector3(1, 1, 1) }, uWidth: { value: 5 } },
      vertexShader: `attribute vec4 from, to; uniform vec2 uSize; uniform float uWidth; varying float vSide, vStrong;
void main() { vec4 a = projectionMatrix * viewMatrix * vec4(from.xyz, 1.), b = projectionMatrix * viewMatrix * vec4(to.xyz, 1.); vStrong = mix(from.w, to.w, position.x); vSide = position.y;
  if (a.w < 1e-7 || b.w < 1e-7 || from.w < 0. || to.w < 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 way = (b.xy / b.w - a.xy / a.w) * uSize; float l = length(way); way = l > 1e-4 ? way / l : vec2(1., 0.); vec4 p = position.x < .5 ? a : b;
  p.xy += (vec2(-way.y, way.x) * position.y + way * (position.x * 2. - 1.) * .35) * uWidth / uSize * p.w; gl_Position = p; }`,
      fragmentShader: 'uniform vec3 uColour; varying float vSide, vStrong; void main() { float x = abs(vSide), core = exp(-x * x * 22.) + .11 * (1. - x) * (1. - x); gl_FragColor = vec4(uColour * core * max(vStrong, 0.), 1.); }',
    })
    this.mesh = new T.Mesh(this.geometry, this.material); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1
  }
  show(count: number, colour: Colour, width: number, strong = 1) {
    this.geometry.instanceCount = Math.max(0, Math.min(POINTS, count) - 1); this.mesh.visible = count > 1; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, count * 4); this.buffer.needsUpdate = true
    this.material.uniforms.uColour.value.set(...colour).multiplyScalar(strong); this.material.uniforms.uWidth.value = width
  }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

const quad = () => new T.PlaneGeometry(2, 2)
const facing = 'varying vec2 vAt; uniform float uReach; void main() { vAt = position.xy * uReach; vec4 p = viewMatrix * vec4(modelMatrix[3].xyz, 1.); p.xy += position.xy * uReach * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }'
const noise = `float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1., 0., 0.)), f.x), mix(hash(i + vec3(0., 1., 0.)), hash(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hash(i + vec3(0., 0., 1.)), hash(i + vec3(1., 0., 1.)), f.x), mix(hash(i + vec3(0., 1., 1.)), hash(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float cloudy(vec3 p) { return noise(p) * .5 + noise(p * 2.1 + 3.) * .27 + noise(p * 4.3 + 7.) * .15 + noise(p * 8.9 + 1.) * .08; }`

class Globe {
  readonly disc: T.Mesh
  readonly halo: T.Mesh
  readonly uniforms = { uReach: { value: 1.04 }, uColour: { value: new T.Vector3(1, 1, 1) }, uTime: { value: 0 }, uBright: { value: 1 } }
  readonly haloUniforms = { uReach: { value: 9 }, uColour: { value: new T.Vector3(1, 1, 1) }, uBright: { value: 1 } }
  constructor(shape: T.BufferGeometry) {
    this.disc = new T.Mesh(shape, new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, vertexShader: facing, fragmentShader: `${noise} varying vec2 vAt; uniform vec3 uColour; uniform float uTime, uBright;
void main() { float r = length(vAt), soft = fwidth(r); if (r > 1. + soft) discard; float z = sqrt(max(0., 1. - r * r)); vec3 p = vec3(vAt, z); float turn = uTime * .05; p.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p.xz;
  float grain = cloudy(p * 9. + uTime * .06), spots = smoothstep(.62, .75, noise(p * 2.6 + 5.)); vec3 c = mix(uColour * vec3(1., .72, .5), uColour + .12, .35 + .65 * z) * (.55 + .9 * grain) * (1. - spots * .35);
  gl_FragColor = vec4(c * 3.4 * uBright, 1. - smoothstep(1. - soft, 1. + soft, r)); }` }))
    this.halo = new T.Mesh(shape, new T.ShaderMaterial({ ...adding, depthTest: true, depthWrite: false, uniforms: this.haloUniforms, vertexShader: facing, fragmentShader: `varying vec2 vAt; uniform vec3 uColour; uniform float uReach, uBright; void main() { float r = length(vAt), edge = 1. - smoothstep(uReach * .4, uReach, r), x = max(r, .92); gl_FragColor = vec4(uColour * uBright * edge * (.5 / (x * x * x) + .055 / x), 1. - smoothstep(uReach - .01, uReach, r)); }` }))
    this.disc.frustumCulled = this.halo.frustumCulled = false; this.disc.renderOrder = 3; this.halo.renderOrder = 2
  }
  place(at: Vec, radius: number, colour: Colour, seconds: number, bright = 1) {
    for (const m of [this.disc, this.halo]) { m.visible = radius > 0 && bright > 0.001; m.position.set(...at); m.scale.setScalar(Math.max(radius, 1e-9)); m.updateMatrixWorld() }
    this.uniforms.uColour.value.set(...colour); this.haloUniforms.uColour.value.set(...colour); this.uniforms.uTime.value = seconds; this.uniforms.uBright.value = bright; this.haloUniforms.uBright.value = bright
  }
  dispose() { (this.disc.material as T.Material).dispose(); (this.halo.material as T.Material).dispose() }
}

export class Space {
  /** z points up out of the plane the suns started near. */
  readonly camera = new T.PerspectiveCamera(42, 1.6, 0.001, 4000)
  readonly ribbons: Ribbon[]
  readonly globes: Globe[]
  readonly crowd: { at: Float32Array; look: Float32Array; points: T.Points; geometry: T.BufferGeometry }
  private scene = new T.Scene()
  private size = { value: new T.Vector2(1, 1) }
  private shape = quad()
  private planet: T.Mesh
  private planetUniforms = { uReach: { value: 1.35 }, uWay: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] }, uLight: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] }, uTurn: { value: new T.Matrix3() }, uView: { value: new T.Matrix3() }, uState: { value: new T.Vector2() }, uShown: { value: 1 } }
  private disc: T.Mesh
  private discUniforms = { uShown: { value: 0 } }
  private band: Fill
  private stars: T.Points
  private starUniforms = { uPixel: { value: 1 }, uShown: { value: 1 } }

  constructor(crowd = 2800) {
    this.camera.up.set(0, 0, 1)
    this.ribbons = Array.from({ length: 11 }, () => new Ribbon(this.size)); this.globes = Array.from({ length: 6 }, () => new Globe(this.shape))
    for (const r of this.ribbons) this.scene.add(r.mesh); for (const g of this.globes) this.scene.add(g.halo, g.disc)
    this.planet = new T.Mesh(this.shape, new T.ShaderMaterial({ uniforms: this.planetUniforms, transparent: true, vertexShader: facing, fragmentShader: `${noise} varying vec2 vAt; uniform vec3 uWay[3], uLight[3]; uniform mat3 uTurn, uView; uniform vec2 uState; uniform float uShown;
void main() {
  float r = length(vAt), soft = fwidth(r); vec3 sum = vec3(0.);
  if (r < 1. + soft) {
    vec3 n = uView * vec3(vAt, sqrt(max(0., 1. - r * r))), p = n * uTurn; float land = cloudy(p * 2.3 + vec3(1.7, 0., 4.)), fine = cloudy(p * 9.), cloud = smoothstep(.5, .72, cloudy(p * vec3(3.4, 3.4, 6.) + 11.) + (fine - .5) * .3) * (1. - uState.y * .7);
    vec3 skin = mix(vec3(.02, .07, .12), mix(vec3(.36, .25, .16), vec3(.5, .4, .28), fine), smoothstep(.47, .51, land + uState.y * .12)); skin = mix(skin, vec3(.8, .84, .9), clamp(smoothstep(.78, .92, abs(p.z) + (fine - .5) * .2 + uState.x * .75), 0., 1.)); skin = mix(skin, vec3(.85), cloud * .85);
    float rim = pow(r, 6.); for (int k = 0; k < 3; k++) { float c = dot(n, uWay[k]); sum += uLight[k] * (skin * max(0., c) + vec3(.16, .3, .55) * rim * smoothstep(-.18, .5, c) * .9); }
    sum += skin * .03;
  }
  // The thin air shows as a bright rim on the lit side.
  float out_ = max(0., r - 1.); if (r > 1. - soft) { vec3 n = uView * vec3(vAt / r, 0.); for (int k = 0; k < 3; k++) sum = mix(sum, vec3(0.), smoothstep(1. - soft, 1. + soft, r)) + uLight[k] * vec3(.2, .36, .62) * exp(-out_ * 42.) * smoothstep(-.25, .5, dot(n, uWay[k])) * .34; }
  float solid = 1. - smoothstep(1. - soft, 1. + soft, r); if (solid + exp(-out_ * 42.) < .01) discard; gl_FragColor = vec4(sum * uShown, max(solid, exp(-out_ * 42.) * .5) * uShown);
}` })); this.planet.frustumCulled = false; this.planet.renderOrder = 4; this.scene.add(this.planet)
    // The horizon of someone standing on the planet: what is above this disc is in their sky.
    this.disc = new T.Mesh(new T.RingGeometry(0.02, 1, 96, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: this.discUniforms, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vAt; uniform float uShown; void main() { float r = length(vAt); gl_FragColor = vec4(vec3(.42, .7, 1.), uShown * (.1 * (1. - r) + .42 * smoothstep(fwidth(r) * 2.2, 0., 1. - r) + .02)); }' }))
    this.disc.frustumCulled = false; this.disc.renderOrder = 2; this.scene.add(this.disc)
    const at = new Float32Array(crowd * 3), look = new Float32Array(crowd * 4), geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage)); geometry.setAttribute('look', new T.BufferAttribute(look, 4).setUsage(T.DynamicDrawUsage)); geometry.setDrawRange(0, 0)
    const points = new T.Points(geometry, new T.ShaderMaterial({ ...adding, depthTest: true, depthWrite: false, uniforms: this.starUniforms, vertexShader: 'attribute vec4 look; varying vec3 vLight; uniform float uPixel; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = look.w * uPixel; vLight = look.rgb; }', fragmentShader: 'varying vec3 vLight; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vLight * (exp(-r * r * 9.) + .12 * (1. - r)) * step(r, 1.), 1.); }' }))
    points.frustumCulled = false; points.renderOrder = 5; this.scene.add(points); this.crowd = { at, look, points, geometry }
    this.stars = sky(this.starUniforms); this.scene.add(this.stars)
    this.band = new Fill(`${noise} varying vec2 vUv; uniform mat4 uRay; uniform float uShown; void main() { vec4 q = uRay * vec4(vUv * 2. - 1., 1., 1.); vec3 s = normalize(q.xyz); float band = exp(-pow(dot(s, normalize(vec3(.62, -.31, .72))) * 5.5, 2.)), f = cloudy(s * 7.); gl_FragColor = vec4(vec3(.62, .66, .8) * (band * smoothstep(.25, .8, f) * .03 + .0016) * uShown, 1.); }`, { uRay: { value: new T.Matrix4() }, uShown: this.starUniforms.uShown }, adding)
  }

  /** Everything is hidden until it is asked for again this frame. */
  clear() { for (const r of this.ribbons) r.mesh.visible = false; for (const g of this.globes) g.disc.visible = g.halo.visible = false; this.planet.visible = this.disc.visible = false; this.crowd.geometry.setDrawRange(0, 0) }

  /** The planet, lit by the same suns that stand in its sky. `radius` as drawn, AU. */
  showPlanet(m: Moment, radius: number, state: { frost: number; dry: number }, shown = 1) {
    const u = this.planetUniforms, at = m.places[3]; this.planet.visible = shown > 0; this.planet.position.set(...at); this.planet.scale.setScalar(radius); this.planet.updateMatrixWorld()
    const total = Math.max(0.05, m.light), gain = 1.5 / total ** 0.75; m.suns.forEach((s, k) => { u.uWay.value[k].set(...s.space); u.uLight.value[k].set(...hot[k]).multiplyScalar((s.light / 1361) * gain) })
    // Columns: two directions on the equator that turn with the ground, and the axis.
    const { up, north } = m.frame, lat = Math.asin(T.MathUtils.clamp(this.sine, -1, 1)), c = Math.cos(lat), s = Math.sin(lat), axis = up.map((v, i) => v * s + north[i] * c), out = up.map((v, i) => v * c - north[i] * s), side = m.frame.east
    u.uTurn.value.set(out[0], side[0], axis[0], out[1], side[1], axis[1], out[2], side[2], axis[2]); u.uState.value.set(state.frost, state.dry); u.uShown.value = shown
  }
  /** Sine of the latitude of the place we stand on. */
  sine = 0.9
  /** The horizon disc at the planet, `size` in AU. */
  showHorizon(m: Moment, size: number, shown: number, foot: number) {
    const { up } = m.frame, at = m.places[3]; this.disc.visible = shown > 0.01; this.disc.position.set(at[0] + up[0] * foot, at[1] + up[1] * foot, at[2] + up[2] * foot); this.disc.scale.setScalar(size); this.disc.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...up)); this.disc.updateMatrixWorld(); this.discUniforms.uShown.value = shown
  }

  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, width: number, height: number, stars = 1) {
    const { camera } = this; this.size.value.set(width, height); this.starUniforms.uPixel.value = Math.max(1, height / 900); this.starUniforms.uShown.value = stars; camera.updateMatrixWorld(); camera.updateProjectionMatrix()
    const turnOnly = new T.Matrix4().extractRotation(camera.matrixWorldInverse), u = this.planetUniforms.uView.value; u.setFromMatrix4(camera.matrixWorld)
    this.band.material.uniforms.uRay.value.copy(camera.projectionMatrix).multiply(turnOnly).invert()
    gl.setRenderTarget(target); if (stars > 0) this.band.draw(gl); gl.render(this.scene, camera)
  }
  private closeCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 3)
  private closeScene = new T.Scene()
  private closeStar?: Globe
  /** A second exposure of the same procedural disc in a small square.
   * Scissor the halo too, and restore the main viewport before bloom. */
  drawProxima(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, box: { x: number; y: number; w: number; h: number }, seconds: number) {
    if (!this.closeStar) {
      this.closeStar = new Globe(this.shape)
      this.closeStar.haloUniforms.uReach.value = 1 / 0.66
      // In the inset the circular halo masks any orbit that passes behind it.
      const halo = this.closeStar.halo.material as T.ShaderMaterial
      halo.blending = T.NormalBlending
      this.closeScene.add(this.closeStar.disc, this.closeStar.halo)
    }
    this.closeStar.place([0, 0, -1], 0.66, [1, 0.125, 0.035], seconds, 0.42)
    target.viewport.set(box.x, box.y, box.w, box.h)
    target.scissor.copy(target.viewport)
    target.scissorTest = true
    gl.setRenderTarget(target)
    gl.clearDepth()
    gl.render(this.closeScene, this.closeCamera)
    target.scissorTest = false
    target.viewport.set(0, 0, target.width, target.height)
  }

  /** Where a place in space is on the picture: 0 to 1 from the left and from the top, and whether it is in front. */
  onScreen(p: Vec, out = new T.Vector3()) { out.set(...p).project(this.camera); return { x: (out.x + 1) / 2, y: (1 - out.y) / 2, seen: out.z < 1 && Math.abs(out.x) < 1.05 && Math.abs(out.y) < 1.05 } }
  dispose() { this.closeStar?.dispose(); this.ribbons.forEach(r => r.dispose()); this.globes.forEach(g => g.dispose()); this.shape.dispose(); (this.planet.material as T.Material).dispose(); this.disc.geometry.dispose(); (this.disc.material as T.Material).dispose(); this.crowd.geometry.dispose(); (this.crowd.points.material as T.Material).dispose(); this.stars.geometry.dispose(); (this.stars.material as T.Material).dispose(); this.band.dispose() }
}
export const sunColours: Colour[] = hot.map(top).map(([r, g, b]) => [r, g * g, b * b])

/** The same made-up stars as in the night sky on the ground. */
export function starShape(n = 3600) {
  let s = 77; const roll = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const at = new Float32Array(n * 3), look = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { const y = roll() * 2 - 1, a = roll() * Math.PI * 2, c = Math.sqrt(1 - y * y); at.set([Math.cos(a) * c, y, Math.sin(a) * c], i * 3); look.set([Math.min(9, 0.16 / (roll() * 0.998 + 0.002) ** 0.62), roll()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('look', new T.BufferAttribute(look, 2)); return g
}
function sky(uniforms: Record<string, T.IUniform>) {
  const p = new T.Points(starShape(), new T.ShaderMaterial({ ...adding, depthTest: false, depthWrite: false, uniforms, vertexShader: 'attribute vec2 look; varying vec3 vLight; uniform float uPixel, uShown; void main() { gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; gl_PointSize = uPixel * 2. * (1.25 + .55 * sqrt(look.x)); vLight = mix(vec3(1., .72, .5), vec3(.7, .82, 1.), look.y) * look.x * .8 * uShown; }', fragmentShader: 'varying vec3 vLight; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vLight * exp(-r * r * 5.) * step(r, 1.), 1.); }' }))
  p.frustumCulled = false; p.renderOrder = 0; return p
}
