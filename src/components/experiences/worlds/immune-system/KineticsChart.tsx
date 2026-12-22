import { memo, useCallback, useMemo, useRef } from 'react'
import { clamp, TOTAL_HOURS, type ImmuneTimeline } from './kinetics'

interface KineticsChartProps {
  timeline: ImmuneTimeline
  compareTimeline: ImmuneTimeline
  hour: number
  onScrub: (hour: number) => void
  tx: (zh: string) => string
  english: boolean
  compact?: boolean
}

const W = 360
const H = 138
const PAD_L = 30
const PAD_R = 10
const PAD_T = 21
const PAD_B = 22
const PW = W - PAD_L - PAD_R
const PH = H - PAD_T - PAD_B

function toPath(timeline: ImmuneTimeline, pick: (s: ImmuneTimeline['samples'][number]) => number): string {
  return timeline.samples
    .filter((_, idx) => idx % 2 === 0 || idx === timeline.samples.length - 1)
    .map((s, i) => {
      const x = PAD_L + (s.hour / TOTAL_HOURS) * PW
      const y = PAD_T + (1 - clamp(pick(s), 0, 1)) * PH
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

export const KineticsChart = memo(function KineticsChart({
  timeline,
  compareTimeline,
  hour,
  onScrub,
  tx,
  english,
  compact = false,
}: KineticsChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const draggingRef = useRef(false)

  const paths = useMemo(() => ({
    virus: toPath(timeline, (s) => s.virus),
    innate: toPath(timeline, (s) => s.innate),
    tKiller: toPath(timeline, (s) => s.tKiller),
    antibody: toPath(timeline, (s) => s.antibody),
    cmpVirus: toPath(compareTimeline, (s) => s.virus),
    cmpAb: toPath(compareTimeline, (s) => s.antibody),
  }), [timeline, compareTimeline])

  const hourFromClientX = useCallback((clientX: number) => {
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const frac = clamp((clientX - rect.left) / Math.max(1, rect.width))
    const xSvg = frac * W
    const norm = clamp((xSvg - PAD_L) / PW)
    onScrub(Math.round(norm * TOTAL_HOURS))
  }, [onScrub])

  const cursorX = PAD_L + (clamp(hour, 0, TOTAL_HOURS) / TOTAL_HOURS) * PW
  const x24 = PAD_L + (24 / TOTAL_HOURS) * PW
  const x96 = PAD_L + (96 / TOTAL_HOURS) * PW

  return (
    <div className={`im-chart${compact ? ' im-chart-compact' : ''}`}>
      <div className="im-chart-head">
        <span>{tx('7 天简化动力学曲线')}</span>
        <div className="im-legend">
          <span><i style={{ background: '#d46a6a' }} />{tx('病毒')}</span>
          <span><i style={{ background: '#7fb3b8' }} />{tx('先天')}</span>
          <span><i style={{ background: '#7fb6e6' }} />{tx('T 细胞')}</span>
          <span><i style={{ background: '#ffd166' }} />{tx('抗体')}</span>
        </div>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={tx('病毒载量与免疫反应七天变化曲线')}
        onPointerDown={(e) => {
          draggingRef.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          hourFromClientX(e.clientX)
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) hourFromClientX(e.clientX)
        }}
        onPointerUp={() => {
          draggingRef.current = false
        }}
        onPointerCancel={() => {
          draggingRef.current = false
        }}
      >
        {/* Phase background bands */}
        <rect x={PAD_L} y={PAD_T} width={x24 - PAD_L} height={PH} fill="#7fb3b812" />
        <rect x={x24} y={PAD_T} width={x96 - x24} height={PH} fill="#7fb6e60e" />
        <rect x={x96} y={PAD_T} width={PAD_L + PW - x96} height={PH} fill="#ffd1660c" />

        {/* Grid lines */}
        {[0, 0.5, 1].map((v) => {
          const y = PAD_T + (1 - v) * PH
          return (
            <line
              key={v}
              x1={PAD_L}
              y1={y}
              x2={PAD_L + PW}
              y2={y}
              stroke="#ffffff14"
              strokeWidth="0.8"
            />
          )
        })}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((day) => {
          const x = PAD_L + (day / 7) * PW
          return (
            <g key={day}>
              <line
                x1={x}
                y1={PAD_T}
                x2={x}
                y2={PAD_T + PH}
                stroke={day === 1 || day === 4 ? '#ffffff22' : '#ffffff0a'}
                strokeWidth="0.7"
                strokeDasharray={day === 1 || day === 4 ? '2 2' : undefined}
              />
              <text
                x={x}
                y={H - 6}
                textAnchor="middle"
                fill="#8a8a85"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {english ? `D${day}` : `${day}d`}
              </text>
            </g>
          )
        })}

        {/* Phase subtle labels */}
        <text x={(PAD_L + x24) / 2} y={PAD_T - 6} textAnchor="middle" fill="#8ebcc0" fontSize="7.2">
          {english ? 'Innate' : '先天'}
        </text>
        <text x={(x24 + x96) / 2} y={PAD_T - 6} textAnchor="middle" fill="#8fbce0" fontSize="7.2">
          {english ? 'Expansion' : '扩增'}
        </text>
        <text x={(x96 + PAD_L + PW) / 2} y={PAD_T - 6} textAnchor="middle" fill="#e5c876" fontSize="7.2">
          {english ? 'Ab Wave' : '抗体波'}
        </text>

        {/* Y axis labels */}
        <text x={PAD_L - 4} y={PAD_T + 4} textAnchor="end" fill="#8a8a85" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
          1.0
        </text>
        <text x={PAD_L - 4} y={PAD_T + PH} textAnchor="end" fill="#8a8a85" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
          0
        </text>

        {/* Comparison dashed baselines (naive vs vaccinated) */}
        <path d={paths.cmpVirus} fill="none" stroke="#d46a6a52" strokeWidth="1.1" strokeDasharray="3 3" />
        <path d={paths.cmpAb} fill="none" stroke="#ffd16652" strokeWidth="1.1" strokeDasharray="3 3" />

        {/* Active curves */}
        <path d={paths.innate} fill="none" stroke="#7fb3b8" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={paths.tKiller} fill="none" stroke="#7fb6e6" strokeWidth="1.6" strokeLinejoin="round" />
        <path d={paths.antibody} fill="none" stroke="#ffd166" strokeWidth="1.9" strokeLinejoin="round" />
        <path d={paths.virus} fill="none" stroke="#d46a6a" strokeWidth="1.9" strokeLinejoin="round" />

        {/* Time playhead */}
        <line x1={cursorX} y1={PAD_T - 2} x2={cursorX} y2={PAD_T + PH + 2} stroke="#f4f0e8" strokeWidth="1.2" />
        <circle cx={cursorX} cy={PAD_T - 2} r="2.4" fill="#ffd166" />
      </svg>
    </div>
  )
})
