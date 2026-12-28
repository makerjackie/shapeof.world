/** The lines of sight. Each one is a filled ribbon from the word that looks to a word it looks at. It follows
 * both ends wherever the layout takes them, and its width eases to the share of attention it stands for. */
export interface Sight {
  key: string
  to: Element | null
  /** Width in pixels at rest. */
  width: number
  /** A word it looks back at, a vessel its ink runs into, or someone's seat. */
  kind: 'word' | 'vessel' | 'seat'
}
interface Strand extends Sight { now: number; grown: number; path: SVGPathElement }
type Box = { left: number; right: number; top: number; bottom: number; x: number; y: number }
type Point = readonly [number, number]

const box = (node: Element, origin: DOMRect): Box => {
  const r = node.getBoundingClientRect()
  return { left: r.left - origin.left, right: r.right - origin.left, top: r.top - origin.top, bottom: r.bottom - origin.top,
    x: r.left + r.width / 2 - origin.left, y: r.top + r.height / 2 - origin.top }
}

/** Three ways to go. Over the top to a word on the same line, or into something that stands beside it.
 * Sideways to a seat far off to the right. Straight down or up to anything else. */
export function curve(a: Box, b: Box, place: number, room: number, kind: Sight['kind']): readonly [Point, Point, Point, Point] {
  const wide = a.right - a.left
  if (kind !== 'seat' && b.top < a.bottom - 6 && b.bottom > a.top + 6) {
    const ahead = b.left >= a.right - 4, from = a.left + wide * (ahead ? .76 + .16 * place : .3 + .28 * place), far = b.x - from
    const lift = Math.min(room, Math.max(20, Math.abs(far) * .3)) * 1.34, up = Math.min(a.top, b.top) - lift
    return [[from, a.top], [from + far * .06, up], [b.x - far * .06, up], [b.x, b.top]]
  }
  const down = b.top >= a.bottom - 6, y0 = down ? a.bottom : a.top, y1 = down ? b.top : b.bottom, across = b.left - a.right
  if (kind === 'seat' && across > 40 + .32 * Math.abs(y1 - y0)) {
    const mid = across * .5, y = a.y + (place - .5) * (a.bottom - a.top) * .3
    return [[a.right + 6, y], [a.right + 6 + mid, y], [b.left - mid, b.y], [b.left - 6, b.y]]
  }
  const from = a.left + wide * (.7 - .4 * place), bend = (y1 - y0) * .55
  return [[from, y0], [from, y0 + bend], [b.x, y1 - bend], [b.x, y1]]
}

export function ribbon([a, b, c, d]: readonly [Point, Point, Point, Point], width: number, grown: number) {
  const left: string[] = [], right: string[] = [], steps = 36
  for (let i = 0; i <= steps; i++) {
    const along = (1 - Math.cos(Math.PI * i / steps)) / 2, t = grown * along, u = 1 - t
    const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]
    const by = (k: 0 | 1) => u * u * (b[k] - a[k]) + 2 * u * t * (c[k] - b[k]) + t * t * (d[k] - c[k])
    const dx = by(0), dy = by(1), n = Math.hypot(dx, dy) || 1
    // A brush touches down and lifts off: both ends are round.
    const ends = Math.min(1, Math.sqrt(8 * along), Math.sqrt(8 * (1 - along))), h = width / 2 * ends
    left.push((at(0) - dy / n * h).toFixed(1) + ' ' + (at(1) + dx / n * h).toFixed(1))
    right.push((at(0) + dy / n * h).toFixed(1) + ' ' + (at(1) - dx / n * h).toFixed(1))
  }
  return 'M' + left.join('L') + 'L' + right.reverse().join('L') + 'Z'
}

export function weave(svg: SVGSVGElement) {
  const strands = new Map<string, Strand>()
  let source: Element | null = null, frame = 0, last = 0, still = 0, calm = false, shape = ''
  function draw(time: number) {
    frame = 0
    const dt = Math.min(.05, Math.max(0, time - last) / 1000)
    last = time
    let moving = false, next = ''
    if (source?.isConnected) {
      const origin = svg.getBoundingClientRect(), from = box(source, origin), high = origin.height, free = Math.min(150, high < 380 ? 31 : high < 510 ? high * .11 : high < 700 ? 44 : high * .13)
      const list = [...strands.values()].filter(s => s.to?.isConnected)
      const order = list.map(s => box(s.to!, origin)).map((b, i) => ({ b, s: list[i] })).sort((p, q) => q.b.x - p.b.x)
      // With a line of words above, the arcs stay in the gap below it.
      const above = order.filter(o => o.s.kind === 'word' && o.b.bottom < from.top + 4), room = Math.min(free, ...above.map(o => from.top - o.b.bottom + (o.b.bottom - o.b.top) * .1 - 4))
      order.forEach(({ b, s }) => {
        // Strands of one kind leave the word side by side.
        const alike = order.filter(o => o.s.kind === s.kind), place = alike.length > 1 ? alike.findIndex(o => o.s === s) / (alike.length - 1) : .5
        s.now = calm ? s.width : s.now + (s.width - s.now) * (1 - Math.exp(-dt * 7))
        s.grown = calm ? 1 : Math.min(1, s.grown + dt * 2.1)
        if (Math.abs(s.now - s.width) > .05 || s.grown < 1) moving = true
        const ease = 1 - (1 - s.grown) ** 3
        const d = ribbon(curve(from, b, place, room, s.kind), s.now, ease)
        next += d.slice(0, 24) + d.slice(-24)
        s.path.setAttribute('d', d)
      })
    }
    // Words slide and change size for a moment after each step. Rest once nothing has moved for a while.
    still = moving || next !== shape ? 0 : still + 1
    shape = next
    if (still < 24) frame = requestAnimationFrame(draw)
  }
  const wake = () => { still = 0; if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw) } }
  return {
    wake,
    set(from: Element | null, list: readonly Sight[], reduced: boolean) {
      calm = reduced
      const fresh = from !== source
      source = from
      const keep = new Set(list.map(s => s.key))
      for (const [key, s] of strands) if (!keep.has(key)) { s.path.remove(); strands.delete(key) }
      for (const s of list) {
        const old = strands.get(s.key)
        if (old) { Object.assign(old, s); if (fresh) old.grown = 0; continue }
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.dataset.key = s.key
        svg.appendChild(path)
        strands.set(s.key, { ...s, now: s.width, grown: 0, path })
      }
      wake()
    },
    dispose() { cancelAnimationFrame(frame); frame = 0; strands.forEach(s => s.path.remove()); strands.clear() },
  }
}
