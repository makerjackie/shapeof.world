import { useEffect, useMemo, useState } from 'react'

import { useExperienceI18n } from '~/i18n/experience'

import {
  computeGpsRelativity,
  computeMuonSurvival,
  MUON_DEFAULT_ALTITUDE_KM,
  MUON_DEFAULT_BETA,
} from './relativity-physics'

type Props = {
  paused: boolean
  reducedMotion: boolean
}

type EvidenceTab = 'gps' | 'muons'

/**
 * Real-world Relativity Evidence Lab:
 * - GPS Orbit Drift: live MEO constellation showing SR (-7.2 μs/d) + GR (+45.9 μs/d) = +38.7 μs/d
 * - Cosmic-Ray Muons: dual-frame split comparing Earth-frame time dilation vs muon-frame length contraction
 */
export function EvidenceLab({ paused, reducedMotion }: Props) {
  const tx = useExperienceI18n()
  const [tab, setTab] = useState<EvidenceTab>('gps')
  const [muonBeta, setMuonBeta] = useState(MUON_DEFAULT_BETA)
  const [simDays, setSimDays] = useState(0.42)
  const [orbitPhase, setOrbitPhase] = useState(0)
  const [showerPhase, setShowerPhase] = useState(0.35)

  const gps = useMemo(() => computeGpsRelativity(), [])
  const muon = useMemo(
    () => computeMuonSurvival(muonBeta, MUON_DEFAULT_ALTITUDE_KM),
    [muonBeta],
  )

  useEffect(() => {
    if (paused || reducedMotion) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setOrbitPhase((p) => (p + dt * 0.42) % (Math.PI * 2))
      setSimDays((d) => (d + dt * 0.14) % 7)
      setShowerPhase((s) => (s + dt * 0.28) % 1)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [paused, reducedMotion])

  const driftUsNow = gps.netDriftUsPerDay * simDays
  const driftKmNow = gps.positionErrorKmPerDay * simDays
  const errRingRadius = Math.min(60, 18 + (driftKmNow / 80) * 42)

  // Deterministic muon track seeds
  const tracks = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        xPct: 12 + ((i * 37) % 78),
        offset: ((i * 0.17) % 1),
        surviveRank: ((i * 0.6180339887) % 1),
      })),
    [],
  )

  return (
    <div className="lsn-subview lsn-evidence-view">
      <div className="lsn-subtab-bar" role="tablist" aria-label={tx('实验证据切换')}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'gps'}
          className="lsn-subtab-btn"
          data-active={tab === 'gps'}
          onClick={() => setTab('gps')}
        >
          {tx('GPS 卫星钟差')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'muons'}
          className="lsn-subtab-btn"
          data-active={tab === 'muons'}
          onClick={() => setTab('muons')}
        >
          {tx('宇宙线 μ 子穿透')}
        </button>
      </div>

      {tab === 'gps' ? (
        <div className="lsn-gps-layout">
          <div className="lsn-gps-stage">
            <svg
              className="lsn-gps-svg"
              viewBox="0 0 640 420"
              role="img"
              aria-label={tx('GPS 轨道与相对论累积定位误差示意')}
            >
              <defs>
                <radialGradient id="lsn-earth-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#1b5ea8" stopOpacity="0.95" />
                  <stop offset="68%" stopColor="#0b284d" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#07111f" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="lsn-well" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#66e0ff" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#66e0ff" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Gravitational potential well rings */}
              <circle cx="320" cy="210" r="185" fill="url(#lsn-well)" />
              {[86, 128, 168].map((r) => (
                <circle
                  key={r}
                  cx="320"
                  cy="210"
                  r={r}
                  fill="none"
                  stroke="rgba(124, 215, 255, 0.14)"
                  strokeDasharray="4 6"
                />
              ))}

              {/* Tilted MEO orbital ellipses */}
              {[-0.46, 0.46].map((tilt, idx) => (
                <g key={idx} transform={`translate(320 210) rotate(${(tilt * 180) / Math.PI})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx="178"
                    ry="84"
                    fill="none"
                    stroke="rgba(255,209,102,0.34)"
                    strokeWidth="1.4"
                  />
                  {[0, Math.PI * 0.66, Math.PI * 1.33].map((p, si) => {
                    const ang = orbitPhase + p + idx * 1.1
                    const sx = Math.cos(ang) * 178
                    const sy = Math.sin(ang) * 84
                    return (
                      <g key={si}>
                        <line
                          x1={sx}
                          y1={sy}
                          x2={0}
                          y2={0}
                          stroke="rgba(102,224,255,0.22)"
                          strokeDasharray="3 5"
                        />
                        <circle cx={sx} cy={sy} r="6.5" fill="#ffd166" />
                        <circle cx={sx} cy={sy} r="12" fill="rgba(255,209,102,0.18)" />
                      </g>
                    )
                  })}
                </g>
              ))}

              {/* Stylized Earth */}
              <circle cx="320" cy="210" r="64" fill="url(#lsn-earth-glow)" stroke="#7cd7ff" strokeWidth="1.4" />
              <ellipse cx="320" cy="210" rx="64" ry="20" fill="none" stroke="rgba(124,215,255,0.28)" />
              <ellipse cx="320" cy="210" rx="22" ry="64" fill="none" stroke="rgba(124,215,255,0.24)" />

              {/* Expanding uncorrected position error ring */}
              <circle
                cx="320"
                cy="210"
                r={errRingRadius}
                fill="rgba(255, 118, 84, 0.14)"
                stroke="#ff7e5f"
                strokeWidth="1.8"
                strokeDasharray="5 4"
              />
              <text x="320" y="394" textAnchor="middle" className="lsn-svg-axis-label">
                {tx('轨道高度')} {Math.round(gps.altitudeKm).toLocaleString()} km · {tx('速度')} {(gps.orbitalSpeedMps / 1000).toFixed(2)} km/s
              </text>
            </svg>
          </div>

          <div className="lsn-evidence-side">
            <div className="lsn-stat-grid">
              <div className="lsn-stat-tile">
                <span>{tx('狭义相对论（速度变慢）')}</span>
                <strong className="lsn-cyan lsn-mono">{gps.srDriftUsPerDay.toFixed(1)} μs/d</strong>
              </div>
              <div className="lsn-stat-tile">
                <span>{tx('广义相对论（高处变快）')}</span>
                <strong className="lsn-gold lsn-mono">+{gps.grDriftUsPerDay.toFixed(1)} μs/d</strong>
              </div>
              <div className="lsn-stat-tile lsn-stat-wide">
                <span>{tx('净钟差 · 未修正时')}</span>
                <strong className="lsn-coral lsn-mono">
                  +{gps.netDriftUsPerDay.toFixed(1)} μs/d → {gps.positionErrorKmPerDay.toFixed(1)} km/d
                </strong>
              </div>
            </div>

            <div className="lsn-gap-banner">
              <span className="lsn-gap-label">
                {tx('运行')} {simDays.toFixed(2)} {tx('天')}
              </span>
              <strong className="lsn-coral lsn-mono">
                +{driftUsNow.toFixed(1)} μs · {driftKmNow.toFixed(1)} km
              </strong>
            </div>

            <p className="lsn-micro-note">
              {tx('GPS 原子钟出厂前已将频率预调慢以抵消相对论净频移（WGS-84 大地水准面基准，Ashby 2003）。')}
            </p>
          </div>
        </div>
      ) : (
        <div className="lsn-muon-layout">
          <div className="lsn-muon-frames">
            {/* Earth Frame */}
            <div className="lsn-frame-card">
              <div className="lsn-panel-eyebrow">
                <span>{tx('地球参考系')}</span>
                <span className="lsn-mono lsn-gold">{muon.altitudeKm.toFixed(0)} km</span>
              </div>
              <div className="lsn-atmos-chamber">
                {tracks.map((tr, i) => {
                  const prog = (showerPhase + tr.offset) % 1
                  const survived = tr.surviveRank < muon.survivalRelativistic
                  const fade = survived ? 1 : Math.exp(-muon.earthTravelTimeUs / muon.dilatedLifetimeUs * prog * 2.1)
                  return (
                    <div
                      key={i}
                      className="lsn-muon-dot"
                      style={{
                        left: `${tr.xPct}%`,
                        top: `${prog * 94}%`,
                        opacity: fade * (prog > 0.96 && !survived ? 0 : 1),
                      }}
                    />
                  )
                })}
                <div className="lsn-ground-line" />
              </div>
              <div className="lsn-frame-metrics lsn-mono">
                <span>τ = γτ₀ = <b>{muon.dilatedLifetimeUs.toFixed(1)} μs</b></span>
                <span>t = <b>{muon.earthTravelTimeUs.toFixed(1)} μs</b></span>
              </div>
            </div>

            {/* Muon Frame */}
            <div className="lsn-frame-card">
              <div className="lsn-panel-eyebrow">
                <span>{tx('μ 子参考系')}</span>
                <span className="lsn-mono lsn-cyan">{muon.contractedAltitudeKm.toFixed(2)} km</span>
              </div>
              <div className="lsn-atmos-chamber lsn-atmos-contracted">
                <div
                  className="lsn-contracted-slab"
                  style={{ height: `${Math.max(12, (1 / muon.gamma) * 100)}%` }}
                >
                  {tracks.map((tr, i) => {
                    const prog = (showerPhase + tr.offset) % 1
                    const survived = tr.surviveRank < muon.survivalRelativistic
                    return (
                      <div
                        key={i}
                        className="lsn-muon-dot lsn-muon-cyan"
                        style={{
                          left: `${tr.xPct}%`,
                          top: `${prog * 92}%`,
                          opacity: survived ? 1 : Math.max(0.08, 1 - prog * 1.15),
                        }}
                      />
                    )
                  })}
                </div>
                <div className="lsn-ground-line" />
              </div>
              <div className="lsn-frame-metrics lsn-mono">
                <span>τ₀ = <b>{muon.restLifetimeUs.toFixed(2)} μs</b></span>
                <span>t′ = <b>{muon.muonTravelTimeUs.toFixed(2)} μs</b></span>
              </div>
            </div>
          </div>

          <div className="lsn-muon-footer">
            <div className="lsn-stat-grid">
              <div className="lsn-stat-tile">
                <span>{tx('相对论存活率（两系相同）')}</span>
                <strong className="lsn-gold lsn-mono">{(muon.survivalRelativistic * 100).toFixed(2)}%</strong>
              </div>
              <div className="lsn-stat-tile">
                <span>{tx('牛顿力学预测（无膨胀）')}</span>
                <strong className="lsn-coral lsn-mono">{muon.survivalNewtonian.toExponential(2)}</strong>
              </div>
              <div className="lsn-stat-tile">
                <span>{tx('洛伦兹因子')}</span>
                <strong className="lsn-cyan lsn-mono">γ = {muon.gamma.toFixed(2)}</strong>
              </div>
            </div>

            <div className="lsn-inline-control">
              <div className="lsn-inline-head">
                <span>{tx('μ 子速度')}</span>
                <span className="lsn-mono lsn-gold">{muonBeta.toFixed(3)}c</span>
              </div>
              <input
                type="range"
                min={0.9}
                max={0.999}
                step={0.001}
                value={muonBeta}
                aria-label={tx('μ 子速度')}
                onChange={(e) => setMuonBeta(Number(e.target.value))}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
