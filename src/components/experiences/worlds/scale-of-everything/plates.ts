/** The big pictures. Each shows the same spot as the next one, only closer, so one can sit in the middle of the other and nobody sees the edge. */
import * as T from 'three'
import { over, Single } from './stage'
import list from './art/plates.json'

export type Kind = 'web' | 'galaxy' | 'ground' | 'lake' | 'skin' | 'cells' | 'chroma'
type Plate = { name: string; size: number; kind: Kind; tile: number; z?: number[]; map?: T.Texture; deep?: T.Texture; asked: boolean; failed: number; shown: number; ready?: ImageBitmap[]; enter: [number, number] }

const SMALL = 8
/** The first picture from inside the nucleus of the cell waits until the nucleus fills the view. */
const FIRST_INSIDE = (list as { name: string; kind: string }[]).find(p => p.kind === 'chroma')?.name
export class Plates {
  readonly all: Plate[] = (list as { name: string; size: number; kind: string; tile: number; z?: number[] }[]).map(p => ({ ...p, kind: p.kind as Kind, asked: false, failed: 0, shown: 0, enter: p.name === FIRST_INSIDE ? [1.0, 1.9] : [0.11, 0.42] }))
  private sheet: T.Texture | null = null
  private single: Single
  private material: T.RawShaderMaterial
  private busy = 0
  private gone = false
  private blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  onReady = () => {}

  constructor(private gl: T.WebGLRenderer, private base: string, private light: boolean, private most: number) {
    this.blank.needsUpdate = true
    this.material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...over, uniforms: { uMap: { value: null }, uSheet: { value: null }, uDeep: { value: null }, uTile: { value: new T.Vector2() }, uHalf: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uZ: { value: new T.Vector2() }, uMix: { value: 0 }, uSheeted: { value: 0 }, uAlpha: { value: 1 }, uGain: { value: 1 }, uCut: { value: -1 }, uKey: { value: 0 }, uDusk: { value: 0 }, uLevel: { value: 1 }, uSoft: { value: 1 }, uThin: { value: 0 }, uEdge: { value: new T.Vector3() } },
      vertexShader: 'in vec3 position; uniform vec2 uHalf; out vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy * uHalf, 0., 1.); }',
      fragmentShader: /* glsl */`precision highp float; precision highp sampler2D; in vec2 vP; out vec4 o; uniform sampler2D uMap, uSheet, uDeep; uniform vec2 uTile, uTilt, uZ; uniform float uMix, uSheeted, uAlpha, uGain, uCut, uLevel, uSoft, uThin, uKey, uDusk; uniform vec3 uEdge;
vec3 linear(vec3 c) { return mix(c / 12.92, pow(clamp((c + .055) / 1.055, 0., 1.), vec3(2.4)), step(.04045, c)); }
void main() {
  vec2 q = vP * vP; float d = sqrt(sqrt(q.x * q.x + q.y * q.y)), a = (1. - smoothstep(.70, .985, d)) * uAlpha; if (a <= 0.) discard;
  vec2 uv = vec2(vP.x, -vP.y) * .5 + .5; float h = 0.;
  if (uZ.y > uZ.x) { vec2 at = uv; for (int i = 0; i < 4; i++) { h = texture(uDeep, at).r; at = uv - vec2(uTilt.x, -uTilt.y) * mix(uZ.x, uZ.y, h) * smoothstep(1., .8, d); } uv = at; }
  vec3 c = vec3(0.);
  if (uMix < 1. && uSheeted > 0.) c = linear(texture(uSheet, (uTile + clamp(uv, .004, .996)) / ${SMALL}.).rgb);
  if (uMix > 0.) c = mix(c, texture(uMap, uv).rgb, uMix);
  // A galaxy alone in the night: the black around it does not cover what is behind.
  a *= max(uMix, uSheeted) * mix(1., clamp(max(c.r, max(c.g, c.b)) * 30., 0., 1.), uKey); c *= mix(vec3(uGain), pow(vec3(uGain), vec3(1.16, 1.10, .84)), uDusk);
  if (uCut >= 0.) { float k = (uLevel - h) / uSoft, line = (uLevel - h) / max(fwidth(h) * 3., 1e-4); a *= smoothstep(-1., 1., k) * smoothstep(1., .86, uCut); c += uEdge * exp(-k * k * .8 - line * line * uThin) * smoothstep(0., .08, uCut) * smoothstep(1., .8, uCut); }
  o = vec4(c * a, a);
}` })
    const g = new T.PlaneGeometry(2, 2); this.single = new Single(new T.Mesh(g, this.material))
  }
  private async picture(name: string) { const r = await fetch(`${this.base}${name}`); if (!r.ok) throw new Error(`${r.status} ${name}`); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }
  private texture(image: ImageBitmap, colour: boolean, mips: boolean) {
    const t = new T.Texture(image as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace; t.generateMipmaps = mips; t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 1; t.needsUpdate = true; this.gl.initTexture(t); image.close(); return t
  }
  /** One small picture with all of them, so that there is always something to show, however fast one flies. */
  async small() { const image = await this.picture('all.webp'); if (this.gone) return image.close(); this.sheet = this.texture(image, false, false) }
  /** Fetches what is needed now, then what comes next. */
  plan(f: number, going: number) {
    if (this.gone) return
    const x = Math.log10(f), far = (p: Plate) => { const d = Math.log10(p.size) - x - 0.22, way = d * going; return Math.abs(d) * (Math.abs(d) < 0.55 ? 0.5 : way > 0 ? 0.62 : 1.5) }
    const wanted = this.all.map(p => ({ p, d: far(p) })).sort((a, b) => a.d - b.d)
    for (const { p, d } of wanted.slice(0, this.most)) { if (this.busy >= 4 || d > 2.4) break; if (p.asked || (p.failed && performance.now() - p.failed < 4000)) continue; void this.fetch(p) }
    const held = this.all.filter(p => p.map); if (held.length > this.most) { const last = wanted.filter(w => w.p.map).at(-1)!.p; last.map!.dispose(); last.deep?.dispose(); last.map = last.deep = undefined; last.asked = false; last.shown = 0 }
  }
  private async fetch(p: Plate) {
    p.asked = true; this.busy++
    try { const parts = [this.picture(`${p.name}${this.light ? '-s' : ''}.webp`)]; if (p.z) parts.push(this.picture(`${p.name}-z.webp`)); const got = await Promise.all(parts); if (this.gone) got.forEach(i => i.close()); else p.ready = got } catch { p.asked = false; p.failed = performance.now() } finally { this.busy-- }
  }
  /** Hands at most one picture a frame to the graphics card. */
  settle(dt: number) {
    const p = this.all.find(q => q.ready); if (p) { const [a, b] = p.ready!; p.ready = undefined; p.map = this.texture(a, true, true); if (b) p.deep = this.texture(b, false, false); p.shown = 0.001; this.onReady() }
    for (const q of this.all) if (q.map && q.shown < 1) q.shown = Math.min(1, q.shown + dt * 3.6)
  }
  has(kind: Kind) { return this.all.some(p => p.kind === kind && p.map) }
  get sheeted() { return !!this.sheet }
  /** Draws one kind, from the widest to the closest. f: metres across the smaller side; ax, ay: how far the picture reaches, in halves of it. */
  draw(kinds: readonly Kind[], f: number, ax: number, ay: number, tilt: readonly [number, number], alpha: number, gain: (p: Plate) => number, cut = -1, slice: readonly [top: number, bottom: number, soft: number, thin?: number] = [1, 0, 1], edge: readonly [number, number, number] = [0, 0, 0]) {
    if (alpha <= 0.002) return
    const u = this.material.uniforms, mine = this.all.filter(p => kinds.includes(p.kind)); let first = 0
    // Whatever lies entirely behind a closer picture need not be drawn.
    mine.forEach((p, i) => { if (p.size / f * 0.66 > Math.hypot(ax, ay) * 0.86 && (p.shown >= 1 || this.sheet)) first = i })
    while (first > 0 && mine[first].shown < 1 && mine[first - 1]) first--
    mine.forEach((p, i) => {
      const r = p.size / f; if (i < first || r < p.enter[0] || r > 400) return
      const a = alpha * smoothstep(p.enter[0], p.enter[1], r), k = gain(p); if (a <= 0.002 || k <= 0.0005) return
      if (!p.map && !this.sheet) return
      u.uMap.value = p.map ?? this.blank; u.uSheet.value = this.sheet ?? this.blank; u.uSheeted.value = this.sheet ? 1 : 0; u.uDeep.value = p.deep ?? this.blank; u.uMix.value = p.map ? p.shown * p.shown * (3 - 2 * p.shown) : 0; u.uTile.value.set(p.tile % SMALL, Math.floor(p.tile / SMALL)); u.uHalf.value.set(r / ax, r / ay)
      if (p.z && p.deep) { u.uZ.value.set(p.z[0], p.z[1]); u.uTilt.value.set(tilt[0] / p.size, tilt[1] / p.size) } else u.uZ.value.set(0, 0)
      u.uAlpha.value = a; u.uGain.value = k; u.uDusk.value = p.kind === 'web' && f < 1e25 ? 1 : 0; u.uKey.value = p.kind === 'galaxy' && p.size > 2e21 ? 1 : 0; u.uCut.value = p.deep ? cut : cut < 0 ? -1 : cut > 0.5 ? 1 : 0; u.uEdge.value.set(...edge); if (p.z && cut >= 0) { const tall = p.z[1] - p.z[0]; u.uLevel.value = (slice[0] + (slice[1] - slice[0]) * cut - p.z[0]) / tall; u.uSoft.value = slice[2] / tall; u.uThin.value = slice[3] ?? 0 }
      this.single.draw(this.gl)
    })
  }
  dispose() { this.gone = true; for (const p of this.all) { p.map?.dispose(); p.deep?.dispose(); p.ready?.forEach(i => i.close()) } this.sheet?.dispose(); this.blank.dispose(); this.single.dispose() }
}
const smoothstep = (a: number, b: number, v: number) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
