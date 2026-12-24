/** Learns away from the page, so that nothing on the page waits for it. It only works when asked, a few milliseconds at a time. */
import { Engine } from './engine'
import { off, type Picture } from './net'

export type Lesson = { width: number; seed: number; finest: number; most?: number; picture: Picture; allowed?: Uint32Array }
export type Ask =
  | { kind: 'open'; bytes: ArrayBuffer }
  /** Start over. */
  | { kind: 'begin'; id: number; lesson: Lesson }
  /** Same network, different picture: someone is drawing. */
  | { kind: 'swap'; id: number; picture: Picture }
  /** Learn up to step `until`, but for no longer than `budget` milliseconds. */
  | { kind: 'go'; id: number; until: number; budget: number }
export type Reply = { id: number; step: number; error: number; numbers: Float32Array; looked: Float32Array }

let engine: Engine | null = null, id = -1, most: number | undefined, error = 0
const waiting: Ask[] = [], tell = (r: Reply) => (self as unknown as Worker).postMessage(r, [r.numbers.buffer, r.looked.buffer])
function take(ask: Ask) {
  if (ask.kind === 'open') { void Engine.open(ask.bytes).then(e => { engine = e; waiting.splice(0).forEach(take) }); return }
  if (!engine) { waiting.push(ask); return }
  if (ask.kind === 'begin') { id = ask.id; most = ask.lesson.most; error = 0; engine.show(ask.lesson.picture, ask.lesson.allowed); engine.begin(ask.lesson.width, ask.lesson.seed, ask.lesson.finest) }
  else if (ask.id !== id) return
  else if (ask.kind === 'swap') { engine.show(ask.picture); engine.age = Math.min(engine.age, 900); return }
  else { const end = performance.now() + ask.budget; while (engine.step < ask.until) { const e = off(engine.learn(engine.width > 64 ? 512 : undefined, most)); error = engine.step < 4 ? e : error * 0.9 + e * 0.1; if (performance.now() > end) break } }
  tell({ id, step: engine.step, error, numbers: engine.numbers.slice(), looked: engine.looked.slice() })
}
self.onmessage = (e: MessageEvent<Ask>) => take(e.data)
