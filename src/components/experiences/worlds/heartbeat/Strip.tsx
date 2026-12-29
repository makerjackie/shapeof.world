import { Pause, Play } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, type MutableRefObject, type ReactNode } from 'react'
import type { WaveId } from './content'
import { ecgAt, timesAt, workAndRest } from './model'
import type { View } from './Heart'
import { CYCLE as PLOT, INTERVAL } from './sounds'

/** The stretch of the curve each signal step is about. Only that stretch is lit. */
const STRETCH: Record<WaveId, [from: number, to: number]> = {
  start: [0, 98], wait: [98, PLOT.qrs - 2], rush: [PLOT.qrs - 2, PLOT.qrs + 78], after: [PLOT.stop - 176, PLOT.stop],
}
/** The pause at the AV node is the flat stretch. It has no wave to name. */
const WAVE_NAME: Record<WaveId, string> = { start: 'P', wait: '', rush: 'QRS', after: 'T' }
const FONT = 'px system-ui, -apple-system, "PingFang SC", sans-serif'

/** One heartbeat as one line. In the signal steps the wave being told is lit
 * in the colour of the signal on the heart. In the sound step two ticks run
 * down to the buttons that hold the valves at those moments. */
function drawTrace(c: CanvasRenderingContext2D, w: number, h: number, ms: number, wave: WaveId | undefined, marks: { paired: boolean } | undefined) {
  const x = (at: number) => 8 + at / PLOT.beat * (w - 16)
  const y = (at: number) => h * (.76 - ecgAt(at, PLOT) * .5)
  const size = h >= 66 ? 14 : 12
  // The bracket leaves room for its number, even on a very short curve.
  const top = Math.max(h * .3, size + 6)
  c.clearRect(0, 0, w, h)
  c.lineJoin = c.lineCap = 'round'
  const line = (from: number, to: number, color: string, width: number) => {
    if (to <= from) return
    c.beginPath()
    for (let at = from; at < to; at += 2) c.lineTo(x(at), y(at))
    c.lineTo(x(to), y(to))
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  line(0, PLOT.beat, '#c9d6e166', 1.5)
  if (marks) {
    line(0, ms, '#eef4f8', 2)
    const from = x(PLOT.shut), to = x(PLOT.stop)
    for (const at of [PLOT.shut, PLOT.stop]) {
      c.beginPath()
      c.moveTo(x(at), marks.paired ? top : y(at) + 5)
      c.lineTo(x(at), h)
      c.strokeStyle = ms >= at ? '#ffb19b' : '#ffb19b80'
      c.lineWidth = 1.5
      c.stroke()
    }
    if (marks.paired) {
      c.beginPath()
      c.moveTo(from, top)
      c.lineTo(to, top)
      c.stroke()
      c.font = '600 ' + size + FONT
      c.textAlign = 'center'
      c.fillStyle = '#ffc3b1'
      c.fillText((INTERVAL / 1000).toFixed(2) + ' s', (from + to) * .5, top - 5)
    }
  }
  if (wave) {
    const [from, to] = STRETCH[wave]
    line(from, to, '#8ff0ff55', 2.5)
    line(from, Math.min(ms, to), '#8ff0ff', 3)
    c.font = '600 ' + size + FONT
    c.fillStyle = '#b4f6ff'
    c.textAlign = wave === 'rush' ? 'left' : 'center'
    if (wave === 'rush') c.fillText(WAVE_NAME.rush, x(PLOT.qrs + 33) + 12, h * .34)
    else c.fillText(WAVE_NAME[wave], x((from + to) * .5), y(wave === 'start' ? 48 : PLOT.stop - 88) - 11)
  }
  c.beginPath()
  c.arc(x(ms), y(ms), 5, 0, Math.PI * 2)
  c.fillStyle = '#fff'
  c.shadowColor = '#000a'
  c.shadowBlur = 6
  c.fill()
  c.shadowBlur = 0
}

/** The curve is the timeline. A native range above it makes scrubbing work with touch and keyboard. */
export function Trace({ view, label, part, max = Math.floor(PLOT.beat), wave, onChange, readout, info, note, playing, onPlay, playLabel, children, paired = false, held = false }: {
  view: MutableRefObject<View>; label: string; part: number; max?: number; wave?: WaveId
  onChange: (value: number) => void; readout: string; info?: string; note?: string
  playing: boolean; onPlay: () => void; playLabel: string; children?: ReactNode; paired?: boolean; held?: boolean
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
      drawTrace(c, w, h, ms, wave, compare ? { paired } : undefined)
    }
    draw()
    const resize = still === undefined ? null : new ResizeObserver(draw)
    resize?.observe(el)
    return () => { resize?.disconnect(); cancelAnimationFrame(frame) }
  }, [view, wave, compare, paired, still])
  return <figure className="hb-trace" data-compare={compare || undefined} data-experience-overlay="true">
    {info && <p>{info}</p>}
    <div className="hb-row">
      <button type="button" className="wk-round" aria-label={playLabel} title={playLabel} onClick={onPlay}>
        {playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}
      </button>
      <div className="hb-plot">
        <canvas ref={canvas} aria-hidden="true" />
        <input type="range" aria-label={label} aria-valuetext={readout} min={0} max={max} step={1} value={Math.round(part)}
          onChange={event => onChange(event.currentTarget.valueAsNumber)} />
      </div>
    </div>
    {children}
    {note && <figcaption>{note}</figcaption>}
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
