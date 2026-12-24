/** Every word at its place in the model's mind, pressed flat. Where many words crowd together there is land. */
import * as T from 'three'
import { skyGlsl, type Light } from './light'

export type Atlas = { /** The words, commonest first. */ words: string[]; /** Places, -1 to 1. */ x: number[]; z: number[]; /** Nearest words in the full space, closest first. */ near: number[][]; /** Names we gave to the islands: name, x, z. */ names: [string, number, number][] }
/** Half-width of the sea in the units of the picture. */
export const SEA = 78
const GRID = 400, HALF = SEA * 1.32

/** Signed distance from the shore for every point of a square: land where words are dense. */
export function shore(x: readonly number[], z: readonly number[]) {
  const thick = new Float32Array(GRID * GRID), cell = 2 * HALF / GRID, r = 3.1 / cell, reach = Math.ceil(r * 2.6)
  x.forEach((_, i) => { const cx = (x[i] * SEA + HALF) / cell, cy = (z[i] * SEA + HALF) / cell; for (let b = Math.max(0, Math.floor(cy - reach)); b <= Math.min(GRID - 1, cy + reach); b++) for (let a = Math.max(0, Math.floor(cx - reach)); a <= Math.min(GRID - 1, cx + reach); a++) thick[b * GRID + a] += Math.exp(-((a - cx) ** 2 + (b - cy) ** 2) / (r * r)) })
  const land = Uint8Array.from(thick, v => v > .62 ? 1 : 0), to = (want: number) => { const d = Float32Array.from(land, v => v === want ? 0 : 1e6); sweep(d); return d }, a = to(1), b = to(0)
  return Float32Array.from(land, (_, i) => (Math.sqrt(b[i]) - Math.sqrt(a[i])) * cell)
}
/** Exact squared distance to the nearest zero (Felzenszwalb and Huttenlocher), first along rows, then columns. */
function sweep(d: Float32Array) {
  const f = new Float32Array(GRID), v = new Int32Array(GRID), z = new Float32Array(GRID + 1)
  const line = (at: (i: number) => number) => { for (let i = 0; i < GRID; i++) f[i] = d[at(i)]; let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9; for (let q = 1; q < GRID; q++) { let s: number; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)) } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e9 } k = 0; for (let q = 0; q < GRID; q++) { while (z[k + 1] < q) k++; d[at(q)] = (q - v[k]) ** 2 + f[v[k]] } }
  for (let y = 0; y < GRID; y++) line(i => y * GRID + i); for (let x = 0; x < GRID; x++) line(i => i * GRID + x)
}

/** From how far away each word may be shown without covering a commoner one. `scale` is the height of a word for every unit of distance. */
export function thin(atlas: Pick<Atlas, 'words' | 'x' | 'z'>, half: Float32Array, scale: number, names: readonly { x: number; z: number; half: number }[] = []) {
  const seen = new Float32Array(atlas.words.length).fill(0)
  for (const far of [260, 200, 150, 115, 88, 67, 51, 39, 30, 23, 17]) {
    const tall = heightAt(far, scale), put: number[] = [], cell = tall * 3, grid = new Map<string, number[]>()
    const under = far > NAMED ? names : []
    const fits = (i: number) => { const x = atlas.x[i] * SEA, z = atlas.z[i] * SEA; if (under.some(n => Math.abs(n.x - x) < n.half * far + half[i] * tall && Math.abs(n.z - z) < tall * 1.5)) return false; const a = Math.floor(x / cell), b = Math.floor(z / cell); for (let p = a - 2; p <= a + 2; p++) for (let q = b - 1; q <= b + 1; q++) for (const j of grid.get(`${p} ${q}`) ?? []) if (Math.abs(atlas.x[j] * SEA - x) < (half[i] + half[j]) * tall * 1.02 && Math.abs(atlas.z[j] * SEA - z) < tall * 1.12) return false; const key = `${a} ${b}`; grid.set(key, [...grid.get(key) ?? [], i]); put.push(i); return true }
    for (let i = 0; i < seen.length; i++) if (seen[i]) fits(i)
    for (let i = 0; i < seen.length; i++) if (!seen[i] && fits(i)) seen[i] = far
  }
  return seen
}
export const heightAt = (far: number, scale: number) => Math.max(.62, far * scale)
/** Closer than this the islands' names give way to their words. */
export const NAMED = 62

const WIDE = 2048, ROW = 36
export class Isles {
  readonly chart: { texture: T.DataTexture; x: number; z: number; half: number }
  readonly mesh: T.Mesh
  readonly count: number
  private geometry = new T.InstancedBufferGeometry()
  private lit: T.InstancedBufferAttribute
  private sheet: T.Texture
  readonly half: Float32Array
  /** The greatest distance at which each word is shown. */
  readonly seen: Float32Array
  constructor(readonly atlas: Atlas, light: Light, font: string, readonly scale: number, /** Half the width of each name for every unit of distance. */ names: readonly number[]) {
    const n = this.count = atlas.words.length, d = shore(atlas.x, atlas.z), texture = new T.DataTexture(d, GRID, GRID, T.RedFormat, T.FloatType); const small = new Uint16Array(d.length); d.forEach((v, i) => { small[i] = T.DataUtils.toHalfFloat(Math.max(-60, Math.min(60, v))) })
    texture.dispose(); const chart = new T.DataTexture(small, GRID, GRID, T.RedFormat, T.HalfFloatType); chart.minFilter = chart.magFilter = T.LinearFilter; chart.needsUpdate = true; this.chart = { texture: chart, x: 0, z: 0, half: HALF }
    const c = document.createElement('canvas'), p = c.getContext('2d', { willReadFrequently: true })!; p.font = `800 25px ${font}`; const rects = new Float32Array(n * 4), ratio = new Float32Array(n); let x = 0, y = 0
    atlas.words.forEach((w, i) => { const wide = Math.ceil(p.measureText(w).width) + 8; if (x + wide > WIDE) { x = 0; y += ROW } rects.set([x, y, wide, ROW], i * 4); ratio[i] = wide / ROW; x += wide }); const high = 2 ** Math.ceil(Math.log2(y + ROW)); c.width = WIDE; c.height = high
    p.font = `800 25px ${font}`; p.fillStyle = '#fff'; p.textAlign = 'center'; p.textBaseline = 'alphabetic'; atlas.words.forEach((w, i) => p.fillText(w, rects[i * 4] + rects[i * 4 + 2] / 2, rects[i * 4 + 1] + 28)); const got = p.getImageData(0, 0, WIDE, high).data, one = new Uint8Array(WIDE * high); for (let i = 0; i < one.length; i++) one[i] = got[i * 4 + 3]
    const s = this.sheet = new T.DataTexture(one, WIDE, high, T.RedFormat); s.minFilter = T.LinearMipmapLinearFilter; s.magFilter = T.LinearFilter; s.generateMipmaps = true; s.anisotropy = 4; s.needsUpdate = true
    const LAYERS = 4, places = new Float32Array(n * LAYERS * 4), cuts = new Float32Array(n * LAYERS * 4); this.half = ratio.map(r => r / 2); this.lit = new T.InstancedBufferAttribute(new Float32Array(n * LAYERS), 1); this.lit.setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < n; i++) for (let k = 0; k < LAYERS; k++) { const at = (i * LAYERS + k) * 4; places.set([atlas.x[i] * SEA, atlas.z[i] * SEA, ratio[i], k / (LAYERS - 1)], at); cuts.set([rects[i * 4] / WIDE, rects[i * 4 + 1] / high, rects[i * 4 + 2] / WIDE, ROW / high], at) }
    this.seen = thin(atlas, this.half, scale, atlas.names.map(([, x, z], i) => ({ x: x * SEA, z: z * SEA, half: names[i] }))); const from = new T.InstancedBufferAttribute(Float32Array.from({ length: n * LAYERS }, (_, i) => this.seen[Math.floor(i / LAYERS)]), 1)
    const g = this.geometry; g.setAttribute('aSeen', from); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('aPlace', new T.InstancedBufferAttribute(places, 4)); g.setAttribute('aCut', new T.InstancedBufferAttribute(cuts, 4)); g.setAttribute('aLit', this.lit); g.instanceCount = n * LAYERS
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, alphaToCoverage: true, uniforms: { ...light.uniforms, uSheet: { value: s }, uTall: { value: 1.4 }, uAway: { value: 100 }, uQuiet: { value: 0 } }, vertexShader: /* glsl */`
attribute vec4 aPlace, aCut; attribute float aLit, aSeen; uniform vec3 uEye; uniform float uTall, uAway; varying vec2 vAt; varying vec3 vWorld, vKind;
void main() {
  vec3 foot = vec3(aPlace.x, .02, aPlace.y), look = uEye - foot; float l = length(look), yaw = atan(look.x, look.z), tall = uTall * (1. + .55 * aLit) * max(smoothstep(aSeen * 1.18, aSeen, uAway), step(.1, aLit)); vec3 right = vec3(cos(yaw), 0., -sin(yaw)), back = -vec3(sin(yaw), 0., cos(yaw)), up = normalize(vec3(0., 1., 0.) + back * (.1 + 1.1 * look.y / l));
  vec3 p = foot + right * position.x * aPlace.z * tall + up * position.y * tall + (back * .8 - up * .5) * aPlace.w * tall * .13; vAt = aCut.xy + vec2(position.x + .5, 1. - position.y) * aCut.zw; vWorld = p; vKind = vec3(aPlace.w, aLit, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`, fragmentShader: /* glsl */`
uniform sampler2D uSheet; uniform vec3 uPaper, uPaperSide; uniform float uQuiet; varying vec2 vAt; varying vec3 vWorld, vKind;
${skyGlsl}
void main() {
  float a = texture2D(uSheet, vAt).r; if (a < .12) discard; float front = step(vKind.x, .01);
  vec3 c = mix(uPaperSide * .28, uPaper * (.86 + .14 * vKind.z), front); c = mix(c, c * vec3(.50, .55, .52), uQuiet * (1. - clamp(vKind.y * 3., 0., 1.))); c = mix(c, mix(vec3(.62, .25, .02), vec3(1.25, .82, .30), front), clamp(vKind.y - .15, 0., 1.));
  gl_FragColor = vec4(far(c, vWorld), clamp((a - .12) * 1.5, 0., 1.));
}` })); this.mesh.frustumCulled = false
  }
  /** Lights one word fully and its neighbours a little less. */
  light(pick: number, near: readonly number[]) { const a = this.lit.array as Float32Array; a.fill(0); const set = (i: number, v: number) => { for (let k = 0; k < 4; k++) a[i * 4 + k] = v }; for (const i of near) set(i, .55); if (pick >= 0) set(pick, 1); this.lit.needsUpdate = true; (this.mesh.material as T.ShaderMaterial).uniforms.uQuiet.value = pick >= 0 ? 1 : 0 }
  /** How far the eye is; words keep a readable size. */
  set far(v: number) { const u = (this.mesh.material as T.ShaderMaterial).uniforms; u.uTall.value = heightAt(v, this.scale); u.uAway.value = v }
  dispose() { this.chart.texture.dispose(); this.sheet.dispose(); this.geometry.dispose(); (this.mesh.material as T.Material).dispose() }
}
