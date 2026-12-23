import { useEffect, useRef, type MutableRefObject } from 'react'
import { ecgAt, timesAt, workAndRest } from './model'
import type { View } from './Heart'

/** The electrical trace, drawn up to the moment the heart is at. */
export function Trace({ view, label, note }: { view: MutableRefObject<View>; label: string; note: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let frame = 0
    const draw = () => {
      frame = requestAnimationFrame(draw); const el = canvas.current, c = el?.getContext('2d'); if (!el || !c) return
      const dpr = Math.min(2, devicePixelRatio), w = el.clientWidth, h = el.clientHeight; if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
      const t = timesAt(view.current.rate), ms = ((view.current.ms % t.beat) + t.beat) % t.beat, x = (at: number) => 8 + at / t.beat * (w - 16), y = (mv: number) => h * .74 - mv * h * .5
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = 'round'
      const line = (to: number, color: string, wide: number) => { c.beginPath(); for (let at = 0; at <= to; at += 2) c.lineTo(x(at), y(ecgAt(at, t))); c.strokeStyle = color; c.lineWidth = wide; c.stroke() }
      line(t.beat, 'rgba(255,255,255,.28)', 1.5); line(ms, '#8ff0ff', 2.6); c.beginPath(); c.arc(x(ms), y(ecgAt(ms, t)), 5, 0, 7); c.fillStyle = '#fff'; c.fill()
    }
    draw(); return () => cancelAnimationFrame(frame)
  }, [view])
  return <figure className="hb-trace wk-glass" data-experience-overlay="true"><figcaption><b>{label}</b><span>{note}</span></figcaption><canvas ref={canvas} aria-label={label} /></figure>
}

const FULL_WIDTH = 1.5
/** One beat as a bar: the part spent squeezing, and the part left for resting. */
export function Shares({ rate, work, rest, seconds, note }: { rate: number; work: string; rest: string; seconds: string; note: string }) {
  const s = workAndRest(rate), show = (v: number) => `${v.toFixed(2)} ${seconds}`
  return <figure className="hb-shares wk-glass" data-experience-overlay="true">
    <div className="hb-bar"><i className="is-work" style={{ width: `${s.work / FULL_WIDTH * 100}%` }} /><i className="is-rest" style={{ width: `${s.rest / FULL_WIDTH * 100}%` }} /></div>
    <figcaption><span className="is-work">{work} <b>{show(s.work)}</b></span><span className="is-rest">{rest} <b>{show(s.rest)}</b></span><small>{note}</small></figcaption>
  </figure>
}
