/**
 * The real shape of the Moon. Heights come from laser and camera maps (tools/bake_ground.py); slopes and the long
 * shadows are worked out here from the heights and the place of the Sun. Craters too small for the maps are drawn in.
 */
import * as T from 'three'
import { dice, inflate, mix, noise2, RAD } from './math'
import { over } from './stage'

// The next landscape is built while the previous scene is still flying.
// Only publish a completed map. Suspending between rows leaves the sampling,
// triangle winding and the order of the seeded crater impacts unchanged.
export function advanceGround<T>(work: Generator<void, T>, budgetMs = 3): T | undefined {
  const until = performance.now() + budgetMs
  do {
    const part = work.next()
    if (part.done) return part.value
  } while (performance.now() < until)
}

export const MOON = 1737400
export type Tile = { w: number; h: number; stepX: number; stepY: number; west: number; north: number; heights: Float32Array }
export async function openTile(data: ArrayBuffer): Promise<Tile> {
  const head = new DataView(data), w = head.getUint32(4, true), h = head.getUint32(8, true), [stepX, stepY, unit, base, west, north] = [12, 16, 20, 24, 28, 32].map(o => head.getFloat32(o, true))
  const n = w * h
  if (head.getUint32(0) !== 0x4d4f4f4e || w < 2 || h < 2 || n > 4096 ** 2 || !(stepX > 0 && stepY > 0)) throw new Error('Invalid MOON height map')
  const raw = await inflate(new Uint8Array(data, 36))
  if (raw.length !== n * 2) throw new Error('Incomplete MOON height map')
  const q = new Int32Array(n), heights = new Float32Array(n)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++, i++) { const z = raw[i] | (raw[n + i] << 8); row += z & 1 ? -((z + 1) >> 1) : z >> 1; q[i] = row + (y ? q[i - w] : 0); heights[i] = q[i] * unit + base }
  return { w, h, stepX, stepY, west, north, heights }
}
/** Height at a point given in the tile's own units; undefined outside. */
export function heightAt(t: Tile, x: number, y: number) {
  const u = (x - t.west) / t.stepX, v = (t.north - y) / t.stepY; if (u < 0 || v < 0 || u > t.w - 1.001 || v > t.h - 1.001) return undefined
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = t.heights, o = j * t.w + i
  return mix(mix(a[o], a[o + 1], f), mix(a[o + t.w], a[o + t.w + 1], f), g)
}
/** Slopes (red, green), sunlight reaching the spot (blue) and height (alpha), for a Sun at this height and azimuth in degrees. */
export function* lightTile(t: Tile, metre: number, sunHeight: number, azimuth: number): Generator<void, T.DataTexture> {
  const { w, h, heights: a } = t, sx = t.stepX * metre, sy = t.stepY * metre, out = new Uint8Array(w * h * 4), top = new Float32Array(w * h), az = azimuth * RAD, dx = Math.sin(az), dy = Math.cos(az), toEast = dx > 0
  // Walk away from the Sun column by column, carrying the height the shadow edge still has.
  const run = sx / Math.abs(dx), fall = run * Math.tan(sunHeight * RAD), side = (dy / Math.abs(dx)) * (sx / sy), soft = 1 / (run * 0.05 + fall * 0.35)
  let low = Infinity, high = -Infinity
  for (let c = 0; c < w; c++) {
    const x = toEast ? w - 1 - c : c, from = toEast ? x + 1 : x - 1
    for (let y = 0; y < h; y++) {
      const i = y * w + x
      if (a[i] < low) low = a[i]
      if (a[i] > high) high = a[i]
      if (!c) { top[i] = a[i]; continue }
      const v = Math.min(h - 1.001, Math.max(0, y - side)), j = Math.floor(v), f = v - j, p = j * w + from
      top[i] = Math.max(a[i], top[p] * (1 - f) + top[p + w] * f - fall)
    }
    if (c % 16 === 15) yield
  }
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const e = a[i + (x < w - 1 ? 1 : 0)] - a[i - (x ? 1 : 0)], n = a[i - (y ? w : 0)] - a[i + (y < h - 1 ? w : 0)]
      const nx = -e / (2 * sx), ny = -n / (2 * sy), k = 1 / Math.hypot(nx, ny, 1)
      out[i * 4] = Math.round((nx * k * 0.5 + 0.5) * 255)
      out[i * 4 + 1] = Math.round((ny * k * 0.5 + 0.5) * 255)
      out[i * 4 + 2] = Math.round(255 * Math.max(0, 1 - (top[i] - a[i]) * soft))
      out[i * 4 + 3] = Math.round((255 * (a[i] - low)) / (high - low || 1))
    }
    if (y % 16 === 15) yield
  }
  const map = new T.DataTexture(out, w, h); map.flipY = false; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true; return map
}

/** `rise` gives the height at a place in the patch, both counted in patches. */
export type CraterMap = T.DataTexture & { rise: (u: number, v: number) => number }
/** A patch of small craters that repeats: slopes in red and green, brightness in blue. */
export function* smallCraters(size: number): Generator<void, CraterMap> {
  const h = new Float32Array(size * size), roll = dice(11), rough = [noise2(3, 16), noise2(4, 32), noise2(5, 64), noise2(6, 128)]
  const scales = [16, 32, 64, 128].map(s => s / size), gains = [2.6, 1.5, 0.95, 0.6]
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      let v = 0
      for (let k = 0; k < rough.length; k++) v += (rough[k](x * scales[k], y * scales[k]) - 0.5) * gains[k]
      h[i] = v * (size / 1024)
    }
    if (y % 8 === 7) yield
  }
  const fresh = new Float32Array(size * size)
  // Many small ones, few large ones: twice as small, four times as many. Old ones are worn flat.
  const largest = size / 13, smallest = 2.2, list = Array.from({ length: 2600 }, () => { const u = roll(); return { r: Math.min(largest, smallest / Math.sqrt(1 - u * (1 - (smallest / largest) ** 2))), x: roll() * size, y: roll() * size, age: roll() } }).sort((a, b) => b.r - a.r)
  for (const [index, c] of list.entries()) {
    const depth = c.r * (0.05 + 0.3 * (1 - c.age) ** 2.2), reach = c.r * 2.1, x0 = Math.floor(c.x - reach), y0 = Math.floor(c.y - reach), x1 = Math.ceil(c.x + reach), y1 = Math.ceil(c.y + reach)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - c.x, y - c.y) / c.r; if (d > 2.1) continue
        const i = (((y % size) + size) % size) * size + (((x % size) + size) % size), rim = 0.22 * depth
        h[i] += d < 1 ? -depth + (depth + rim) * d ** (2 + (1 - c.age)) : rim * Math.max(0, 1 - (d - 1) / 1.1) ** 3
        if (c.age < 0.12) fresh[i] = Math.max(fresh[i], (1 - d / 2.1) ** 1.4 * (1 - c.age / 0.12))
      }
      if (c.r > 25 && y % 32 === 0) yield
    }
    if (index % 16 === 0) yield
  }
  const out = new Uint8Array(size * size * 4), at = (x: number, y: number) => h[(((y + size) % size) * size) + ((x + size) % size)]
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) / 2, ny = (at(x, y + 1) - at(x, y - 1)) / 2, k = 1 / Math.hypot(nx, ny, 1), low = (at(x + 3, y) + at(x - 3, y) + at(x, y + 3) + at(x, y - 3)) / 4 - at(x, y)
      out[i * 4] = Math.round((nx * k * 0.5 + 0.5) * 255); out[i * 4 + 1] = Math.round((ny * k * 0.5 + 0.5) * 255); out[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(128 + 90 * fresh[i] - low * 26))); out[i * 4 + 3] = 255
    }
    if (y % 16 === 15) yield
  }
  const map: CraterMap = Object.assign(new T.DataTexture(out, size, size), { rise: (u: number, v: number) => h[(((Math.floor(v * size) % size) + size) % size) * size + (((Math.floor(u * size) % size) + size) % size)] / size }); map.wrapS = map.wrapT = T.RepeatWrapping; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true; return map
}

export type GroundLight = { uSun: T.IUniform<T.Vector3>; uCentre: T.IUniform<T.Vector3>; uPole: T.IUniform<T.Vector3>; uSmall: T.IUniform<T.Texture | null>; uCraft: T.IUniform<T.Vector4>; uPads: T.IUniform<T.Vector3[]>; uShadow: T.IUniform<T.Texture | null>; uShadowTo: T.IUniform<T.Matrix4>; uDust: T.IUniform<T.Vector4>; uTime: T.IUniform<number>; uGain: T.IUniform<number> }
export const groundLight = (): GroundLight => ({ uSun: { value: new T.Vector3(1, 0.2, 0) }, uCentre: { value: new T.Vector3(0, -MOON, 0) }, uPole: { value: new T.Vector3(0, 0, -1) }, uSmall: { value: null }, uCraft: { value: new T.Vector4() }, uPads: { value: Array.from({ length: 4 }, () => new T.Vector3()) }, uShadow: { value: null }, uShadowTo: { value: new T.Matrix4() }, uDust: { value: new T.Vector4() }, uTime: { value: 0 }, uGain: { value: 1 } })

/** Light on lunar soil: hardly dimmer toward the edge, brightest with the Sun behind you. */
const soil = /* glsl */`
uniform vec3 uSun, uCentre, uPole; uniform sampler2D uSmall, uMap, uTint, uFine, uShadow; uniform vec3 uPads[4]; uniform vec4 uCraft, uDust, uRepeat, uTintBox, uFineBox; uniform mat4 uShadowTo; uniform float uTime, uGain, uTinted, uCrisp, uEdge, uWest;
varying vec3 vAt; varying vec2 vUv;
float hashy(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wavy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hashy(i), hashy(i + vec2(1., 0.)), f.x), mix(hashy(i + vec2(0., 1.)), hashy(i + vec2(1.)), f.x), f.y); }
void main() {
  vec4 big = texture2D(uMap, vUv); vec2 lean = (big.rg * 2. - 1.) * uCrisp; float lit = big.b, tone = 1.;
  vec2 a = vUv * uRepeat.xy; mat2 turn = mat2(.8, .6, -.6, .8);
  vec4 s1 = texture2D(uSmall, a), s2 = texture2D(uSmall, turn * a * 2.63 + .37), s3 = texture2D(uSmall, a * uRepeat.z), s4 = texture2D(uSmall, turn * a * uRepeat.z * 3.1 + .11);
  vec2 k2 = (s2.rg * 2. - 1.) * turn, k4 = (s4.rg * 2. - 1.) * turn;
  lean += ((s1.rg * 2. - 1.) * .8 + k2 * .75 + (s3.rg * 2. - 1.) * .75 + k4 * .7) * uRepeat.w;
  tone *= mix(1., (s1.b + s2.b + s3.b + s4.b) * .5, .55);
  vec3 up = normalize(vAt - uCentre), east = normalize(cross(uPole, up)), north = cross(up, east), n = normalize(up + east * lean.x + north * lean.y), eye = normalize(cameraPosition - vAt);
  // Far off, one pixel holds many small slopes, some lit and some dark: their light runs together instead of switching between black and white.
  vec2 ax = dFdx(a), ay = dFdy(a); vec4 lost = smoothstep(vec4(6.), vec4(200.), sqrt(max(dot(ax, ax), dot(ay, ay))) * 1024. * vec4(1., 2.63, uRepeat.z, uRepeat.z * 3.1));
  float mixed = .02 + .17 * uRepeat.w * sqrt(dot(lost, vec4(.64, .56, .56, .49))), toward = dot(n, uSun), sun = .5 * (toward + sqrt(toward * toward + mixed * mixed * .25));
  float look = max(mix(dot(n, eye), dot(up, eye), .3), 0.) + .025, phase = dot(eye, uSun);
  vec3 base = vec3(.132, .127, .118);
  if (uTinted > 0.) { vec3 k = texture2D(uTint, (vUv - uTintBox.xy) * uTintBox.zw).rgb; base = k * k * (k * .3 + .7) * vec3(1., .97, .92); }
  if (uFineBox.w > 0.) { vec2 at = (vUv - uFineBox.xy) * uFineBox.zw + ((s3.rg + s4.rg) * 2. - 2.) * vec2(.0011, .003), in_ = smoothstep(vec2(0.), vec2(.02, .06), at) * smoothstep(vec2(1.), vec2(.98, .94), at); float k = texture2D(uFine, at).g * 2.; base *= mix(1., k * k * .5 + k * .5, in_.x * in_.y); tone = mix(1., tone, .6) * (1. + (s3.b + s4.b - 1.) * 1.5); }
  base *= tone;
  // Shadow of the ship, softer the longer it is.
  if (uCraft.w > 0.) { vec4 q = uShadowTo * vec4(vAt, 1.); vec2 at = q.xy * .5 + .5; if (all(greaterThan(at, vec2(0.))) && all(lessThan(at, vec2(1.)))) { float long_ = length(vAt - uCraft.xyz); lit *= 1. - textureLod(uShadow, at, clamp(log2(max(long_ * .0093 / .035, 1.)), 0., 7.)).r * uCraft.w; } }
  // The ground receives less bounced light within a few centimetres
  // of each 1 m landing pad. The pads rise and bank with the legs.
  if (uCraft.w > 0. && abs(vAt.y - uPads[0].y) < 1.9 && distance(vAt.xz, uCraft.xz) < 6.) {
    float near_ = 0.;
    for (int i = 0; i < 4; ++i) {
      vec3 d = vAt - uPads[i];
      near_ = max(near_, (1. - smoothstep(.12, .84, dot(d.xz, d.xz))) * (1. - smoothstep(.06, .62, abs(d.y))));
    }
    base *= 1. - .81 * near_;
    lit *= 1. - .68 * near_;
  }
  float back = uTinted > 0. ? 2.1 : 2.6 * (1. + .75 * exp((phase - 1.) * 9.) + .22 * phase);
  vec3 c = base * (lit * sun / (sun + look + .06 * uTinted) * back + .014 * (1. + dot(n, up)) + .03 * max(.1 - toward, 0.));
  // Dust blown out along the ground by the engine.
  if (uDust.w > 0.) {
    vec2 out_ = vAt.xz - uDust.xy; float r = length(out_), way = atan(out_.y, out_.x), t = uTime;
    float streak = wavy(vec2(way * 14., r * .05 - t * 2.4)) * .5 + wavy(vec2(way * 37. + 3., r * .11 - t * 3.6)) * .32 + wavy(vec2(way * 90., r * .3 - t * 6.)) * .18;
    float thick = uDust.w * smoothstep(.8, 5., r) * exp(-r / uDust.z) * smoothstep(.22, .75, streak + .12);
    c = mix(c, vec3(.30, .29, .27) * (.5 + .7 * phase * phase + .35 * uSun.y) * (.2 + .8 * lit), clamp(thick * 1.25, 0., .93));
  }
  float edge = 1.; if (uEdge > 0.) { vec2 e = min(vUv, 1. - vUv) / uEdge; if (uWest > 0.) e.x = (1. - vUv.x) / uEdge; edge = smoothstep(0., 1., min(e.x, e.y)); }
  gl_FragColor = vec4(c * uGain * edge, edge);
}`

const standing = 'invariant gl_Position; varying vec3 vAt; varying vec2 vUv; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }'
export type GroundPatch = { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; tile: Tile }
/**
 * `place` puts column, row and height into the scene. `thin` skips map points; `skip` leaves a hole for a finer patch.
 * `repeat`: how often the small craters repeat across and down, how much smaller the second set is, how strong they are.
 */
export function* layGround(tile: Tile, light: GroundLight, map: T.Texture, thin: number, place: (x: number, y: number, h: number, out: T.Vector3) => void, repeat: [number, number, number, number], options: { skip?: (x: number, y: number) => boolean; height?: (x: number, y: number, h: number) => number; tint?: T.Texture; tintBox?: [number, number, number, number]; crisp?: number; edge?: number; /** The west edge does not fade: it lies behind the horizon. */ west?: boolean } = {}): Generator<void, GroundPatch> {
  const nx = Math.floor((tile.w - 1) / thin) + 1, ny = Math.floor((tile.h - 1) / thin) + 1
  const at = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), p = new T.Vector3()
  const corners = new Uint32Array((nx - 1) * (ny - 1) * 6)
  for (let j = 0, k = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++, k++) {
      const x = tile.west + i * thin * tile.stepX, y = tile.north - j * thin * tile.stepY, h = tile.heights[j * thin * tile.w + i * thin]
      place(x, y, options.height ? options.height(x, y, h) : h, p)
      p.toArray(at, k * 3)
      uv[k * 2] = (i * thin + 0.5) / tile.w
      uv[k * 2 + 1] = (j * thin + 0.5) / tile.h
    }
    if (j % 16 === 15) yield
  }
  let count = 0
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      if (options.skip?.(tile.west + (i + 0.5) * thin * tile.stepX, tile.north - (j + 0.5) * thin * tile.stepY)) continue
      const a = j * nx + i
      corners[count++] = a; corners[count++] = a + nx; corners[count++] = a + 1
      corners[count++] = a + 1; corners[count++] = a + nx; corners[count++] = a + nx + 1
    }
    if (j % 32 === 31) yield
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setIndex(new T.BufferAttribute(corners.subarray(0, count), 1))
  g.computeBoundingSphere()
  const material = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...light, uMap: { value: map }, uRepeat: { value: new T.Vector4(...repeat) }, uTint: { value: options.tint ?? map }, uTinted: { value: options.tint ? 1 : 0 }, uTintBox: { value: new T.Vector4(...(options.tintBox ?? [0, 0, 1, 1])) }, uFine: { value: map }, uFineBox: { value: new T.Vector4() }, uCrisp: { value: options.crisp ?? 1 }, uEdge: { value: options.edge ?? 0 }, uWest: { value: options.west ? 1 : 0 } }, ...(options.edge ? { ...over, depthTest: true, depthWrite: true } : {}), forceSinglePass: true, vertexShader: standing, fragmentShader: `precision highp float; ${soil}` })
  const mesh = new T.Mesh(g, material)
  // Where the edge fades you could look through one hill at the next. Drawing the depth first leaves only the nearest.
  if (options.edge) { const first = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, colorWrite: false, vertexShader: standing, fragmentShader: 'void main() { gl_FragColor = vec4(0.); }' })); first.renderOrder = -1; mesh.add(first) }
  return { mesh, tile }
}
