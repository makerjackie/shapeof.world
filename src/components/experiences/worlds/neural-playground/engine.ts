/** Opens net.wasm (or the plain build on older browsers) and gives its functions readable names. Used by the worker, by the hill and by the tests. */
import { count, nudge, type Picture } from './net'

type Raw = { memory: WebAssembly.Memory } & Record<'numbers' | 'slopes' | 'places' | 'truths' | 'picture' | 'shown' | 'canvas' | 'count', () => number> & {
  begin(width: number, seed: number, finest: number): void; look(wide: number, high: number, allowed: number): void
  learn(n: number, rate: number): number; measure(n: number, slopes: number): number; paint(wide: number, high: number, aspect: number): void
}
export type Files = { fast: string; plain: string; hill: string }
/** A file, asked for up to three times: a train in a tunnel should not end the lesson. */
export const fetched = (url: string, more = 2): Promise<ArrayBuffer> => fetch(url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error(url))).catch((e: unknown) => more ? new Promise(done => setTimeout(done, 1500)).then(() => fetched(url, more - 1)) : Promise.reject(e))
/** The build with four sums at a time, or the plain one where the browser does not know it. */
export const kernel = (files: Files) => fetched(files.fast).then(b => WebAssembly.validate(b) ? b : fetched(files.plain))
export const PLACES = 1024, MOST = 320 * 320

export class Engine {
  width = 64
  step = 0
  /** Where it stands in the plan that makes the nudges smaller; a new picture sets it back. */
  age = 0
  private constructor(private raw: Raw) {}
  static async open(bytes: BufferSource) { return new Engine((await WebAssembly.instantiate(await WebAssembly.compile(bytes), {})).exports as unknown as Raw) }
  private floats(at: number, n: number) { return new Float32Array(this.raw.memory.buffer, at, n) }
  /** All the numbers of the network; writing to it changes the network. */
  get numbers() { return this.floats(this.raw.numbers(), count(this.width)) }
  /** After `measure(n, true)`: how the error would change if each number grew a little. */
  get slopes() { return this.floats(this.raw.slopes(), count(this.width)) }
  /** Starts over with a network that knows nothing. */
  begin(width: number, seed: number, finest = 12) { this.width = width; this.step = this.age = 0; this.raw.begin(width, seed, finest) }
  /** The picture to copy, and which of its pixels may be looked at. */
  show(picture: Picture, allowed?: Uint32Array) {
    const n = picture.wide * picture.high; if (n > MOST) throw new Error('picture too large')
    this.floats(this.raw.picture(), n * 3).set(picture.rgb); const list = new Uint32Array(this.raw.memory.buffer, this.raw.shown(), n)
    if (allowed) list.set(allowed); else for (let i = 0; i < n; i++) list[i] = i
    this.raw.look(picture.wide, picture.high, allowed ? allowed.length : n)
  }
  /** One step: look at some places, compare, nudge every number. Returns the mean square error before the nudge. */
  learn(places = PLACES, most?: number) { this.step++; return this.raw.learn(places, nudge(this.age++, most)) }
  /** The places the last step looked at. */
  get looked() { return this.floats(this.raw.places(), PLACES * 2) }
  /** Puts a fixed set of places and colours there for `measure`. */
  fix(places: ArrayLike<number>, colours: ArrayLike<number>) { this.floats(this.raw.places(), places.length).set(places); this.floats(this.raw.truths(), colours.length).set(colours) }
  measure(places: number, slopes = false) { return this.raw.measure(places, slopes ? 1 : 0) }
  paint(wide: number, high: number, aspect: number) { this.raw.paint(wide, high, aspect); return new Uint8ClampedArray(this.raw.memory.buffer, this.raw.canvas(), wide * high * 4) }
}
