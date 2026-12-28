/** Every layer as a small sheet of its own, 40 of them, each with its 384 experts on it. One red thread runs through
 * all the sheets and through the six it calls on each. */
import { clamp, hand, INK, mix, PALE, PAPER, RED, type Room, settle, WHITE } from './ink'
import { CALLED, EXPERTS } from './layers'
import type { Find, Scene } from './painter'
import { LAYERS, type Told } from './state'

type Spot = { x: number; y: number }
/** The shortest way from the left through all six and out to the right: every order is tried. */
const orders = (() => {
  const all: number[][] = [], walk = (left: number[], done: number[]) => { if (!left.length) all.push(done); left.forEach((v, i) => walk(left.filter((_, k) => k !== i), [...done, v])) }
  walk(Array.from({ length: CALLED }, (_, i) => i), [])
  return all
})()
export function route(spots: readonly Spot[], start: Spot, end: Spot) {
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
  let best = orders[0], least = Infinity
  for (const order of orders) {
    let sum = far(start, spots[order[0]]) + far(spots[order[CALLED - 1]], end)
    for (let i = 1; i < CALLED && sum < least; i++) sum += far(spots[order[i - 1]], spots[order[i]])
    if (sum < least) { least = sum; best = order }
  }
  return best
}

export function path(find: Find): Scene {
  let told: Told, still = false, memo = '', board: HTMLCanvasElement | null = null, since = 0
  let old: Spot[][] = [], now: Spot[][] = [], fresh = true
  const g0 = { x: 0, y: 0, cols: 10, rows: 4, slotW: 0, slotH: 0, w: 0, h: 0, across: 24, d: 4, dot: 2, padX: 0, padY: 0 }

  const corner = (l: number) => ({ x: g0.x + (l % g0.cols) * g0.slotW + (g0.slotW - g0.w) / 2, y: g0.y + Math.floor(l / g0.cols) * g0.slotH + (g0.slotH - g0.h) / 2 })
  const seat = (l: number, id: number) => { const c = corner(l); return { x: c.x + g0.padX + (id % g0.across + .5) * g0.d, y: c.y + g0.padY + (Math.floor(id / g0.across) + .5) * g0.d } }
  function measure(r: Room, dpr: number) {
    // The split that leaves the largest dots.
    let best = 0
    for (const cols of [5, 8, 10]) for (const across of [16, 24, 32]) {
      const rows = LAYERS / cols, down = EXPERTS / across, d = Math.min(r.w / cols * .9 / (across + 2.4), r.h / rows * .87 / (down + 2.4))
      if (d > best * 1.02) { best = d; Object.assign(g0, { cols, rows, across, d, w: (across + 2.4) * d, h: (down + 2.4) * d }) }
    }
    const slotW = Math.min(r.w / g0.cols, g0.w * 1.22), slotH = Math.min(r.h / g0.rows, g0.h * 1.24)
    Object.assign(g0, { slotW, slotH, x: r.x + (r.w - slotW * g0.cols) / 2, y: r.y + (r.h - slotH * g0.rows) / 2, dot: g0.d * .56, padX: 1.2 * g0.d, padY: 1.2 * g0.d })
    board = document.createElement('canvas'); board.width = Math.ceil((r.w + 60) * dpr); board.height = Math.ceil((r.h + 12) * dpr)
    const g = board.getContext('2d')!
    g.scale(dpr, dpr); g.translate(30 - r.x, 6 - r.y)
    for (let l = 0; l < LAYERS; l++) {
      const { x, y } = corner(l), { w, h, d, dot } = g0, edge = new Path2D(), low = new Path2D()
      ;[[x, y], [x + w, y], [x + w, y + h], [x, y + h]].forEach((p, i, all) => hand(edge, p as [number, number], all[(i + 1) % 4] as [number, number], l * 13 + i, .5, i === 0))
      edge.closePath()
      hand(low, [x + 1.5, y + h + 2], [x + w + 2, y + h + 2], l + 400, .4); low.lineTo(x + w + 2, y + 2)
      g.strokeStyle = '#17181a40'; g.lineWidth = 1; g.stroke(low)
      g.fillStyle = WHITE; g.fill(edge); g.strokeStyle = INK; g.lineWidth = .9; g.stroke(edge)
      // Everybody it could call, and the one who is always there, in the corner.
      g.fillStyle = PALE
      for (let id = 0; id < EXPERTS; id++) { const p = seat(l, id); g.beginPath(); g.arc(p.x, p.y, dot / 2, 0, 7); g.fill() }
      g.fillStyle = INK; g.beginPath(); g.arc(x + w - .95 * d, y + h - .85 * d, Math.max(1.5, dot * .62), 0, 7); g.fill()
      // The number of the first layer in each row, if there is a margin to put it in.
      if (l % g0.cols === 0 && x - r.x > -8) { g.fillStyle = '#555b61'; g.font = '560 12px system-ui, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(String(l + 1), x - 8, y + h / 2) }
    }
    now = lay(told); old = now
  }
  /** The six of each layer in the order the thread takes them. */
  const lay = (t: Told) => t.floors.map((floor, l) => {
    const c = corner(l), spots = floor.experts.map(id => seat(l, id))
    return route(spots, { x: c.x, y: c.y + g0.h / 2 }, { x: c.x + g0.w, y: c.y + g0.h / 2 }).map(i => spots[i])
  })

  return {
    set(next, _p, reduced) {
      still = reduced
      if (told === next) return
      const same = told?.lang === next.lang
      told = next; since = 0
      if (same && memo) { old = now; now = lay(next); fresh = false } else { memo = ''; fresh = true }
    },
    draw(g, r, time) {
      const dpr = g.getTransform().a, key = [r.x, r.y, r.w, r.h, dpr].join()
      if (key !== memo) { const first = !memo; memo = key; measure(r, dpr); if (!first) since = -1 }
      g.drawImage(board!, r.x - 30, r.y - 6, r.w + 60, r.h + 12)
      if (!since) since = time
      // The change runs from the first layer to the last.
      const wait = 42, each = 560, t = still || since < 0 ? 1e9 : time - since, reach = fresh ? clamp(t / (LAYERS * wait)) * LAYERS : LAYERS
      const spots = now.map((list, l) => { const a = fresh ? 1 : settle((t - l * wait) / each); return list.map((p, k) => ({ x: mix(old[l][k].x, p.x, a), y: mix(old[l][k].y, p.y, a) })) })
      const start = find('[data-from]'), end = find('[data-to]'), thread = new Path2D()
      const slack = (a: Spot, b: Spot) => { const m = (b.x - a.x) * .5; thread.bezierCurveTo(a.x + m, a.y, b.x - m, b.y, b.x, b.y) }
      for (let l = 0; l < LAYERS && l < reach; l++) {
        const list = spots[l], c = corner(l), first = l % g0.cols === 0, last = l % g0.cols === g0.cols - 1, shown = Math.ceil(clamp(reach - l) * CALLED)
        if (first) {
          if (l === 0 && start) { const y = corner(0).y - 9, x0 = start.x; thread.moveTo(x0, start.bottom - 3); thread.bezierCurveTo(x0, y + 6, x0 - 30, y, x0 - 90, y - 1); thread.bezierCurveTo(mix(c.x, x0, .4), y - 5, c.x + 26, y - 8, list[0].x, list[0].y) }
          else { thread.moveTo(c.x - 3, c.y + g0.h / 2); slack({ x: c.x - 3, y: c.y + g0.h / 2 }, list[0]) }
        }
        for (let k = 1; k < shown; k++) thread.lineTo(list[k].x, list[k].y)
        if (shown < CALLED) continue
        if (l === LAYERS - 1) { if (end) { const a = list[CALLED - 1]; thread.bezierCurveTo(a.x + 14, a.y + 10, end.x, mix(a.y, end.top, .4), end.x, end.top + 3) } }
        else if (last) slack(list[CALLED - 1], { x: c.x + g0.w + 5, y: c.y + g0.h / 2 })
        else if (l + 1 < reach) slack(list[CALLED - 1], spots[l + 1][0])
      }
      g.strokeStyle = RED; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = clamp(g0.d * .3, .9, 1.7); g.stroke(thread)
      const size = clamp(g0.d * .52, 1.6, 3.4)
      for (let l = 0; l < LAYERS && l < reach; l++) spots[l].forEach((p, k) => {
        if (k >= clamp(reach - l) * CALLED) return
        g.fillStyle = PAPER; g.beginPath(); g.arc(p.x, p.y, size + Math.min(1.2, g0.d * .25), 0, 7); g.fill()
        g.fillStyle = RED; g.beginPath(); g.arc(p.x, p.y, size, 0, 7); g.fill()
      })
      return t < LAYERS * wait + each
    },
  }
}
