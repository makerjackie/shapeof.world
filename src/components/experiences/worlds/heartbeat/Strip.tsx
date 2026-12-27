import { useEffect, useLayoutEffect, useRef, type MutableRefObject, type ReactNode } from 'react'
import { ecgAt, timesAt, workAndRest } from './model'
import type { View } from './Heart'
import { CYCLE as PLOT, INTERVAL } from './sounds'

function drawTrace(c: CanvasRenderingContext2D, w: number, h: number, ms: number, compare: boolean, paired: boolean) {
  const x = (at: number) => 8 + at / PLOT.beat * (w - 16)
  const y = (at: number) => h * (.76 - ecgAt(at, PLOT) * .48)
  c.clearRect(0, 0, w, h)
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  for (let t = 0; t <= PLOT.beat; t += 40) {
    c.moveTo(x(t), h * .16)
    c.lineTo(x(t), h * .94)
  }
  for (let i = 1; i <= 4; ++i) {
    c.moveTo(x(0), h * .19 * i)
    c.lineTo(x(PLOT.beat), h * .19 * i)
  }
  c.lineWidth = 1
  c.strokeStyle = '#9fcbea18'
  c.stroke()
  if (compare) {
    // Join the two ticks only once the viewer has compared them. The
    // interval is horizontal, so it cannot read as another ECG peak.
    if (paired) {
      const from = x(PLOT.shut), to = x(PLOT.stop)
      c.fillStyle = '#ffb19b12'
      c.fillRect(from, 0, to - from, h)
      c.fillStyle = '#ffb19b'
      c.fillRect(from, 0, to - from, 1.5)
      if (h >= 50 && to - from >= 110) {
        c.font = '500 11px system-ui'
        c.textAlign = 'center'
        c.fillText('≈ ' + INTERVAL + ' ms', (from + to) * .5, 13)
      }
    }
    // Mark the mechanical events on the *electrical* trace. The two
    // onsets are deliberately separate from the adjacent R and T peaks.
    for (const at of [PLOT.shut, PLOT.stop]) {
      c.beginPath()
      c.moveTo(x(at), 0)
      c.lineTo(x(at), h)
      c.strokeStyle = ms >= at ? '#ffb19b' : '#ffb19b8c'
      c.stroke()
    }
  }

  // Labels stay in the same position while the leading dot sweeps across.
  if (h >= 30 && w >= 175) {
    c.font = '500 ' + (h >= 70 ? 12 : 10) + 'px system-ui'
    c.textAlign = 'center'
    for (const [name, peak, offset] of [['P', 48, 0], ['QRS', PLOT.qrs + 33, 23], ['T', PLOT.stop - 88, 0]] as const) {
      c.fillStyle = Math.abs(peak - ms) < 42 ? '#b4f6ff' : '#aebfd0'
      c.fillText(name, x(peak) + offset, h * .39)
    }
  }
  const line = (to: number, color: string, width: number) => {
    c.beginPath()
    for (let at = 0; at < to; at += 2) c.lineTo(x(at), y(at))
    c.lineTo(x(to), y(to))
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  line(PLOT.beat, '#b8cfde85', 1.55)
  line(ms, '#8ff0ff', 2.35)
  const px = x(ms), py = y(ms)
  c.beginPath()
  c.moveTo(px, h * .1)
  c.lineTo(px, h * .97)
  c.strokeStyle = '#8ff0ff70'
  c.lineWidth = 1
  c.stroke()
  c.beginPath()
  c.arc(px, py, h >= 44 ? 4.5 : 3.5, 0, Math.PI * 2)
  c.shadowColor = '#59dffe'
  c.shadowBlur = 9
  c.fillStyle = '#fff'
  c.fill()
  c.shadowBlur = 0
}

/** A native range above the plot makes scrubbing work with touch and keyboard. */
export function Trace({ view, label, note, part, onChange, readout, children, paired = false, held = false }: {
  view: MutableRefObject<View>; label: string; note: string; part: number
  onChange: (value: number) => void; readout: string; children?: ReactNode; paired?: boolean; held?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const compare = !!children, still = held ? part : undefined
  useLayoutEffect(() => {
    const el = canvas.current, c = el?.getContext('2d')
    if (!el || !c) return
    let frame = 0, last = -1
    const draw = () => {
      if (still === undefined) frame = requestAnimationFrame(draw)
      const w = el.clientWidth, h = el.clientHeight, scale = Math.min(2, devicePixelRatio)
      if (!w || !h) return
      // Avoid round-off below a valve boundary on a paused positive tick.
      const phase = still ?? (view.current.ms % PLOT.beat)
      const ms = phase < 0 ? phase + PLOT.beat : phase
      const width = Math.round(w * scale), height = Math.round(h * scale)
      if (el.width !== width || el.height !== height) {
        el.width = width
        el.height = height
        c.setTransform(scale, 0, 0, scale, 0, 0)
      } else if (ms === last) return
      last = ms
      drawTrace(c, w, h, ms, compare, paired)
    }
    draw()
    const resize = still === undefined ? null : new ResizeObserver(draw)
    resize?.observe(el)
    return () => { resize?.disconnect(); cancelAnimationFrame(frame) }
  }, [view, compare, paired, still])
  return <figure className="hb-trace wk-glass" data-compare={compare || undefined} data-experience-overlay="true">
    <figcaption><b>{label}</b><span>{note}</span></figcaption>
    <div className="hb-plot">
      <canvas ref={canvas} aria-hidden="true" />
      <input type="range" aria-label={label} aria-valuetext={readout} min={0} max={Math.floor(PLOT.beat)} step={1} value={Math.round(part)}
        onChange={event => onChange(event.currentTarget.valueAsNumber)} />
    </div>
    {children}
  </figure>
}

const FULL_WIDTH = 1.5
/** One beat as a bar: the part spent squeezing, and the part left for resting. */
export function Shares({ view, rate, work, rest, seconds, note }: { view: MutableRefObject<View>; rate: number; work: string; rest: string; seconds: string; note: string }) {
  const marker = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    const draw = () => {
      const v = view.current, t = timesAt(v.rate)
      const sinceShut = (((v.ms - t.shut) % t.beat) + t.beat) % t.beat
      if (marker.current) marker.current.style.left = (sinceShut / (1000 * FULL_WIDTH) * 100) + '%'
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [view])
  const s = workAndRest(rate), show = (v: number) => `${v.toFixed(2)} ${seconds}`
  return <figure className="hb-shares wk-glass" data-experience-overlay="true">
    <div className="hb-bar"><i className="is-work" style={{ width: `${s.work / FULL_WIDTH * 100}%` }} /><i className="is-rest" style={{ width: `${s.rest / FULL_WIDTH * 100}%` }} /><span ref={marker} /></div>
    <figcaption><span className="is-work">{work} <b>{show(s.work)}</b></span><span className="is-rest">{rest} <b>{show(s.rest)}</b></span><small>{note}</small></figcaption>
  </figure>
}
