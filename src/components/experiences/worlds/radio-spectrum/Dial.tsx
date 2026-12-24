import { useEffect, useRef, type KeyboardEvent, type MutableRefObject, type PointerEvent } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { BAND, EYES, HIGH, LOW, nearest, PLACE, type Eye } from './eyes'

export const NAMES: Record<Eye, string> = { radio: '广播', cell: '手机信号', wifi: 'Wi-Fi', mm: '毫米波', heat: '热', ir: '近红外', light: '可见光', uv: '紫外线', xray: 'X 光' }
/** Neighbours that sit too close together share the room: one name goes above the line, the next below. */
const LOWER: Partial<Record<Eye, true>> = { cell: true, ir: true, uv: true }
const TICKS = ['100 MHz', '1 GHz', '10 GHz', '100 GHz', '1 THz', '10 THz', '100 THz', '1 PHz', '10 PHz', '100 PHz', '1 EHz', '10 EHz']
const INK: Record<Eye, string> = { radio: '#ff7a3c', cell: '#ff5fa8', wifi: '#ffab52', mm: '#7fdcd6', heat: '#ff5b4a', ir: '#c9485a', light: '#ffffff', uv: '#9d86ff', xray: '#8fc4ff' }

/** A radio's tuning scale: the needle stands still and the whole range of light slides underneath. */
export function Dial({ at, want, onTurn, onRest, draw }: { at: () => number; want: number; onTurn: (v: number) => void; onRest: (e: Eye) => void; draw: MutableRefObject<() => void> }) {
  const tx = useExperienceI18n(), canvas = useRef<HTMLCanvasElement>(null), held = useRef<{ x: number; from: number; last: number; t: number; speed: number; moved: boolean } | null>(null), was = useRef(''), eye = nearest(want)
  const per = () => (canvas.current?.clientWidth ?? 700) < 520 ? 100 : 124
  draw.current = () => {
    const el = canvas.current; if (!el) return; const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, window.devicePixelRatio || 1), v = at(), key = `${w} ${h} ${v.toFixed(4)}`; if (key === was.current) return; was.current = key
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
    const c = el.getContext('2d'); if (!c) return; const P = per(), x = (f: number) => w / 2 + (f - v) * P, mid = h * 0.46, now = nearest(v); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'
    // the wave itself, tighter and tighter to the right
    c.beginPath(); let turn = 0; for (let i = 0; i <= w; i += 0.5) { const f = v + (i - w / 2) / P, k = (f - LOW) / (HIGH - LOW); turn += 0.5 / (1.1 + 17 * Math.exp(-k * 4.2)); if (f < LOW || f > HIGH) continue; const y = mid + Math.sin(turn) * 8; if (i === 0 || f - 0.5 / P < LOW) c.moveTo(i, y); else c.lineTo(i, y) } c.strokeStyle = 'rgba(255,255,255,.17)'; c.lineWidth = 1; c.stroke()
    for (const e of EYES) { const [a, b] = BAND[e], x0 = x(a), x1 = x(b); if (x1 < -20 || x0 > w + 20) continue; if (e === 'light') { const g = c.createLinearGradient(x0, 0, x1, 0); ['#ff2a1c', '#ff9a1c', '#ffe92e', '#3ed84a', '#2aa8ff', '#5a3cff', '#a024ff'].forEach((q, i) => g.addColorStop(i / 6, q)); c.fillStyle = g; c.globalAlpha = 1; c.fillRect(x0, mid - 13, x1 - x0, 26) } else { c.fillStyle = INK[e]; c.globalAlpha = e === now ? 0.85 : 0.36; c.fillRect(x0, mid - 1.5, Math.max(1, x1 - x0 - 1), 3) } c.globalAlpha = 1 }
    c.font = '10px ui-sans-serif, system-ui, sans-serif'; for (let f = 8; f <= 19; f++) { const q = x(f); if (q < -40 || q > w + 40) continue; c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(q - 0.5, h - 20, 1, 5); c.fillStyle = 'rgba(214,226,242,.62)'; c.fillText(TICKS[f - 8], q, h - 9) }
    for (const e of EYES) { const q = x(PLACE[e]), on = e === now; if (q < -60 || q > w + 60) continue; const low = LOWER[e], y = low ? mid + 19 : mid - 22; c.font = `${on ? 600 : 500} ${on ? 14 : 12.5}px ui-sans-serif, system-ui, "PingFang SC", sans-serif`; c.fillStyle = on ? '#fff' : 'rgba(224,232,244,.72)'; c.fillText(tx(NAMES[e]), q + (e === 'ir' ? -16 : e === 'uv' ? 16 : 0), y) }
  }
  useEffect(() => { was.current = '' })
  const limit = (v: number) => Math.max(PLACE.radio - 0.12, Math.min(PLACE.xray + 0.12, v))
  const down = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); held.current = { x: e.clientX, from: at(), last: e.clientX, t: performance.now(), speed: 0, moved: false } }
  const move = (e: PointerEvent<HTMLDivElement>) => { const p = held.current; if (!p) return; const now = performance.now(), dt = Math.max(1, now - p.t); p.speed = p.speed * 0.6 + (e.clientX - p.last) / dt * 0.4; p.last = e.clientX; p.t = now; if (Math.abs(e.clientX - p.x) > 4) p.moved = true; if (p.moved) onTurn(limit(p.from - (e.clientX - p.x) / per())) }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const p = held.current; held.current = null; if (!p) return
    if (!p.moved) { const box = e.currentTarget.getBoundingClientRect(), f = at() + (e.clientX - box.left - box.width / 2) / per(); let best: Eye = 'wifi'; for (const q of EYES) if (Math.abs(PLACE[q] - f) < Math.abs(PLACE[best] - f)) best = q; onRest(best); return }
    const fresh = performance.now() - p.t < 90 ? p.speed : 0, v = limit(p.from - (p.last - p.x) / per()), from = nearest(v); let to = nearest(limit(v - fresh * 190 / per())); if (to === from && Math.abs(v - PLACE[from]) > 0.02 && Math.abs(fresh) > 0.25) { const i = EYES.indexOf(from) + (fresh < 0 ? 1 : -1); if (Math.sign(PLACE[EYES[Math.max(0, Math.min(8, i))]] - v) === -Math.sign(fresh)) to = EYES[Math.max(0, Math.min(8, i))] } onRest(to)
  }
  const key = (e: KeyboardEvent) => { const i = EYES.indexOf(eye), by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0; if (e.key === 'Home') onRest('radio'); else if (e.key === 'End') onRest('xray'); else if (by) onRest(EYES[Math.max(0, Math.min(8, i + by))]); else return; e.preventDefault() }
  return (
    <div className="wf-dial wk-glass" data-experience-overlay="true" role="slider" tabIndex={0} aria-label={tx('换一种光')} aria-valuemin={0} aria-valuemax={8} aria-valuenow={EYES.indexOf(eye)} aria-valuetext={tx(NAMES[eye])} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { if (held.current) { held.current = null; onRest(nearest(want)) } }} onKeyDown={key}>
      <canvas ref={canvas} aria-hidden="true" /><i aria-hidden="true" style={{ background: INK[eye] }} />
    </div>
  )
}
