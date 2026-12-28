import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { INK, mix, type P, sway } from './ink'

/** Cuts a polygon along a line and keeps the side the normal points to. */
export function cut(shape: readonly P[], m: P, n: P): P[] {
  const side = (p: P) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1], out: P[] = []
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length], x = side(a), y = side(b)
    if (x >= 0) out.push(a)
    if (x >= 0 !== y >= 0) { const t = x / (x - y); out.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]) }
  })
  return out
}
/** Where the paper is folded when it has been lifted by its lower right corner: 0 lies flat, 1 is over the edge. */
export function fold(w: number, h: number, t: number) {
  const angle = mix(.95, .5, t), away: P = [-Math.cos(angle), -Math.sin(angle)], reach = (w * Math.cos(angle) + h * Math.sin(angle)) * t
  const m: P = [w + away[0] * reach, h + away[1] * reach], sheet: P[] = [[0, 0], [w, 0], [w, h], [0, h]]
  const flap = cut(sheet, m, [-away[0], -away[1]]).map(([x, y]): P => { const d = 2 * ((x - m[0]) * away[0] + (y - m[1]) * away[1]); return [x - d * away[0], y - d * away[1]] })
  return { lying: cut(sheet, m, away), flap, m, away }
}
const points = (list: readonly P[]) => list.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')

/** The sheet with the sentence on it. It turns over once, and shows what lies beneath, or comes back down. */
export function Leaf({ back, done, children }: { back: boolean; done: () => void; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null), finished = useRef(done)
  finished.current = done
  useLayoutEffect(() => {
    const root = host.current!, front = root.firstElementChild as HTMLElement, svg = root.lastElementChild!, [shade, flap] = svg.querySelectorAll('polygon'), light = svg.querySelectorAll('linearGradient')
    let frame = 0, since = 0
    const paint = (t: number) => {
      const w = root.clientWidth, h = root.clientHeight, f = fold(w, h, t), wide = Math.min(170, 40 + w * .1)
      front.style.clipPath = f.lying.length > 2 ? 'polygon(' + f.lying.map(([x, y]) => x.toFixed(1) + 'px ' + y.toFixed(1) + 'px').join(',') + ')' : 'polygon(0 0,0 0,0 0)'
      flap.setAttribute('points', points(f.flap))
      const along: P = [-f.away[1], f.away[0]], far = w + h, a: P = [f.m[0] - along[0] * far, f.m[1] - along[1] * far], b: P = [f.m[0] + along[0] * far, f.m[1] + along[1] * far]
      shade.setAttribute('points', points([a, b, [b[0] - f.away[0] * wide, b[1] - f.away[1] * wide], [a[0] - f.away[0] * wide, a[1] - f.away[1] * wide]]))
      const run = (g: Element, by: number) => { g.setAttribute('x1', String(f.m[0])); g.setAttribute('y1', String(f.m[1])); g.setAttribute('x2', String(f.m[0] + f.away[0] * by)); g.setAttribute('y2', String(f.m[1] + f.away[1] * by)) }
      run(light[0], -wide); run(light[1], Math.min(w, h) * .6)
    }
    const step = (now: number) => {
      since ||= now
      const t = Math.min(1, (now - since) / (back ? 820 : 1250))
      paint(back ? 1 - sway(t) : sway(t))
      if (t < 1) frame = requestAnimationFrame(step); else finished.current()
    }
    paint(back ? 1 : 0)
    // Let the sheet be seen lying flat before it lifts.
    const wait = window.setTimeout(() => { frame = requestAnimationFrame(step) }, back ? 0 : 60)
    return () => { clearTimeout(wait); cancelAnimationFrame(frame) }
  }, [back])
  return <div ref={host} className="dsu-leaf" aria-hidden="true">
    <div className="dsu-leaf-front">{children}</div>
    <svg>
      <linearGradient id="dsu-shade" gradientUnits="userSpaceOnUse"><stop stopColor="#17181a" stopOpacity=".26" /><stop offset="1" stopColor="#17181a" stopOpacity="0" /></linearGradient>
      <linearGradient id="dsu-flap" gradientUnits="userSpaceOnUse"><stop stopColor="#c9cdce" /><stop offset=".22" stopColor="#f2f3f2" /><stop offset="1" stopColor="#fdfdfc" /></linearGradient>
      <polygon fill="url(#dsu-shade)" /><polygon fill="url(#dsu-flap)" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  </div>
}
