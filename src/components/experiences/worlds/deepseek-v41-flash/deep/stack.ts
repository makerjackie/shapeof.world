/** Forty sheets under the page, cut open where the word is now. Drag to leaf through them. */
import { person } from '../page/Crowd'
import { curve, ribbon } from '../page/threads'
import { clamp, hand, HEAVY, INK, mix, PALE, polygon, RED, type Room, shape, sway, typeset, WHITE } from './ink'
import type { Scene } from './painter'
import { LAYERS, type Told } from './state'

const COLUMNS = 48, ROWS = 8

export function stack(on: {
  /** The layer in view changed: 1 to 40, or 41 once the word is through. `x`, `y` is where its name goes. */
  pass(layer: number, x: number, y: number, size: number): void
  /** Let go, or arrived: how many layers lie above. */
  rest(above: number): void
}): Scene {
  let told: Told, still = false, at = 0, goal = 0, held: { y: number; from: number } | null = null
  let run: { from: number; since: number; ms: number } | null = null, seen = '', memo = '', slabs: Path2D[] = []
  let words: { text: string; a: number; w: number }[] = [], tail: { text: string; a: number }[] = [], type = 40
  const g0 = { X: 0, top: 0, W: 0, D: 0, dx: 0, dy: 0, gap: 0, s: 0 }

  function measure(g: CanvasRenderingContext2D, r: Room) {
    const W = Math.min(r.w * .78, r.h * .84), dx = W * .22, dy = W * .33
    const gap = dy * 1.22, s = clamp((r.h - dy - gap - 8) / (LAYERS + 1), 2.6, 8.6)
    Object.assign(g0, { W, D: W * .6, dx, dy, gap, s, X: r.x + (r.w - W - dx) / 2, top: r.y + Math.max(0, (r.h - dy - gap - s * (LAYERS + 1)) / 2) })
    slabs = Array.from({ length: LAYERS + 2 }, (_, i) => shape([[0, 0], [W, 0], [W + dx, -dy], [dx, -dy]], i * 97 + 3, .6))
    // Words are set on the first line of the sheet, as large as it takes them.
    const space = told.lang === 'en' ? .26 : 0
    g.font = `900 100px ${HEAVY}`
    const row = (list: readonly string[]) => list.map(text => ({ text, w: g.measureText(text).width / 100 }))
    const body = row(told.words), end = row([told.next.text])[0], wide = (list: { w: number }[]) => list.reduce((x, u, i) => x + u.w + (i ? space : 0), 0)
    type = Math.min(W * .155, W * .84 / wide(body))
    let a = (W - wide(body) * type) / 2
    words = body.map(u => { const w = { text: u.text, a, w: u.w * type }; a += w.w + space * type; return w })
    const small = Math.min(type, W * .84 / wide([...body, end])), shift = (W - wide([...body, end]) * small) / 2
    let b = shift
    tail = [...body, end].map(u => { const w = { text: u.text, a: b }; b += (u.w + space) * small; return w })
    tailType = small
  }
  let tailType = 40
  const Y = (i: number) => g0.top + g0.dy + (i + 1) * g0.s + g0.gap * clamp(i - at + 1)
  /** A spot on sheet i: `a` along the front edge, `b` away from it. */
  const spot = (i: number, a: number, b: number) => [g0.X + a + b * g0.dx / g0.D, Y(i) - b * g0.dy / g0.D] as const
  const flat = (g: CanvasRenderingContext2D, i: number, draw: () => void) => {
    g.save(); g.translate(g0.X, Y(i)); g.transform(1, 0, -g0.dx / g0.D, g0.dy / g0.D, 0, 0); draw(); g.restore()
  }
  const print = (g: CanvasRenderingContext2D, i: number, list: { text: string; a: number }[], size: number, b: number, red: number) => flat(g, i, () => {
    g.font = `900 ${size}px ${HEAVY}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'
    list.forEach((u, k) => { g.fillStyle = k === red ? RED : INK; g.fillText(u.text, u.a, -b) })
  })
  const seat = (id: number) => [g0.W * (.05 + .9 * (id % COLUMNS + .5) / COLUMNS), g0.D * (.53 + .4 * (Math.floor(id / COLUMNS) + .5) / ROWS)] as const

  function slab(g: CanvasRenderingContext2D, i: number, heavy: boolean) {
    const { X, W, dx, dy, s } = g0, y = Y(i), thick = Math.max(1.2, s * .5)
    // Its edge: white in front, grey at the side, and one line under it.
    g.fillStyle = WHITE; g.fillRect(X, y, W, thick)
    g.fillStyle = '#dfe2e2'; g.fill(polygon([[X + W, y], [X + W + dx, y - dy], [X + W + dx, y - dy + thick], [X + W, y + thick]]))
    g.save(); g.translate(X, y)
    g.fillStyle = WHITE; g.fill(slabs[i + 1]); g.strokeStyle = heavy ? INK : '#17181aa6'; g.lineWidth = heavy ? 1.5 : .8; g.stroke(slabs[i + 1])
    g.restore()
    if (heavy) { const under = new Path2D(); hand(under, [X, y + thick], [X + W, y + thick], i + 5, .5); hand(under, [X + W, y + thick], [X + W + dx, y - dy + thick], i + 6, .5); g.lineWidth = 1.1; g.stroke(under) }
  }
  /** What the word does on layer i: look back over the sentence, then call six of the 384. */
  function busy(g: CanvasRenderingContext2D, i: number, alpha: number) {
    if (alpha <= .02) return
    const { W, D } = g0, floor = told.floors[i], last = words.length - 1, own = words[last], base = D * .14, high = type * .84
    g.save(); g.globalAlpha = alpha
    // The sheets above leave a shade on this one.
    flat(g, i, () => {
      g.strokeStyle = '#17181a1f'; g.lineWidth = 1
      const lines = new Path2D(); for (let a = W * .012; a < W * .2; a += W * .0125) { lines.moveTo(a, -D * .985); lines.lineTo(a, -D * (.985 - .2 * (1 - a / (W * .2)))) }
      g.stroke(lines)
      g.fillStyle = PALE
      for (let id = 0; id < COLUMNS * ROWS; id++) { const [a, b] = seat(id); g.fillRect(a - W * .0042, -b - W * .0055, W * .0084, W * .011) }
    })
    print(g, i, words, type, base, last)
    const from = spot(i, own.a + own.w / 2, base + high)
    g.strokeStyle = RED; g.lineCap = 'round'
    // Down from the layer above.
    if (at > .02) { const line = new Path2D(); hand(line, [from[0], Math.min(from[1], Y(i - 1))], from, 11, .8); g.lineWidth = Math.max(1.6, W * .0042); g.stroke(line) }
    const box = (k: number) => { const l = spot(i, words[k].a, base + high), r = spot(i, words[k].a + words[k].w, base + high), foot = spot(i, 0, base)[1]; return { left: l[0], right: r[0], top: l[1], bottom: foot, x: (l[0] + r[0]) / 2, y: (l[1] + foot) / 2 } }
    g.fillStyle = RED
    words.slice(0, -1).forEach((_, k) => g.fill(new Path2D(ribbon(curve(box(last), box(k), last > 1 ? k / (last - 1) : .5, W * .085, 'word'), 1 + floor.look[k] * W * .032, 1))))
    g.lineWidth = Math.max(1, W * .0024)
    const lines = new Path2D(), size = Math.max(.8, W / 520)
    floor.experts.forEach(id => { const [a, b] = seat(id), [x, y] = spot(i, a, b); lines.moveTo(from[0], from[1]); lines.bezierCurveTo(from[0], mix(from[1], y, .7), mix(from[0], x, .55), y + 3, x, y + 2 * size) })
    g.stroke(lines)
    floor.experts.forEach(id => { const [a, b] = seat(id), [x, y] = spot(i, a, b), who = new Path2D(person(x, y - 6 * size, 1.1 * size)); g.strokeStyle = WHITE; g.lineWidth = 3 * size; g.stroke(who); g.fill(who) })
    g.restore()
  }

  return {
    set(next, p, reduced) {
      if (told !== next) { told = next; memo = '' }
      still = reduced
      if (!held && Math.round(goal) !== p.layer) { goal = p.layer; run = null }
      if (reduced && !held) at = goal
    },
    play() { run = { from: at, since: 0, ms: 7600 * Math.max(.35, 1 - at / LAYERS) }; goal = LAYERS; if (still) { run = null; at = LAYERS } },
    grab(_x, y) { held = { y, from: at }; run = null; return true },
    drag(_x, y) { if (held) goal = clamp(held.from + (y - held.y) / Math.max(7, g0.s * 1.5), 0, LAYERS) },
    drop() { held = null; goal = Math.round(goal); on.rest(goal) },
    nudge(by, big) { run = null; goal = clamp(Math.round(goal) + by * (big ? 10 : 1), 0, LAYERS); on.rest(goal) },
    draw(g, room, now, dt) {
      const key = [room.x, room.y, room.w, room.h, told.lang, told.verb, typeset()].join()
      if (key !== memo) { memo = key; measure(g, room) }
      let busyNow = false
      if (run) {
        run.since ||= now
        const t = (now - run.since) / run.ms
        at = mix(run.from, LAYERS, t < 1 ? .35 * t + .65 * sway(t) : 1); busyNow = t < 1
        if (!busyNow) { run = null; on.rest(LAYERS) }
      } else {
        at = still ? goal : at + (goal - at) * (1 - Math.exp(-dt * (held ? 22 : 11)))
        if (Math.abs(goal - at) < .004) at = goal; else busyNow = true
      }
      const k = Math.min(LAYERS, Math.floor(at)), lift = at - k
      for (let i = LAYERS; i > k; i--) slab(g, i, i === LAYERS || i === k + 1)
      const out = (i: number, alpha: number) => { if (i < LAYERS) busy(g, i, alpha); else if (alpha > .02) {
        g.save(); g.globalAlpha = alpha; print(g, LAYERS, tail, tailType, g0.D * .3, tail.length - 2)
        const from = spot(LAYERS, tail[tail.length - 1].a + tailType * .5, g0.D * .3 + tailType * .9), line = new Path2D(), stitch = g0.X + words[words.length - 1].a + words[words.length - 1].w / 2
        line.moveTo(stitch, Y(LAYERS - 1)); line.bezierCurveTo(stitch, mix(Y(LAYERS - 1), from[1], .8), from[0], mix(Y(LAYERS - 1), from[1], .3), from[0], from[1])
        g.strokeStyle = RED; g.lineCap = 'round'; g.lineWidth = Math.max(1.6, g0.W * .0042); g.stroke(line); g.restore() } }
      if (k < LAYERS) out(k + 1, clamp(lift * 2.2 - 1.2))
      slab(g, k, true)
      out(k, clamp(1 - lift * 2.2))
      // The sheets it has been through, sewn together by its thread. The page itself lies on top.
      const own = words[words.length - 1], x = g0.X + own.a + own.w / 2
      for (let i = k - 1; i >= -1; i--) {
        slab(g, i, i === -1 || i === k - 1)
        if (i >= 0 || at > 0) { g.strokeStyle = RED; g.lineWidth = Math.max(1.8, g0.W * .005); g.lineCap = 'butt'; g.beginPath(); g.moveTo(x, Y(i) + .4); g.lineTo(x, Y(i) + Math.max(1.6, g0.s * .62)); g.stroke() }
      }
      print(g, -1, words, type, g0.D * .3, words.length - 1)
      const layer = at >= LAYERS - .5 ? LAYERS + 1 : Math.round(at) + 1, y = (Y(Math.min(LAYERS, Math.round(at)))) - g0.dy * .62
      const name = [layer, Math.round(g0.X), Math.round(y)].join()
      if (name !== seen) { seen = name; on.pass(layer, g0.X, y, g0.W) }
      return busyNow || !!held
    },
  }
}
