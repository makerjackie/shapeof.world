import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { useExperienceI18n } from '~/i18n/experience'

import { fixed, MINUS, templateParts } from './format'
import { COMPARE_OFFSETS, compareIgnition, type CompareCase, type CompareOffset } from './ignition-compare'
import { QUOTED_OFFSETS, referenceWindow, referenceWindowWithDrag, windowPoint, type ReferenceWindow } from './ignition-window'
import type { Mission } from './mission'

/** Which page of the panel: the window (throttle free) or the special case (throttle held). */
export type CompareView = 'window' | 'fixed'

/** A sentence already through the dictionary, its {placeholders} filled and the numbers set in bold. */
function Sentence({ text, values }: { text: string; values: Record<string, string> }): ReactNode {
  return templateParts(text, values).map((part, index) => (part.value ? <b key={index}>{part.text}</b> : part.text))
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`
const seconds = (value: number) => `${Math.round(Math.abs(value))}`
const kilometres = (metres: number) => fixed(metres / 1000, 1)

// --- The window: the throttle one burn needs, against the ignition moment ------------------

const WIN = { w: 340, h: 136, left: 52, right: 10, top: 10, bottom: 26, t0: -14, t1: 14, k0: 0.5, k1: 1.15 }
const wx = (t: number) => WIN.left + ((t - WIN.t0) / (WIN.t1 - WIN.t0)) * (WIN.w - WIN.left - WIN.right)
const wy = (k: number) => WIN.top + (1 - (Math.min(WIN.k1, Math.max(WIN.k0, k)) - WIN.k0) / (WIN.k1 - WIN.k0)) * (WIN.h - WIN.top - WIN.bottom)

/** The needed throttle as a line, from `from` to `to` s; it stops where it leaves the top of the chart. */
function curve(points: ReferenceWindow['points'], from: number, to: number): string {
  let d = ''
  let previous: ReferenceWindow['points'][number] | null = null
  for (const p of points) {
    if (p.offset < from - 1e-6 || p.offset > to + 1e-6) continue
    if (p.throttle > WIN.k1) {
      if (previous) {
        const k = (WIN.k1 - previous.throttle) / (p.throttle - previous.throttle)
        d += `L${wx(previous.offset + (p.offset - previous.offset) * k).toFixed(1)} ${wy(WIN.k1).toFixed(1)}`
      }
      break
    }
    d += `${d ? 'L' : 'M'}${wx(p.offset).toFixed(1)} ${wy(p.throttle).toFixed(1)}`
    previous = p
  }
  return d
}

/** The other share of the drag the panel compares against (the model keeps 25 %; 示意). */
const ALT_DRAG = 0.5

function WindowView({ mission }: { mission: Mission }) {
  const tx = useExperienceI18n()
  // About 30-70 ms of arithmetic each: let the panel open first.
  const [data, setData] = useState<{ main: ReferenceWindow; alt: ReferenceWindow } | null>(null)
  useEffect(() => {
    const id = window.setTimeout(() => setData({ main: referenceWindow(mission), alt: referenceWindowWithDrag(mission, ALT_DRAG) }), 16)
    return () => window.clearTimeout(id)
  }, [mission])
  if (!data) return <p className="rl-compare-axes">{tx('正在计算…')}</p>
  const { main, alt } = data
  const at = (offset: number) => windowPoint(main, offset)?.throttle ?? NaN
  const first = main.points.find((p) => p.verdict === 'ok')?.offset ?? 0
  const last = [...main.points].reverse().find((p) => p.verdict === 'ok')?.offset ?? 0
  const bandTop = WIN.top
  const bandHeight = WIN.h - WIN.top - WIN.bottom
  // The ends of the window say what closes them, so the early end does not read as the 60 % line.
  const earlyLabel = main.earlyLimit === 'propellant' ? tx('推进剂用完') : main.earlyLimit === 'early' ? tx('最低档也嫌大') : ''
  return (
    <>
      <svg viewBox={`0 0 ${WIN.w} ${WIN.h}`} role="img" aria-label={tx('点火时刻和落稳要的油门：中间一段在 60% 到 100% 之间，就是窗口')}>
        <rect x={wx(alt.early)} y={bandTop} width={wx(alt.late) - wx(alt.early)} height={bandHeight} className="rl-window-alt" />
        <rect x={wx(main.early)} y={bandTop} width={wx(main.late) - wx(main.early)} height={bandHeight} className="rl-window-band" />
        {[0.6, 1].map((k) => (
          <g key={k}>
            <line x1={WIN.left} x2={WIN.w - WIN.right} y1={wy(k)} y2={wy(k)} className="rl-chart-limit" />
            <text x={WIN.left - 6} y={wy(k) + 5} textAnchor="end" className="rl-chart-label">
              {percent(k)}
            </text>
          </g>
        ))}
        {[-10, -5, 0, 5, 10].map((t) => (
          <text key={t} x={wx(t)} y={WIN.h - 6} textAnchor="middle" className="rl-chart-label">
            {t === 0 ? '0' : `${t < 0 ? MINUS : '+'}${Math.abs(t)}`}
          </text>
        ))}
        <path d={curve(main.points, WIN.t0, first)} className={main.earlyLimit === 'propellant' ? 'rl-chart-out' : 'rl-chart-early is-out'} />
        <path d={curve(main.points, last, WIN.t1)} className="rl-chart-late is-out" />
        <path d={curve(main.points, first, last)} className="rl-chart-on" />
        {QUOTED_OFFSETS.map((offset) => (
          <circle key={offset} cx={wx(offset)} cy={wy(at(offset))} r={3.5} className="rl-chart-quoted" />
        ))}
        <circle cx={wx(0)} cy={wy(at(0))} r={4.5} className="rl-chart-on-dot" />
        <text x={(wx(main.early) + wx(main.late)) / 2} y={bandTop + 15} textAnchor="middle" className="rl-chart-label rl-chart-window">
          {tx('窗口')}
        </text>
        {/* The early end says what closes it, to the left of the band, clear of the 60 % line; the
            late end needs no label: the curve leaves the top at 100 %. */}
        {earlyLabel ? (
          <text x={wx(main.early) - 5} y={wy(0.84)} textAnchor="end" className="rl-chart-label rl-chart-end">
            {earlyLabel}
          </text>
        ) : null}
      </svg>
      <p className="rl-compare-axes rl-more">{tx('横轴：比参考飞行早（−）或晚（+）几秒点火；纵轴：落稳要的油门。绿色是窗口；虚线框是点火后阻力留 50% 时的窗口。')}</p>
      <p className="rl-compare-key">
        <Sentence
          text={tx('提前 {early} 秒到推迟 {late} 秒点火都能落稳（离海面 {high} 到 {low} 千米）。参考飞行在 {ref} 千米点火。')}
          values={{ early: seconds(main.early), late: seconds(main.late), high: kilometres(main.earlyAltitude), low: kilometres(main.lateAltitude), ref: kilometres(main.ignitionAltitude) }}
        />
      </p>
      {/* On short screens this folds, so the early end's caveat (below) stays in view. */}
      <p className="rl-compare-lead rl-more">
        <Sentence
          text={tx('每个时刻要的油门都不一样：提前 2 秒要 {k1}，按时 {k0}，推迟 2 秒要 {k2}，推迟 10 秒要 {k3}。所以要算，而且要边烧边算。')}
          values={{ k1: percent(at(-2)), k0: percent(at(0)), k2: percent(at(2)), k3: percent(at(10)) }}
        />
      </p>
      {/* Kept when the notes fold: the early end is a model choice, said here in so many words. */}
      <p className="rl-compare-sensitive">
        <Sentence
          text={tx('早端取决于两个示意数：点火后阻力只留 25%，点火时还剩 {fuel} 吨推进剂。阻力留 50% 时，窗口变成提前 {early50} 秒到推迟 {late50} 秒，早端卡在最低档 60%。')}
          values={{ fuel: fixed(main.propellantOnBoard / 1000, 2), early50: fixed(Math.abs(alt.early), 1), late50: fixed(alt.late, 1) }}
        />
      </p>
      <ul className="rl-compare-why rl-more">
        <li className="is-early">
          <Sentence
            text={tx('太早：烧得久，多出来的时间要托住重量；原本空气白给的刹车，也被火焰顶掉了大半（模型只留 25%）。剩下的 {fuel} 吨不够烧到底。')}
            values={{ fuel: fixed(main.propellantOnBoard / 1000, 2) }}
          />
        </li>
        <li className="is-late">{tx('太晚：开到 100% 也减不下来，撞上甲板。')}</li>
      </ul>
      <p className="rl-compare-note rl-more">{tx('悬停不了：最低档的推力也大于重力，所以不能先停在半空再慢慢落，只能一次烧到底。')}</p>
      <p className="rl-compare-note rl-more">
        {tx('示意：只算竖直方向，一次点火从头到尾一档油门；参考飞行的制导边烧边调，能落稳的范围差不多（约提前 10 秒到推迟 10 秒）。')}
      </p>
    </>
  )
}

// --- The special case: the throttle held still ---------------------------------------------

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

function FixedView({ mission, offset, onOffset }: { mission: Mission; offset: CompareOffset; onOffset: (offset: CompareOffset) => void }) {
  const tx = useExperienceI18n()
  const c = useMemo(() => compareIgnition(mission, offset), [mission, offset])
  // Time axis: zero at the on-time touchdown.
  const shift = c.onTime.endTime
  const earlyStop = c.early.endTime - shift
  const lateHit = c.late.endTime - shift
  const d = `${offset}`
  return (
    <>
      <div className="rl-compare-offsets" role="group" aria-label={tx('点火早晚多少秒')}>
        {COMPARE_OFFSETS.map((value) => (
          <button key={value} type="button" aria-pressed={value === offset} onClick={() => onOffset(value)}>
            ±{value} s
          </button>
        ))}
      </div>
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
      <p className="rl-compare-axes">
        <Sentence text={tx('油门固定在 {k}（从 {ref} 千米点火正好落地的那一档），一直不调。高度随时间；0 s 是按时点火的那次触地。')} values={{ k: percent(c.throttle), ref: kilometres(c.onTime.ignitionAltitude) }} />
      </p>
      <ul className="rl-compare-cases">
        <li className="is-early">
          <Sentence text={tx('提前 {d} 秒：在 {h} 米高处停住，又往上飞')} values={{ d, h: `${Math.round(c.early.stopAltitude)}` }} />
        </li>
        <li className="is-on">{tx('按时：速度和高度一起到零')}</li>
        <li className="is-late">
          <Sentence text={tx('推迟 {d} 秒：还以 {v} 米每秒撞上甲板')} values={{ d, v: `${Math.round(c.late.impactSpeed)}` }} />
        </li>
      </ul>
      <p className="rl-compare-note rl-more">
        {tx('提前的那条停在半空又往上飞：悬停不了，最低档的推力也大于重力。油门能调时，这些时刻都在窗口里（见“油门可调”）；这一页只说明差一两秒、油门又不调，就落不稳。')}
      </p>
    </>
  )
}

/**
 * The ignition window: when can one burn still land, with the throttle anywhere between its lowest
 * setting and full (ignition-window.ts); and the special case with the throttle held still
 * (ignition-compare.ts), where a second or two either way misses.
 */
export function IgnitionCompare({
  mission,
  view,
  onView,
  offset,
  onOffset,
  onClose,
}: {
  mission: Mission
  view: CompareView
  onView: (view: CompareView) => void
  offset: CompareOffset
  onOffset: (offset: CompareOffset) => void
  onClose: () => void
}) {
  const tx = useExperienceI18n()
  const [more, setMore] = useState(false)
  return (
    <section className={`rl-panel rl-compare is-${view} ${more ? 'is-more' : ''}`} aria-label={tx('点火窗口')}>
      <header className="rl-panel-head">
        <h3>{tx('点火窗口')}</h3>
        <div className="rl-compare-views" role="group" aria-label={tx('油门调不调')}>
          <button type="button" aria-pressed={view === 'window'} onClick={() => onView('window')}>
            {tx('油门可调')}
          </button>
          <button type="button" aria-pressed={view === 'fixed'} onClick={() => onView('fixed')}>
            {tx('油门不调')}
          </button>
        </div>
        <button type="button" className="rl-panel-close" aria-label={tx('关闭')} onClick={onClose}>
          ×
        </button>
      </header>
      {view === 'window' ? <WindowView mission={mission} /> : <FixedView mission={mission} offset={offset} onOffset={onOffset} />}
      <button type="button" className="rl-more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? tx('收起说明') : tx('更多说明')}
      </button>
    </section>
  )
}
