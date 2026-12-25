/** From the globe to the nearest stars. Here almost everything is empty, so it is drawn live: light, dust, the paths of the planets, and points. */
import * as T from 'three'
import { hill, smooth } from './axis'
import { AU, FAR, moon, PARSEC, path, planet, planetPath, POLE, random, VOYAGER, type Vec } from './sky'
import { adding, Fill, over, Single } from './stage'
import smallDay from './art/earth-day-small.webp?url&no-inline'
import smallMore from './art/earth-more-small.webp?url&no-inline'

const EARTH = planet('earth'), SUN: Vec = [-EARTH[0], -EARTH[1], -EARTH[2]], MOON = moon(), EARTH_RADIUS = 6.371e6
export const sunAt: Vec = SUN.map(v => v * AU) as Vec, moonAt = MOON
/** In the picture, from us, in metres. */
export const planetAt = (name: string): Vec => { const p = planet(name); return [(p[0] + SUN[0]) * AU, (p[1] + SUN[1]) * AU, (p[2] + SUN[2]) * AU] }
export const farAt = (name: string): Vec => { const p = path(FAR[name], 1)[0]; return [(p[0] + SUN[0]) * AU, (p[1] + SUN[1]) * AU, (p[2] + SUN[2]) * AU] }
export const voyagerAt: Vec = VOYAGER.map((v, i) => (v + SUN[i]) * AU) as Vec

type Look = { x: number; f: number; ax: number; ay: number; px: number; tilt: readonly [number, number]; time: number; calm: boolean }
type Dot = { p: Vec; c: Vec; size: number; glow: number }

const DOTS = /* glsl */`in vec3 position; in vec3 aColour; in vec2 aLook; uniform vec3 uShift; uniform vec2 uReach, uTilt; uniform float uScale, uPx, uGlow, uTime, uTwinkle; out vec3 vColour; out float vPx;
void main() { vec3 p = position + uShift; vec2 s = (p.xy + uTilt * p.z) * uScale; gl_Position = vec4(s / uReach, 0., 1.); float w = 1. - uTwinkle * (.5 + .5 * sin(uTime * (1. + aLook.y) + aLook.y * 91.)); vColour = aColour * uGlow * w; vPx = aLook.x * uPx; gl_PointSize = max(vPx * 5., 3.); }`
const GLOW = /* glsl */`precision highp float; in vec3 vColour; in float vPx; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d * d * 18.) + .10 * exp(-d * d * 4.) * (1. - d); if (d > 1.) discard; o = vec4(vColour * a, 0.); }`

/** Loose points of light. */
class Dots {
  private single: Single; readonly u: Record<string, T.IUniform>
  constructor(dots: Dot[], private unit: number, private shift: Vec = [0, 0, 0], private twinkle = 0) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(dots.flatMap(d => d.p)), 3)); g.setAttribute('aColour', new T.BufferAttribute(new Float32Array(dots.flatMap(d => d.c.map(v => v * d.glow))), 3)); g.setAttribute('aLook', new T.BufferAttribute(new Float32Array(dots.flatMap((d, i) => [d.size, (i * 0.618) % 1])), 2))
    const m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...adding, vertexShader: DOTS, fragmentShader: GLOW, uniforms: { uShift: { value: new T.Vector3() }, uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uScale: { value: 1 }, uPx: { value: 1 }, uGlow: { value: 1 }, uTime: { value: 0 }, uTwinkle: { value: 0 } } }); this.u = m.uniforms; this.single = new Single(new T.Points(g, m))
  }
  draw(gl: T.WebGLRenderer, l: Look, glow: number, unit = this.unit) { if (glow < 0.003) return; const u = this.u; u.uShift.value.set(...this.shift); u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uScale.value = (2 * unit) / l.f; u.uPx.value = l.px; u.uGlow.value = glow; u.uTime.value = l.time; u.uTwinkle.value = l.calm ? 0 : this.twinkle; this.single.draw(gl) }
  dispose() { this.single.dispose() }
}

type Trail = { points: Vec[]; c: Vec; wide: number; keep: number }
/** Paths, bright where the thing is now and fading along the way it came. */
class Trails {
  private single: Single; private u: Record<string, T.IUniform>
  constructor(trails: Trail[], private unit: number) {
    const a: number[] = [], b: number[] = [], t: number[] = [], c: number[] = []
    for (const q of trails) { const n = q.points.length - 1; for (let i = 0; i < n; i++) { a.push(...q.points[i]); b.push(...q.points[i + 1]); t.push(i / n, (i + 1) / n, q.wide, q.keep); c.push(...q.c) } }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); const add = (name: string, v: number[], n: number) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(v), n)); add('aA', a, 3); add('aB', b, 3); add('aT', t, 4); add('aC', c, 3); g.instanceCount = t.length / 4
    const m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...adding, uniforms: { uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uHalf: { value: new T.Vector2() }, uScale: { value: 1 }, uPx: { value: 1 }, uGlow: { value: 1 } },
      vertexShader: /* glsl */`in vec3 position; in vec3 aA, aB, aC; in vec4 aT; uniform vec2 uReach, uTilt, uHalf; uniform float uScale, uPx; out float vT, vSide; out vec4 vC;
void main() { vec2 a = (aA.xy + uTilt * aA.z) * uScale / uReach * uHalf, b = (aB.xy + uTilt * aB.z) * uScale / uReach * uHalf, d = b - a; float l = length(d); d = l > 1e-5 ? d / l : vec2(1., 0.); vec2 n = vec2(-d.y, d.x); float w = aT.z * uPx * 4.; vec2 p = mix(a, b, position.x) + n * position.y * w + d * (position.x * 2. - 1.) * min(.6, l * .5); gl_Position = vec4(p / uHalf, 0., 1.); vT = mix(aT.x, aT.y, position.x); vSide = position.y; vC = vec4(aC, aT.w); }`,
      fragmentShader: /* glsl */`precision highp float; in float vT, vSide; in vec4 vC; out vec4 o; uniform float uGlow; void main() { float s = abs(vSide), core = exp(-s * s * 26.), halo = exp(-s * s * 4.) * .16 * (1. - s); float age = 1. - vT; o = vec4(vC.rgb * (core + halo) * (vC.a + (1. - vC.a) * age * age * age) * uGlow, 0.); }` }); this.u = m.uniforms; this.single = new Single(new T.Mesh(g, m))
  }
  draw(gl: T.WebGLRenderer, l: Look, glow: number) { if (glow < 0.003) return; const u = this.u, size = gl.getDrawingBufferSize(new T.Vector2()); u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uHalf.value.set(size.x / 2, size.y / 2); u.uScale.value = (2 * this.unit) / l.f; u.uPx.value = l.px; u.uGlow.value = glow; this.single.draw(gl) }
  dispose() { this.single.dispose() }
}

/** Stars, eight bytes each: the direction folded onto a square, the distance and the brightness as logarithms, the colour. */
function unfold(data: ArrayBuffer) {
  const n = data.byteLength / 8, a = new Int16Array(data), d = new Uint16Array(data), b = new Uint8Array(data), p = new Float32Array(n * 3), look = new Float32Array(n * 2), far = Math.log(4e5)
  for (let i = 0; i < n; i++) { let x = a[i * 4] / 32767, y = a[i * 4 + 1] / 32767; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const u = x; x = (1 - Math.abs(y)) * (u < 0 ? -1 : 1); y = (1 - Math.abs(u)) * (y < 0 ? -1 : 1) } const r = (0.5 * Math.exp((d[i * 4 + 2] / 65535) * far)) / Math.hypot(x, y, z); p[i * 3] = x * r; p[i * 3 + 1] = y * r; p[i * 3 + 2] = z * r; look[i * 2] = (b[i * 8 + 6] / 255) * 27 - 12; look[i * 2 + 1] = (b[i * 8 + 7] / 255) * 2.5 - 0.5 }
  return { p, look }
}
/** The stars of the catalogue, at their true places; or, farther out than it goes, the bright stars of a model of our Galaxy. */
class Stars {
  private near: Single; private sky: Single; private a: T.RawShaderMaterial; private b: T.RawShaderMaterial
  constructor(data: ArrayBuffer) {
    const { p, look } = unfold(data)
    const geometry = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aLook', new T.BufferAttribute(look, 2)); return g }
    const tint = 'vec3 tint(float c) { float t = clamp((c + .3) / 1.9, 0., 1.); return t < .32 ? mix(vec3(.56, .70, 1.), vec3(.92, .95, 1.), t / .32) : t < .6 ? mix(vec3(.92, .95, 1.), vec3(1., .86, .62), (t - .32) / .28) : mix(vec3(1., .86, .62), vec3(1., .55, .30), (t - .6) / .4); }'
    const make = (body: string) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...adding, fragmentShader: GLOW, uniforms: { uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uScale: { value: 1 }, uAway: { value: 1 }, uPx: { value: 1 }, uGlow: { value: 1 }, uLimit: { value: 20 }, uLong: { value: 0 } }, vertexShader: `in vec3 position; in vec2 aLook; uniform vec2 uReach, uTilt; uniform float uScale, uAway, uPx, uGlow, uLimit, uLong; out vec3 vColour; out float vPx; ${tint}\nvoid main() { ${body} }` })
    const paint = 'float k = pow(10., -.4 * (m - 4.4)); float bright = pow(k, .42), size = clamp(.72 + .62 * log2(1. + bright), .7, 4.2); vColour = tint(aLook.y) * min(bright, 3.2) * uGlow; vPx = size * uPx; gl_PointSize = max(vPx * 5., 3.); if (bright < .035) gl_Position = vec4(3., 3., 3., 1.);'
    // As if seen from as far away as the picture is wide. Faint stars are only known, and only kept, close to the Sun: each kind goes when the picture gets wider than the place it fills, or there would be a ball of stars around us.
    this.a = make(`gl_Position = vec4((position.xy + uTilt * clamp(position.z, -4. * uAway, .8 * uAway)) * uScale / uReach, 0., 1.); float m = aLook.x + 5. * log2(uAway / 10.) * .30103 + 9. * smoothstep(uLimit - .4, uLimit + .5, aLook.x) - uLong; ${paint}`)
    // The sky behind the planets: only the direction counts.
    this.b = make(`float d = length(position); vec3 v = position / d; gl_Position = v.z > -.35 ? vec4(3., 3., 3., 1.) : vec4((v.xy / -v.z * 1.5 + uTilt * .5) / uReach, 0., 1.); float m = (aLook.x + 5. * log2(d / 10.) * .30103 - 3.2) * 1.5 + 4.6; ${paint}`)
    this.near = new Single(new T.Points(geometry(), this.a)); this.sky = new Single(new T.Points(geometry(), this.b))
  }
  draw(gl: T.WebGLRenderer, l: Look, near: number, sky: number) {
    if (sky > 0.003) { const u = this.b.uniforms; u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uPx.value = l.px; u.uGlow.value = sky; this.sky.draw(gl) }
    if (near > 0.003) { const u = this.a.uniforms; u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uScale.value = (2 * PARSEC) / l.f; u.uAway.value = Math.max((l.f / PARSEC) * 1.1, 0.2); u.uPx.value = l.px; u.uGlow.value = near; u.uLimit.value = l.x < 17.8 ? 20 : Math.min(6 - 5.6 * smooth(17.8, 18.6, l.x), 0.4 - 5 * Math.log10(Math.max(1, (0.55 * l.f) / (620 * PARSEC)))); u.uLong.value = 2.3 * smooth(17.9, 19.3, l.x); this.near.draw(gl) }
  }
  dispose() { this.near.dispose(); this.sky.dispose() }
}

const PLANETS: [string, Vec, number, number][] = [['mercury', [0.9, 0.82, 0.74], 2.4397e6, 1.7], ['venus', [1, 0.93, 0.74], 6.0518e6, 2.5], ['mars', [1, 0.55, 0.32], 3.3962e6, 2], ['jupiter', [1, 0.86, 0.68], 7.1492e7, 3.2], ['saturn', [1, 0.88, 0.62], 6.0268e7, 2.9], ['uranus', [0.66, 0.92, 0.96], 2.5559e7, 2.4], ['neptune', [0.5, 0.68, 1], 2.4764e7, 2.4]]

export class Space {
  private stars: Stars | null = null; private disc: Stars | null = null; private asked = false
  private planets = new Dots([...PLANETS.map(([name, c, , size]) => ({ p: planet(name), c, size, glow: 1.25 }))], AU, SUN)
  private paths = new Trails([...PLANETS.map(([name, c]) => ({ points: planetPath(name, 540).map(shifted), c, wide: 0.8, keep: 0.13 })), { points: planetPath('earth', 3000).map(shifted), c: [0.42, 0.72, 1] as Vec, wide: 0.95, keep: 0.16 }], AU)
  private belt: Dots; private kuiper: Dots; private cloud: Dots; private moonDot: Dots; private home: Dots; private moonPath: Trails; private far: Trails
  private dust: Fill; private sun: Fill; private globe: T.RawShaderMaterial; private ball: Single
  private maps: T.Texture[] = []; private gone = false; globeReady = 0

  constructor(private gl: T.WebGLRenderer, private base: string, light: boolean) {
    const r = random(5), many = light ? 0.6 : 1
    const flat = (radius: number, spread: number, angle: number): Vec => { const h = (r() + r() + r() - 1.5) * spread * radius, x = Math.cos(angle) * radius, y = Math.sin(angle) * radius; return plane(x, y, h) }
    this.belt = new Dots(Array.from({ length: Math.round(2600 * many) }, () => ({ p: flat(2.1 + 1.25 * (r() * 0.6 + r() * 0.4), 0.09, r() * 6.283), c: [1, 0.82, 0.62] as Vec, size: 0.62 + 0.4 * r() ** 4, glow: 0.10 + 0.34 * r() ** 5 })), AU, SUN)
    this.kuiper = new Dots(Array.from({ length: Math.round(3600 * many) }, () => { const loose = r() < 0.22, a = loose ? 34 + 60 * r() ** 2.2 : 38 + 10 * (0.5 * r() + 0.5 * r()); return { p: flat(a, loose ? 0.26 : 0.07, r() * 6.283), c: [0.66, 0.80, 1] as Vec, size: 0.62 + 0.4 * r() ** 4, glow: 0.10 + 0.36 * r() ** 5 } }), AU, SUN)
    this.cloud = new Dots(Array.from({ length: Math.round(9000 * many) }, () => { const inner = r() < 0.42, a = inner ? 1700 * (12 ** r()) : 14000 * (6.4 ** r()), z = r() * 2 - 1, q = r() * 6.283, s = Math.sqrt(1 - z * z), lie = inner && a < 9000 ? 0.45 : 1, w = plane(a * s * Math.cos(q) / 1000, a * s * Math.sin(q) / 1000, (a * z * lie) / 1000), big = r() ** 7; return { p: w, c: (r() < 0.8 ? [0.62, 0.80, 1] : [1, 0.86, 0.7]) as Vec, size: 0.70 + 1.3 * big, glow: 0.24 + 1.5 * big } }), AU * 1000, [0, 0, 0], 0.6)
    const at = Math.hypot(...MOON), side = cross(MOON, turnUp(MOON)), ring: Vec[] = Array.from({ length: 361 }, (_, i) => { const a = (-i / 360) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [0, 1, 2].map(k => (MOON[k] * c + (side[k] / Math.hypot(...side)) * at * s) / 1e8) as Vec })
    this.moonPath = new Trails([{ points: ring, c: [0.86, 0.88, 0.94], wide: 0.75, keep: 0.09 }], 1e8); this.moonDot = new Dots([{ p: MOON.map(v => v / 1e8) as Vec, c: [0.95, 0.94, 0.9], size: 2.3, glow: 1.2 }], 1e8); this.home = new Dots([{ p: [0, 0, 0], c: [0.42, 0.70, 1], size: 3.1, glow: 1.5 }], AU)
    const wander = Array.from({ length: 3 }, (_, i): Trail => { const a = 5200 * 4 ** (i / 2), e = 0.42 + 0.30 * r(); return { points: path([a, e, Math.acos(r() * 2 - 1) * 57.3, r() * 360, r() * 360, 20 + r() * 320], 700).map(p => p.map(v => v / 1000) as Vec), c: [0.30, 0.42, 0.62], wide: 0.6, keep: 0.05 } })
    this.far = new Trails([...Object.entries(FAR).map(([name, o]) => ({ points: path(o, 900).map(p => p.map(v => v / 1000) as Vec), c: (name === 'sedna' ? [1.25, 0.76, 0.52] : [0.36, 0.56, 0.70]) as Vec, wide: name === 'sedna' ? 0.85 : 0.6, keep: name === 'sedna' ? 0.25 : 0.05 })), ...wander], AU * 1000)
    // Dust that shines around the Sun (the zodiacal light), the two belts, and the bubble blown by the wind of the Sun.
    this.dust = new Fill(/* glsl */`uniform vec2 uReach; uniform vec3 uSun, uPole; uniform float uHalf, uTime, uBubble, uWarm; float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
void main() { vec2 p = (vUv * 2. - 1.) * uReach * uHalf - uSun.xy; vec3 q = vec3(p, -(uPole.x * p.x + uPole.y * p.y) / uPole.z); float r = length(q); vec3 u = normalize(cross(uPole, vec3(0., 0., 1.))), v = cross(uPole, u); float a = atan(dot(q, v), dot(q, u)), l = log(r + 1e-4);
  float swirl = .55 + .45 * noise(vec2(a * 3.18 + 9. * l, l * 5.)) * noise(vec2(a * 9.55 + 20. * l + 7., l * 11.)) * 2.;
  float inner = .085 * pow(r + .05, -1.25) * exp(-r / 7.), belt = .020 * exp(-pow((r - 2.75) / .55, 2.)) , cold = .034 * exp(-pow((r - 43.) / 5.5, 2.)) + .011 * exp(-pow(max(r - 30., 0.) / 26., 2.)) * smoothstep(6., 34., r);
  vec3 c = (vec3(1., .72, .42) * inner + vec3(1., .78, .55) * belt + vec3(.42, .62, 1.) * cold) * swirl * uWarm;
  float far = length(p - vec2(0.)) / 121.; float shell = exp(-pow((far - .985) / .035, 2.)) * .034 + exp(-pow((far - 1.) / .30, 2.)) * .010 * step(far, 1.4) + .010 * smoothstep(1., .55, far); float turnA = atan(p.y, p.x), ragged = .15 + 1.7 * pow(noise(vec2(turnA * 3.18 + 40., far * 5. - uTime * .03)), 1.4) * (.45 + .75 * noise(vec2(turnA * 12.7 + 80., far * 13.))); c += mix(vec3(.30, .36, .95), vec3(.86, .42, .62), smoothstep(.2, 1.05, far)) * shell * ragged * uBubble;
  o = vec4(min(c, vec3(1.6)), 0.); }`, { uReach: { value: new T.Vector2() }, uSun: { value: new T.Vector3() }, uPole: { value: new T.Vector3(...POLE) }, uHalf: { value: 1 }, uTime: { value: 0 }, uBubble: { value: 0 }, uWarm: { value: 0 } }, adding)
    this.sun = new Fill(/* glsl */`uniform vec2 uReach, uAt; uniform float uCore, uGlow, uWide; void main() { float d = length((vUv * 2. - 1.) * uReach - uAt); vec3 c = vec3(1., .93, .80) * 5. * smoothstep(uCore * 1.15, uCore * .85, d) + vec3(1., .74, .42) * (.0016 / (d * d + uCore * uCore + .0004)) + vec3(1., .60, .30) * .030 / (1. + pow(d / uWide, 1.5) * 9.); o = vec4(c * uGlow, 0.); }`, { uReach: { value: new T.Vector2() }, uAt: { value: new T.Vector2() }, uCore: { value: 0.004 }, uGlow: { value: 0 }, uWide: { value: 1 } }, adding)
    this.globe = new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...over, uniforms: { uDay: { value: null }, uMore: { value: null }, uReach: { value: new T.Vector2() }, uHalf: { value: 1 }, uOnly: { value: 0 }, uCloud: { value: 1 }, uTime: { value: 0 }, uPx: { value: 0.01 }, uAir: { value: 1 }, uHas: { value: 0 } },
      vertexShader: 'in vec3 position; uniform vec2 uReach; uniform float uHalf; out vec2 vP; void main() { vP = position.xy * 1.10; gl_Position = vec4(vP * uHalf / uReach, 0., 1.); }',
      fragmentShader: /* glsl */`precision highp float; precision highp sampler2D; in vec2 vP; out vec4 o; uniform sampler2D uDay, uMore; uniform float uOnly, uCloud, uTime, uPx, uAir, uHas; const vec3 S = vec3(-.8764, .1161, .4673);
vec3 linear(vec3 c) { return mix(c / 12.92, pow(clamp((c + .055) / 1.055, 0., 1.), vec3(2.4)), step(.04045, c)); }
void main() { float r = length(vP), z = sqrt(max(1. - r * r, 0.)); vec3 n = vec3(vP, z); vec2 q = n.xy * sqrt(2. / (1. + z)) / 1.6383; vec2 uv = vec2(q.x, -q.y) * .5 + .5; float lit = dot(n, S), day = smoothstep(-.10, .22, lit), sun = max(lit, 0.) / .4673; sun = sun < 1. ? sun : 1. + (sun - 1.) * .30;
  vec3 more = texture(uMore, uv).rgb; float cloud = smoothstep(.12, .85, more.g) * uCloud, body = 1. - smoothstep(1. - uPx, 1. + uPx, r); vec3 warm = mix(vec3(1., .56, .34), vec3(1.), smoothstep(-.02, .26, lit));
  if (uOnly < .5) { o = vec4(mix(vec3(.004, .012, .035), linear(texture(uDay, uv).rgb), uHas), 1.) * body; return; }
  // The second time round: light and shade, clouds, city lights and air, over the land already drawn.
  float rim = pow(1. - z, 2.6), light = sun * day; vec3 h = normalize(S + vec3(0., 0., 1.)), add = vec3(1., .82, .58) * pow(max(dot(n, h), 0.), 90.) * more.b * .55 * day * (1. - cloud);
  add += vec3(1., .66, .30) * pow(max(more.r - .22, 0.) / .78, 1.9) * 1.7 * (1. - smoothstep(-.18, .05, lit)) * (1. - cloud * .8) + vec3(.94, .96, 1.) * warm * light * cloud * .92 * (1. - rim * .55) + vec3(.0045, .0016, .0012) * smoothstep(-.08, .06, lit) * smoothstep(.30, .08, lit);
  vec3 air = mix(vec3(.24, .50, 1.), vec3(1., .42, .2), smoothstep(.16, -.08, lit) * .6); add += air * rim * day * 1.05; float beyond = exp(-max(r - 1., 0.) / .013) * smoothstep(1. - uPx, 1. + uPx * .5, r) * (1. - smoothstep(1.06, 1.10, r));
  o = vec4((add * uHas * body + air * beyond * day * .85) * uAir, mix(1., mix(1., light * (1. - cloud * .94) * (1. - rim * .55), body), uAir)); }` })
    this.ball = new Single(new T.Mesh(new T.PlaneGeometry(2, 2), this.globe))
    this.load(base, light)
  }
  private load(base: string, light: boolean) {
    const file = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r }
    // One lost file must not leave a hole for the rest of the visit.
    const keepTrying = (get: () => Promise<void>) => { void get().catch(error => { console.warn(error); if (!this.gone) window.setTimeout(() => keepTrying(get), 3000) }) }
    const globe = async (urls: string[], fine: boolean) => {
      const images = await Promise.all(urls.map(async url => createImageBitmap(await (await file(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })))
      if (this.gone || (!fine && this.maps.length)) return images.forEach(i => i.close())
      const old = this.maps; this.maps = images.map(i => { const t = new T.Texture(i as unknown as HTMLImageElement); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t }); old.forEach(t => t.dispose()); this.globe.uniforms.uDay.value = this.maps[0]; this.globe.uniforms.uMore.value = this.maps[1]
    }
    // The whole Earth is behind the pictures of the ground, which end in a square. A small one comes first, for those who fly out before the large one is here.
    keepTrying(() => globe([smallDay, smallMore], false))
    keepTrying(async () => { const data = await (await file(`${base}stars.bin`)).arrayBuffer(); if (!this.gone) this.stars = new Stars(data) })
    keepTrying(() => globe([`earth-day${light ? '-s' : ''}.webp`, `earth-more${light ? '-s' : ''}.webp`].map(name => base + name), true))
  }
  get ready() { return !!this.stars }
  /** The stars around us and behind the planets. Farther out they sink, each by its own distance, into the light of the whole disc. */
  sky(l: Look) {
    if (l.x > 15.5 && !this.asked) { this.asked = true; void fetch(`${this.base}disc.bin`).then(async r => { if (!r.ok) throw new Error('disc'); const data = await r.arrayBuffer(); if (!this.gone) this.disc = new Stars(data) }).catch(() => { window.setTimeout(() => { this.asked = false }, 4000) }) }
    const near = hill(15.75, 16.7, 21.6, 22, l.x); this.stars?.draw(this.gl, l, near, 0.50 * hill(6.7, 7.4, 15.2, 16.4, l.x)); this.disc?.draw(this.gl, l, near * smooth(18.0, 18.6, l.x), 0)
  }
  /** Everything that belongs to the Sun. */
  system(l: Look) {
    const { gl } = this, { x, f } = l, s = 2 / f, reach = [l.ax, l.ay] as const, calm = l.tilt
    const warm = 0.12 * hill(9.8, 10.8, 14, 14.9, x) + 0.88 * hill(10.7, 11.7, 14.0, 14.9, x), bubble = hill(13.0, 13.6, 14.5, 15.3, x)
    if (warm + bubble > 0.003) { const u = this.dust.u; u.uReach.value.set(...reach); u.uSun.value.set(SUN[0], SUN[1], SUN[2]); u.uHalf.value = f / AU / 2; u.uTime.value = l.calm ? 0 : l.time; u.uWarm.value = warm; u.uBubble.value = bubble; this.dust.draw(gl) }
    this.paths.draw(gl, l, 0.8 * hill(8.9, 10.2, 13.6, 14.4, x)); this.moonPath.draw(gl, l, 0.75 * hill(7.7, 8.5, 9.9, 10.7, x))
    this.belt.draw(gl, l, 1.2 * hill(11.1, 11.7, 12.8, 13.5, x)); this.kuiper.draw(gl, l, 1.2 * hill(12.3, 12.9, 13.9, 14.7, x)); this.far.draw(gl, l, 0.32 * hill(13.5, 14.3, 15.9, 16.7, x)); this.cloud.draw(gl, l, 1.35 * (1 - 0.72 * smooth(15.5, 16.4, x)) * hill(14.3, 15.1, 16.5, 17.3, x))
    const sun = hill(8.0, 11.2, 40, 41, x) * (1 - 0.62 * smooth(15.6, 17.0, x)) * (1 - 0.6 * smooth(17.4, 18.6, x)) * (1 - smooth(18.8, 19.6, x)); if (sun > 0.003) { const u = this.sun.u; u.uReach.value.set(...reach); u.uAt.value.set((sunAt[0] + calm[0] * sunAt[2]) * s, (sunAt[1] + calm[1] * sunAt[2]) * s); u.uCore.value = Math.max(6.957e8 * s, 0.0052 * (1 - 0.5 * smooth(14, 17, x))); u.uGlow.value = sun; u.uWide.value = 0.35 + 1.4 * (1 - smooth(10.5, 12.6, x)); this.sun.draw(gl) }
    this.planets.draw(gl, l, hill(10.2, 10.9, 13.4, 14.2, x)); this.moonDot.draw(gl, l, hill(7.6, 8.3, 9.8, 10.5, x)); this.home.draw(gl, l, hill(8.7, 9.2, 12.7, 13.6, x))
  }
  /** The Earth, seen from straight above the pond. */
  earth(l: Look, dt: number, only: boolean) {
    const show = smooth(6.0, 6.5, l.x); if (l.x > 11.6 || show <= 0) return
    const u = this.globe.uniforms, half = Math.max((2 * EARTH_RADIUS) / l.f, 0.0052); if (!only && this.maps.length) this.globeReady = Math.min(1, this.globeReady + dt * 2)
    u.uReach.value.set(l.ax, l.ay); u.uHalf.value = half; u.uOnly.value = only ? 1 : 0; u.uCloud.value = (this.maps.length ? 1 : 0) * smooth(6.05, 6.75, l.x); u.uPx.value = Math.min((2 / Math.max(half * l.px * 420, 1)), 0.5); u.uHas.value = this.globeReady; u.uAir.value = show; if (only && !this.maps.length) return
    this.globe.blendDst = only ? T.SrcAlphaFactor : T.OneMinusSrcAlphaFactor
    this.ball.draw(this.gl)
  }
  dispose() { this.gone = true; this.stars?.dispose(); this.disc?.dispose(); for (const d of [this.planets, this.paths, this.belt, this.kuiper, this.cloud, this.moonDot, this.home, this.moonPath, this.far, this.ball]) d.dispose(); this.dust.dispose(); this.sun.dispose(); this.maps.forEach(m => m.dispose()) }
}
const shifted = (p: Vec): Vec => [p[0] + SUN[0], p[1] + SUN[1], p[2] + SUN[2]]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** A direction square to v, in the plane the Moon goes round in (close to that of the planets). */
const turnUp = (v: Vec): Vec => { const d = Math.hypot(...v), up = POLE, k = (up[0] * v[0] + up[1] * v[1] + up[2] * v[2]) / (d * d); return [up[0] - v[0] * k, up[1] - v[1] * k, up[2] - v[2] * k].map(q => -q) as Vec }
/** From places in the plane of the planets to the picture. */
function plane(x: number, y: number, h: number): Vec { const u = cross(POLE, [0, 0, 1]), l = Math.hypot(...u), a = u.map(q => q / l) as Vec, b = cross(POLE, a); return [0, 1, 2].map(k => a[k] * x + b[k] * y + POLE[k] * h) as Vec }
export type { Look }
