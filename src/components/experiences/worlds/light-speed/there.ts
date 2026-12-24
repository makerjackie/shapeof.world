/** What is outside the window when the ship has stopped: the nearest star, a crowd of stars, another galaxy, or home. */
import * as T from 'three'
import { glowOf, headings, hue, type PlaceId } from './physics'
import { eyeGlsl, type EyeUniforms } from './view'

const RAD = Math.PI / 180, dir = (ra: number, dec: number) => new T.Vector3(Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD))
/** Half the width in the window. The nearest star: 0.154 of the Sun's radius, seen from two million kilometres. Earth: from about 28,000 km. */
const DWARF = 0.0536, EARTH = 0.226

const fragmentShader = /* glsl */`
precision highp float; varying vec2 vUv; uniform vec4 uBody; uniform float uEarth, uTurn; uniform vec3 uFrom, uHue; uniform sampler2D uDay, uClouds;
${eyeGlsl}
float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1)), f.x), f.y), f.z); }
void main() {
  vec3 s = rayAt(vUv), o = uBody.xyz; float m = dot(s, o), off = length(s - o), w = uBody.w, near = fwidth(off), cover = m > 0. ? smoothstep(w + near, w - near, off) : 0., size = 2. * sin(w * .5);
  vec3 n = normalize(s * (m - sqrt(max(m * m - 1. + sin(w) * sin(w), 0.))) - o), c = vec3(0.); float up = clamp(dot(n, -s), 0., 1.);
  if (uEarth > .5) {
    vec3 pole = normalize(vec3(.30, .92, .22)), e = normalize(cross(pole, vec3(0., 0., 1.))), g = cross(e, pole); float lon = atan(dot(n, e), dot(n, g)) + uTurn, lat = asin(clamp(dot(n, pole), -1., 1.)); vec2 at = vec2(lon / 6.2831853, lat / 3.14159265 + .5), dx = vec2(.0012), dy = vec2(0., .0012);
    vec3 day = textureGrad(uDay, at, dx * near * 900., dy * near * 900.).rgb; day *= day; float cloud = textureGrad(uClouds, at + vec2(.02, 0.), dx * near * 900., dy * near * 900.).r; float sun = dot(n, uFrom), lit = smoothstep(-.06, .25, sun) * max(sun + .05, 0.), sea = smoothstep(.02, .10, day.b - day.r * .9);
    c = mix(day * 1.25, vec3(.86, .90, .96), cloud * .88) * lit * 2.3 + pow(max(dot(normalize(uFrom - s), n), 0.), 60.) * sea * (1. - cloud) * vec3(1., .86, .66) * 1.5;
    float haze = pow(1. - up, 2.6); c = mix(c, vec3(.22, .50, 1.) * lit * 2.6, haze * .75) * cover;
    float out_ = max(off - w, 0.) / w; vec3 side = normalize(s - o * m); c += vec3(.20, .48, 1.) * exp(-out_ * 34.) * (1. - cover) * smoothstep(-.25, .6, dot(side, uFrom)) * step(0., m) * 1.6;
  } else if (m > 0.) {
    float mu = up, grain = noise(n * 60.) * .5 + noise(n * 24. + uTurn) * .5, spots = smoothstep(.52, .90, noise(n * 4.2 + 3.) * .7 + noise(n * 13.) * .3) * .5; c = uHue * (1. - .80 * (1. - mu)) * (.72 + .55 * grain) * (1. - spots) * vec3(1.25, .95, .72) * cover;
    float out_ = max(off - w, 0.) / w; c += uHue * (.55 * exp(-out_ * 6.) + .06 * exp(-out_ * .9)) * (1. - cover);
  }
  gl_FragColor = vec4(max(c, 0.), cover);
}`

/** A stand-in for the middle of the Galaxy: stars thrown at random round the centre, most of them old and orange, a few young and blue, seen from two light-years out. */
function crowd(n: number) {
  let seed = 20261224; const some = () => (seed = seed * 16807 % 2147483647) / 2147483647, bell = () => Math.sqrt(-2 * Math.log(some())) * Math.cos(6.2831853 * some())
  const [ra, dec] = headings.centre, eye = dir(ra, dec).multiplyScalar(-2.2), at = new Float32Array(n * 3), mag = new Float32Array(n), heat = new Float32Array(n), p = new T.Vector3(); let k = 0
  while (k < n) {
    const r = 0.06 * (240 ** some()), z = 2 * some() - 1, a = 6.2831853 * some(), kind = some(); p.set(Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z).multiplyScalar(r); if (some() > Math.min(1, r / 9)) continue
    const [m, t] = kind < 0.02 ? [-3.8 + bell(), 24000] : kind < 0.2 ? [-1.4 + 0.8 * bell(), 3700 + 300 * bell()] : kind < 0.62 ? [0.8 + 0.6 * bell(), 4600 + 250 * bell()] : [3.4 + bell(), 5900 + 500 * bell()]
    p.sub(eye); const d = p.length(), seen = m + 5 * Math.log10(d / 32.6) + 10.4; if (seen > 8.6) continue
    p.divideScalar(d).toArray(at, k * 3); mag[k] = Math.max(0.2, seen); heat[k] = Math.log(Math.max(2000, t) / 2000) / Math.log(25); k++
  }
  return cast(at, mag, heat)
}
function cast(at: Float32Array, mag: Float32Array, heat: Float32Array) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('aMag', new T.BufferAttribute(mag, 1)); g.setAttribute('aHeat', new T.BufferAttribute(heat, 1)); return g }
const warmthOf = (kelvin: number) => Math.log(kelvin / 2000) / Math.log(25)

/** The stars as seen from the end of the trip. */
export function starsAt(go: PlaceId, home: T.BufferGeometry, many: boolean): T.BufferGeometry {
  if (go === 'centre') return crowd(many ? 60000 : 26000)
  const at = (home.getAttribute('position').array as Float32Array).slice(), mag = (home.getAttribute('aMag').array as Float32Array).slice(), heat = (home.getAttribute('aHeat').array as Float32Array).slice(), last = mag.length - 1
  if (go === 'proxima') {
    // Alpha Centauri is only 0.2 light-years from here, and the Sun is one more star.
    const here = dir(headings.proxima[0], headings.proxima[1]).multiplyScalar(4.2465), pair = dir(219.9, -60.835).multiplyScalar(4.344).sub(here).normalize(), old = dir(219.9, -60.835), p = new T.Vector3(); let n = 0
    for (let i = 0; i < 40; i++) if (p.fromArray(at, i * 3).distanceTo(old) < 0.01) { pair.toArray(at, i * 3); at[i * 3] += n * 0.0004; mag[i] = n++ ? -1.4 : -1.5 }
    here.normalize().multiplyScalar(-1).toArray(at, last * 3); mag[last] = 0.4; heat[last] = warmthOf(5772)
  } else {
    // No star of ours would be there. The same number of stars, mirrored across the band, stands in for strangers.
    const pole = dir(192.859, 27.128), p = new T.Vector3(); for (let i = 0; i <= last; i++) { p.fromArray(at, i * 3); p.addScaledVector(pole, -2 * p.dot(pole)).toArray(at, i * 3) }
  }
  return cast(at, mag, heat)
}

/** The nearest star's disc, or Earth. */
export class Body {
  readonly mesh: T.Mesh
  readonly u = { uBody: { value: new T.Vector4(0, 0, -1, 0.1) }, uEarth: { value: 0 }, uTurn: { value: 0 }, uFrom: { value: new T.Vector3(-0.72, 0.30, 0.62).normalize() }, uHue: { value: new T.Vector3(...hue(glowOf(2990))) }, uDay: { value: null as T.Texture | null }, uClouds: { value: null as T.Texture | null } }
  private asked = false
  constructor(eye: EyeUniforms) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...this.u, ...eye }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -7; this.mesh.visible = false
  }
  /** Earth's maps are fetched when the ship turns for home. */
  fetch(maps: { day: string; clouds: string }) {
    if (this.asked) return; this.asked = true; const loader = new T.TextureLoader()
    for (const [k, url] of [['uDay', maps.day], ['uClouds', maps.clouds]] as const) void loader.loadAsync(url).then(t => { t.wrapS = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; this.u[k].value = t }).catch(() => {})
  }
  /** `ahead` is the way the ship flew. */
  put(what: 'dwarf' | 'earth' | null, ahead: T.Vector3, seconds: number) {
    this.mesh.visible = what === 'dwarf' || (what === 'earth' && !!this.u.uDay.value && !!this.u.uClouds.value); if (!what) return
    const right = new T.Vector3().crossVectors(ahead, new T.Vector3(0, 1, 0)).normalize(), o = new T.Vector3().copy(ahead).addScaledVector(right, what === 'earth' ? 0.03 : 0).add(new T.Vector3(0, what === 'earth' ? 0.07 : 0.09, 0)).normalize()
    this.u.uBody.value.set(o.x, o.y, o.z, what === 'earth' ? EARTH : DWARF); this.u.uEarth.value = what === 'earth' ? 1 : 0; this.u.uTurn.value = 2.0 + seconds * (what === 'earth' ? 0.004 : 0.05)
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.u.uDay.value?.dispose(); this.u.uClouds.value?.dispose() }
}
