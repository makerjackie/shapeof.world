import { useImperativeHandle, useRef, type Ref } from 'react'

export type TraceHandle = { draw: (spikes: readonly number[], now: number) => void }
const SPAN = 1.6
/** The voltage at the needle, as it would run across a screen. The moments of the spikes are real; the shape of the line between them is drawn. */
export function Trace({ ref, label, unit }: { ref: Ref<TraceHandle>; label: string; unit: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), rate = useRef<HTMLElement>(null), slow = useRef({ rate: -1, told: 0, now: -1 })
  useImperativeHandle(ref, () => ({
    draw(spikes, now) {
      const c = canvas.current; if (!c) return; const ratio = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * ratio), h = Math.round(c.clientHeight * ratio); if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      const g = c.getContext('2d'); if (!g || !w) return; g.clearRect(0, 0, w, h); g.lineWidth = 1.25 * ratio; g.lineJoin = 'round'; g.strokeStyle = '#ffc987'; g.beginPath(); let k = 0; const step = 1.2 * ratio
      while (k < spikes.length && spikes[k] < now - SPAN - 0.02) k++
      for (let x = 0; x <= w; x += step) {
        const t = now - SPAN * (1 - x / w), i = Math.floor(t * 720), n = Math.sin(i * 12.9898) * 43758.5453, m = Math.sin(i * 78.233) * 12543.123; let y = (n - Math.floor(n) + (m - Math.floor(m)) - 1) * 0.11
        while (k < spikes.length && spikes[k] < t - 0.012) k++; for (let j = k; j < spikes.length && spikes[j] < t + 0.006; j++) { const d = (t - spikes[j]) / 0.0026; y += (0.78 + 0.16 * Math.sin(spikes[j] * 997)) * (-Math.exp(-d * d) + 0.4 * Math.exp(-((d - 1.7) ** 2) / 2.2)) } if (x) g.lineTo(x, h * (0.44 - y * 0.44)); else g.moveTo(x, h * (0.44 - y * 0.44))
      } g.stroke()
      const s = slow.current, count = spikes.filter(t => t > now - 2).length / 2; const stands = now === s.now; s.now = now; s.rate = s.rate < 0 || stands ? count : s.rate + (count - s.rate) * 0.04; if (rate.current && (stands || now - s.told > 0.35)) { s.told = now; rate.current.textContent = String(Math.round(s.rate)) }
    },
  }), [])
  return <div className="bw-trace wk-glass" data-experience-overlay="true"><p><span>{label}</span><strong ref={rate}>0</strong><small>{unit}</small></p><canvas ref={canvas} aria-hidden="true" /></div>
}
/** A bar with a round length under the picture. `wide` is the height of the picture in micrometres. */
export function Scale({ wide, units }: { wide: number; units: [micro: string, milli: string] }) {
  const rough = wide * 0.16, ten = 10 ** Math.floor(Math.log10(rough)), long = [1, 2, 5, 10].map(k => k * ten).filter(v => v <= rough * 1.25).pop() ?? ten
  return <div className="bw-scale" data-experience-overlay="true"><i style={{ width: `${(long / wide) * 100}cqh` }} /><span>{long >= 1000 ? `${long / 1000} ${units[1]}` : `${long} ${units[0]}`}</span></div>
}
