/** The block of land itself: its surface, the cuts through the rock, the table it stands on. */
import * as T from 'three'
import colorUrl from './art/color.webp?url'
import heightUrl from './art/height.webp?url'
import lightUrl from './art/light.webp?url'
import thingsUrl from './art/things.bin?url'
import { FLOOR, LIT, MOVE, NOISE, PLOT, RINGS, ROCK, SHADOW, smoothed, TOWN_R, TOWN_Y, TOWN_Z, world, X0, X1, Z0, Z1 } from './shade'

const GW = 281, GH = 141
export type Thing = { x: number; z: number; size: number; tint: number }
export type Map = { height: Float32Array; houses: Thing[]; trees: Thing[] }

const picture = async (url: string) => createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
export async function loadMap(): Promise<Map> {
  const [color, light, relief, bin] = await Promise.all([picture(colorUrl), picture(lightUrl), picture(heightUrl), fetch(thingsUrl).then(r => r.arrayBuffer())])
  const texture = (image: ImageBitmap) => { const t = smoothed(new T.Texture(image as unknown as HTMLImageElement)); t.flipY = false; t.needsUpdate = true; return t }
  world.uColor.value = texture(color); world.uLight.value = texture(light)
  const c = document.createElement('canvas'); c.width = GW; c.height = GH; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(relief, 0, 0); const px = g.getImageData(0, 0, GW, GH).data, height = new Float32Array(GW * GH)
  for (let i = 0; i < height.length; i++) height[i] = (px[i * 4] / 255) * 12.75
  const v = new DataView(bin), nh = v.getUint16(0, true), nt = v.getUint16(2, true), all: Thing[] = []
  for (let i = 0; i < nh + nt; i++) { const o = 4 + i * 6; all.push({ x: X0 + (v.getUint16(o, true) / 65535) * (X1 - X0), z: Z0 + (v.getUint16(o + 2, true) / 65535) * (Z1 - Z0), size: (v.getUint8(o + 4) / 255) * 2, tint: v.getUint8(o + 5) / 255 }) }
  return { height, houses: all.slice(0, nh), trees: all.slice(nh) }
}
export function heightAt(map: Map, x: number, z: number) {
  const u = Math.min(GW - 1.001, Math.max(0, (x - X0) * 2)), v = Math.min(GH - 1.001, Math.max(0, (z - Z0) * 2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = map.height, q = j * GW + i
  return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + GW] * (1 - a) + h[q + GW + 1] * a) * b
}

/** The ground is levelled where the town stands. */
const LEVEL = /* glsl */`float level(vec3 p) { float d = length(p.xz - vec2(uTown, ${TOWN_Z.toFixed(2)})); return mix(${TOWN_Y.toFixed(2)}, p.y, smoothstep(${(TOWN_R - 0.4).toFixed(2)}, ${(TOWN_R + 2.6).toFixed(2)}, d)); }
`
const uniforms = world as unknown as Record<string, T.IUniform>
const paint = (vertex: string, fragment: string, extra: Partial<T.ShaderMaterialParameters> = {}) => new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, ...extra })

function surface(map: Map) {
  const p: number[] = [], side: number[] = [], index: number[] = []
  for (const [from, to, s] of [[0, 84, -1], [84, 280, 1]] as const) {
    const first = p.length / 3, n = to - from + 1
    for (let j = 0; j < GH; j++) for (let i = from; i <= to; i++) { p.push(X0 + i * 0.5, map.height[j * GW + i], Z0 + j * 0.5); side.push(s) }
    for (let j = 0; j < GH - 1; j++) for (let i = 0; i < n - 1; i++) { const a = first + j * n + i, b = a + 1, c = a + n, d = c + 1; if ((i + j) % 2) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('side', new T.BufferAttribute(new Float32Array(side), 1)); g.setIndex(new T.BufferAttribute(new Uint32Array(index), 1))
  return new T.Mesh(g, paint(/* glsl */`attribute float side; varying vec3 vP, vW; varying float vSlope; ${MOVE} ${LEVEL}
void main() { vP = position; vP.y = level(position); vec3 a = vP; vW = move(a, side); vec3 e = move(a + vec3(.3, 0., .3), side); vSlope = (e.y - vW.y) / .42; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, /* glsl */`precision highp float;
varying vec3 vP, vW; varying float vSlope; uniform float uT, uTown, uPush, uSlip; ${NOISE} ${RINGS} ${LIT} ${ROCK} ${SHADOW}
float line(float v, float w) { float d = max(fwidth(v), 1e-4); return smoothstep(w + d, w, abs(v)); }
void main() {
  vec2 uv = mapAt(vP.xz); vec3 a = pow(texture2D(uColor, uv).rgb, vec3(2.2)), l = texture2D(uLight, uv).rgb; float sun = l.r * l.r, sky = l.g, water = smoothstep(.45, .55, l.b), gold = l.b < .47 ? l.b * 2.2 : 0.;
  a *= .86 + .3 * value2(vP.xz * 9.) * (1. - water);
  vec2 t = vP.xz - vec2(uTown, ${TOWN_Z.toFixed(2)}); float far = length(t), edge = far + (value2(vP.xz * 1.3) - .5) * 2.4, town = smoothstep(${(TOWN_R + 0.6).toFixed(2)}, ${(TOWN_R - 0.5).toFixed(2)}, edge) * (1. - water); vec3 glow = vec3(0.);
  if (town > 0.) {
    // Streets with lamps and traffic, parks between them.
    vec2 g = t / ${PLOT}, cell = floor(g), q = abs(fract(g) - .5); float street = max(q.x, q.y), road = smoothstep(.4, .43, street), park = step(.86, hash1(cell + 3.)), avenue = max(line(t.x, .1), line(t.y, .1));
    vec3 pave = mix(mix(vec3(.17, .15, .125), vec3(.05, .17, .11), park), vec3(.09, .08, .09), road); a = mix(a, pave, town); sun = mix(sun, .62, town); sky = mix(sky, .82, town);
    float along = q.x > q.y ? g.y : g.x, way = q.x > q.y ? sign(fract(g.x) - .5) : sign(fract(g.y) - .5), lane = q.x > q.y ? cell.x + step(.5, fract(g.x)) : cell.y + step(.5, fract(g.y)); float car = fract(along * 1.6 + way * uTime * (.16 + .1 * hash1(vec2(lane, 5.))) + hash1(vec2(lane, way)));
    glow += town * (road + .1 * (1. - park)) * (vec3(1., .5, .15) * 1.05 + (way > 0. ? vec3(1., .85, .6) : vec3(1., .16, .06)) * smoothstep(.12, .0, abs(car - .5)) * 1.5 * step(.35, hash1(vec2(floor(along * 1.6 + way * uTime * .16), lane)))) * (.35 + .9 * uDim); glow += town * avenue * vec3(1., .62, .24) * 1.3 * (.35 + uDim);
  }
  sun *= shade(vP + vec3(0., .05, 0.)); vec3 c = a * (lamp() * sun + room() * (.25 + .75 * sky) * (1.5 - .4 * sky));
  // Slopes of a passing ripple catch or lose the light.
  c *= clamp(1. - vSlope * 1.6, .35, 1.9);
  vec3 look = normalize(uEye - vW);
  if (water > 0.) { vec2 w = vP.xz * 2.6; float n = value2(w + uTime * .22) - value2(w + 9. - uTime * .17); vec3 m = normalize(vec3(n * .16 - vSlope * .5, 1., (value2(w.yx - uTime * .2) - .5) * .16)); float s = pow(clamp(dot(reflect(-LAMP, m), look), 0., 1.), 60.); c += water * (lamp() * s * .5 * sun + room() * pow(clamp(1. - look.y, 0., 1.), 3.) * .35); }
  c = mix(c, vec3(1.5, .96, .34) * (.25 + sun * .9 + .16 * sky) * (1. - uDim * .6), gold);
  // Straight lines laid across the fault before anything moved.
  float z = abs(fract((vP.z + 35.) / 7. - .5) - .5) * 7.; float lay = uLines * smoothstep(.1 + fwidth(vP.z), .1, z) * (1. - town), tense = clamp((uPush - uSlip) / 13. * 100. / (vP.x * vP.x + 100.), 0., 1.2);
  // Load in the rock, strongest near the fault, warms the lines and the ground.
  c = mix(c, c * vec3(1.9, .62, .4), uLines * tense * .55); c = mix(c, mix(vec3(1.9, 1.2, .42), vec3(4.2, .62, .14), smoothstep(.12, .95, tense)) * (.5 + .6 * sky), lay * .94);
  float crack = abs(vP.x + (value2(vec2(vP.z * 1.2, 2.)) - .5) * .5); c *= 1. - .5 * uScar * smoothstep(.5, .1, crack) ; c += vec3(1.9, 1.1, .32) * uScar * smoothstep(.17, .06, crack) * (.42 + sun) + vec3(5., 1.1, .2) * uHot * smoothstep(.6, .0, crack);
  // The ring inside which the slow wave wins.
  float ring = distance(vP.xz, uHypo.xz); c += uBlind * vec3(1.5, .34, .14) * (smoothstep(.16 + fwidth(ring), .16, abs(ring - 20.8)) * .8 + step(ring, 20.8) * .035 * (1. + step(.5, fract((vP.x + vP.z) * .5)))) * (1. - town * .6);
  // The call has reached the town.
  float call = uAlarm * 15. - far; c += vec3(.36, 1., .8) * step(0., uAlarm) * exp(-call * call / 1.1) * 2.2 * exp(-uAlarm * 1.5);
  c += rings(vP) * (.4 + .6 * sky) + glow; gl_FragColor = vec4(c, blur(vW));
}`))
}

/** Load on the fault and when each patch last went, for the cut along the fault. */
export const patches = { uFault: { value: null as T.DataTexture | null }, uFaceOn: { value: 0 }, uStep: { value: 999 } }

/** Upright cuts: the four sides, and the two faces of the fault. */
function cuts(map: Map) {
  const p: number[] = [], n: number[] = [], extra: number[] = [], index: number[] = [], ROWS = 30
  const wall = (points: Array<[number, number]>, normal: [number, number], side: number) => {
    const first = p.length / 3; let s = 0
    points.forEach(([x, z], k) => { if (k) s += Math.hypot(x - points[k - 1][0], z - points[k - 1][1]); const top = heightAt(map, x, z); for (let r = 0; r <= ROWS; r++) { const v = r / ROWS; p.push(x, r === 0 ? top : top + (FLOOR - top) * v ** 1.15, z); n.push(normal[0], 0, normal[1]); extra.push(normal[0] ? z : x, top, side) } })
    for (let k = 0; k < points.length - 1; k++) for (let r = 0; r < ROWS; r++) { const a = first + k * (ROWS + 1) + r, b = a + ROWS + 1; index.push(a, a + 1, b, b, a + 1, b + 1) }
  }
  const run = (a: number, b: number, step: number, at: (v: number) => [number, number]) => { const r: Array<[number, number]> = [], m = Math.round(Math.abs(b - a) / step); for (let i = 0; i <= m; i++) r.push(at(a + ((b - a) * i) / m)); return r }
  wall(run(X0, 0, 0.5, x => [x, Z1]), [0, 1], -1); wall(run(0, X1, 0.5, x => [x, Z1]), [0, 1], 1); wall(run(X1, 0, 1, x => [x, Z0]), [0, -1], 1); wall(run(0, X0, 1, x => [x, Z0]), [0, -1], -1)
  wall(run(Z1, Z0, 0.5, z => [X1, z]), [1, 0], 1); wall(run(Z0, Z1, 0.5, z => [X0, z]), [-1, 0], -1); wall(run(Z1, Z0, 0.5, z => [0, z]), [1, 0], -1); wall(run(Z0, Z1, 0.5, z => [0, z]), [-1, 0], 1)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('extra', new T.BufferAttribute(new Float32Array(extra), 3)); g.setIndex(new T.BufferAttribute(new Uint32Array(index), 1))
  return new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { ...uniforms, uFault: patches.uFault, uFaceOn: patches.uFaceOn, uStep: patches.uStep, uFine: { value: 1 } }, side: T.DoubleSide,
    vertexShader: /* glsl */`attribute vec3 extra; varying vec3 vP, vW, vN, vE; ${MOVE} ${LEVEL}
void main() { vP = position; vE = extra; float top = level(vec3(position.x, extra.y, position.z)); if (position.y > extra.y - .001) vP.y = top; vE.y = top; vN = normal; vW = move(vP, extra.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: /* glsl */`precision highp float; varying vec3 vP, vW, vN, vE; uniform float uT, uFaceOn, uStep, uFine; uniform sampler2D uFault; ${NOISE} ${RINGS} ${LIT} ${ROCK}
void main() {
  vec4 k = rock(vP, vE.x, vE.y, vE.z, uFine); vec3 a = k.rgb; float deep = vE.y - vP.y, face = step(abs(vP.x), .01) * step(.5, abs(vN.x));
  // Where the sea or the river is cut through, water stands on its bed.
  float wet = texture2D(uLight, mapAt(clamp(vP.xz, vec2(${(X0 + 0.2).toFixed(1)}, ${(Z0 + 0.2).toFixed(1)}), vec2(${(X1 - 0.2).toFixed(1)}, ${(Z1 - 0.2).toFixed(1)})))).b; if (wet > .5) { float bottom = 1.5 * smoothstep(.5, .8, wet) + .3 * value2(vec2(vE.x * .6, 3.)); if (deep < bottom) { a = mix(vec3(.12, .42, .5), vec3(.03, .15, .27), clamp(deep / 1.4, 0., 1.)); k.a = smoothstep(.09, .0, abs(deep - bottom)); } }
  vec3 look = normalize(uEye - vW), n = normalize(vN + vec3(0., (value2(vec2(vE.x, vP.y) * 1.4) - .5) * .05, 0.));
  float high = smoothstep(${FLOOR.toFixed(1)}, 2., vP.y), rim = smoothstep(1.4, 0., deep) * .2;
  // Lit by the room; the front and the right-hand side get different amounts.
  vec3 c = a * mix(vec3(1.12, 1.02, .9), vec3(.3, .34, .42), uDim) * (.34 + .74 * high + rim) * (abs(vN.x) > .5 ? .62 : 1.);
  float shine = pow(clamp(dot(reflect(-normalize(vec3(-.3, .5, 1.)), n), look), 0., 1.), 18.); c += vec3(1., .9, .75) * shine * .05 * (1. - uDim * .5);
  float glint = .55 + .6 * pow(clamp(dot(reflect(-normalize(vec3(-.45, .42, 1.)), normalize(vN + vec3(0., (value2(vec2(vE.x * .5, vP.y)) - .5) * .5, 0.))), look), 0., 1.), 5.);
  c = mix(c, vec3(1.75, 1.04, .34) * glint * (.35 + .65 * high) * mix(1., .45, uDim), k.a);
  if (face < .5) { float crack = abs(vP.x + (value2(vec2(vP.y * .8, 4.)) - .5) * .6 * smoothstep(-20., -4., vP.y)), wide = mix(.34, .1, smoothstep(-22., -2., vP.y)); if (abs(vN.z) > .5) { float hold = smoothstep(-37., -30., vP.y); c *= 1. - .72 * smoothstep(wide * 2.6, wide * .4, crack) * hold; c += (vec3(1.8, 1.05, .32) * uScar * .75 + vec3(6., 1.2, .2) * uHot * smoothstep(-22., -8., vP.y)) * smoothstep(wide, wide * .3, crack) * step(-16., vP.y); } }
  else if (uFaceOn > 0.) {
    // The stuck wall, patch by patch: how much load each one holds, and the break running across it.
    vec2 q = vec2((vP.z + 35.) / 70., (-vP.y - .4) / 15.); if (q.y > 0. && q.y < 1.) { vec2 g = q * vec2(48., 12.), i = (floor(g) + .5) / vec2(48., 12.); vec4 v = texture2D(uFault, i); vec2 e = abs(fract(g) - .5); float tile = smoothstep(.5, .4, max(e.x, e.y)), load = v.r;
      vec3 heat = mix(vec3(.035, .1, .2), vec3(.1, .34, .36), smoothstep(.05, .4, load)); heat = mix(heat, vec3(1., .62, .16), smoothstep(.4, .78, load)); heat = mix(heat, vec3(1.7, .2, .06), smoothstep(.78, 1., load)); float since = uStep - v.g * 255.; float run = v.b > .5 && since > 0. ? exp(-since * .22) : 0.;
      c = mix(c, heat * (.42 + .5 * tile) * (.8 + .35 * value2(g * 3.)), uFaceOn * .93); c += uFaceOn * tile * vec3(7., 3.4, 1.) * run; } }
  c += rings(vP) * (.8 + .4 * value2(vec2(vE.x, vP.y) * 3.)); gl_FragColor = vec4(c, blur(vW));
}` }))
}
/** Dark lacquer. The block is mirrored in it by tracing the mirror ray to its two near sides. */
function table() {
  const mesh = new T.Mesh(new T.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2).translate(30, FLOOR - 0.15, 0), paint(/* glsl */`varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, /* glsl */`precision highp float; varying vec3 vW; uniform float uT, uPush, uOpen; ${NOISE} ${LIT} ${ROCK}
float box(vec2 p, vec2 a, vec2 b) { vec2 m = (a + b) * .5, h = (b - a) * .5, d = abs(p - m) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
void main() {
  vec3 look = normalize(vW - uEye); float gap = box(vW.xz, vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)}), vec2(${X1.toFixed(1)} + uOpen, ${Z1.toFixed(1)}));
  vec3 base = vec3(.058, .03, .021) * (.75 + .5 * cloud(vec2(vW.x * .02, vW.z * .5))); float pool = exp(-dot(vW.xz - vec2(28., 0.), vW.xz - vec2(28., 0.)) / 16000.);
  vec3 c = base * (pool * 1.9 + .05) * mix(1., .4, uDim); c *= mix(.12, 1., smoothstep(-2., 26., gap));
  // Mirror ray against the front and the right side.
  vec3 r = vec3(look.x, -look.y, look.z); float best = 1e9; vec3 hit = vec3(0.); float s = 0., bright = 1.;
  float t = (${Z1.toFixed(1)} - vW.z) / r.z; vec3 h = vW + r * t; if (t > 0. && r.z < 0. && h.x > ${X0.toFixed(1)} && h.x < ${X1.toFixed(1)} + uOpen) { best = t; hit = h; s = h.x; }
  t = (${X1.toFixed(1)} + uOpen - vW.x) / r.x; h = vW + r * t; if (t > 0. && t < best && r.x < 0. && abs(h.z) < 35.) { best = t; hit = h; s = h.z; bright = .62; }
  if (best < 1e8 && hit.y < 0.5) { float up = hit.y - (${FLOOR.toFixed(1)}); hit.x -= hit.x > uOpen ? uOpen : 0.; vec4 k = rock(hit, s, .5, sign(hit.x), 0.); vec3 m = mix(k.rgb, vec3(1.7, 1., .33), k.a * .6) * mix(1., .3, uDim) * (.34 + .6 * up / 39.) * bright; c += m * exp(-up * .06) * (.07 + .5 * pow(clamp(1. + look.y, 0., 1.), 3.)); }
  c = mix(c, vec3(.0), 0.); float far = length(vW.xz - vec2(28., 0.)); gl_FragColor = vec4(c, blur(vW) * .8); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.024, .0145, .0105) * mix(1., .5, uDim), smoothstep(140., 420., far));
}`)); return mesh
}

export class Land {
  readonly group = new T.Group()
  readonly face = new Uint8Array(48 * 12 * 4)
  constructor(map: Map) {
    const t = patches.uFault.value = new T.DataTexture(this.face, 48, 12, T.RGBAFormat); t.minFilter = t.magFilter = T.NearestFilter; t.flipY = false; t.needsUpdate = true
    for (const m of [surface(map), cuts(map), table()]) { m.frustumCulled = false; this.group.add(m) }
  }
}
