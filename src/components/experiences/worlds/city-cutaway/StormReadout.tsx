import { useId, useMemo, type PointerEvent, type ReactNode } from 'react'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { catchment, depth, pumpPower, responses, type Drainage } from './model'
import { timeLabel, type Replay } from './replay'

type Props = {
  replay: Replay
  tide: boolean
  acted: boolean
  rain: number
  seek: (second: number) => void
  children: ReactNode
}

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

export function StormReadout({ replay, tide, acted, rain, seek, children }: Props) {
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
  const level = (s: Drainage) => responses(s).depthMm
  const rate = (s: Drainage) => Math.round((tide ? s.outletRate : s.inletRate) * 1000)
  const rows = [
    [tx('水深') + ' mm', level],
    [tx(tide ? '外排' : '入口流量') + ' L/s', rate],
    [tx('集水池') + ' m³', (s: Drainage) => s.well.toFixed(1)],
    [tx('泵功率') + ' kW', (s: Drainage) => pumpPower(s.pumpRate).toFixed(1)],
  ] as const

  return <Readout className="city-meter city-comparison">
    <figure className="city-lines" data-selected={acted ? "b" : "a"}>
      <svg viewBox="-4 -4 308 68" preserveAspectRatio="none" role="img"
        aria-label={tx('路面水深随时间变化，浅色段是后续推演。')}
        onPointerDown={e => {
          if (e.isPrimary && e.button === 0) {
            e.currentTarget.setPointerCapture(e.pointerId)
            scrub(e)
          }
        }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e) }}>
        <defs><clipPath id={id}><rect x="-4" y="-4" width={cursor + 4} height="68" /></clipPath></defs>
        <path d="M0 0H300 M0 30H300 M0 60H300" stroke="#cbddf440" />
        {mark !== undefined && <path d={'M' + x(mark) + ' 0v60'} stroke="#ecfcffb8" strokeDasharray="2 3" />}
        <g opacity=".45">{lines}</g>
        <g clipPath={'url(#' + id + ')'}>{lines}</g>
        <path d={'M' + cursor + ' 0v60'} stroke="#fff" />
        {b && <circle className={acted ? 'city-base' : 'city-test'} cx={cursor} cy={y(acted ? a : b)} r="2.8" />}
        <circle className={acted ? 'city-test' : 'city-base'} cx={cursor} cy={y(acted && b ? b : a)} r="4" />
      </svg>
      <figcaption>
        <span>00:00</span>
        <span>{mark === undefined ? tx('水深曲线') : tx(tide ? '退潮' : '清障') + ' · ' + timeLabel(mark)}</span>
        <span>{timeLabel(STORM_SECONDS)}</span>
      </figcaption>
    </figure>
    <table aria-label={tx('同一时刻的两组读数')}>
      <thead><tr>
        <th scope="col">{rain} mm/h</th>
        <th scope="col" className="city-base" aria-current={!acted || undefined}>A {tx(tide ? '高潮' : '堵塞')}</th>
        {b && <th scope="col" className="city-test" aria-current={acted || undefined}>B {tx(tide ? '低潮' : '清障')}</th>}
      </tr></thead>
      <tbody>{rows.map(([label, read]) => <tr key={label}>
        <th scope="row">{label}</th><td className="city-base">{read(a)}</td>
        {b && <td className="city-test">{read(b)}</td>}
      </tr>)}</tbody>
    </table>
    {children}
  </Readout>
}
