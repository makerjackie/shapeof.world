/** One crystal on the page: what the grower has sent of it so far, and the picture made from that. */
import { Cells } from './form'
import { Grower, type News, type Order } from './grower'
import GrowerWorker from './grower?worker&inline'
import { buildAt, encodeSky, LIFE, SPAN, type Build, type Sky } from './life'

/** Two workers when there is room for them; the page itself if the browser allows none. */
export class Growers {
  private workers: Worker[] = []
  private own: Grower | null = null
  private next = 1
  private listeners = new Map<number, (n: News) => void>()
  constructor() {
    const hear = (n: News) => this.listeners.get(n.id)?.(n), count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2))
    try { for (let k = 0; k < count; k++) { const w = new GrowerWorker(); w.onmessage = (e: MessageEvent<News>) => hear(e.data); this.workers.push(w) } } catch { this.workers = []; this.own = new Grower(hear) }
  }
  private send(id: number, order: Order) { if (this.own) this.own.take(order); else this.workers[id % this.workers.length].postMessage(order) }
  grow(skies: string[], radius: number, until: number, hear: (n: News) => void, first = false, once = false) { const id = this.next++; this.listeners.set(id, hear); this.send(id, { kind: 'grow', id, skies, radius, until, first, once }); return id }
  more(id: number, sky: string, until: number) { this.send(id, { kind: 'more', id, sky, until }) }
  drop(id: number) { this.listeners.delete(id); this.send(id, { kind: 'drop', id }) }
  /** Only does something when there are no workers. */
  tick() { if (this.own?.busy) this.own.work(9) }
  dispose() { this.workers.forEach(w => w.terminate()); this.listeners.clear() }
}

export type Shape = 'star' | 'plate' | 'needle' | 'column' | 'reel'
export class Flake {
  readonly cells: Cells
  /** How far it has been worked out. */
  ready = 0
  /** How old it is drawn. */
  age = 0
  builds: Build[] = []
  private id = 0
  /** `within` breaks arms off at a distance, in cells; one number for each separately grown piece. */
  constructor(private growers: Growers, public skies: Sky[], readonly radius = SPAN, until = LIFE, readonly within: number[] = []) {
    this.cells = new Cells(radius, skies.length); if (until > 0) this.id = growers.grow(skies.map(encodeSky), radius, until, n => this.hear(n), true)
  }
  /** One that has already been grown elsewhere. */
  static from(growers: Growers, sky: Sky, news: News, radius: number) { const f = new Flake(growers, [sky], radius, 0); f.hear(news); f.age = LIFE; return f }
  get sky() { return this.skies[0] }
  private hear(n: News) { for (const p of n.parts) this.cells.add(p.cells, p.ice, p.born, p.block, this.within[p.block]); this.builds.length = n.from; this.builds.push(...n.builds); this.ready = n.done ? LIFE : n.age }
  /** Adds weather to a crystal that is being raised. */
  feed(sky: Sky, until: number) { this.skies = [sky]; this.growers.more(this.id, encodeSky(sky), until) }
  build(age = this.age): Build { return this.builds.length ? buildAt(this.builds, Math.min(age, this.ready)) : { long: 0, stout: 2, posts: 0, postAt: 0, thick: 2.4, tip: 2 } }
  /** What it has become. */
  get shape(): Shape { const b = this.build(LIFE), tip = Math.max(b.tip, b.stout); if (b.long > tip * 0.4) return b.tip > b.stout * 1.4 ? 'reel' : b.long > b.stout * 5 ? 'needle' : 'column'; return this.cells.filled(Math.round((tip * this.radius) / SPAN)) > 0.8 ? 'plate' : 'star' }
  dispose() { if (this.id) this.growers.drop(this.id); this.cells.dispose() }
}
