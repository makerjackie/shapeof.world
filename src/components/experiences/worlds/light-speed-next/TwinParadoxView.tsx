import { useEffect, useMemo, useRef, useState } from 'react'

import { useExperienceI18n } from '~/i18n/experience'

import {
  computeTwinParadox,
  TWIN_DESTINATIONS,
  type TwinDestinationId,
} from './relativity-physics'

type Props = {
  destId: TwinDestinationId
  beta: number
  paused: boolean
  reducedMotion: boolean
  onDestChange: (next: TwinDestinationId) => void
  onBetaChange: (next: number) => void
}

function formatYears(years: number): string {
  if (years >= 1_000_000) return `${(years / 1_000_000).toFixed(2)}M`
  if (years >= 10_000) return `${(years / 1_000).toFixed(1)}k`
  if (years >= 100) return years.toFixed(0)
  return years.toFixed(2)
}

/**
 * Interactive Twin Paradox Minkowski spacetime diagram + synchronized live analog/digital clocks.
 * Clearly illustrates outbound/inbound light cones, proper time ticking slower on the ship,
 * and the dramatic tilt jump of the line of simultaneity at the turnaround event!
 */
export function TwinParadoxView({
  destId,
  beta,
  paused,
  reducedMotion,
  onDestChange,
  onBetaChange,
}: Props) {
  const tx = useExperienceI18n()
  const dest = useMemo(
    () => TWIN_DESTINATIONS.find((d) => d.id === destId) ?? TWIN_DESTINATIONS[0],
    [destId],
  )
  const effectiveBeta = Math.max(0.2, Math.min(0.995, beta))
  const result = useMemo(
    () => computeTwinParadox(dest.distanceLy, effectiveBeta),
    [dest.distanceLy, effectiveBeta],
  )

  // Normalized trip progress u ∈ [0, 1] (0.5 = turnaround)
  const [progress, setProgress] = useState(0.54)
  const progressRef = useRef(progress)
  progressRef.current = progress

  useEffect(() => {
    if (paused || reducedMotion) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // Complete round-trip smoothly every ~11s, pausing momentarily on return
      const next = (progressRef.current + dt * 0.088) % 1.08
      setProgress(Math.min(1, next))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [paused, reducedMotion])

  // Restart trip softly when destination changes
  useEffect(() => {
    if (!reducedMotion) setProgress(0.49)
  }, [destId, reducedMotion])

  // Current spacetime event of the ship
  const outbound = progress <= 0.5
  const shipXNorm = outbound ? progress * 2 : (1 - progress) * 2 // 0 → 1 → 0 (fraction of distanceLy)
  const earthYearsNow = progress * result.earthTotalYears
  const shipYearsNow = progress * result.shipTotalYears

  // Earth clock simultaneous with the ship right now (in ship's instantaneous rest frame!)
  const simEarthAtOrigin = outbound
    ? earthYearsNow - effectiveBeta * (shipXNorm * result.distanceLy)
    : earthYearsNow + effectiveBeta * (shipXNorm * result.distanceLy)

  // SVG Minkowski coordinate frame
  const W = 760
  const H = 470
  const padL = 78
  const padR = 54
  const padT = 40
  const padB = 56
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const maxX = result.distanceLy
  const maxT = result.earthTotalYears

  const sx = (xLy: number) => padL + (xLy / maxX) * plotW * 0.86
  const st = (tYr: number) => padT + plotH - (tYr / maxT) * plotH

  const turnX = sx(maxX)
  const turnT = st(result.earthOneWayYears)
  const startX = sx(0)
  const startT = st(0)
  const endT = st(maxT)

  const shipPx = sx(shipXNorm * maxX)
  const shipPy = st(earthYearsNow)

  // Simultaneity line endpoints clipped cleanly inside the diagram
  const simOriginPy = st(simEarthAtOrigin)
  const simLineSlopeX = maxX * 1.1
  const simEndT = outbound
    ? simEarthAtOrigin + effectiveBeta * simLineSlopeX
    : simEarthAtOrigin - effectiveBeta * simLineSlopeX
  const simEndPx = sx(simLineSlopeX)
  const simEndPy = st(simEndT)

  // Turnaround jump band on Earth's worldline
  const jumpBeforePy = st(result.earthSimultaneousBeforeTurn)
  const jumpAfterPy = st(result.earthSimultaneousAfterTurn)

  // Analog hand angles (one revolution per full trip max for crisp visual divergence)
  const earthAngle = (earthYearsNow / result.earthTotalYears) * 360 * 3
  const shipAngle = (shipYearsNow / result.earthTotalYears) * 360 * 3

  // Ship trajectory tick marks (1 tick per 1/8 proper time)
  const ticks = useMemo(() => {
    const arr: Array<{ px: number; py: number; proper: boolean }> = []
    const steps = 8
    for (let i = 1; i < steps; i++) {
      const f = i / steps
      const t = f * result.earthTotalYears
      const x = f <= 0.5 ? f * 2 * maxX : (1 - f) * 2 * maxX
      arr.push({ px: sx(x), py: st(t), proper: true })
    }
    return arr
  }, [maxX, result.earthTotalYears])

  return (
    <div className="lsn-subview lsn-twins-view">
      <div className="lsn-twins-layout">
        <div className="lsn-minkowski-card">
          <div className="lsn-panel-eyebrow">
            <span>{tx('闵可夫斯基时空图')}</span>
            <span className="lsn-mono lsn-gold">
              γ = {result.gamma.toFixed(2)} · β = {effectiveBeta.toFixed(3)}
            </span>
          </div>

          <svg
            className="lsn-minkowski-svg"
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={tx('双生子佯谬闵可夫斯基时空世界线与同时面跳变图')}
          >
            <defs>
              <linearGradient id="lsn-ship-grad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#66e0ff" />
                <stop offset="50%" stopColor="#ffd166" />
                <stop offset="100%" stopColor="#66e0ff" />
              </linearGradient>
              <linearGradient id="lsn-jump-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255, 130, 92, 0.35)" />
                <stop offset="100%" stopColor="rgba(255, 209, 102, 0.14)" />
              </linearGradient>
              <clipPath id="lsn-plot-clip">
                <rect x={padL - 8} y={padT - 8} width={plotW + 24} height={plotH + 16} />
              </clipPath>
            </defs>

            {/* Subtle grid lines */}
            {[0.25, 0.5, 0.75, 1].map((frac) => (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={st(frac * maxT)}
                  x2={W - padR}
                  y2={st(frac * maxT)}
                  stroke="rgba(244,240,232,0.08)"
                  strokeDasharray="3 5"
                />
                <line
                  x1={sx(frac * maxX)}
                  y1={padT}
                  x2={sx(frac * maxX)}
                  y2={padT + plotH}
                  stroke="rgba(244,240,232,0.08)"
                  strokeDasharray="3 5"
                />
                <text
                  x={padL - 10}
                  y={st(frac * maxT) + 4}
                  textAnchor="end"
                  className="lsn-svg-axis-label"
                >
                  {formatYears(frac * maxT)}y
                </text>
              </g>
            ))}

            {/* 45° reference light cone from origin */}
            <g clipPath="url(#lsn-plot-clip)">
              <line
                x1={startX}
                y1={startT}
                x2={sx(maxT)}
                y2={st(maxT)}
                stroke="rgba(255, 209, 102, 0.16)"
                strokeDasharray="4 6"
              />
              {/* Simultaneity gap highlight band on Earth worldline */}
              <rect
                x={startX - 5}
                y={jumpAfterPy}
                width={10}
                height={Math.max(2, jumpBeforePy - jumpAfterPy)}
                fill="url(#lsn-jump-grad)"
                rx={3}
              />
              {/* Pre-turn & post-turn limiting simultaneity rays */}
              <line
                x1={startX}
                y1={jumpBeforePy}
                x2={turnX}
                y2={turnT}
                stroke="rgba(255, 150, 110, 0.35)"
                strokeDasharray="5 5"
              />
              <line
                x1={startX}
                y1={jumpAfterPy}
                x2={turnX}
                y2={turnT}
                stroke="rgba(255, 209, 102, 0.42)"
                strokeDasharray="5 5"
              />

              {/* Active live tilted line of simultaneity */}
              <line
                x1={startX}
                y1={simOriginPy}
                x2={simEndPx}
                y2={simEndPy}
                stroke={outbound ? '#7cd7ff' : '#ff9f76'}
                strokeWidth={2}
                strokeOpacity={0.92}
                strokeDasharray="7 4"
              />
            </g>

            {/* Axes */}
            <line
              x1={padL}
              y1={padT + plotH}
              x2={W - padR}
              y2={padT + plotH}
              stroke="rgba(244,240,232,0.34)"
              strokeWidth={1.2}
            />
            {/* Earth worldline (vertical gold spine) */}
            <line
              x1={startX}
              y1={startT}
              x2={startX}
              y2={endT}
              stroke="#ffd166"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            {/* Elapsed Earth marker */}
            <circle cx={startX} cy={shipPy} r={5.5} fill="#ffd166" />
            <circle cx={startX} cy={simOriginPy} r={4.5} fill={outbound ? '#7cd7ff' : '#ff9f76'} />

            {/* Ship worldline */}
            <polyline
              points={`${startX},${startT} ${turnX},${turnT} ${startX},${endT}`}
              fill="none"
              stroke="url(#lsn-ship-grad)"
              strokeWidth={3}
              strokeLinejoin="round"
            />

            {/* Proper time ticks along ship path */}
            {ticks.map((tk, idx) => (
              <circle key={idx} cx={tk.px} cy={tk.py} r={2.8} fill="#05070c" stroke="#9be7ff" strokeWidth={1.4} />
            ))}

            {/* Turnaround vertex beacon */}
            <circle cx={turnX} cy={turnT} r={7} fill="rgba(255,209,102,0.22)" stroke="#ffd166" strokeWidth={1.6} />
            <text x={turnX + 12} y={turnT + 4} textAnchor="start" className="lsn-svg-tag lsn-svg-gold">
              {tx('折返掉头')}
            </text>

            {/* Active ship marker */}
            <circle cx={shipPx} cy={shipPy} r={8} fill="rgba(102,224,255,0.25)" />
            <circle cx={shipPx} cy={shipPy} r={4.8} fill="#e6faff" stroke="#39c6ff" strokeWidth={2} />

            {/* Labels */}
            <text x={startX - 10} y={padT - 14} textAnchor="start" className="lsn-svg-tag lsn-svg-gold">
              {tx('地球世界线 t')}
            </text>
            <text x={turnX} y={padT + plotH + 22} textAnchor="middle" className="lsn-svg-axis-label">
              {formatYears(maxX)} ly
            </text>
            <text x={W - padR} y={padT + plotH + 40} textAnchor="end" className="lsn-svg-axis-label">
              {tx('距地球距离 x（光年）')}
            </text>
            <text x={startX + 14} y={(jumpBeforePy + jumpAfterPy) / 2 + 4} className="lsn-svg-small">
              Δt = {formatYears(result.simultaneityJumpYears)}y
            </text>
          </svg>

          <div className="lsn-timeline-scrubber">
            <span>{tx('航程进度')}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              aria-label={tx('航程进度')}
              onChange={(e) => setProgress(Number(e.target.value))}
            />
            <span className="lsn-mono">{Math.round(progress * 100)}%</span>
          </div>
        </div>

        {/* Right telemetry column: Synchronized analog clocks + destination selector */}
        <div className="lsn-twins-side">
          <div className="lsn-clocks-row">
            <div className="lsn-clock-card">
              <div className="lsn-clock-label">{tx('地球钟 t')}</div>
              <svg className="lsn-analog-clock" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="44" fill="rgba(255,209,102,0.06)" stroke="rgba(255,209,102,0.45)" strokeWidth="2" />
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
                  <line
                    key={a}
                    x1="50"
                    y1="11"
                    x2="50"
                    y2={a % 90 === 0 ? '18' : '14'}
                    stroke="rgba(244,240,232,0.5)"
                    strokeWidth={a % 90 === 0 ? '2.2' : '1.2'}
                    transform={`rotate(${a} 50 50)`}
                  />
                ))}
                <line
                  x1="50"
                  y1="50"
                  x2="50"
                  y2="20"
                  stroke="#ffd166"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  transform={`rotate(${earthAngle} 50 50)`}
                />
                <circle cx="50" cy="50" r="3.5" fill="#ffd166" />
              </svg>
              <div className="lsn-clock-value lsn-gold">{formatYears(earthYearsNow)}</div>
              <div className="lsn-clock-sub">
                / {formatYears(result.earthTotalYears)} {tx('年')}
              </div>
            </div>

            <div className="lsn-clock-card">
              <div className="lsn-clock-label">{tx('飞船钟 τ')}</div>
              <svg className="lsn-analog-clock" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="44" fill="rgba(102,224,255,0.06)" stroke="rgba(102,224,255,0.5)" strokeWidth="2" />
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
                  <line
                    key={a}
                    x1="50"
                    y1="11"
                    x2="50"
                    y2={a % 90 === 0 ? '18' : '14'}
                    stroke="rgba(244,240,232,0.5)"
                    strokeWidth={a % 90 === 0 ? '2.2' : '1.2'}
                    transform={`rotate(${a} 50 50)`}
                  />
                ))}
                <line
                  x1="50"
                  y1="50"
                  x2="50"
                  y2="20"
                  stroke="#66e0ff"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  transform={`rotate(${shipAngle} 50 50)`}
                />
                <circle cx="50" cy="50" r="3.5" fill="#66e0ff" />
              </svg>
              <div className="lsn-clock-value lsn-cyan">{formatYears(shipYearsNow)}</div>
              <div className="lsn-clock-sub">
                / {formatYears(result.shipTotalYears)} {tx('年')}
              </div>
            </div>
          </div>

          <div className="lsn-gap-banner">
            <span className="lsn-gap-label">{tx('重逢年龄差')}</span>
            <strong className="lsn-gold lsn-mono">
              {formatYears(result.ageGapYears)} {tx('年')}
            </strong>
          </div>

          <div className="lsn-dest-grid" role="group" aria-label={tx('选择目的地')}>
            {TWIN_DESTINATIONS.map((d) => (
              <button
                key={d.id}
                type="button"
                className="lsn-dest-chip"
                data-active={d.id === destId}
                onClick={() => onDestChange(d.id)}
              >
                <span className="lsn-dest-name">{tx(d.labelZh)}</span>
                <span className="lsn-dest-dist lsn-mono">{formatYears(d.distanceLy)} ly</span>
              </button>
            ))}
          </div>

          <div className="lsn-inline-control">
            <div className="lsn-inline-head">
              <span>{tx('巡航速度')}</span>
              <span className="lsn-mono lsn-gold">{effectiveBeta.toFixed(3)}c</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={0.995}
              step={0.005}
              value={effectiveBeta}
              aria-label={tx('巡航速度')}
              onChange={(e) => onBetaChange(Number(e.target.value))}
            />
          </div>

          <p className="lsn-micro-note">
            {tx('折返切换惯性系时，飞船的同时面在地球世界线上瞬间跳过 Δt = 2βd。')}
          </p>
        </div>
      </div>
    </div>
  )
}
