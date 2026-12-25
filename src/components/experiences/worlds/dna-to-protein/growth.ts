/** Has the skins grown in the background, so the picture keeps moving meanwhile. */
import { BufferAttribute, BufferGeometry } from 'three'
import type { Done, Job } from './growth.worker'
import type { Facts } from './molecules'

export class Growth {
  private worker = new Worker(new URL('./growth.worker.ts', import.meta.url), { type: 'module' })
  private waiting = new Map<number, { done: (d: Done) => void; fail: (e: Error) => void }>(); private next = 1; private made: BufferGeometry[] = []
  constructor() { this.worker.onmessage = ({ data }: MessageEvent<Done>) => { const w = this.waiting.get(data.id); this.waiting.delete(data.id); if (data.error) w?.fail(new Error(data.error)); else w?.done(data) } }
  private ask(job: Job) { const id = this.next++; return new Promise<Done>((done, fail) => { this.waiting.set(id, { done, fail }); this.worker.postMessage({ id, job }) }) }
  async grow(job: Job) {
    const { at, out, marks, index } = (await this.ask(job)).flesh!, g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(out, 4, true)); g.setAttribute('aMark', new BufferAttribute(marks, 4)); g.setIndex(new BufferAttribute(index, 1)); this.made.push(g); return g
  }
  /** What the builder wrote down about a part, and its points. */
  async facts<Told>(url: string, group = 'plan') { return (await this.ask({ url, group })).facts as unknown as Facts & Told }
  dispose() { this.worker.terminate(); this.waiting.clear(); for (const g of this.made) g.dispose() }
}
