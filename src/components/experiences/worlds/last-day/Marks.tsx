import { useLayoutEffect, useRef } from 'react'

export type Mark = { id: string; /** place on the slider, 0 to 1 */ at: number; time: string; name: string }
const THUMB = 14
/** What happens when, written on the time slider itself. The slider does the moving; these only show where to push it. */
export function Marks({ marks, reached }: { marks: readonly Mark[]; reached: number }) {
  const list = useRef<HTMLOListElement>(null)
  useLayoutEffect(() => {
    const own = list.current, stage = own?.offsetParent, bar = stage?.querySelector<HTMLElement>('.wk-transport .wk-slider'); if (!own || !stage || !bar) return
    const fit = () => { const a = bar.getBoundingClientRect(), b = stage.getBoundingClientRect(), pad = parseFloat(getComputedStyle(bar).paddingTop) || 0; own.style.left = `${a.left - b.left + THUMB / 2}px`; own.style.width = `${a.width - THUMB}px`; own.style.top = `${a.top - b.top + pad + (a.height - pad * 2) / 2}px` }
    const watch = new ResizeObserver(fit); watch.observe(bar); watch.observe(stage); fit(); return () => watch.disconnect()
  }, [marks])
  return <ol ref={list} className="ld-marks">{marks.map((m, i) => <li key={m.id} style={{ left: `${m.at * 100}%` }} data-now={i === reached || undefined} data-past={i < reached || undefined}><b>{m.time}</b><span>{m.name}</span></li>)}</ol>
}
