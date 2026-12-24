/** Runs one lesson at a time in the worker, keeps what the network was like along the way, and shows any moment of it. */
import { count, MARKS, secondsAt, SECONDS, stepAt, STEPS } from './net'
import type { Ask, Lesson, Reply } from './school.worker'

export type Moment = { step: number; error: number; numbers: Float32Array }
/** Steps after which a drawing that no longer changes has been learned. */
const REST = 9000
export class Learner {
  /** Moments kept so far, oldest first. */
  kept: Moment[] = []
  now: Moment | null = null
  /** The places the last step looked at. */
  looked: Float32Array | null = null
  width = 64
  /** Seconds of the lesson shown so far; the worker may lag behind on a slow device. */
  clock = 0
  playing = true
  /** Goes up with every new set of numbers to paint. */
  fresh = 0
  failed = false
  private worker: Worker
  private id = 0
  private busy = false
  private back: number | null = null
  private endless = false
  private rest = 0

  constructor(bytes: Promise<ArrayBuffer>) {
    this.worker = new Worker(new URL('./school.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<Reply>) => this.hear(e.data); this.worker.onerror = () => { this.failed = true }
    void bytes.then(b => this.ask({ kind: 'open', bytes: b })).catch(() => { this.failed = true })
  }
  private ask(a: Ask) { this.worker.postMessage(a) }
  begin(lesson: Omit<Lesson, 'seed' | 'finest'> & { seed?: number; finest?: number }, endless = false) {
    this.id++; this.width = lesson.width; this.kept = []; this.clock = 0; this.back = null; this.playing = true; this.busy = true; this.endless = endless; this.rest = REST; this.now = null
    this.ask({ kind: 'begin', id: this.id, lesson: { seed: 1, finest: 12, ...lesson } })
  }
  /** The picture changed under its hands. */
  swap(picture: Lesson['picture']) { this.rest = (this.now?.step ?? 0) + REST; this.ask({ kind: 'swap', id: this.id, picture }) }
  private hear(r: Reply) {
    if (r.id !== this.id) return
    this.busy = false; this.now = { step: r.step, error: r.error, numbers: r.numbers }; this.looked = r.looked; if (this.back === null) this.fresh++
    const last = this.kept.at(-1); if (!last || (MARKS.find(m => m > last.step) ?? Infinity) <= r.step) { if (!this.endless) this.kept.push(this.now) }
  }
  /** A drawing that has not changed for a while: nothing more to learn. */
  get resting() { return this.endless && !!this.now && this.now.step > this.rest }
  get done() { return !!this.now && this.now.step >= STEPS }
  /** Still on its way through a lesson. */
  get hurrying() { return !this.endless && !this.done && !this.looking && !!this.now && this.now.step > 0 }
  /** Call once a frame. Does nothing on a hidden page, because no frames are drawn there. */
  tick(delta: number, speed = 1, budget = 13) {
    if (!this.playing || this.back !== null || this.busy || !this.now) return
    if (this.endless) { if (this.resting) return; this.busy = true; this.ask({ kind: 'go', id: this.id, until: Infinity, budget }); return }
    if (this.done) return
    // Never run ahead of what has been learned by more than a moment.
    this.clock = Math.min(this.clock + delta * speed, secondsAt(this.now.step) + 0.35, SECONDS)
    const until = Math.ceil(stepAt(this.clock)); if (until > this.now.step) { this.busy = true; this.ask({ kind: 'go', id: this.id, until, budget }) }
  }
  /** How much of the lesson has been learned, and which part of it is on show, both from 0 to 1. */
  get reached() { return this.now ? Math.min(1, secondsAt(this.now.step) / SECONDS) : 0 }
  get shown() { const m = this.moment; return m ? Math.min(1, secondsAt(m.step) / SECONDS) : 0 }
  get looking() { return this.back !== null }
  get moment(): Moment | null { return this.back === null ? this.now : this.kept[this.back] ?? this.now }
  /** Shows an earlier moment; the end of what was learned means: carry on from there. */
  seek(share: number) {
    if (share >= this.reached - 0.004) { this.back = null; this.fresh++; return }
    const step = stepAt(share * SECONDS); let best = 0; this.kept.forEach((m, i) => { if (Math.abs(secondsAt(m.step) - secondsAt(step)) < Math.abs(secondsAt(this.kept[best].step) - secondsAt(step))) best = i })
    if (best !== this.back) { this.back = best; this.fresh++ }
  }
  /** Lets the kept moments run on from where the visitor is looking. */
  replay(delta: number) {
    if (this.back === null) return
    this.wait += delta; const next = this.kept[this.back + 1]; if (!next) { this.back = null; this.fresh++; this.wait = 0; return }
    if (this.wait >= secondsAt(next.step) - secondsAt(this.kept[this.back].step)) { this.wait = 0; this.back++; this.fresh++ }
  }
  private wait = 0
  get numbers() { return count(this.width) }
  dispose() { this.worker.terminate() }
}
