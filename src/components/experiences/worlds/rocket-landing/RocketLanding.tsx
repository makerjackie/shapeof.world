import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { GUIDE_AUTOPLAY_STATE_EVENT, replayGuide } from '~/components/experiences/GuideTour'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber } from '~/lib/share-state'

import { altitudeReadout, fixed, missionClock, thousands } from './format'
import { minimumThrustToWeight } from './landing-burn'
import { RETURNING_STAGE } from './flight-model'
import { PHASE_IDS, phaseAt, referenceMission, referenceMissionBuildMs, sampleMission, type PhaseId } from './mission'
import { PHASE_COPY } from './phases'
import { RocketGuide } from './RocketGuide'
import { FlightScene, type SceneHandle } from './Scene'
import './styles/rocket-landing.css'

const WORLD_ID = 'rocket-landing'
const SPEEDS = [1, 5, 20] as const
/** Land just after an event so the engines and readouts already show the new phase. */
const EVENT_LEAD = 0.25

class SceneBoundary extends Component<{ children: ReactNode; message: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <div className="rl-error">{this.props.message}</div> : this.props.children
  }
}

export function RocketLanding({ controls, label }: { controls: ExperienceControls; label?: string }) {
  const tx = useExperienceI18n()
  const mission = useMemo(referenceMission, [])
  const incoming = useIncomingShareState()
  // Open on the flip at the edge of space unless a shared link says otherwise.
  const openingTime = mission.events.flip - 2
  const initialTime = readNumber(incoming, 't', openingTime, { min: 0, max: mission.duration })
  const timeRef = useRef(initialTime)
  const [time, setTime] = useState(initialTime)
  const [playing, setPlaying] = useState(false)
  const playingRef = useRef(false)
  const [speed, setSpeed] = useState<number>(1)
  const speedRef = useRef(1)
  const [captureMode, setCaptureMode] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [atmosphereMs, setAtmosphereMs] = useState<number | null>(null)
  const [guideActive, setGuideActive] = useState(false)
  const sceneHandle = useRef<SceneHandle | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  const setPlay = useCallback((value: boolean) => {
    playingRef.current = value
    setPlaying(value)
  }, [])
  const setPlaybackSpeed = useCallback((value: number) => {
    speedRef.current = value
    setSpeed(value)
  }, [])
  const seek = useCallback(
    (value: number) => {
      const next = Math.min(mission.duration, Math.max(0, value))
      timeRef.current = next
      setTime(next)
    },
    [mission.duration],
  )
  const interact = useCallback(() => controls.registerInteraction(), [controls])

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const capture = query.get('capture') === '1'
    setCaptureMode(capture)
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(media.matches)
    // Autoplay from the opening moment; stay still for captures and reduced motion.
    if (!capture && !media.matches) setPlay(true)
    const sync = () => {
      setReducedMotion(media.matches)
      if (media.matches) setPlay(false)
    }
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [setPlay])

  // The tour caption takes the heading's place while it runs.
  useEffect(() => {
    const onState = (event: Event) => {
      const detail = (event as CustomEvent<{ worldId?: string; active?: boolean }>).detail
      if (detail?.worldId === WORLD_ID) setGuideActive(Boolean(detail.active))
    }
    window.addEventListener(GUIDE_AUTOPLAY_STATE_EVENT, onState)
    return () => window.removeEventListener(GUIDE_AUTOPLAY_STATE_EVENT, onState)
  }, [])

  // The canvas loop owns time; the panel reads it ten times a second.
  useEffect(() => {
    const id = window.setInterval(() => setTime(timeRef.current), 100)
    return () => window.clearInterval(id)
  }, [])

  const sample = sampleMission(mission, time)
  const phase = phaseAt(mission, time)
  const phaseIndex = PHASE_IDS.indexOf(phase)
  const landingTw = useMemo(() => minimumThrustToWeight(RETURNING_STAGE, mission.landing.mass), [mission])

  const jumpTo = useCallback(
    (id: PhaseId) => {
      seek(mission.events[id] + (id === 'liftoff' ? 0 : EVENT_LEAD))
    },
    [mission, seek],
  )
  const jumpBy = useCallback(
    (step: number) => {
      const current = PHASE_IDS.indexOf(phaseAt(mission, timeRef.current))
      jumpTo(PHASE_IDS[Math.min(PHASE_IDS.length - 1, Math.max(0, current + step))])
    },
    [mission, jumpTo],
  )
  const onGuideStep = useCallback(
    (id: PhaseId) => {
      jumpTo(id)
      setPlaybackSpeed(1)
      setPlay(true)
    },
    [jumpTo, setPlay, setPlaybackSpeed],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const stage = rootRef.current?.closest('.experience-stage') ?? rootRef.current
      if (!ownsExperienceStageInput(stage, event)) return
      if (event.key === ' ') {
        event.preventDefault()
        interact()
        setPlay(!playingRef.current)
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        interact()
        jumpBy(event.key === 'ArrowRight' ? 1 : -1)
      } else if (event.key === 'r' || event.key === 'R' || event.key === 'Home') {
        event.preventDefault()
        interact()
        sceneHandle.current?.resetCamera(!reducedMotion)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact, jumpBy, reducedMotion, setPlay])

  const phaseLabel = tx(PHASE_COPY[phase].label)
  useShareableState({
    state: { t: Math.round(time * 10) / 10, ph: phase },
    summary: `${tx('火箭回收')} · ${phaseLabel} · ${missionClock(time)}`,
  })

  const altitude = altitudeReadout(sample.altitude)
  const readouts: Array<{ key: string; label: string; value: string; unit: string }> = [
    { key: 'alt', label: tx('高度'), value: altitude.value, unit: altitude.unit },
    { key: 'speed', label: tx('速度'), value: thousands(sample.speed), unit: 'm/s' },
    { key: 'vs', label: tx('垂直速度'), value: thousands(sample.verticalSpeed), unit: 'm/s' },
    { key: 'mach', label: tx('马赫数'), value: fixed(sample.mach, 2), unit: '' },
    { key: 'q', label: tx('动压'), value: fixed(sample.dynamicPressure / 1000, 1), unit: 'kPa' },
    { key: 'range', label: tx('距发射场'), value: fixed(sample.downrange / 1000, 1), unit: 'km' },
    { key: 'mass', label: tx('质量'), value: fixed(sample.mass / 1000, 1), unit: 't' },
    { key: 'prop', label: tx('一级推进剂'), value: fixed(sample.propellantShare * 100, 1), unit: '%' },
    { key: 'engines', label: tx('发动机'), value: `${sample.engines}/9`, unit: '' },
    { key: 'tw', label: tx('推重比'), value: sample.engines > 0 ? fixed(sample.thrustToWeight, 2) : '—', unit: '' },
  ]

  return (
    <div
      ref={rootRef}
      className={`rl-world ${captureMode ? 'is-capture' : ''} ${guideActive ? 'is-guided' : ''}`}
      role="region"
      aria-label={label}
      data-phase={phase}
      data-time={time.toFixed(1)}
      data-ready={atmosphereMs !== null}
      data-atmosphere-ms={atmosphereMs === null ? '' : Math.round(atmosphereMs)}
      data-mission-ms={Math.round(referenceMissionBuildMs())}
      onPointerDown={interact}
      onWheel={interact}
    >
      <SceneBoundary message={tx('三维画面未能启动，请重新载入或开启浏览器硬件加速。')}>
        <FlightScene
          mission={mission}
          timeRef={timeRef}
          playingRef={playingRef}
          speedRef={speedRef}
          reducedMotion={reducedMotion}
          handle={sceneHandle}
          onInteract={interact}
          onEnded={() => setPlay(false)}
          onAtmosphereReady={setAtmosphereMs}
        />
      </SceneBoundary>
      <RocketGuide onStep={onGuideStep} />

      <div className="rl-top">
      <section className="rl-title" aria-live="polite">
        <span className="rl-kicker">
          {tx('火箭回收')} · {missionClock(time)}
        </span>
        <h2>{phaseLabel}</h2>
        <p>{tx(PHASE_COPY[phase].line)}</p>
        {phase === 'landingBurn' || phase === 'legs' || phase === 'touchdown' ? (
          <p className="rl-callout">
            {tx('最小推力推重比')} <strong>{fixed(landingTw, 2)}</strong> · {tx('悬停不了')}
          </p>
        ) : null}
      </section>

      <aside className="rl-panel" aria-label={tx('飞行读数')}>
        <dl>
          {readouts.map((item) => (
            <div key={item.key} data-readout={item.key}>
              <dt>{item.label}</dt>
              <dd>
                {item.value}
                {item.unit ? <small>{item.unit}</small> : null}
              </dd>
            </div>
          ))}
        </dl>
      </aside>
      </div>

      <section className="rl-timeline" aria-label={tx('飞行时间轴')}>
        <div className="rl-transport">
          <button
            type="button"
            className="rl-play"
            aria-pressed={playing}
            onClick={() => {
              interact()
              if (!playing && timeRef.current >= mission.duration - 0.05) seek(0)
              setPlay(!playing)
            }}
          >
            {playing ? tx('暂停') : tx('播放')}
          </button>
          <div className="rl-speeds" role="group" aria-label={tx('倍速')}>
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={speed === value}
                onClick={() => {
                  interact()
                  setPlaybackSpeed(value)
                }}
              >
                {value}×
              </button>
            ))}
          </div>
          <span className="rl-clock">{missionClock(time)}</span>
          <button
            type="button"
            className="rl-reset"
            onClick={() => {
              interact()
              sceneHandle.current?.resetCamera(!reducedMotion)
            }}
          >
            {tx('复位视角')}
          </button>
          <button
            type="button"
            className="rl-guide"
            onClick={() => {
              interact()
              replayGuide(WORLD_ID)
            }}
          >
            {tx('导览')}
          </button>
        </div>
        <ol className="rl-phases" aria-label={tx('飞行阶段')}>
          {PHASE_IDS.map((id, index) => (
            <li key={id}>
              <button
                type="button"
                data-phase={id}
                aria-current={id === phase ? 'step' : undefined}
                className={index < phaseIndex ? 'is-past' : ''}
                onClick={() => {
                  interact()
                  jumpTo(id)
                }}
              >
                {tx(PHASE_COPY[id].label)}
              </button>
            </li>
          ))}
        </ol>
        <div className="rl-track">
          <input
            type="range"
            min={0}
            max={mission.duration}
            step={0.1}
            value={time}
            aria-label={tx('飞行时间')}
            aria-valuetext={`${missionClock(time)} · ${phaseLabel}`}
            onChange={(event) => {
              interact()
              seek(Number(event.target.value))
            }}
          />
          <div className="rl-ticks" aria-hidden="true">
            {PHASE_IDS.map((id) => (
              <i key={id} data-phase={id} style={{ left: `${(mission.events[id] / mission.duration) * 100}%` }} />
            ))}
          </div>
        </div>
        <p className="rl-meta">
          <span>{tx('拖动旋转 · 滚动或双指缩放')}</span>
          <span>{tx('按公开尺寸搭的教学模型，不是任何型号的图纸 · 飞行剖面为示意')}</span>
        </p>
      </section>
      {atmosphereMs === null ? (
        <div className="rl-status" role="status">
          {tx('正在计算大气')}
        </div>
      ) : null}
    </div>
  )
}
