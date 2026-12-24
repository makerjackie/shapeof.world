/**
 * An airliner of our own design, built from cross-sections: two engines, 64 metres from tip to tip, 66 long. It copies no real type
 * and carries no airline's marks; the coloured bands on the tail are the ones in the wind tunnel.
 * Metres. Nose towards -z, right wing towards +x. The wing is at y = 0.
 */
import * as T from 'three'
import { SUN, SUNLIGHT } from './sky'

const Part = { body: 0, wing: 1, cowl: 2, lip: 3, fan: 4, fin: 5, tail: 6, dark: 7, tyre: 8, metal: 9 } as const
type Ring = [x: number, y: number, z: number][]
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Reads a table of [at, ...values] with smooth steps in between. */
function table(rows: number[][], at: number) {
  let k = 0; while (k < rows.length - 2 && at > rows[k + 1][0]) k++
  const p = rows[Math.max(0, k - 1)], a = rows[k], b = rows[k + 1], n = rows[Math.min(rows.length - 1, k + 2)], h = b[0] - a[0], t = Math.max(0, Math.min(1, (at - a[0]) / h))
  return a.slice(1).map((v, i) => { const w = b[i + 1], ma = k === 0 ? w - v : ((w - p[i + 1]) / (b[0] - p[0])) * h, mb = k + 2 >= rows.length ? w - v : ((n[i + 1] - v) / (n[0] - a[0])) * h, t2 = t * t, t3 = t2 * t; return v * (2 * t3 - 3 * t2 + 1) + ma * (t3 - 2 * t2 + t) + w * (3 * t2 - 2 * t3) + mb * (t3 - t2) })
}
class Builder {
  private at: number[] = []; private part: number[] = []; private along: number[] = []; private index: number[] = []
  /** Skins a row of closed rings. `along` keeps where on the wing a point is, front to back and root to tip. */
  loft(rings: Ring[], part: number, { caps = true, flip = false, along }: { caps?: boolean; flip?: boolean; along?: (ring: number, point: number) => [number, number] } = {}) {
    const n = rings[0].length, start = this.at.length / 3
    rings.forEach((ring, r) => { for (let p = 0; p <= n; p++) { const [x, y, z] = ring[p % n]; this.at.push(x, y, z); this.part.push(part); this.along.push(...(along?.(r, p % n) ?? [0, 0])) } })
    const face = (a: number, b: number, c: number) => flip ? this.index.push(a, c, b) : this.index.push(a, b, c)
    for (let r = 0; r < rings.length - 1; r++) for (let p = 0; p < n; p++) { const a = start + r * (n + 1) + p, b = a + n + 1; face(a, b, a + 1); face(a + 1, b, b + 1) }
    if (caps) for (const [ring, back] of [[rings[0], false], [rings[rings.length - 1], true]] as const) {
      const c = this.at.length / 3, m = ring.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n, s[2] + q[2] / n], [0, 0, 0]); this.at.push(...m); this.part.push(part); this.along.push(0, 0)
      ring.forEach(q => { this.at.push(...q); this.part.push(part); this.along.push(0, 0) }); for (let p = 0; p < n; p++) back ? face(c, c + 1 + ((p + 1) % n), c + 1 + p) : face(c, c + 1 + p, c + 1 + ((p + 1) % n))
    }
  }
  build() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3)); g.setAttribute('part', new T.Float32BufferAttribute(this.part, 1)); g.setAttribute('along', new T.Float32BufferAttribute(this.along, 2)); g.setIndex(this.index); g.computeVertexNormals()
    // Rings are closed by a doubled point; give both the same normal so that no seam shows.
    const p = g.getAttribute('position') as T.BufferAttribute, q = g.getAttribute('normal') as T.BufferAttribute, part = this.part, seen = new Map<string, number[]>(), v = new T.Vector3(), s = new T.Vector3()
    for (let k = 0; k < p.count; k++) { const key = `${part[k]}|${p.getX(k).toFixed(4)}|${p.getY(k).toFixed(4)}|${p.getZ(k).toFixed(4)}`, list = seen.get(key); if (list) list.push(k); else seen.set(key, [k]) }
    for (const list of seen.values()) if (list.length > 1) { s.set(0, 0, 0); for (const k of list) s.add(v.fromBufferAttribute(q, k)); const mean = s.clone().normalize(); for (const k of list) if (v.fromBufferAttribute(q, k).dot(mean) > 0.5) q.setXYZ(k, mean.x, mean.y, mean.z) }
    return g
  }
}

/** Metres from the nose: half width, half height, height of the middle. */
const BODY = [[0, 0.03, 0.03, -0.95], [0.25, 0.62, 0.56, -0.92], [0.9, 1.2, 1.1, -0.8], [2, 1.8, 1.72, -0.58], [3.6, 2.36, 2.32, -0.3], [5.6, 2.74, 2.74, -0.1], [8, 2.94, 2.95, -0.01], [10.5, 3, 3.02, 0], [41, 3, 3.02, 0], [46, 2.86, 2.84, 0.15], [51, 2.42, 2.38, 0.55], [56, 1.72, 1.72, 1.08], [61, 0.96, 1.02, 1.62], [64.5, 0.45, 0.56, 1.98], [66, 0.16, 0.2, 2.1]]
/** The body's middle is this much above the wing. */
const LIFT = 1.75
/** Metres from the middle: front edge, chord, height, thickness (share of chord), nose-up twist (degrees). */
const WING = [[0, -11.2, 14.8, 0.1, 0.145, 3], [3, -9.2, 13.2, 0, 0.14, 3], [6.5, -6.9, 10.7, 0.3, 0.125, 2.6], [10.6, -4.2, 8.3, 0.72, 0.115, 2], [18, 1.1, 5.9, 1.72, 0.108, 0.9], [25, 6.1, 4.15, 2.86, 0.102, -0.3], [29.6, 9.4, 2.95, 3.78, 0.1, -1], [31.2, 11, 2.2, 4.35, 0.098, -1.4], [32, 12.35, 1.35, 5.1, 0.095, -1.5], [32.35, 13.3, 0.6, 5.75, 0.09, -1.5]]
const FIN = [[2.4, 20.8, 9.6, 0.105], [4.4, 22.9, 8.2, 0.1], [9, 27.1, 5.7, 0.095], [12.7, 30.4, 3.7, 0.09], [13.15, 31.1, 2.7, 0.08], [13.35, 31.9, 1.5, 0.07]]
const TAIL = [[0.6, 23.6, 6.9, 2.35, 0.1], [2.4, 24.9, 5.9, 2.55, 0.1], [9.6, 30.1, 2.75, 3.4, 0.095], [10.5, 31.1, 1.9, 3.52, 0.09], [10.8, 32, 0.8, 3.56, 0.08]]
/** An engine hangs here on each side. */
export const ENGINE = { x: 10.3, y: -2.55, z: -10.2, r: 1.95 } as const

/** Points around a slice of wing: back edge, over the top to the front, and back below. */
const SLICE = 15
const outline = (thick: number, camber: number) => { const half = (x: number) => 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1032 * x ** 4) + 0.0008, up: [number, number][] = [], low: [number, number][] = []; for (let k = 0; k <= SLICE; k++) { const x = (1 - Math.cos((Math.PI * k) / SLICE)) / 2, c = camber * 4 * x * (1 - x); up.push([x, c + half(x)]); low.push([x, c - half(x)]) } return [...up.reverse(), ...low.slice(1, -1)] }

function planeGeometry() {
  const b = new Builder(), AROUND = 44, body: Ring[] = [], spots: number[] = []
  for (let k = 0; k <= 10; k++) spots.push(4 * (k / 10) ** 1.8); for (let s = 5; s <= 10.5; s += 0.9) spots.push(s); for (let s = 14; s < 41; s += 3.4) spots.push(s); for (let s = 41; s < 66; s += 1.6) spots.push(s); spots.push(66)
  for (const s of spots) { const [w, h, y] = table(BODY, s); body.push(Array.from({ length: AROUND }, (_, k) => { const a = (k / AROUND) * Math.PI * 2; return [Math.cos(a) * w, LIFT + y + Math.sin(a) * h, s - 30] as [number, number, number] })) }
  b.loft(body, Part.body)
  // The bulge below the middle where the wing box and wheels are.
  const belly: Ring[] = []; for (let k = 0; k <= 16; k++) { const t = k / 16, w = Math.sin(Math.PI * t) ** 0.55; belly.push(Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2; return [Math.cos(a) * (0.3 + 3.05 * w), LIFT - 2.05 + Math.sin(a) * (0.1 + 1.5 * w), -12.5 + 24 * t] })) }
  b.loft(belly, Part.body)
  for (const side of [1, -1]) {
    const wing: Ring[] = [], spans: number[] = []; for (let k = 0; k <= 26; k++) { const t = k / 26; spans.push(32.35 * (1 - (1 - t) ** 1.25)) }
    for (const x of spans) { const [front, chord, y, thick, twist] = table(WING, x), a = (twist * Math.PI) / 180; wing.push(outline(thick, 0.018).map(([u, v]) => { const dx = (u - 0.3) * chord, dy = v * chord; return [side * x, y + dy * Math.cos(a) - dx * Math.sin(a), front + 0.3 * chord + dx * Math.cos(a) + dy * Math.sin(a)] })) }
    const slice = outline(0.1, 0); b.loft(wing, Part.wing, { flip: side > 0, along: (r, p) => [slice[p][0], spans[r] / 32.35] })
    const tail: Ring[] = []; for (let k = 0; k <= 9; k++) { const x = mix(0.6, 10.8, 1 - (1 - k / 9) ** 1.3), [front, chord, y, thick] = table(TAIL, x); tail.push(outline(thick, 0).map(([u, v]) => [side * x, LIFT + y - 1.3 + v * chord, front + u * chord])) }
    b.loft(tail, Part.tail, { flip: side > 0 })
    // Engine: outside, polished lip, throat, fan, and the cone behind.
    const { x, y, z, r } = ENGINE, turn = (profile: [number, number][], part: number, flip = false, caps = false) => b.loft(profile.map(([d, q]) => Array.from({ length: 36 }, (_, k) => { const a = (k / 36) * Math.PI * 2; return [side * x + Math.cos(a) * q, y + Math.sin(a) * q * (Math.sin(a) < 0 ? 0.97 : 1), z + d] as [number, number, number] })), part, { caps, flip })
    turn([[0.32, r * 0.985], [0.7, r * 1.03], [1.4, r * 1.055], [2.4, r * 1.05], [3.6, r * 0.985], [4.7, r * 0.86], [5.4, r * 0.75]], Part.cowl)
    turn([[0.75, r * 0.8], [0.42, r * 0.815], [0.16, r * 0.85], [0.04, r * 0.9], [0.05, r * 0.94], [0.32, r * 0.985]], Part.lip)
    turn([[1.5, r * 0.83], [0.75, r * 0.8]], Part.metal); turn([[1.45, r * 0.83], [1.46, 0.02]], Part.fan)
    turn([[5.4, r * 0.75], [5.1, r * 0.6]], Part.dark); turn([[4.6, r * 0.58], [5.9, r * 0.47], [6.6, r * 0.36]], Part.metal); turn([[6.4, r * 0.3], [7.6, 0.04]], Part.dark)
    const strut: Ring[] = []; for (let k = 0; k <= 5; k++) { const t = k / 5, h = mix(y + r * 0.9, 0.52, t), f = mix(z + 1.5, -3.6, t ** 0.8), l = mix(5.6, 6.4, t); strut.push(outline(0.075, 0).map(([u, v]) => [side * x + v * l, h, f + u * l])) }
    b.loft(strut, Part.cowl)
    // Fairings over the flap tracks.
    for (const s of [7.2, 14.4, 19.6, 24]) { const [front, chord, h] = table(WING, s), fair: Ring[] = []; for (let k = 0; k <= 8; k++) { const t = k / 8, w = Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.02)) ** 0.7; fair.push(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [side * s + Math.cos(a) * 0.24 * w, h - 0.055 * chord - 0.14 + Math.sin(a) * 0.36 * w, front + chord * 0.5 + t * chord * 0.68] })) } b.loft(fair, Part.wing, { along: () => [0.5, s / 32.35] }) }
  }
  const fin: Ring[] = []; for (let k = 0; k <= 12; k++) { const h = mix(2.4, 13.35, 1 - (1 - k / 12) ** 1.35), [front, chord, thick] = table(FIN, h); fin.push(outline(thick, 0).map(([u, v]) => [v * chord, LIFT + h, front + u * chord])) }
  b.loft(fin, Part.fin)
  return b.build()
}

/** Legs and wheels. Pulled up by moving them into the belly. */
function gearGeometry() {
  const b = new Builder()
  const tube = (from: [number, number, number], to: [number, number, number], r: number, part: number) => { const a = new T.Vector3(...from), c = new T.Vector3(...to), d = c.clone().sub(a).normalize(), u = new T.Vector3(1, 0, 0); if (Math.abs(d.x) > 0.9) u.set(0, 1, 0); const v = new T.Vector3().crossVectors(d, u).normalize(); u.crossVectors(v, d); b.loft([a, c].map(q => Array.from({ length: 12 }, (_, k) => { const t = (k / 12) * Math.PI * 2, p = q.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r); return [p.x, p.y, p.z] as [number, number, number] })), part) }
  const wheel = (x: number, y: number, z: number, r: number, w: number) => b.loft([[-w / 2, r * 0.62], [-w / 2, r * 0.86], [-w * 0.34, r], [w * 0.34, r], [w / 2, r * 0.86], [w / 2, r * 0.62]].map(([d, q]) => Array.from({ length: 28 }, (_, k) => { const a = (k / 28) * Math.PI * 2; return [x + d, y + Math.cos(a) * q, z + Math.sin(a) * q] as [number, number, number] })), Part.tyre)
  for (const s of [1, -1]) {
    tube([s * 4.6, -0.2, 3.2], [s * 4.9, GROUND + 0.75, 3.3], 0.2, Part.metal); tube([s * 3.2, -0.6, 4.4], [s * 4.85, GROUND + 1.9, 3.3], 0.09, Part.metal); tube([s * 4.9, GROUND + 0.72, 1.9], [s * 4.9, GROUND + 0.72, 4.7], 0.15, Part.metal)
    for (const z of [1.9, 3.3, 4.7]) for (const d of [-0.62, 0.62]) wheel(s * 4.9 + d, GROUND + 0.68, z, 0.68, 0.5)
    wheel(s * 0.36, GROUND + 0.52, -24.2, 0.52, 0.34)
  }
  tube([0, LIFT - 2.7, -24.2], [0, GROUND + 0.55, -24.2], 0.14, Part.metal); tube([0, LIFT - 2.7, -22.2], [0, GROUND + 1.5, -24.1], 0.07, Part.metal)
  return b.build()
}
/** How far below the wing the wheels touch. */
export const GROUND = -5.35

/** Colours of the layers of air, from high to low; also in the tunnel. */
export const BANDS = ['#1d3f63', '#2f6b8c', '#6fa8bf', '#c4dde0', '#fff0d2', '#ffcf94', '#f59a63', '#d9583f', '#9c2f33'] as const
const paint = /* glsl */`
uniform float uSpin, uFlash, uLamp; varying vec3 vAt; varying float vPart; varying vec2 vAlong;
vec3 bands(float t) { vec3 c[9] = vec3[9](${BANDS.map(c => { const k = new T.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})` }).join(', ')}); t = clamp(t, 0., 7.999); int i = int(t); return mix(c[i], c[i + 1], smoothstep(.42, .58, t - float(i))); }
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float cut(float d) { float w = fwidth(d) + 1e-4; return clamp(.5 - d / w, 0., 1.); }
float line(float d, float w) { float f = fwidth(d) + 1e-4; return clamp((w - abs(d)) / f + .5, 0., 1.) * min(1., w * 2. / f); }
vec3 coat; float rough, metal, glow;
void dress() {
  vec3 p = vAt; float s = p.z, h = p.y - ${LIFT}; coat = vec3(.82, .835, .85); rough = .33; metal = 0.; glow = 0.; int k = int(vPart + .5);
  if (k == ${Part.body} || k == ${Part.fin}) {
    // A sunrise of bands runs up the tail.
    float t = (s - 17.) * .62 + h * .34 - .02 * h * h - smoothstep(4., -4., h) * 1.3;
    if (t > 0.) coat = mix(coat, bands(8. - (t + .35)), smoothstep(0., .25, t));
  }
  if (k == ${Part.body}) {
    coat = mix(coat, vec3(.56, .59, .63), smoothstep(-1.3, -1.5, h) * (1. - smoothstep(16., 20., s)));
    float row = s > -21.5 && s < 24. ? 1. : 0., pane = cut(box(vec2(mod(s, .56) - .28, h - .58), vec2(.125, .19), .1)) * row * step(1.2, abs(p.x));
    for (float d = 0.; d < 4.; d++) { float q = d < 1. ? -22.6 : d < 2. ? -9.6 : d < 3. ? 9.4 : 24.9; pane *= step(.75, abs(s - q)); float e = box(vec2(s - q, h - .1), vec2(.53, .98), .18); coat *= 1. - .45 * line(e, .018) * step(1.2, abs(p.x)); }
    float far = smoothstep(.05, .5, fwidth(s)); pane = mix(pane, .3 * row * cut(abs(h - .58) - .19) * step(1.2, abs(p.x)), far);
    // Cockpit: six panes in a dark mask.
    float n = s + 30., mask = cut(max(max(abs(h - .62 - (n - 2.6) * .16) - .46 + abs(p.x) * .03, 1.5 - n), n - 4.9 + abs(h) * .2)); float post = line(p.x, .05) + line(abs(p.x) - 1.12, .05) + line(abs(p.x) + (n - 3.1) * .3 - 2.05, .045);
    coat = mix(coat, vec3(.012, .015, .02), max(pane, mask)); coat = mix(coat, vec3(.2), mask * min(1., post)); rough = mix(rough, .08, max(pane, mask)); glow = pane * uLamp * step(.35, fract(sin(floor(s / .56) * 91.7 + sign(p.x)) * 437.5)) ;
    coat *= 1. - .2 * line(mod(s + 1.3, 5.4) - 2.7, .012);
  } else if (k == ${Part.wing} || k == ${Part.tail}) {
    coat = vec3(.60, .63, .66); rough = .38; metal = .25;
    if (k == ${Part.wing}) { float c = vAlong.x, w = vAlong.y; coat = mix(coat, vec3(.80, .81, .82), cut(c - .115)); metal = mix(metal, .8, cut(c - .115)); rough = mix(rough, .24, cut(c - .115)); coat *= 1. - .4 * (line(c - .73, .0035) * step(.11, w) * step(w, .93) + line(c - .118, .003)) - .22 * line(mod(w * 32.35, 3.4) - 1.7, .02) * step(.12, c) * step(c, .7); if (w > .955) coat = bands(3.2 + (w - .955) * 100.); }
    else coat = mix(vec3(.74, .75, .77), bands(1.6), smoothstep(8.8, 9.4, abs(p.x)));
  } else if (k == ${Part.cowl}) { coat = vec3(.80, .815, .83); float d = s - (${ENGINE.z}); coat = mix(coat, bands(6.2), cut(abs(d - 4.35) - .16) * step(abs(p.y - ${ENGINE.y}), 2.4)); coat *= 1. - .35 * (line(d - 1.5, .012) + line(d - 3.7, .012)); }
  else if (k == ${Part.lip}) { coat = vec3(.92, .92, .93); metal = 1.; rough = .16; }
  else if (k == ${Part.metal}) { coat = vec3(.5, .5, .52); metal = .85; rough = .38; }
  else if (k == ${Part.fan}) { vec2 q = vec2(abs(p.x) - ${ENGINE.x.toFixed(1)}, p.y - (${ENGINE.y})) * vec2(sign(p.x), 1.); float r = length(q), a = atan(q.y, q.x) + r * .55; float blade = .5 + .5 * sin(a * 20. + uSpin * 9.); coat = mix(vec3(.03), vec3(.20, .21, .23), blade * .6 + .2); metal = .7; rough = .35; if (r < .52) { coat = vec3(.09); metal = .2; float w = abs(fract((atan(q.y, q.x) + uSpin) / 6.2832 - r * 1.5) - .5); coat = mix(coat, vec3(.85), step(w, .09) * step(.09, r) * step(r, .47)); } }
  else if (k == ${Part.dark}) { coat = vec3(.035); rough = .7; }
  else if (k == ${Part.tyre}) { coat = vec3(.028); rough = .85; }
  coat = pow(coat, vec3(1.08));
}`

export class Plane {
  readonly group = new T.Group()
  readonly gear: T.Mesh
  readonly sun: T.DirectionalLight
  readonly toSun = SUN
  private body: T.Mesh
  private paints: T.MeshPhysicalMaterial
  private lamps: T.Points
  private uniforms = { uFlex: { value: 0 }, uFlap: { value: 0 }, uSpin: { value: 0 }, uFlash: { value: 0 }, uLamp: { value: 1.6 } }
  constructor(shadow = 2048) {
    const u = this.uniforms, m = this.paints = new T.MeshPhysicalMaterial({ clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1, side: T.DoubleSide })
    // The wing bends up under load, and its back edge turns down for take-off.
    const bend = /* glsl */`uniform float uFlex, uFlap; attribute float part; attribute vec2 along;
vec3 bent(vec3 p) { float k = abs(p.x) / 32.35; if (part > .5 && part < 4.5 || part > 8.5) { float w = part > 1.5 ? ${(ENGINE.x / 32.35).toFixed(4)} : k; p.y += uFlex * w * w * (1.15 - .15 * w); if (part < 1.5) { float a = max(along.x - .73, 0.) * smoothstep(.09, .1, along.y) * smoothstep(.72, .71, along.y); p.y -= uFlap * a * mix(13., 3., along.y); } } return p; }`
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, u)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${bend}\nvarying vec3 vAt; varying float vPart; varying vec2 vAlong;`).replace('#include <begin_vertex>', 'vec3 transformed = bent(position); vAt = position; vPart = part; vAlong = along;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${paint}`).replace('#include <color_fragment>', 'dress(); diffuseColor.rgb = coat;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1., .72, .4) * glow;')
    }
    this.body = new T.Mesh(planeGeometry(), m); this.gear = new T.Mesh(gearGeometry(), m)
    const depth = new T.MeshDepthMaterial(); depth.onBeforeCompile = shader => { Object.assign(shader.uniforms, u); shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${bend}`).replace('#include <begin_vertex>', 'vec3 transformed = bent(position);') }
    for (const mesh of [this.body, this.gear]) { mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth; mesh.frustumCulled = false; this.group.add(mesh) }
    this.sun = new T.DirectionalLight(SUNLIGHT, 5.2); this.sun.position.copy(SUN).multiplyScalar(120); this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadow, shadow); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06; const c = this.sun.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 20; c.far = 220
    // Position lamps and strobes.
    const spots = [[32.3, 5.7, 13.2], [-32.3, 5.7, 13.2], [0, LIFT + 3.1, 2], [0, LIFT - 3.7, 0], [0, LIFT + 2.2, 36.1]], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(spots.flat(), 3)); g.setAttribute('kind', new T.Float32BufferAttribute([0, 1, 2, 2, 3], 1))
    this.lamps = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...u, uSize: { value: 900 }, uClock: { value: 0 } }, vertexShader: /* glsl */`uniform float uSize, uClock, uFlex; attribute float kind; varying vec3 vC; void main() { vec3 p = position; if (kind < 1.5) p.y += uFlex; vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; float t = fract(uClock / 1.25), f = kind < 1.5 ? 1. + 9. * step(t, .045) + 9. * step(abs(t - .14), .022) : kind < 2.5 ? 9. * smoothstep(.09, .0, abs(fract(uClock / 1.1) - .5)) : 2. + 8. * step(abs(t - .6), .025); vC = (kind < .5 ? mix(vec3(.05, 1., .35), vec3(1.), step(5., f) * .8) : kind < 1.5 ? mix(vec3(1., .08, .05), vec3(1.), step(5., f) * .8) : kind < 2.5 ? vec3(1., .1, .05) : vec3(1.)) * f; gl_PointSize = clamp(uSize * (.5 + sqrt(f) * .3) / -q.z, 2., 90.); if (f < .01) gl_PointSize = 0.; }`, fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - r); gl_FragColor = vec4(vC * (pow(a, 6.) * 3. + pow(a, 2.) * .1), 1.); }' }))
    this.lamps.frustumCulled = false; this.group.add(this.lamps)
  }
  set flex(v: number) { this.uniforms.uFlex.value = v }
  get flex() { return this.uniforms.uFlex.value }
  set flap(v: number) { this.uniforms.uFlap.value = v }
  set env(t: T.Texture | null) { if (!this.paints.envMap !== !t) this.paints.needsUpdate = true; this.paints.envMap = t }
  tick(time: number, pixels: number) { this.uniforms.uSpin.value = (time * 7) % 6283; const u = (this.lamps.material as T.ShaderMaterial).uniforms; u.uClock.value = time; u.uSize.value = pixels }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose?.() }); this.sun.dispose() }
}
