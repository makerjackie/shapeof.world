/** Has the skins grown in the background, so the picture keeps moving meanwhile. */
import { BufferAttribute, BufferGeometry } from 'three'
import type { Done, Job } from './growth.worker'
import type { Facts } from './molecules'

export class Growth {
  /** One worker for each file, so that they grow side by side. */
  private workers = new Map<string, Worker>(); private waiting = new Map<number, { done: (d: Done) => void; fail: (e: Error) => void }>(); private next = 1; private made: BufferGeometry[] = []
  private hand(key: string) {
    let w = this.workers.get(key); if (w) return w
    w = new Worker(new URL('./growth.worker.ts', import.meta.url), { type: 'module' }); this.workers.set(key, w)
    w.onmessage = ({ data }: MessageEvent<Done>) => { const q = this.waiting.get(data.id); this.waiting.delete(data.id); if (data.error) q?.fail(new Error(data.error)); else q?.done(data) }; return w
  }
  private ask(job: Job) { const id = this.next++; return new Promise<Done>((done, fail) => { this.waiting.set(id, { done, fail }); this.hand(job.url ?? 'vessel').postMessage({ id, job }) }) }
  async grow(job: Job) {
    const { at, out, marks, index } = (await this.ask(job)).flesh!, g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(out, 4, true)); g.setAttribute('aMark', new BufferAttribute(marks, 4)); g.setIndex(new BufferAttribute(index, 1)); this.made.push(g); return g
  }
  /** What the builder wrote down about a part, and its points. */
  async facts<Told>(url: string, group = 'plan') { return (await this.ask({ url, group })).facts as unknown as Facts & Told }
  dispose() { for (const w of this.workers.values()) w.terminate(); this.waiting.clear(); for (const g of this.made) g.dispose() }
}
