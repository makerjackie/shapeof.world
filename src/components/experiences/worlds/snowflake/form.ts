/** Turns the cells of a crystal into a smooth picture of its thickness that the ice is drawn from. */
import * as T from 'three'
import { ringStart } from './grow'
import { Fill, lightTarget } from './stage'

/** What has grown so far, as a texture: ring across, place on the ring down, one block for each separately grown piece. */
export class Cells {
  readonly texture: T.DataTexture
  readonly wide: number
  readonly rows: number
  private data: Float32Array
  constructor(readonly radius: number, readonly blocks = 1) {
    this.wide = radius + 2; this.rows = (radius >> 1) + 2; this.data = new Float32Array(this.wide * this.rows * blocks * 2); this.clear()
    this.texture = new T.DataTexture(this.data, this.wide, this.rows * blocks, T.RGFormat, T.FloatType); this.texture.needsUpdate = true
  }
  clear() { for (let k = 0; k < this.data.length; k += 2) { this.data[k] = 0; this.data[k + 1] = 1e9 } if (this.texture) this.texture.needsUpdate = true }
  /** Adds cells: their numbers, how much ice each holds and when it joined. */
  add(cells: ArrayLike<number>, ice: ArrayLike<number>, born: ArrayLike<number>, block = 0, within = Infinity) {
    const { data, wide, rows } = this
    for (let k = 0; k < cells.length; k++) {
      const n = cells[k], r = Math.floor(Math.sqrt(4 * n + 1)) - 1, ring = n >= ringStart(r + 1) ? r + 1 : r, at = ((n - ringStart(ring) + block * rows) * wide + ring) * 2
      if (ring <= within) { data[at] = ice[k]; data[at + 1] = born[k] }
    }
    if (cells.length) this.texture.needsUpdate = true
  }
  /** When the ice at a place joined, in cells from the middle; undefined where there is none. */
  bornAt(x: number, y: number, age: number): number | undefined {
    const jf = y / 0.8660254, j = Math.round(jf), i = Math.round(x - jf / 2), a = [Math.abs(i), Math.abs(j), Math.abs(i + j)].sort((p, q) => p - q), r = a[2]
    if (r > this.radius) return undefined
    const part = this.blocks === 1 ? 0 : Math.floor(((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * this.blocks + (this.blocks === 6 ? 0.5 : 0)) % this.blocks, born = this.data[((a[0] + part * this.rows) * this.wide + r) * 2 + 1]
    return born <= age ? born : undefined
  }
  /** Share of the six-sided outline that is ice, when all six sectors are alike. */
  filled(tip: number) { let ice = 0, all = 0; for (let r = 0; r <= tip && r <= this.radius; r++) for (let j = 0; j <= r >> 1; j++) { all++; if (this.data[(j * this.wide + r) * 2 + 1] < 1e8) ice++ } return ice / all }
  dispose() { this.texture.dispose() }
}

/** `broad` smooths over more cells, for screens that can show it. */
export const FORM_SHADER = (broad: boolean) => /* glsl */`precision highp sampler2D; uniform sampler2D uCells; uniform float uAge, uSoft, uReach, uRows, uBlocks, uRadius, uWhole; varying vec2 vUv;
void main() {
  vec2 p = (vUv * (1. + uWhole) - uWhole) * uReach; float jf = p.y / .8660254; vec2 q = vec2(p.x - jf * .5, jf), base = floor(q);
  float block = uBlocks < 1.5 ? 0. : mod(floor(atan(p.y, p.x) / 6.2831853 * uBlocks + (uBlocks < 6.5 ? .5 : 0.)), uBlocks);
  float all = 0., cover = 0., ice = 0., age = 0.;
  for (int a = -${broad ? 2 : 1}; a <= ${broad ? 3 : 2}; a++) for (int b = -${broad ? 2 : 1}; b <= ${broad ? 3 : 2}; b++) {
    vec2 h = base + vec2(a, b), o = h - q; o = vec2(o.x + o.y * .5, o.y * .8660254); float w = max(0., 1. - dot(o, o) / ${broad ? '5.2' : '2.96'}); w *= w; all += w;
    vec3 c = abs(vec3(h, h.x + h.y)); float r = max(c.x, max(c.y, c.z)), j = min(c.x, min(c.y, c.z)); if (r > uRadius) continue;
    vec2 s = texelFetch(uCells, ivec2(int(r + .5), int(j + block * uRows + .5)), 0).rg; float g = w * clamp((uAge - s.y) / uSoft + 1., 0., 1.);
    cover += g; ice += g * min(s.x, 5.); age += g * min(s.y, uAge);
  }
  float m = cover / all; gl_FragColor = vec4(ice / all, m, age / max(cover, 1e-4), ice / max(cover, 1e-4));
}`

/** r: ice, falling to nothing at the edge. g: cover. b: when it grew. a: ice without the edge. */
export class Form {
  readonly target: T.WebGLRenderTarget
  /** Cells from the middle to the side of the picture. */
  reach = 1
  private fill: Fill
  constructor(readonly size: number, readonly whole = false, broad = true) {
    this.target = lightTarget(size, size, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: whole ? T.ClampToEdgeWrapping : T.MirroredRepeatWrapping, wrapT: whole ? T.ClampToEdgeWrapping : T.MirroredRepeatWrapping, anisotropy: 4 })
    this.fill = new Fill(FORM_SHADER(broad), { uCells: { value: null }, uAge: { value: 0 }, uSoft: { value: 0.01 }, uReach: { value: 1 }, uRows: { value: 1 }, uBlocks: { value: 1 }, uRadius: { value: 1 }, uWhole: { value: whole ? 1 : 0 } })
  }
  private last = ''
  draw(gl: T.WebGLRenderer, cells: Cells, age: number, soft: number, reach: number) {
    const key = `${cells.texture.id} ${cells.texture.version} ${age.toFixed(3)} ${reach.toFixed(2)}`; if (key === this.last) return; this.last = key
    const u = this.fill.material.uniforms; u.uCells.value = cells.texture; u.uAge.value = age; u.uSoft.value = soft; u.uReach.value = this.reach = reach; u.uRows.value = cells.rows; u.uBlocks.value = cells.blocks; u.uRadius.value = cells.radius
    gl.setRenderTarget(this.target); this.fill.draw(gl)
  }
  dispose() { this.target.dispose(); this.fill.dispose() }
}
