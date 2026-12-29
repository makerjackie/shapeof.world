import { useId, useMemo, type PointerEvent } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { catchment, depth, type Drainage } from './model'
import { timeLabel, type Replay } from './replay'

// Both traces use the same 0–190 mm vertical scale. The plotted points are
// from the solver, including the exact second of the intervention.
const x = (t: number) => 300 * t / STORM_SECONDS
const y = (s: Drainage) => 60 * (1 - depth(s) / catchment.kerb)
function trace(rows: readonly Drainage[], mark?: number) {
  const points = []
  for (let t = 0; t < rows.length; t++) {
    if (t % 3 === 0 || t === mark) points.push(x(t).toFixed(1) + ',' + y(rows[t]).toFixed(2))
  }
  return points.join(' ')
}

/** The two runs of one storm, kept in the longer explanation. */
export function StormReadout({ replay, tide, acted, seek }: {
  replay: Replay; tide: boolean; acted: boolean; seek: (second: number) => void
}) {
  const tx = useExperienceI18n()
  const id = useId()
  const { baseline, changed, second } = replay
  const mark = tide ? replay.lowAt : replay.clearAt
  const a = baseline[second], b = changed?.[second]
  const cursor = x(second)
  const lines = useMemo(() => <>
    <polyline className="city-base" strokeDasharray={changed ? '5 3' : undefined} points={trace(baseline, mark)} />
    {changed && <polyline className="city-test" points={trace(changed, mark)} />}
  </>, [baseline, changed, mark])
  // A second touch target for the same keyboard-operable Transport slider.
  function scrub(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    seek(((e.clientX - rect.left) / rect.width * 308 - 4) / 300 * STORM_SECONDS)
  }
  return <figure className="city-lines" data-selected={acted ? 'b' : 'a'}>
    <svg viewBox="-4 -4 308 68" preserveAspectRatio="none" role="img"
      aria-label={tx('路上积水的深度随时间变化。')}
      onPointerDown={e => {
        if (e.isPrimary && e.button === 0) {
          e.currentTarget.setPointerCapture(e.pointerId)
          scrub(e)
        }
      }}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e) }}>
      <defs><clipPath id={id}><rect x="-4" y="-4" width={cursor + 4} height="68" /></clipPath></defs>
      <path className="city-grid" d="M0 0H300 M0 30H300 M0 60H300" />
      {mark !== undefined && <path className="city-mark" d={'M' + x(mark) + ' 0v60'} strokeDasharray="2 3" />}
      <g opacity=".4">{lines}</g>
      <g clipPath={'url(#' + id + ')'}>{lines}</g>
      <path className="city-cursor" d={'M' + cursor + ' 0v60'} />
      <circle className="city-base" cx={cursor} cy={y(a)} r={acted ? 2.8 : 4} />
      {b && <circle className="city-test" cx={cursor} cy={y(b)} r={acted ? 4 : 2.8} />}
    </svg>
    <figcaption>
      <span className="city-base">{tx(tide ? '涨潮' : '落叶堵着')}</span>
      {b && <span className="city-test">{tx(tide ? '退潮' : '清了落叶')}</span>}
      <span>{timeLabel(second)}</span>
    </figcaption>
  </figure>
}
