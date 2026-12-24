/** Small three-dimensional patterns made once on the graphics chip and shared by every picture. */
import * as T from 'three'
import { Fill } from './stage'

/** Bubbles along one side of the pattern before it repeats. */
export const PACK = 8
const hash = /* glsl */`
vec3 hash3(vec3 p) { uvec3 v = uvec3(ivec3(p) + 4096) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v) / 4294967295.; }
float puffs(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i; float best = 9.; for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) { vec3 k = vec3(a, b, c), q = k + hash3(mod(i + k, n) + n * 13.) - f; best = min(best, dot(q, q)); } return 1. - min(sqrt(best), 1.); }
float slope(vec3 i, vec3 f, vec3 k, float n) { vec3 g = hash3(mod(i + k, n) + n * 7.) * 2. - 1.; return dot(g, f - k); }
float soft(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 e = vec2(0., 1.);
  return mix(mix(mix(slope(i, f, e.xxx, n), slope(i, f, e.yxx, n), u.x), mix(slope(i, f, e.xyx, n), slope(i, f, e.yyx, n), u.x), u.y), mix(mix(slope(i, f, e.xxy, n), slope(i, f, e.yxy, n), u.x), mix(slope(i, f, e.xyy, n), slope(i, f, e.yyy, n), u.x), u.y), u.z); }`

function solid(gl: T.WebGLRenderer, size: number, channels: 2 | 4, body: string) {
  const t = new T.WebGL3DRenderTarget(size, size, size, { format: channels === 2 ? T.RGFormat : T.RGBAFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false, generateMipmaps: false }); t.texture.wrapR = T.RepeatWrapping
  const make = new Fill(`uniform float uLayer; out vec4 o; ${hash} void main() { vec3 p = vec3(vUv, (uLayer + .5) / ${size}.); ${body} }`, { uLayer: { value: 0 } })
  for (let k = 0; k < size; k++) { make.u.uLayer.value = k; make.draw(gl, t as unknown as T.WebGLRenderTarget, k) }
  make.dispose(); gl.setRenderTarget(null); return t
}
/** Red: soft wisps. Green: round billows, bright in the middle of each. Both repeat. */
export const billows = (gl: T.WebGLRenderer) => solid(gl, 96, 2, `
  float a = soft(p, 4.) + soft(p, 8.) * .5 + soft(p, 16.) * .25, c = puffs(p, 6.) * .6 + puffs(p, 12.) * .27 + puffs(p, 24.) * .13;
  o = vec4(clamp(.5 + a * .62, 0., 1.), clamp((c - .12) * 1.35, 0., 1.), 0., 1.);`)
/** Bubbles, or grains: red, how far to the nearest centre; green, how far to the wall shared with the next; blue, a number for each one. Alpha: a second, finer set of walls. */
export const cells = (gl: T.WebGLRenderer, size: number) => solid(gl, size, 4, `
  float n = 9.; vec3 q = p * n, i = floor(q), f = q - i, near = vec3(0.), id = vec3(0.); float best = 9.;
  for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) { vec3 k = vec3(a, b, c), h = hash3(mod(i + k, n)), w = k + mix(vec3(.5), h, .82) - f; float d = dot(w, w); if (d < best) { best = d; near = w; id = h; } }
  float wall = 9.; for (int a = -2; a < 3; a++) for (int b = -2; b < 3; b++) for (int c = -2; c < 3; c++) { vec3 k = vec3(a, b, c), w = k + mix(vec3(.5), hash3(mod(i + k, n)), .82) - f, e = w - near; if (dot(e, e) > 1e-4) wall = min(wall, dot(.5 * (near + w), normalize(e))); }
  o = vec4(min(sqrt(best), 1.), min(wall * 1.6, 1.), fract(id.x * 7.13 + id.y * 3.7), puffs(p, 24.));`)
/**
 * Bubbles again, for a close look: which way to the two nearest middles, in cells. Read without blending and measured again from the exact
 * spot, so every bubble stays perfectly round and every wall perfectly thin however close one looks. The fourth number packs two things:
 * the whole part is the bubble's own number (0 to 63), the rest is how big it may grow before it touches a neighbour.
 */
export async function packing(gl: T.WebGLRenderer, size: number, closed: () => boolean = () => false) {
  const make = () => { const t = new T.WebGL3DRenderTarget(size, size, size, { format: T.RGBAFormat, type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false, generateMipmaps: false }); t.texture.wrapR = T.RepeatWrapping; return t }
  const where = make(), next = make(), fill = new Fill(`uniform float uLayer, uWho; out vec4 o; ${hash}
const float n = ${PACK}.; vec3 middle(vec3 k) { return k + mix(vec3(.5), hash3(mod(k, n) + 61.), .78); }
void main() { vec3 q = vec3(vUv, (uLayer + .5) / ${size}.) * n, i = floor(q), a = vec3(0.), b = vec3(0.), ka = vec3(0.), kb = vec3(0.); float da = 99., db = 99.;
  for (int x = -2; x < 3; x++) for (int y = -2; y < 3; y++) for (int z = -2; z < 3; z++) { vec3 k = i + vec3(x, y, z), w = middle(k) - q; float d = dot(w, w); if (d < da) { db = da; b = a; kb = ka; da = d; a = w; ka = k; } else if (d < db) { db = d; b = w; kb = k; } }
  if (uWho > .5) { a = b; ka = kb; }
  float room = 9.; vec3 at = q + a; for (int x = -2; x < 3; x++) for (int y = -2; y < 3; y++) for (int z = -2; z < 3; z++) { vec3 w = middle(ka + vec3(x, y, z)) - at; float d = dot(w, w); if (d > 1e-3) room = min(room, sqrt(d) * .5); }
  vec3 h = hash3(mod(ka, n) + 23.); o = vec4(a, floor(fract(h.x + h.y * 3.1) * 63.99) + min(room, .95)); }`, { uLayer: { value: 0 }, uWho: { value: 0 } })
  for (const [k, t] of [where, next].entries()) { for (let z = 0; z < size; z++) {
    // A few layers at a time, so that the page does not stand still.
    if (z % 12 === 11) { gl.setRenderTarget(null); await new Promise(requestAnimationFrame); if (closed()) break }
    fill.u.uWho.value = k; fill.u.uLayer.value = z; fill.draw(gl, t as unknown as T.WebGLRenderTarget, z)
  } }
  fill.dispose(); if (!closed()) gl.setRenderTarget(null); return { where: where.texture, next: next.texture, fine: size / PACK, dispose() { where.dispose(); next.dispose() } }
}
