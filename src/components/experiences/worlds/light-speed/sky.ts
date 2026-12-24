/**
 * The sky from a fast ship. Stars come from catalogues, the Milky Way from a map; both are moved, coloured and
 * brightened by the formulas in physics.ts, for every star and every point of the map.
 */
import * as T from 'three'
import { afterglow, glowOf, hue, TABLE, warmth } from './physics'
import { cabinGlsl, type CabinLight } from './lamplight'
import { eyeGlsl, type EyeUniforms } from './view'

/** The eye takes in a far wider range than a screen. Light is raised to this power, the same for every speed. */
const SQUEEZE = 0.72

export const skyUniforms = (same?: { uWarm: T.IUniform<T.Texture>; uBand: T.IUniform<T.Texture> }) => {
  if (same) return { ...loose(), uWarm: same.uWarm, uBand: same.uBand }
  const table = warmth(), half = new Uint16Array(table.length); table.forEach((v, i) => { half[i] = T.DataUtils.toHalfFloat(v) })
  const warm = new T.DataTexture(half, TABLE.size, 1, T.RGBAFormat, T.HalfFloatType); warm.minFilter = warm.magFilter = T.LinearFilter; warm.needsUpdate = true
  const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true
  return { ...loose(), uWarm: { value: warm as T.Texture }, uBand: { value: blank as T.Texture } }
}
const loose = () => ({
    /** From the sky's own axes (equator and pole) to the ship's. */
    uSky: { value: new T.Matrix3() },
    /** Direction of flight in the ship's axes. */
    uFly: { value: new T.Vector3(0, 0, -1) },
    /** e to the rapidity. */
    uGrow: { value: 1 },
    uGain: { value: 1 }, uPixel: { value: 1 }, uSun: { value: new T.Vector4(1, 0, 0, 0) }, uGlass: { value: 0 },
    /** The middle of the Galaxy ahead (1) or behind (-1): a glow instead of the map. */
    uSwarm: { value: 0 }, uHaze: { value: 1 }, uCrowd: { value: 0 },
    /** The rows of pixels this sky fills, from and to. */
    uRows: { value: new T.Vector2(0, 1e5) },
})
export type SkyUniforms = ReturnType<typeof skyUniforms>

const shared = /* glsl */`
uniform sampler2D uWarm; uniform mat3 uSky; uniform vec3 uFly; uniform float uGrow, uGain;
/** Colour in rgb, with sunlight as white; log2 of brightness in a. */
vec4 warmth(float kelvin) { return vec4(${hue(glowOf(5772)).map(v => (1 / v).toFixed(4)).join(', ')}, 1.) * textureLod(uWarm, vec2((log2(kelvin) * .30103 - ${TABLE.from.toFixed(1)}) / ${(TABLE.to - TABLE.from).toFixed(1)}, .5), 0.); }
`
const starVertex = /* glsl */`
attribute float aMag, aHeat; uniform float uPixel, uCrowd; varying vec3 vColour;
${eyeGlsl}${shared}
void main() {
  vec3 d = uSky * position, f = uFly, lo = d - f, hi = d + f; float b = dot(lo, lo) * .5, a = dot(hi, hi) * .5;
  float near = a * uGrow, far = b / uGrow, sum = near + far, shift = sum * .5; vec3 p = d - f * dot(d, f); float l = length(p);
  vec3 seen = f * ((near - far) / sum) + (l > 1e-6 ? p / l : vec3(0.)) * (2. * sqrt(a * b) / sum);
  float kelvin = 2000. * pow(25., aHeat); vec4 now = warmth(kelvin * shift);
  float stops = now.a - warmth(kelvin).a - 2. * log2(shift), power = exp2(clamp((stops - (aMag - 2.9) * 1.32877) * ${SQUEEZE.toFixed(2)}, -20., 6.));
  gl_Position = onScreen(seen);
  float size = clamp(1.5 + 1.15 * pow(power, .5), 1.5, 7.);
  gl_PointSize = size * uPixel; vColour = mix(vec3(1.), now.rgb, 1.1) * min(power * 2.1, 16.) * uGain;
  if (power < .012 || aMag > uCrowd) gl_Position = vec4(4., 4., 0., 1.);
}`
const starFragment = 'varying vec3 vColour; uniform vec2 uRows; void main() { if (gl_FragCoord.y < uRows.x || gl_FragCoord.y >= uRows.y) discard; float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(max(vColour, 0.) * exp(-r * r * 3.4) * step(r, 1.), 1.); }'

const skyFragment = (glass: boolean) => /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uBand; uniform vec4 uSun; uniform vec2 uRows; uniform float uHaze, uSwarm;
${eyeGlsl}${shared}${glass ? cabinGlsl + 'uniform float uGlass;' : ''}
void main() {
  if (gl_FragCoord.y < uRows.x || gl_FragCoord.y >= uRows.y) discard;
  vec3 s = rayAt(vUv), f = uFly, lo = s - f, hi = s + f; float b = dot(lo, lo) * .5, a = dot(hi, hi) * .5;
  float near = a / uGrow, far = b * uGrow, sum = near + far, shift = 2. / sum; vec3 p = s - f * dot(s, f); float l = length(p);
  vec3 d = (f * ((near - far) / sum) + (l > 1e-6 ? p / l : vec3(0.)) * (2. * sqrt(a * b) / sum)) * uSky;
  // One pixel covers more of the sky where it is squeezed, so read a coarser copy of the map.
  float wide = length(fwidth(s)) * shift, lod = clamp(log2(wide * ${(4096 / 2 / Math.PI).toFixed(1)}), 0., 9.);
  vec2 at = vec2(fract(.5 - atan(d.y, d.x) / 6.2831853), .5 + asin(clamp(d.z, -1., 1.)) / 3.14159265);
  vec3 band = textureLod(uBand, at, lod).rgb; band *= band; float light = dot(band, vec3(.3, .5, .2));
  // At rest the map keeps its own colours; the shift moves them as it would move those of a warm body.
  float kelvin = mix(4400., 7600., clamp(band.b / max(band.r, .002) - .45, 0., 1.)); vec4 now = warmth(kelvin * shift), then = warmth(kelvin);
  float power = exp2(clamp((now.a - then.a) * ${SQUEEZE.toFixed(2)}, -20., 9.)); vec3 own = mix(vec3(1.), band / max(light, .001), .6 * smoothstep(.0, .02, light));
  vec3 c = mix(vec3(1.), min(own * now.rgb / then.rgb, 6.), .92) * (pow(clamp(light, 0., 1.), 1.5) * .62 + .0020) * power * uHaze * uGain;
  if (uSwarm != 0.) c = mix(vec3(1.), warmth(4400. * shift).rgb, .8) * (.0006 + .0035 * exp(-2.2 * (1. - uSwarm * (near - far) / sum)) + .10 * exp(-26. * (1. - uSwarm * (near - far) / sum))) * power * uGain;
  // The afterglow of the Big Bang, once it has been shifted into light we can see.
  if (uSun.a > 0.) {
    float off = sqrt(2. * b), rays = 0.; vec2 q = vec2(dot(lo, uRight), dot(lo, uOver)); float turn = atan(q.y, q.x);
    rays = pow(abs(cos(turn * 3. + .3)), 90.) + .5 * pow(abs(cos(turn * 4. + 1.1)), 160.);
    float disc = smoothstep(1.6, .7, off / (.0022 + .0042 * uSun.a)), halo = .00006 * uSun.a * uSun.a / (off * off + .00005) + .012 * uSun.a * uSun.a * exp(-off * 5.);
    c += uSun.rgb * (disc * (2. + 90. * uSun.a) + halo * (1. + 3. * rays * uSun.a * exp(-off * 7.)) * 3.);
  }
${glass ? '  c += min(glassAt(s), vec3(.22, .20, .17)) * uGlass;' : ''}
  gl_FragColor = vec4(max(c, 0.), 1.);
}`

export class Sky {
  readonly group = new T.Group()
  readonly stars: T.Points
  private back: T.Mesh
  constructor(readonly u: SkyUniforms, eye: EyeUniforms, stars?: T.BufferGeometry, glass?: CabinLight) {
    const uniforms = { ...u, ...eye, ...glass }, plane = new T.BufferGeometry(); plane.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.back = new T.Mesh(plane, new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: skyFragment(!!glass), depthTest: false, depthWrite: false }))
    this.stars = new T.Points(stars ?? new T.BufferGeometry(), new T.ShaderMaterial({ uniforms, vertexShader: starVertex, fragmentShader: starFragment, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor }))
    this.stars.visible = !!stars; this.back.renderOrder = -9; this.stars.renderOrder = -8
    for (const o of [this.back, this.stars]) { o.frustumCulled = false; this.group.add(o) }
  }
  /** Six bytes a star, brightest first; see tools/pack_stars.py. */
  plant(data: Uint8Array) {
    const n = Math.floor(data.length / 6), at = new Float32Array(n * 3), mag = new Float32Array(n), heat = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const o = i * 6, ra = (data[o] * 256 + data[o + 1]) / 65535 * 2 * Math.PI, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - 0.5) * Math.PI
      at.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], i * 3); mag[i] = data[o + 4] / 255 * 10.5 - 1.5; heat[i] = data[o + 5] / 255
    }
    const g = this.stars.geometry; g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('aMag', new T.BufferAttribute(mag, 1)); g.setAttribute('aHeat', new T.BufferAttribute(heat, 1)); this.stars.visible = true
  }
  dispose() { for (const o of [this.back, this.stars]) { o.geometry.dispose(); (o.material as T.Material).dispose() } this.u.uWarm.value.dispose(); this.u.uBand.value.dispose() }
}

/** The glow of the Big Bang for the shader: its colour and, from 0 to 1, how blinding it is. Zero until it can be seen at all. */
const seen = new Map<number, [number, number, number, number]>()
export function emberAt(push: number): [number, number, number, number] {
  if (push < 5.4) return [1, 0.1, 0, 0]
  const step = 0.1, i = Math.floor(push / step), k = push / step - i
  const at = (n: number) => { let v = seen.get(n); if (!v) { const g = afterglow(n * step); v = [...g.hue, Math.max(0, Math.min(1, (3 - g.magnitude) / 27.5))]; seen.set(n, v) } return v }
  const a = at(i), b = at(i + 1); return [0, 1, 2, 3].map(j => a[j] + (b[j] - a[j]) * k) as [number, number, number, number]
}

/** Turns the sky so that the ship flies toward `to` (right ascension and declination, degrees), rolled by `roll` degrees. */
export function heading(ra: number, dec: number, roll: number, out: T.Matrix3) {
  const R = Math.PI / 180, dir = (a: number, d: number) => new T.Vector3(Math.cos(d * R) * Math.cos(a * R), Math.cos(d * R) * Math.sin(a * R), Math.sin(d * R))
  const f = dir(ra, dec), pole = new T.Vector3(0, 0, 1), right = new T.Vector3().crossVectors(f, pole).normalize(), over = new T.Vector3().crossVectors(right, f)
  const c = Math.cos(roll * R), s = Math.sin(roll * R), r = right.clone().multiplyScalar(c).addScaledVector(over, s), o = over.clone().multiplyScalar(c).addScaledVector(right, -s)
  return out.set(r.x, r.y, r.z, o.x, o.y, o.z, -f.x, -f.y, -f.z)
}
