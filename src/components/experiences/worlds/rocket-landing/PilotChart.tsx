import { useMemo } from 'react'

import { useExperienceI18n } from '~/i18n/experience'

import { fallState, heldMoment, windowInGame, type PilotRun, type PilotSetup } from './play-mode'

/**
 * Height against descent speed for the result card: the fall with the engine off, the window
 * along it, the attempt and the guidance. The height axis is drawn as √h, so a burn at constant
 * deceleration (h = v² ÷ 2a) is a straight line into the corner where speed and height are both
 * zero, and the last hundred metres are not squeezed into a pixel.
 */
const W = 400
const H = 196
const PAD = { left: 62, right: 12, top: 12, bottom: 26 }
const V0 = -40
const V1 = 520
const H_TOP = 10_500

const vx = (descent: number) => PAD.left + ((Math.min(V1, Math.max(V0, descent)) - V0) / (V1 - V0)) * (W - PAD.left - PAD.right)
const hy = (h: number) => PAD.top + (1 - Math.sqrt(Math.min(H_TOP, Math.max(0, h)) / H_TOP)) * (H - PAD.top - PAD.bottom)

function pathOf(points: ReadonlyArray<{ h: number; v: number }>): string {
  let d = ''
  for (const p of points) d += `${d ? 'L' : 'M'}${vx(-p.v).toFixed(1)} ${hy(p.h).toFixed(1)}`
  return d
}

/** Every `every` s of a burn, plus its last point. */
function thin<P extends { t: number }>(points: ReadonlyArray<P>, every = 0.2): Array<P> {
  const out: Array<P> = []
  let next = -Infinity
  for (const p of points) {
    if (p.t >= next) {
      out.push(p)
      next = p.t + every
    }
  }
  const last = points[points.length - 1]
  if (last && out[out.length - 1] !== last) out.push(last)
  return out
}

export type ChartAttempt = { run: PilotRun; tone: 'you' | 'other' | 'auto' }

export function PilotChart({ setup, attempts, show }: { setup: PilotSetup; attempts: ReadonlyArray<ChartAttempt>; show: 'moment' | 'window' }) {
  const tx = useExperienceI18n()
  const fall = useMemo(() => {
    const points: Array<{ t: number; h: number; v: number }> = []
    for (let t = 0; t < setup.unlitImpact; t += 0.25) {
      const s = fallState(setup, t)
      points.push({ t, h: s.h, v: s.v })
    }
    return points
  }, [setup])
  const window = useMemo(() => windowInGame(setup), [setup])
  const moment = useMemo(() => heldMoment(setup), [setup])
  const band = useMemo(() => fall.filter((p) => p.t >= window.from && p.t <= window.to), [fall, window])
  const best = fallState(setup, moment.best)
  const traces = attempts.map((a) => ({ ...a, points: thin(a.run.burnTrace()) }))
  return (
    <svg className="rl-pilot-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tx('高度和下降速度：发动机关着的下落、窗口、你的那次和自动控制')}>
      {[0, 300, 1000, 5000, 10000].map((h) => (
        <g key={h}>
          <line x1={PAD.left} x2={W - PAD.right} y1={hy(h)} y2={hy(h)} className={h === 0 ? 'rl-chart-deck' : 'rl-chart-grid'} />
          <text x={PAD.left - 6} y={hy(h) + 5} textAnchor="end" className="rl-chart-label">
            {h === 0 ? tx('甲板') : h >= 1000 ? `${h / 1000} km` : `${h} m`}
          </text>
        </g>
      ))}
      {[0, 200, 400].map((v) => (
        <text key={v} x={vx(v)} y={H - 4} textAnchor="middle" className="rl-chart-label">
          {v}
        </text>
      ))}
      <text x={W - PAD.right} y={H - 4} textAnchor="end" className="rl-chart-label">
        m/s
      </text>
      <line x1={vx(0)} x2={vx(0)} y1={PAD.top} y2={hy(0)} className="rl-chart-grid" />
      <path d={pathOf(fall)} className="rl-chart-fall" />
      {show === 'window' ? (
        <>
          <path d={pathOf(band)} className="rl-chart-band" />
          <text x={vx(-(band[0]?.v ?? 0)) - 6} y={hy(band[0]?.h ?? 0) - 10} textAnchor="end" className="rl-chart-label rl-chart-window">
            {tx('窗口')}
          </text>
        </>
      ) : (
        <>
          <circle cx={vx(-best.v)} cy={hy(best.h)} r={5} className="rl-chart-best" />
          <text x={vx(-best.v) + 9} y={hy(best.h) + 5} className="rl-chart-label rl-chart-best-label">
            {tx('只有这一点')}
          </text>
        </>
      )}
      {traces.map((trace, index) => (
        <g key={index} className={`rl-chart-run is-${trace.tone}`}>
          <path d={pathOf(trace.points)} />
          {trace.points[0] ? <circle cx={vx(-trace.points[0].v)} cy={hy(trace.points[0].h)} r={4} /> : null}
          {trace.run.stop ? <circle className="is-stop" cx={vx(0)} cy={hy(trace.run.stop.h)} r={4.5} /> : null}
          {trace.run.touchdown && trace.run.touchdown.speed > 3 ? (
            <path
              className="is-hit"
              d={`M${vx(trace.run.touchdown.speed) - 5} ${hy(0) - 5}L${vx(trace.run.touchdown.speed) + 5} ${hy(0) + 5}M${vx(trace.run.touchdown.speed) + 5} ${hy(0) - 5}L${vx(trace.run.touchdown.speed) - 5} ${hy(0) + 5}`}
            />
          ) : null}
        </g>
      ))}
    </svg>
  )
}

/** Throttle against time since ignition: the attempt and the guidance. */
const TW = 400
const TH = 92
const TPAD = { left: 62, right: 12, top: 10, bottom: 26 }
const T1 = 42

const tx0 = (t: number) => TPAD.left + (Math.min(T1, Math.max(0, t)) / T1) * (TW - TPAD.left - TPAD.right)
const ky = (k: number) => TPAD.top + (1 - (Math.min(1.02, Math.max(0.56, k)) - 0.56) / (1.02 - 0.56)) * (TH - TPAD.top - TPAD.bottom)

export function ThrottleChart({ attempts }: { attempts: ReadonlyArray<ChartAttempt> }) {
  const tx = useExperienceI18n()
  return (
    <svg className="rl-pilot-chart rl-pilot-throttle" viewBox={`0 0 ${TW} ${TH}`} role="img" aria-label={tx('油门随时间：你的那次和自动控制')}>
      {[0.6, 0.8, 1].map((k) => (
        <g key={k}>
          <line x1={TPAD.left} x2={TW - TPAD.right} y1={ky(k)} y2={ky(k)} className="rl-chart-grid" />
          <text x={TPAD.left - 6} y={ky(k) + 5} textAnchor="end" className="rl-chart-label">
            {Math.round(k * 100)}%
          </text>
        </g>
      ))}
      {[0, 10, 20, 30, 40].map((t) => (
        <text key={t} x={tx0(t)} y={TH - 6} textAnchor="middle" className="rl-chart-label">
          {t === 0 ? tx('点火') : `${t} s`}
        </text>
      ))}
      {attempts.map((a, index) => {
        const ignition = a.run.ignition ?? 0
        let d = ''
        for (const p of thin(a.run.burnTrace(), 0.1)) {
          if (!p.firing && d) break
          d += `${d ? 'L' : 'M'}${tx0(p.t - ignition).toFixed(1)} ${ky(p.throttle).toFixed(1)}`
        }
        return <path key={index} d={d} className={`rl-chart-run-line is-${a.tone}`} />
      })}
    </svg>
  )
}
