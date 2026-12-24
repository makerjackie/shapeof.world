/** Grows crystals away from the page, so that drawing never has to wait. Runs as a worker; the page falls back to calling it directly. */
import { Life, decodeSky, LIFE, type Build } from './life'

export type Order =
  | { kind: 'grow'; id: number; skies: string[]; radius: number; until: number; first?: boolean; /** Only tell when it is finished. */ once?: boolean }
  | { kind: 'more'; id: number; sky: string; until: number }
  | { kind: 'drop'; id: number }
/** Ice that has joined since the last piece of news. */
export type News = { id: number; age: number; done: boolean; parts: Array<{ block: number; cells: Int32Array; ice: Float32Array; born: Float32Array }>; builds: Build[]; from: number }
type Job = { id: number; lives: Life[]; until: number; told: number; once: boolean }

export class Grower {
  private jobs: Job[] = []
  private spare = new Map<number, number>()
  constructor(private tell: (news: News) => void) {}
  get busy() { return this.jobs.some(j => this.ready(j) < j.until) }
  private ready(j: Job) { let a = Infinity; for (const l of j.lives) a = Math.min(a, l.age); return a }
  take(order: Order) {
    if (order.kind === 'drop') { this.jobs = this.jobs.filter(j => j.id !== order.id); return }
    if (order.kind === 'more') { const j = this.jobs.find(job => job.id === order.id); if (j) { j.lives[0].sky = decodeSky(order.sky); j.until = order.until } return }
    const lives = order.skies.map(s => { const l = new Life(decodeSky(s), order.radius); l.crystal.joined = []; for (let k = 0; k < l.crystal.cells && l.crystal.born[k] === 0; k++) l.crystal.joined.push(k); return l })
    const job = { id: order.id, lives, until: order.until, told: 0, once: !!order.once }; if (order.first) this.jobs.unshift(job); else this.jobs.push(job)
  }
  /** Works for about `budget` milliseconds. */
  work(budget: number) {
    const end = performance.now() + budget
    for (const j of [...this.jobs]) {
      let age = this.ready(j); if (age >= j.until) continue
      const was = age
      while (age < j.until - 1e-9) { for (const l of j.lives) if (l.age <= age + 1e-9) for (let k = 0; k < 3; k++) l.tick(); age = this.ready(j); if (performance.now() > end) break }
      if (age > was && (!j.once || age >= LIFE - 1e-6)) this.report(j, age)
      if (performance.now() > end) return
    }
  }
  private report(j: Job, age: number) {
    const parts = j.lives.map((l, block) => { const cells = Int32Array.from(l.crystal.joined!), ice = new Float32Array(cells.length), born = new Float32Array(cells.length); for (let k = 0; k < cells.length; k++) { ice[k] = l.crystal.ice[cells[k]]; born[k] = l.crystal.born[cells[k]] } l.crystal.joined = []; return { block, cells, ice, born } })
    const done = age >= LIFE - 1e-6, all = j.lives[0].builds, builds = all.slice(j.told), from = j.told; j.told = all.length
    this.tell({ id: j.id, age, done, parts, builds, from }); if (done) this.jobs = this.jobs.filter(x => x !== j)
  }
}

const inWorker = typeof (globalThis as { document?: unknown }).document === 'undefined' && typeof (globalThis as { postMessage?: unknown }).postMessage === 'function' && typeof (globalThis as { importScripts?: unknown }).importScripts !== 'undefined'
if (inWorker) {
  const me = globalThis as unknown as { postMessage: (m: News, move: Transferable[]) => void; onmessage: (e: MessageEvent<Order>) => void }
  const grower = new Grower(n => me.postMessage(n, n.parts.flatMap(p => [p.cells.buffer, p.ice.buffer, p.born.buffer] as Transferable[])))
  let going = false; const turn = () => { grower.work(24); if (grower.busy) setTimeout(turn, 0); else going = false }
  me.onmessage = e => { grower.take(e.data); if (!going) { going = true; setTimeout(turn, 0) } }
}
