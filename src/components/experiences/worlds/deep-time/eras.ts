/** Pictures of the past, one for every five million years: heights on top, climate underneath. Fetched as they are needed, rough ones first. */
import * as T from 'three'
import { latLon, type V3 } from './plates'

const STEP = 5, LAST = 540, WIDE = 720, TALL = 450
type Era = { age: number; texture: T.Texture; small: Uint8Array; used: number }
/** These stay, so that a fast hand always finds something near. */
const always = (age: number) => age % 40 === 0

export class Eras {
  private got = new Map<number, Era>()
  private raw = new Map<number, Blob>()
  private busy = new Set<number>()
  private failed = new Map<number, number>()
  private tick = 0
  private closed = false
  private canvas = document.createElement('canvas')
  private pen: CanvasRenderingContext2D
  /** Called when a picture arrives. */
  onNews: () => void = () => {}
  constructor(private base: string, private most: number, private lanes: number) { this.canvas.width = WIDE; this.canvas.height = TALL; this.pen = this.canvas.getContext('2d', { willReadFrequently: true })! }

  private async load(age: number) {
    if (this.got.has(age) || this.busy.has(age) || this.closed || (this.failed.get(age) ?? 0) > 3) return
    this.busy.add(age)
    try {
      let blob = this.raw.get(age); if (!blob) { const r = await fetch(`${this.base}${String(age).padStart(3, '0')}.webp`); if (!r.ok) throw new Error(`era ${age}: ${r.status}`); blob = await r.blob(); this.raw.set(age, blob) }
      const picture = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (this.closed) { picture.close(); return }
      this.pen.drawImage(picture, 0, 0, WIDE, TALL); const d = this.pen.getImageData(0, 0, WIDE, TALL).data, small = new Uint8Array(WIDE * TALL); for (let i = 0; i < small.length; i++) small[i] = d[i * 4]
      const texture = new T.Texture(picture as unknown as HTMLImageElement); Object.assign(texture, { format: T.RedFormat, internalFormat: 'R8', type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, generateMipmaps: false, flipY: false, unpackAlignment: 1, colorSpace: T.NoColorSpace, needsUpdate: true })
      texture.onUpdate = () => picture.close(); this.got.set(age, { age, texture, small, used: this.tick }); this.trim(); this.onNews()
    } catch (error) { this.raw.delete(age); this.failed.set(age, (this.failed.get(age) ?? 0) + 1); if ((this.failed.get(age) ?? 0) > 3) console.warn(error) } finally { this.busy.delete(age) }
  }
  private trim() {
    if (this.got.size <= this.most) return
    const old = [...this.got.values()].filter(e => !always(e.age)).sort((a, b) => a.used - b.used)
    while (this.got.size > this.most && old.length) { const e = old.shift()!; if (e.used >= this.tick - 2) break; e.texture.dispose(); this.got.delete(e.age) }
  }
  /** Asks for what is needed around an age; `ahead` is the way time is moving; `step` is how fine it has to be. `all`: the rest too, one after another, so that a hand on the time bar never waits. */
  want(age: number, ahead: number, step = STEP, all = false) {
    this.tick++; const a = Math.min(LAST, Math.floor(Math.min(age, LAST) / step) * step), list = [a, a + step]
    if (step === STEP) for (let k = 1; k < 5; k++) list.push(ahead < 0 ? a - k * STEP : a + STEP + k * STEP, ...(k < 3 ? [ahead < 0 ? a + STEP + k * STEP : a - k * STEP] : []))
    if (age < 3.2 && !ahead) list.length = 2
    const rough = [60, 120, 180, 240, 300, 360, 420, 480, 540, 0].sort((x, y) => Math.abs(x - age) - Math.abs(y - age))
    for (const v of [...list.slice(0, 2), ...rough, ...list.slice(2)]) { if (this.busy.size >= this.lanes) break; if (v >= 0 && v <= LAST) void this.load(v) }
    if (all) for (const gap of [20, 10, 5]) for (let v = 0; v <= LAST && this.busy.size < 2; v += gap) if (this.got.size < this.most) void this.load(v)
  }
  /** The two pictures around the age we are on the way to, before any of those we only pass. */
  soon(age: number) { const a = Math.min(LAST - STEP, Math.floor(Math.min(age, LAST) / STEP) * STEP); for (const v of [a, a + STEP]) void this.load(v) }
  /** The two nearest pictures at hand on either side of an age, and how far between them it is. */
  around(age: number): { a: Era; b: Era; at: number; exact: boolean } | null {
    const t = Math.min(age, LAST); let a: Era | undefined, b: Era | undefined
    for (const e of this.got.values()) { if (e.age <= t && (!a || e.age > a.age)) a = e; if (e.age >= t && (!b || e.age < b.age)) b = e }
    a ??= b; b ??= a; if (!a || !b) return null; a.used = b.used = this.tick
    return { a, b, at: a === b ? 0 : (t - a.age) / (b.age - a.age), exact: b.age - a.age <= STEP && a.age <= t && b.age >= t }
  }
  /** Height in metres, warmest month and yearly mean at sea level, in °C, and millimetres of rain a year, at one spot of one picture. */
  static read(e: Era, p: V3) {
    const [la, lo] = latLon(p), x = ((lo + 180) / 360) * WIDE, y = ((90 - la) / 180) * 360, at = (px: number, py: number) => e.small[Math.min(TALL - 1, Math.max(0, Math.floor(py))) * WIDE + Math.min(WIDE - 1, Math.max(0, Math.floor(px)))]
    const s = (at(x % WIDE, Math.min(359, y)) - 127.5) / 127.5, part = (k: number) => at(k * 180 + Math.min(179, x / 4), 360 + Math.min(89, y / 4)) / 255, warm = (k: number) => part(k) * 110 - 60
    return { metres: 8000 * s * Math.abs(s), warmest: warm(0), mean: warm(1), rain: 4000 * part(2) ** 2 }
  }
  at(age: number) { return this.got.get(age) }
  get count() { return this.got.size }
  dispose() { this.closed = true; for (const e of this.got.values()) e.texture.dispose(); this.got.clear(); this.raw.clear() }
}
export type { Era }
