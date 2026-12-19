import { useMemo, useState } from 'react'

import { useI18n } from '~/i18n/index'
import { useExperienceI18n } from '~/i18n/experience'

import { fixed, MINUS } from './format'
import { COMPARE_OFFSETS, compareIgnition, type CompareCase, type CompareOffset } from './ignition-compare'
import type { Mission } from './mission'

/** Chart window: seconds around the on-time touchdown, and height in metres. */
const T_FROM = -12
const T_TO = 4
const H_TOP = 1000
const W = 340
const H = 132
const PAD = { left: 56, right: 8, top: 10, bottom: 24 }

function px(t: number) {
  return PAD.left + ((t - T_FROM) / (T_TO - T_FROM)) * (W - PAD.left - PAD.right)
}
function py(h: number) {
  return PAD.top + (1 - Math.min(h, H_TOP * 1.15) / H_TOP) * (H - PAD.top - PAD.bottom)
}

function chartPath(points: CompareCase['points'], shift: number): string {
  let d = ''
  for (const p of points) {
    const t = p.t - shift
    if (t < T_FROM - 1 || t > T_TO + 0.5) continue
    d += `${d ? 'L' : 'M'}${px(t).toFixed(1)} ${py(p.h).toFixed(1)}`
  }
  return d
}

/**
 * "What if the engine lit early, or late?": height against time for the same fall lit on time,
 * `offset` seconds early and `offset` seconds late (ignition-compare.ts).
 */
export function IgnitionCompare({
  mission,
  offset,
  onOffset,
  onClose,
}: {
  mission: Mission
  offset: CompareOffset
  onOffset: (offset: CompareOffset) => void
  onClose: () => void
}) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const english = locale === 'en'
  const [more, setMore] = useState(false)
  const c = useMemo(() => compareIgnition(mission, offset), [mission, offset])
  // Time axis: zero at the on-time touchdown.
  const shift = c.onTime.endTime
  const earlyStop = c.early.endTime - shift
  const lateHit = c.late.endTime - shift
  const colon = english ? ': ' : '：'
  const lit = (h: number) => (english ? ` (lit at ${fixed(h / 1000, 2)} km)` : `（${fixed(h / 1000, 2)} km ${tx('点火')}）`)
  return (
    <section className={`rl-panel rl-compare ${more ? 'is-more' : ''}`} aria-label={tx('如果点火早了或晚了')}>
      <header className="rl-panel-head">
        <h3>{tx('如果点火早了或晚了')}</h3>
        <div className="rl-compare-offsets" role="group" aria-label={tx('点火早晚多少秒')}>
          {COMPARE_OFFSETS.map((value) => (
            <button key={value} type="button" aria-pressed={value === offset} onClick={() => onOffset(value)}>
              ±{value} s
            </button>
          ))}
        </div>
        <button type="button" className="rl-panel-close" aria-label={tx('关闭')} onClick={onClose}>
          ×
        </button>
      </header>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tx('三条高度随时间变化的曲线：按时点火、提前点火、推迟点火')}>
        {[0, 500, 1000].map((h) => (
          <g key={h}>
            <line x1={PAD.left} x2={W - PAD.right} y1={py(h)} y2={py(h)} className={h === 0 ? 'rl-chart-deck' : 'rl-chart-grid'} />
            <text x={PAD.left - 6} y={py(h) + 5} textAnchor="end" className="rl-chart-label">
              {h === 0 ? tx('甲板') : h === 1000 ? '1 km' : `${h} m`}
            </text>
          </g>
        ))}
        {[-10, -5, 0].map((t) => (
          <text key={t} x={px(t)} y={H - 4} textAnchor="middle" className="rl-chart-label">
            {t < 0 ? `${MINUS}${-t} s` : '0 s'}
          </text>
        ))}
        <path d={chartPath(c.onTime.points, shift)} className="rl-chart-on" />
        <path d={chartPath(c.early.points, shift)} className="rl-chart-early" />
        <path d={chartPath(c.late.points, shift)} className="rl-chart-late" />
        {earlyStop > T_FROM && earlyStop < T_TO ? <circle cx={px(earlyStop)} cy={py(c.early.stopAltitude)} r={4} className="rl-chart-early-dot" /> : null}
        {lateHit > T_FROM && lateHit < T_TO ? (
          <path d={`M${px(lateHit) - 5} ${py(0) - 5}L${px(lateHit) + 5} ${py(0) + 5}M${px(lateHit) + 5} ${py(0) - 5}L${px(lateHit) - 5} ${py(0) + 5}`} className="rl-chart-late-hit" />
        ) : null}
        <circle cx={px(0)} cy={py(0)} r={4} className="rl-chart-on-dot" />
      </svg>
      <p className="rl-compare-axes">{tx('高度随时间；0 s 是按时点火的那次触地。')}</p>
      <ul className="rl-compare-cases">
        <li className="is-early">
          <b>
            {tx('提前')} {offset} s
          </b>
          <span className="rl-more">{lit(c.early.ignitionAltitude)}</span>
          {colon}
          {tx('在')} <b>{Math.round(c.early.stopAltitude)} m</b> {tx('高处停住，又往上飞')}
        </li>
        <li className="is-on">
          <b>{tx('按时')}</b>
          <span className="rl-more">{lit(c.onTime.ignitionAltitude)}</span>
          {colon}
          {tx('速度和高度一起到零')}
        </li>
        <li className="is-late">
          <b>
            {tx('推迟')} {offset} s
          </b>
          <span className="rl-more">{lit(c.late.ignitionAltitude)}</span>
          {colon}
          {tx('还以')} <b>{Math.round(c.late.impactSpeed)} m/s</b> {tx('撞上甲板')}
        </li>
      </ul>
      <p className="rl-compare-note rl-more">
        {tx('只算竖直方向，油门固定在')} {Math.round(c.throttle * 100)}%
        {tx('（这次着陆点火的平均值），示意。真实的制导会边烧边调油门，能补回一部分误差；但最低档的推力也大于重力，差得多了照样停在半空或撞上甲板。')}
      </p>
      <button type="button" className="rl-more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? tx('收起说明') : tx('更多说明')}
      </button>
    </section>
  )
}
