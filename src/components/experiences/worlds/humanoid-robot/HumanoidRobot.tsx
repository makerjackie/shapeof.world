import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber } from '~/lib/share-state'

import { LICENSE_LINKS, UNITREE_COPYRIGHT } from './credits'
import { RobotStage, type FrameStats, type StageHandle } from './scene/RobotStage'
import { tiltDegrees } from './sim/frames'
import { CONTROL_DECIMATION, SIMULATION_DT } from './sim/g1-deploy'
import { loadHumanoid, type LoadedHumanoid } from './sim/load'
import type { PushDirection } from './sim/simulation'
import { createTelemetry, type Telemetry } from './sim/telemetry'
import './styles/humanoid-robot.css'

const WORLD_ID = 'humanoid-robot'
/** Slider ranges stay inside both the training range and the real robot limits (SOURCES.md). */
const RANGE = { vx: [-0.5, 0.8], vy: [-0.4, 0.4], wz: [-1, 1], push: [25, 400] } as const
const DEFAULT_PUSH_N = 100
const PUSH_SECONDS = 0.2
const SLOW_MOTION = 0.25

type Command = { vx: number; vy: number; wz: number }

class SceneBoundary extends Component<{ children: ReactNode; message: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <div className="hr-error">{this.props.message}</div> : this.props.children
  }
}

const clamp = (value: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, value))
const fixed = (value: number, digits: number) => (Object.is(Math.round(value * 10 ** digits), -0) ? 0 : value).toFixed(digits)

/** Placeholder instrument panel. Reads the telemetry ten times a second; the canvas owns the frame loop. */
function Readouts({ telemetry, loaded }: { telemetry: Telemetry; loaded: LoadedHumanoid }) {
  const tx = useExperienceI18n()
  const [, setTick] = useState(0)
  const speed = useRef(0)
  useEffect(() => {
    const id = window.setInterval(() => {
      const yaw = telemetry.rollPitchYaw[2]
      const forward = telemetry.pelvisVelocity[0] * Math.cos(yaw) + telemetry.pelvisVelocity[1] * Math.sin(yaw)
      speed.current += (forward - speed.current) * 0.25
      setTick((tick) => tick + 1)
    }, 100)
    return () => window.clearInterval(id)
  }, [telemetry])
  const t = telemetry
  // Show the push for a second after its 0.2 s so it can be read.
  const pushing = t.lastPushEnd !== null && t.time < t.lastPushEnd + 1
  const dragging = t.dragForce[0] !== 0 || t.dragForce[1] !== 0
  const status = t.fallen ? tx('倒了') : pushing ? tx('被推中') : dragging ? tx('被拽着') : tx('站着')
  const rows: Array<{ key: string; label: string; value: string; unit: string }> = [
    { key: 'time', label: tx('仿真时间'), value: fixed(t.time, 1), unit: 's' },
    { key: 'speed', label: tx('前进速度'), value: fixed(speed.current, 2), unit: 'm/s' },
    { key: 'height', label: tx('骨盆高度'), value: fixed(t.pelvisPosition[2], 3), unit: 'm' },
    { key: 'tilt', label: tx('倾角'), value: fixed(tiltDegrees(t.gravityInPelvis[2]), 1), unit: '°' },
    { key: 'left', label: tx('左脚地面反力'), value: fixed(Math.max(0, t.footForce[0][2]), 0), unit: 'N' },
    { key: 'right', label: tx('右脚地面反力'), value: fixed(Math.max(0, t.footForce[1][2]), 0), unit: 'N' },
  ]
  return (
    <aside className="hr-readouts" aria-label={tx('读数')}>
      <p className="hr-status" data-state={t.fallen ? 'down' : pushing || dragging ? 'pushed' : 'up'} aria-live="polite">
        {status}
      </p>
      <dl>
        {rows.map((row) => (
          <div key={row.key} data-readout={row.key}>
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              <small>{row.unit}</small>
            </dd>
          </div>
        ))}
      </dl>
      <p className="hr-rates">
        {tx('物理')} {Math.round(1 / SIMULATION_DT)} Hz · {tx('网络')} {Math.round(1 / (SIMULATION_DT * CONTROL_DECIMATION))} Hz ·{' '}
        {loaded.sim.model.nbody - 1} {tx('个刚体')}
      </p>
    </aside>
  )
}

export function HumanoidRobot({ controls, label }: { controls: ExperienceControls; label?: string }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [command, setCommand] = useState<Command>(() => ({
    vx: clamp(readNumber(incoming, 'vx', 0.5), RANGE.vx),
    vy: clamp(readNumber(incoming, 'vy', 0), RANGE.vy),
    wz: clamp(readNumber(incoming, 'wz', 0), RANGE.wz),
  }))
  const [pushN, setPushN] = useState(() => clamp(readNumber(incoming, 'f', DEFAULT_PUSH_N), RANGE.push))
  const [slow, setSlow] = useState(false)
  const [loaded, setLoaded] = useState<LoadedHumanoid | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [resets, setResets] = useState(0)
  const [capture, setCapture] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const timeScaleRef = useRef(1)
  const telemetry = useMemo(createTelemetry, [])
  const frameStats = useMemo<FrameStats>(() => ({ frames: 0, totalMs: 0, worstMs: 0, simSeconds: 0, wallSeconds: 0 }), [])
  const stage = useRef<StageHandle | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const interact = useCallback(() => controls.registerInteraction(), [controls])

  useEffect(() => {
    const abort = new AbortController()
    let current: LoadedHumanoid | null = null
    loadHumanoid(abort.signal)
      .then((result) => {
        if (abort.signal.aborted) return result.sim.dispose()
        current = result
        setLoaded(result)
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted) setFailure(error instanceof Error ? error.message : String(error))
      })
    return () => {
      abort.abort()
      current?.sim.dispose()
    }
  }, [])

  useEffect(() => {
    // ?capture=1: canvas only, for posters and recordings.
    setCapture(new URLSearchParams(window.location.search).get('capture') === '1')
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const coarse = window.matchMedia('(pointer: coarse)')
    const sync = () => {
      setReducedMotion(media.matches)
      setMobile(coarse.matches)
    }
    sync()
    media.addEventListener('change', sync)
    coarse.addEventListener('change', sync)
    return () => {
      media.removeEventListener('change', sync)
      coarse.removeEventListener('change', sync)
    }
  }, [])

  useEffect(() => {
    loaded?.sim.setCommand(command.vx, command.vy, command.wz)
  }, [loaded, command])

  useEffect(() => {
    timeScaleRef.current = slow ? SLOW_MOTION : 1
  }, [slow])

  const push = useCallback(
    (direction: PushDirection) => {
      interact()
      loaded?.sim.pushRelative(direction, pushN, PUSH_SECONDS)
    },
    [interact, loaded, pushN],
  )
  const standUp = useCallback(() => {
    interact()
    loaded?.sim.reset()
  }, [interact, loaded])
  const nudge = useCallback((key: keyof Command, step: number) => {
    setCommand((previous) => ({ ...previous, [key]: Math.round(clamp(previous[key] + step, RANGE[key]) * 100) / 100 }))
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const owner = rootRef.current?.closest('.experience-stage') ?? rootRef.current
      if (!ownsExperienceStageInput(owner, event)) return
      if ((event.target as HTMLElement | null)?.closest('input, select, textarea')) return
      const keys: Record<string, () => void> = {
        ArrowUp: () => nudge('vx', 0.1),
        ArrowDown: () => nudge('vx', -0.1),
        ArrowLeft: () => nudge('wz', 0.2),
        ArrowRight: () => nudge('wz', -0.2),
        a: () => push('left'),
        d: () => push('right'),
        w: () => push('forward'),
        s: () => push('back'),
        r: standUp,
        c: () => stage.current?.resetCamera(),
        t: () => setSlow((value) => !value),
      }
      const action = keys[event.key] ?? keys[event.key.toLowerCase()]
      if (!action) return
      event.preventDefault()
      interact()
      action()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact, nudge, push, standUp])

  // Test and tooling probe: read-only numbers plus the same actions as the buttons.
  useEffect(() => {
    if (!loaded) return
    const probe = {
      ready: true,
      timings: loaded.timings,
      stats: () => ({
        ...loaded.sim.stats,
        simTime: loaded.sim.time,
        fallen: loaded.sim.fallen,
        fellAt: loaded.sim.fellAt,
        pelvis: Array.from(telemetry.pelvisPosition),
        heading: telemetry.rollPitchYaw[2],
        fps: frameStats.totalMs > 0 ? (1000 * frameStats.frames) / frameStats.totalMs : 0,
        worstFrameMs: frameStats.worstMs,
        realtime: frameStats.wallSeconds > 0 ? frameStats.simSeconds / frameStats.wallSeconds : 0,
        triangles: loaded.meshes.reduce((total, mesh) => total + mesh.nf, 0),
      }),
      resetFrameStats: () => Object.assign(frameStats, { frames: 0, totalMs: 0, worstMs: 0, simSeconds: 0, wallSeconds: 0 }),
      telemetry: () => structuredClone(telemetry),
      push: (direction: PushDirection, newtons: number, seconds = PUSH_SECONDS) => loaded.sim.pushRelative(direction, newtons, seconds),
      setCommand: (vx: number, vy = 0, wz = 0) => setCommand({ vx, vy, wz }),
      reset: () => loaded.sim.reset(),
      pelvisOnScreen: () => stage.current?.pelvisOnScreen() ?? null,
      pick: (x: number, y: number) => stage.current?.pick(x, y) ?? null,
      dragging: () => loaded.sim.drag !== null,
    }
    const host = window as unknown as { __humanoidRobot?: typeof probe }
    host.__humanoidRobot = probe
    return () => {
      if (host.__humanoidRobot === probe) delete host.__humanoidRobot
    }
  }, [loaded, telemetry, frameStats])

  useShareableState({
    state: { vx: command.vx, vy: command.vy, wz: command.wz, f: pushN },
    summary: `${tx('人形机器人')} · ${fixed(command.vx, 2)} m/s · ${tx('推力')} ${pushN} N`,
  })

  const slider = (key: keyof Command, text: string, unit: string, step: number) => (
    <label className="hr-slider" key={key} data-command={key}>
      <span>
        {text}
        <output>
          {fixed(command[key], 2)} <small>{unit}</small>
        </output>
      </span>
      <input
        type="range"
        min={RANGE[key][0]}
        max={RANGE[key][1]}
        step={step}
        value={command[key]}
        onChange={(event) => {
          interact()
          const value = Number(event.target.value)
          setCommand((previous) => ({ ...previous, [key]: value }))
        }}
      />
    </label>
  )

  const pushButtons: Array<{ direction: PushDirection; text: string; glyph: string }> = [
    { direction: 'left', text: tx('向左推'), glyph: '←' },
    { direction: 'forward', text: tx('向前推'), glyph: '↑' },
    { direction: 'back', text: tx('向后推'), glyph: '↓' },
    { direction: 'right', text: tx('向右推'), glyph: '→' },
  ]

  return (
    <div
      ref={rootRef}
      className={`hr-world ${capture ? 'is-capture' : ''}`}
      role="region"
      aria-label={label}
      data-ready={loaded !== null}
      data-resets={resets}
      onPointerDown={interact}
      onWheel={interact}
    >
      {loaded ? (
        <SceneBoundary message={tx('三维画面未能启动，请重新载入或开启浏览器硬件加速。')}>
          <RobotStage
            sim={loaded.sim}
            meshes={loaded.meshes}
            timeScaleRef={timeScaleRef}
            telemetry={telemetry}
            frameStats={frameStats}
            reducedMotion={reducedMotion}
            mobile={mobile}
            handle={stage}
            onInteract={interact}
            onAutoReset={() => setResets((count) => count + 1)}
          />
        </SceneBoundary>
      ) : null}

      <section className="hr-title">
        <span className="hr-kicker">{tx('人形机器人 · 仿真')}</span>
        <h2>{tx('机器人是怎么学会走路的？推它一把，为什么不倒？')}</h2>
        <p>{tx('开源示例策略在仿真里走路：一个约 3.1 万个参数的小网络，每秒 50 次给腿上 12 个关节定目标角，电机按目标出力。')}</p>
      </section>

      {loaded ? <Readouts telemetry={telemetry} loaded={loaded} /> : null}

      <section className="hr-controls" aria-label={tx('操作')}>
        <div className="hr-group" role="group" aria-label={tx('速度命令')}>
          <h3>{tx('速度命令')}</h3>
          {slider('vx', tx('前后'), 'm/s', 0.05)}
          {slider('vy', tx('左右'), 'm/s', 0.05)}
          {slider('wz', tx('转向'), 'rad/s', 0.05)}
        </div>
        <div className="hr-group" role="group" aria-label={tx('推一把')}>
          <h3>{tx('推一把')}</h3>
          <label className="hr-slider">
            <span>
              {tx('推力')}
              <output>
                {pushN} <small>N · {PUSH_SECONDS} s</small>
              </output>
            </span>
            <input
              type="range"
              min={RANGE.push[0]}
              max={RANGE.push[1]}
              step={25}
              value={pushN}
              onChange={(event) => {
                interact()
                setPushN(Number(event.target.value))
              }}
            />
          </label>
          <div className="hr-pushes">
            {pushButtons.map((button) => (
              <button key={button.direction} type="button" data-push={button.direction} disabled={!loaded} onClick={() => push(button.direction)}>
                <span aria-hidden="true">{button.glyph}</span> {button.text}
              </button>
            ))}
          </div>
        </div>
        <div className="hr-group hr-actions" role="group" aria-label={tx('其他')}>
          <button type="button" data-action="stand" disabled={!loaded} onClick={standUp}>
            {tx('扶起来')}
          </button>
          <button
            type="button"
            data-action="slow"
            aria-pressed={slow}
            onClick={() => {
              interact()
              setSlow((value) => !value)
            }}
          >
            {slow ? tx('恢复正常速度') : tx('慢放 ¼')}
          </button>
          <button
            type="button"
            data-action="camera"
            onClick={() => {
              interact()
              stage.current?.resetCamera()
            }}
          >
            {tx('视角复位')}
          </button>
        </div>
        <p className="hr-hint">{tx('拖住机器人往外拽 · 拖空白处转视角 · 方向键改速度 · WASD 推 · R 扶起')}</p>
      </section>

      <footer className="hr-credits" data-open={creditsOpen}>
        <button type="button" className="hr-credits-toggle" aria-expanded={creditsOpen} onClick={() => setCreditsOpen((open) => !open)}>
          {creditsOpen ? tx('收起') : tx('来源与许可')}
        </button>
        <p>
          {tx('依据宇树 G1 的公开模型和预训练策略在浏览器里仿真。不是真机录像，也不是宇树出厂的运动控制程序；非宇树官方作品，未经宇树认可或背书。')}
        </p>
        <p>
          {tx('模型和策略')} unitree_rl_gym · BSD-3-Clause · {UNITREE_COPYRIGHT} · {tx('物理')} MuJoCo 4.2.0 · Apache-2.0 · {tx('许可原文')}:{' '}
          {LICENSE_LINKS.map((link, index) => (
            <span key={link.name}>
              {index > 0 ? ', ' : ''}
              <a href={link.url} target="_blank" rel="noreferrer" title={link.licence}>
                {link.name}
              </a>
            </span>
          ))}
        </p>
      </footer>

      {!loaded && !failure ? (
        <div className="hr-loading" role="status">
          {tx('正在载入物理引擎和网络')}
        </div>
      ) : null}
      {failure ? (
        <div className="hr-error" role="alert">
          {tx('物理引擎没能启动，请重新载入。')} <small>{failure}</small>
        </div>
      ) : null}
    </div>
  )
}
