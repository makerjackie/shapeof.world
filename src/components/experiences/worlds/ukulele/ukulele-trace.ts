/**
 * What the string did in one hundredth of a second, drawn as it does it: the bright point rides up and down
 * with the slowed string. The open string's trace stays above for comparison, both starting from the same swing,
 * so at the twelfth fret every other crest falls in line.
 */
import { SLOWER, TRACE_SECONDS } from './ukulele-lesson'

export function drawTrace(canvas: HTMLCanvasElement, o: {
  hz: number
  /** The open string to compare with, or 0. */
  compare: number
  /** Seconds since the pluck, on the picture's clock. */
  age: number
  vel: number
  calm: boolean
  accent: string
  ink: string
}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (!w || !h) return
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const g = canvas.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  g.lineJoin = g.lineCap = 'round'
  const pad = 6
  const rows = o.compare ? 2 : 1
  const size = Math.min(26, (h / rows - 10) / 2)
  const mid = (row: number) => (h / rows) * (row + 0.5)
  const tag = o.compare > 0 && w > 200 // room for how often the open string swings
  const long = w - pad * 2 - (tag ? 34 : 0)
  const X = (part: number) => pad + part * long
  const wave = (hz: number, y: number, from: number, to: number) => {
    g.beginPath()
    for (let x = X(from); ; x += 1.5) {
      const px = Math.min(x, X(to))
      const t = ((px - pad) / long) * TRACE_SECONDS
      g.lineTo(px, y - size * Math.cos(2 * Math.PI * hz * t))
      if (px >= X(to)) break
    }
    g.stroke()
  }
  if (o.compare) {
    g.strokeStyle = `rgba(${o.ink},.42)`
    g.lineWidth = 1.5
    wave(o.compare, mid(0), 0, 1)
    if (tag) {
      g.fillStyle = `rgba(${o.ink},.75)`
      g.font = '600 13px Manrope, system-ui, sans-serif'
      g.textAlign = 'right'
      g.textBaseline = 'middle'
      g.fillText(String(Math.round(o.compare)), w - 2, mid(0))
    }
  }
  const y = mid(rows - 1)
  if (o.compare && Math.abs(o.hz / o.compare - 2) < 1e-3) {
    // twice as often: one swing of the open string is exactly two of these
    g.strokeStyle = `rgba(${o.ink},.5)`
    g.lineWidth = 1
    for (let n = 0; n / o.compare <= TRACE_SECONDS; n++) {
      const x = X(n / o.compare / TRACE_SECONDS)
      g.beginPath()
      g.moveTo(x, mid(0) - size)
      g.lineTo(x, y + size)
      g.stroke()
    }
  }
  const part = o.calm || o.vel === 0 ? 1 : Math.min(1, o.age / (TRACE_SECONDS * SLOWER))
  g.strokeStyle = `rgba(${o.accent},.3)`
  g.lineWidth = 1.5
  if (part < 1) wave(o.hz, y, part, 1)
  g.strokeStyle = `rgba(${o.accent},1)`
  g.lineWidth = 2.25
  wave(o.hz, y, 0, part)
  if (part < 1) {
    const t = part * TRACE_SECONDS
    g.fillStyle = '#fff3dc'
    g.beginPath()
    g.arc(X(part), y - size * Math.cos(2 * Math.PI * o.hz * t), 4, 0, 7)
    g.fill()
  }
}
