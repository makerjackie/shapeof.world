/** The record on the screen: every photon that has landed, drawn as one dot into a picture the bench wears as its screen. */
import * as T from 'three'
import { clamp, colourOf, dice, Draw, HALF_TALL, HALF_WIDE, heightAt, SEATS, type Slits } from './optics'
import { adding, lightTarget } from './stage'

/** Marks for the two ways a photon can take, wherever the ways are told apart. */
export const WAYS = [new T.Color(0.12, 0.86, 0.78), new T.Color(1, 0.5, 0.12)] as const
const FRESH = 96

export class Exposure {
  /** Where each photon lands, in millimetres on the screen. */
  readonly x = new Float32Array(SEATS)
  readonly y = new Float32Array(SEATS)
  /** Which slit the detector names: 0 left, 1 right. */
  readonly way = new Uint8Array(SEATS)
  readonly target: T.WebGLRenderTarget
  /** Photons on the screen now. */
  landed = 0
  private even = new Float32Array(SEATS)
  private draw = new Draw()
  private spots = new T.BufferGeometry()
  private place: T.BufferAttribute
  private side: T.BufferAttribute
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-HALF_WIDE, HALF_WIDE, HALF_TALL, -HALF_TALL, -1, 1)
  private spot: T.ShaderMaterial
  private stale = true
  private born = new Float32Array(FRESH).fill(-99)
  private seat = 0
  readonly flashes: T.Points
  private flashPlace: T.BufferAttribute
  private flashLook: T.BufferAttribute
  private flash: T.ShaderMaterial

  constructor(width: number) {
    this.target = lightTarget(width, Math.round((width * HALF_TALL) / HALF_WIDE), { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 8 })
    this.place = new T.BufferAttribute(new Float32Array(SEATS * 3), 3); this.place.setUsage(T.DynamicDrawUsage)
    this.side = new T.BufferAttribute(this.way, 1); this.spots.setAttribute('position', this.place); this.spots.setAttribute('way', this.side)
    this.spot = new T.ShaderMaterial({ ...adding, depthTest: false, uniforms: { uSize: { value: 4 } }, vertexShader: /* glsl */`attribute float way; uniform float uSize; varying vec3 vPut; varying float vHalf;
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0., 1.); float s = uSize * (.8 + .4 * position.z); gl_PointSize = ceil(s * 3.2) + 1.; vHalf = gl_PointSize / s; vPut = vec3(1. - way, way, 1.) * (.7 + .6 * fract(position.z * 7.31)); }`, fragmentShader: /* glsl */`varying vec3 vPut; varying float vHalf; void main() { vec2 p = (gl_PointCoord - .5) * vHalf; float g = exp(-dot(p, p) * 2.); if (g < .01) discard; gl_FragColor = vec4(vPut * g, 1.); }` })
    const points = new T.Points(this.spots, this.spot); points.frustumCulled = false; this.scene.add(points)

    const g = new T.BufferGeometry(); this.flashPlace = new T.BufferAttribute(new Float32Array(FRESH * 3), 3); this.flashLook = new T.BufferAttribute(new Float32Array(FRESH * 2).fill(-99), 2); g.setAttribute('position', this.flashPlace); g.setAttribute('look', this.flashLook)
    // Drawn 3 units nearer the eye along the line of sight, so that a slanted screen does not cut a landing dot in half.
    this.flash = new T.ShaderMaterial({ ...adding, uniforms: { uNow: { value: 0 }, uTint: { value: new T.Color() }, uLeft: { value: WAYS[0] }, uRight: { value: WAYS[1] }, uMarked: { value: 0 }, uScale: { value: 1 }, uCalm: { value: 1 } }, vertexShader: /* glsl */`attribute vec2 look; uniform float uNow, uScale, uCalm, uMarked; uniform vec3 uTint, uLeft, uRight; varying float vAge; varying vec3 vTint;
void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * vec4(p.xyz * (1. - 3. / max(6., -p.z)), 1.); vAge = max(0., uNow - look.x); if (look.x < 0. || vAge > 1.6) gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = clamp(uScale * mix(.85, 5.2, uCalm) / max(1., -p.z), 3., 420.); vTint = mix(uTint, mix(uLeft, uRight, look.y), uMarked); }`, fragmentShader: /* glsl */`varying float vAge; varying vec3 vTint; uniform float uCalm;
void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float edge = 1. - smoothstep(.7, 1., r), on = exp(-vAge * mix(9., 4.2, uCalm));
  float core = exp(-r * r * mix(6., 150., uCalm)) * mix(3.2, 9., uCalm), halo = exp(-r * r * mix(4., 16., uCalm)) * mix(.5, .5, uCalm);
  float ring = exp(-pow(clamp(abs(r - (1. - exp(-vAge * 3.4)) * .8) * 26., 0., 9.), 2.)) * exp(-vAge * 3.8) * .55 * uCalm;
  gl_FragColor = vec4((vTint * (halo + ring) + mix(vTint, vec3(1.), .62) * core) * on * edge, 1.); }` })
    this.flashes = new T.Points(g, this.flash); this.flashes.frustumCulled = false; this.flashes.renderOrder = 6
  }

  /** New photons, none of them landed yet. */
  renew(slits: Slits, seed: number) {
    const roll = dice(seed), p = this.place.array as Float32Array
    for (let i = 0; i < SEATS; i++) { this.even[i] = roll(); this.y[i] = heightAt(roll()); this.way[i] = roll() < 0.5 ? 0 : 1; p[i * 3 + 1] = this.y[i]; p[i * 3 + 2] = roll() }
    this.side.needsUpdate = true; this.landed = 0; this.born.fill(-99); (this.flashLook.array as Float32Array).fill(-99); this.flashLook.needsUpdate = true; this.arrange(slits)
  }
  /** The same rolls of the dice behind other slits: each photon goes where it would have gone. */
  arrange(slits: Slits) {
    this.draw.set(slits); const p = this.place.array as Float32Array
    for (let i = 0; i < SEATS; i++) p[i * 3] = this.x[i] = this.draw.at(this.even[i])
    this.place.needsUpdate = true; this.stale = true
  }
  /** Lets photons land until `count` have; returns how many are new. */
  land(count: number, now: number) {
    const to = Math.min(SEATS, Math.floor(count)), from = this.landed; if (to === from) return 0
    this.landed = to; this.stale = true
    if (to < from) { this.born.fill(-99); for (let i = 0; i < FRESH; i++) this.flashLook.setX(i, -99); this.flashLook.needsUpdate = true; return 0 }
    const show = Math.min(to - from, 14)
    for (let i = to - show; i < to; i++) { const s = this.seat = (this.seat + 1) % FRESH; this.flashPlace.setXYZ(s, this.x[i], this.y[i], 0); this.flashLook.setXY(s, now - ((to - 1 - i) / show) * 0.016, this.way[i]) }
    this.flashPlace.needsUpdate = true; this.flashLook.needsUpdate = true
    return to - from
  }
  count(low: number, high: number, upTo = this.landed) { let n = 0; for (let i = 0; i < upTo; i++) if (this.x[i] >= low && this.x[i] < high) n++; return n }
  paint(gl: T.WebGLRenderer) {
    if (!this.stale) return; this.stale = false
    // Few dots are drawn large so that each can be seen; a crowd is drawn fine, like the grain of a photograph.
    this.spot.uniforms.uSize.value = (this.target.width / 2048) * (1.6 + 9 * Math.pow(1 / (1 + this.landed / 260), 0.5))
    this.spots.setDrawRange(0, this.landed); gl.setRenderTarget(this.target); gl.setClearColor(0, 1); gl.clear(); gl.render(this.scene, this.camera)
  }
  /** `calm` is 1 while photons come one by one and 0 when they pour in: a slow one gets a ring of light. */
  light(now: number, wavelength: number, marked: number, calm: number, pixels: number) {
    const u = this.flash.uniforms, c = colourOf(wavelength); u.uNow.value = now; u.uTint.value.setRGB(...c); u.uMarked.value = marked; u.uCalm.value = clamp(calm); u.uScale.value = pixels
  }
  dispose() { this.target.dispose(); this.spots.dispose(); this.spot.dispose(); this.flashes.geometry.dispose(); this.flash.dispose() }
}
