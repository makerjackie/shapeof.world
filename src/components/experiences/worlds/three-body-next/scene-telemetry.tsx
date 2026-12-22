import { ALPHA_CEN_PARAMS, type ThermalBand } from './three-body-extra'

export function formatSci(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  if (value >= 0.01 && value < 1000) return value.toFixed(value >= 10 ? 1 : 3)
  return value.toExponential(1)
}

export function DivergenceSparkline({
  history,
  maxTime,
}: {
  history: Array<{ t: number; log10d: number }>
  maxTime: number
}) {
  const w = 188
  const h = 54
  const padX = 4
  const padY = 6
  const minLog = -9.5
  const maxLog = 1.5
  const spanT = Math.max(maxTime, 12)

  const path = history
    .map((pt, idx) => {
      const x = padX + Math.min(1, pt.t / spanT) * (w - padX * 2)
      const clamped = Math.max(minLog, Math.min(maxLog, pt.log10d))
      const y = h - padY - ((clamped - minLog) / (maxLog - minLog)) * (h - padY * 2)
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  const yZero = h - padY - ((-1 - minLog) / (maxLog - minLog)) * (h - padY * 2)

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="tb-sparkline" aria-hidden="true">
      <line x1={padX} y1={yZero} x2={w - padX} y2={yZero} className="tb-spark-threshold" />
      <text x={w - padX} y={yZero - 3} textAnchor="end" className="tb-spark-label">10⁻¹</text>
      <text x={padX + 2} y={h - 2} className="tb-spark-label">10⁻⁹</text>
      {path ? <path d={path} className="tb-spark-path is-chaos" /> : null}
    </svg>
  )
}

export function TempSparkline({
  history,
  band,
}: {
  history: Array<{ t: number; tempK: number }>
  band: ThermalBand
}) {
  const w = 188
  const h = 52
  const padX = 4
  const padY = 5
  const minK = 140
  const maxK = 480

  const yOf = (k: number) => {
    const c = Math.max(minK, Math.min(maxK, k))
    return h - padY - ((c - minK) / (maxK - minK)) * (h - padY * 2)
  }

  const bandTop = yOf(315)
  const bandBot = yOf(230)

  const t0 = history[0]?.t ?? 0
  const tLast = history[history.length - 1]?.t ?? t0 + 1
  const span = Math.max(tLast - t0, 10)

  const path = history
    .map((pt, idx) => {
      const x = padX + ((pt.t - t0) / span) * (w - padX * 2)
      const y = yOf(pt.tempK)
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="tb-sparkline" aria-hidden="true">
      <rect
        x={padX}
        y={bandTop}
        width={w - padX * 2}
        height={Math.max(1, bandBot - bandTop)}
        className="tb-temp-safe-band"
      />
      {path ? <path d={path} className={`tb-spark-path is-temp is-${band}`} /> : null}
    </svg>
  )
}

export function AlphaCenMiniRadar({
  posA,
  posB,
}: {
  posA: [number, number, number]
  posB: [number, number, number]
}) {
  const size = 96
  const c = size / 2
  const scale = 1.65
  const ax = c + posA[0] * scale
  const ay = c + posA[2] * scale
  const bx = c + posB[0] * scale
  const by = c + posB[2] * scale
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="tb-ac-radar" aria-hidden="true">
      <circle cx={c} cy={c} r={42} className="tb-ac-radar-ring" />
      <circle cx={c} cy={c} r={22} className="tb-ac-radar-ring is-inner" />
      <line x1={ax} y1={ay} x2={bx} y2={by} stroke="rgba(255,240,194,0.35)" strokeWidth="1" />
      <circle cx={ax} cy={ay} r={4.2} fill="#fff4cf" />
      <circle cx={bx} cy={by} r={3.4} fill="#ffb26e" />
      <text x={c} y={size - 5} textAnchor="middle" className="tb-ac-radar-label">
        a = {ALPHA_CEN_PARAMS.aInnerAu} AU
      </text>
    </svg>
  )
}
