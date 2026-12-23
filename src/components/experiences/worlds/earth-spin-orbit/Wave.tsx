import { useMemo } from 'react'

const W = 520, H = 90
/** A year of sunlight on one place. Straighten the axis and it goes flat; the faint line keeps the real year. */
export function Wave({ now, real, at, label }: { now: number[]; real: number[]; at: number; label: string }) {
  const TOP = Math.max(520, ...now), y = (v: number) => H - 5 - v / TOP * (H - 13)
  const line = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${(i / (list.length - 1) * W).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const path = useMemo(() => line(now), [now]), ghost = useMemo(() => line(real), [real, TOP]), changed = Math.abs(now[70] - real[70]) + Math.abs(now[0] - real[0]) > 6
  const here = now[Math.round(at * (now.length - 1))] ?? 0
  return (
    <figure className="eo-wave" data-experience-overlay="true" aria-label={label}>
      <figcaption>{label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="eo-warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb648" /><stop offset=".55" stopColor="#ffd79a" /><stop offset="1" stopColor="#7fb0ff" /></linearGradient>
          <linearGradient id="eo-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb648" stopOpacity=".55" /><stop offset="1" stopColor="#5b8fe8" stopOpacity=".10" /></linearGradient>
        </defs>
        <path d={`${path}L${W} ${H}L0 ${H}Z`} fill="url(#eo-fill)" />
        {changed && <path d={ghost} className="is-real" />}
        <path d={path} className="is-now" stroke="url(#eo-warm)" />
      </svg>
      <div><i style={{ left: `${at * 100}%`, top: `${y(here) / H * 100}%` }} /></div>
    </figure>
  )
}
