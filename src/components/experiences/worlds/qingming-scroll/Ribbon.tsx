import { useEffect, useRef, useState } from 'react'
import type { StopId } from './content'
import strip from './scroll/strip.webp'
import bridge from './scroll/bridge.webp'
import country from './scroll/country.webp'
import end from './scroll/end.webp'
import gate from './scroll/gate.webp'
import haul from './scroll/haul.webp'
import inn from './scroll/inn.webp'
import shop from './scroll/shop.webp'
import under from './scroll/under.webp'
import wharf from './scroll/wharf.webp'

export const CROPS: Record<StopId, string> = { bridge, country, end, gate, haul, inn, shop, under, wharf }
/** The painted part of the 38,414-pixel scan, between the mounts. */
const LEFT = 820, RIGHT = 37600
/** The whole painting as a strip; a frame shows where in it you are. */
export function Ribbon({ label, at, stops, onPick }: { label: string; at: number | null; stops: readonly { id: string; px: number; name: string }[]; onPick: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(1), [tall, setTall] = useState(1), share = (px: number) => (px - LEFT) / (RIGHT - LEFT)
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => { setWide(el.clientWidth); setTall(el.clientHeight) }); o.observe(el); return () => o.disconnect() }, [])
  const full = Math.max(wide, tall * 21.02), centre = at === null ? 0.52 : share(at), slide = Math.min(0, Math.max(wide - full, wide / 2 - centre * full))
  return (
    <nav className="qm-ribbon" aria-label={label} data-experience-overlay="true">
      <div ref={box}>
        <div className="qm-ribbon-roll" style={{ width: full, transform: `translateX(${slide}px)`, backgroundImage: `url(${strip})` }}>
          {stops.map(s => <button key={s.id} type="button" title={s.name} aria-label={s.name} aria-current={s.px === at ? 'step' : undefined} style={{ left: `${share(s.px) * 100}%` }} onClick={() => onPick(s.id)}><span>{s.name}</span></button>)}
        </div>
      </div>
    </nav>
  )
}
