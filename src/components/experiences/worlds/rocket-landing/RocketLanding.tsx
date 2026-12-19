import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { GUIDE_AUTOPLAY_STATE_EVENT, replayGuide } from '~/components/experiences/GuideTour'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'

import { ambientPressure } from './atmosphere'
import { fixed, missionClock, thousands } from './format'
import { minimumThrustToWeight } from './landing-burn'
import { RETURNING_STAGE } from './flight-model'
import { PHASE_IDS, phaseAt, referenceMission, referenceMissionBuildMs, sampleMission, type PhaseId } from './mission'
import { PHASE_COPY } from './phases'
import { RocketGuide } from './RocketGuide'
import { FlightScene, type LoopWindow, type SceneHandle } from './Scene'
import { SHOT_IDS, type CameraMode } from './shots'
import { MERLIN, MERLIN_DERIVED } from './vehicle-spec'
import './styles/rocket-landing.css'

const WORLD_ID = 'rocket-landing'
const SPEEDS = [0.25, 1, 5, 20] as const
/** Land just after an event so the engines and readouts already show the new phase. */
const EVENT_LEAD = 0.25
/** The opening loop: the last 20 s of the landing burn, then a few seconds on the deck. */
const LOOP_BEFORE = 20
const LOOP_AFTER = 4
const CAMERA_MODES: ReadonlyArray<CameraMode> = [...SHOT_IDS, 'orbit']
const SHOT_LABELS: Record<CameraMode, string> = {
  top: '箭上',
  legs: '仰拍',
  deck: '船尾',
  phone: '远观',
  orbit: '自由',
}

class SceneBoundary extends Component<{ children: ReactNode; message: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <div className="rl-error">{this.props.message}</div> : this.props.children
  }
}

/** Thrust as a share of the rated sea-level thrust, at the current air pressure. */
function thrustPercent(throttle: number, altitude: number) {
  if (throttle <= 0) return 0
  const thrust = throttle * MERLIN.thrustVacuum - ambientPressure(Math.max(0, altitude)) * MERLIN_DERIVED.exitArea
  return (100 * thrust) / MERLIN.thrustSeaLevel
}

function heightReadout(metres: number) {
  const h = Math.max(0, metres)
  if (h >= 1000) return { value: (h / 1000).toFixed(2), unit: 'km' }
  if (h >= 100) return { value: Math.round(h).toString(), unit: 'm' }
  return { value: h.toFixed(1), unit: 'm' }
}

export function RocketLanding({ controls, label }: { controls: ExperienceControls; label?: string }) {
  const tx = useExperienceI18n()
  const mission = useMemo(referenceMission, [])
  const loopWindow = useMemo<LoopWindow>(
    () => ({ start: mission.events.touchdown - LOOP_BEFORE, end: mission.events.touchdown + LOOP_AFTER }),
    [mission],
  )
  const incoming = useIncomingShareState()
  const shared = incoming.t !== undefined
  const initialTime = readNumber(incoming, 't', loopWindow.start, { min: 0, max: mission.duration })
  const initialLoop = readBoolean(incoming, 'loop', !shared || initialTime >= loopWindow.start - 1e-6)
  const initialCamera = readOption(incoming, 'cam', CAMERA_MODES, initialTime >= loopWindow.start - 1e-6 ? 'top' : 'orbit')

  const timeRef = useRef(initialTime)
  const [time, setTime] = useState(initialTime)
  const [playing, setPlaying] = useState(false)
  const playingRef = useRef(false)
  const [speed, setSpeed] = useState<number>(1)
  const speedRef = useRef(1)
  const loopRef = useRef<LoopWindow | null>(initialLoop ? loopWindow : null)
  const [looping, setLooping] = useState(initialLoop)
  const cameraModeRef = useRef<CameraMode>(initialCamera)
  const [cameraMode, setCameraModeState] = useState<CameraMode>(initialCamera)
  const [captureMode, setCaptureMode] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [atmosphereMs, setAtmosphereMs] = useState<number | null>(null)
  const [guideActive, setGuideActive] = useState(false)
  // Measured on this device after mount (rendering it during hydration would mismatch the server).
  const [missionMs, setMissionMs] = useState<number | null>(null)
  // Time from navigation to the first rendered frame of the scene, for load checks.
  const [firstFrameMs, setFirstFrameMs] = useState<number | null>(null)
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
  const setLoop = useCallback(
    (value: boolean) => {
      loopRef.current = value ? loopWindow : null
      setLooping(value)
    },
    [loopWindow],
  )
  const setCameraMode = useCallback((mode: CameraMode) => {
    cameraModeRef.current = mode
    setCameraModeState(mode)
  }, [])
  const seek = useCallback(
    (value: number) => {
      const next = Math.min(mission.duration, Math.max(0, value))
      timeRef.current = next
      setTime(next)
      // Leaving the last seconds for the earlier flight frees the camera and stops the loop.
      if (next < loopWindow.start - 0.05 && loopRef.current) {
        setLoop(false)
        if (cameraModeRef.current !== 'orbit') {
          setCameraMode('orbit')
          sceneHandle.current?.resetCamera(false)
        }
      }
    },
    [mission.duration, loopWindow.start, setLoop, setCameraMode],
  )
  const interact = useCallback(() => controls.registerInteraction(), [controls])

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const capture = query.get('capture') === '1'
    setCaptureMode(capture)
    setMissionMs(referenceMissionBuildMs())
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(media.matches)
    // The opening loop plays at once; a shared moment, a capture and reduced motion hold still.
    if (!capture && !media.matches && !shared) setPlay(true)
    const sync = () => {
      setReducedMotion(media.matches)
      if (media.matches) setPlay(false)
    }
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [setPlay, shared])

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
  const landingTw = useMemo(() => minimumThrustToWeight(RETURNING_STAGE, mission.landing.mass), [mission])

  const jumpTo = useCallback(
    (id: PhaseId) => {
      const target = mission.events[id] + (id === 'liftoff' ? 0 : EVENT_LEAD)
      seek(target)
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
  const startLanding = useCallback(
    (mode: CameraMode = 'top') => {
      setLoop(true)
      timeRef.current = loopWindow.start
      setTime(loopWindow.start)
      setCameraMode(mode)
      setPlaybackSpeed(1)
      setPlay(true)
    },
    [loopWindow.start, setLoop, setCameraMode, setPlaybackSpeed, setPlay],
  )
  const chooseCamera = useCallback(
    (mode: CameraMode) => {
      if (mode !== 'orbit' && timeRef.current < loopWindow.start - 0.05) {
        // A landing shot needs the landing: go to the last seconds.
        setLoop(true)
        timeRef.current = loopWindow.start
        setTime(loopWindow.start)
      }
      setCameraMode(mode)
    },
    [loopWindow.start, setLoop, setCameraMode],
  )
  const onGuideStep = useCallback(
    (id: PhaseId) => {
      if (id === 'landingBurn' || id === 'legs' || id === 'touchdown') {
        setLoop(true)
        setCameraMode(id === 'touchdown' ? 'deck' : id === 'legs' ? 'legs' : 'top')
        seek(id === 'landingBurn' ? loopWindow.start : mission.events[id] - (id === 'legs' ? 2 : 4))
      } else {
        jumpTo(id)
        setCameraMode('orbit')
        sceneHandle.current?.resetCamera(false)
      }
      setPlaybackSpeed(1)
      setPlay(true)
    },
    [jumpTo, seek, setLoop, setCameraMode, setPlay, setPlaybackSpeed, loopWindow.start, mission],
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
        const dir = event.key === 'ArrowRight' ? 1 : -1
        if (loopRef.current) seek(Math.min(loopWindow.end, Math.max(loopWindow.start, timeRef.current + dir)))
        else jumpBy(dir)
      } else if (event.key >= '1' && event.key <= '5') {
        event.preventDefault()
        interact()
        chooseCamera(CAMERA_MODES[Number(event.key) - 1])
      } else if (event.key === 'r' || event.key === 'R' || event.key === 'Home') {
        event.preventDefault()
        interact()
        startLanding('top')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact, jumpBy, seek, setPlay, chooseCamera, startLanding, loopWindow])

  const phaseLabel = tx(PHASE_COPY[phase].label)
  useShareableState({
    state: { t: Math.round(time * 10) / 10, ph: phase, cam: cameraMode, loop: looping ? 1 : 0 },
    summary: `${tx('火箭回收')} · ${phaseLabel} · ${missionClock(time)}`,
  })

  const height = heightReadout(sample.altitude)
  const descent = Math.max(0, -sample.verticalSpeed)
  const throttle = sample.engines > 0 ? thrustPercent(sample.throttle, sample.altitude) : 0
  const toTouchdown = mission.events.touchdown - time
  const landingPhase = phase === 'landingBurn' || phase === 'legs' || phase === 'touchdown'
  const scope = looping ? loopWindow : { start: 0, end: mission.duration }
  const span = scope.end - scope.start
  const at = (t: number) => `${(((t - scope.start) / span) * 100).toFixed(3)}%`
  const marks: Array<{ id: string; time: number; label: string }> = looping
    ? [
        { id: 'legs', time: mission.events.legs, label: tx('落腿') },
        { id: 'touchdown', time: mission.events.touchdown, label: tx('着陆') },
      ]
    : PHASE_IDS.map((id) => ({ id, time: mission.events[id], label: tx(PHASE_COPY[id].label) }))

  return (
    <div
      ref={rootRef}
      className={`rl-world ${captureMode ? 'is-capture' : ''} ${guideActive ? 'is-guided' : ''} ${looping ? 'is-landing' : 'is-flight'}`}
      role="region"
      aria-label={label}
      data-phase={phase}
      data-time={time.toFixed(1)}
      data-camera={cameraMode}
      data-ready={atmosphereMs !== null}
      data-atmosphere-ms={atmosphereMs === null ? '' : Math.round(atmosphereMs)}
      data-mission-ms={missionMs === null ? '' : Math.round(missionMs)}
      data-first-frame-ms={firstFrameMs === null ? '' : Math.round(firstFrameMs)}
      onPointerDown={interact}
      onWheel={interact}
    >
      <SceneBoundary message={tx('三维画面未能启动，请重新载入或开启浏览器硬件加速。')}>
        <FlightScene
          mission={mission}
          timeRef={timeRef}
          playingRef={playingRef}
          speedRef={speedRef}
          loopRef={loopRef}
          cameraModeRef={cameraModeRef}
          reducedMotion={reducedMotion}
          handle={sceneHandle}
          onInteract={interact}
          onTakeCamera={() => setCameraMode('orbit')}
          onEnded={() => setPlay(false)}
          onAtmosphereReady={setAtmosphereMs}
          onFirstFrame={() => setFirstFrameMs(performance.now())}
        />
      </SceneBoundary>
      <RocketGuide onStep={onGuideStep} />

      <header className="rl-heading" aria-live="polite">
        <span className="rl-kicker">
          {tx('火箭回收')} · {missionClock(time)}
          {landingPhase && toTouchdown > 0 ? ` · ${tx('距触地')} ${toTouchdown.toFixed(1)} s` : ''}
        </span>
        <h2>{phaseLabel}</h2>
        <p>{tx(PHASE_COPY[phase].line)}</p>
      </header>

      <section className="rl-readouts" aria-label={tx('飞行读数')}>
        <dl>
          <div data-readout="alt">
            <dt>{tx('高度')}</dt>
            <dd>
              {height.value}
              <small>{height.unit}</small>
            </dd>
          </div>
          <div data-readout="descent">
            <dt>{tx('下降')}</dt>
            <dd>
              {descent < 100 ? descent.toFixed(1) : thousands(descent)}
              <small>m/s</small>
            </dd>
          </div>
          <div data-readout="throttle">
            <dt>{tx('油门')}</dt>
            <dd>
              {sample.engines > 0 ? Math.round(throttle) : '—'}
              <small>{sample.engines > 0 ? '%' : ''}</small>
            </dd>
          </div>
          <div data-readout="speed" className="rl-extra">
            <dt>{tx('速度')}</dt>
            <dd>
              {thousands(sample.speed)}
              <small>m/s</small>
            </dd>
          </div>
          <div data-readout="engines" className="rl-extra">
            <dt>{tx('发动机')}</dt>
            <dd>{`${sample.engines}/9`}</dd>
          </div>
          <div data-readout="prop" className="rl-extra">
            <dt>{tx('一级推进剂')}</dt>
            <dd>
              {fixed(sample.propellant / 1000, 1)}
              <small>t</small>
            </dd>
          </div>
        </dl>
        {landingPhase ? (
          <p className="rl-callout">
            {tx('最小推力推重比')} <strong>{fixed(landingTw, 1)}</strong> &gt; 1：{tx('它悬停不了')}
          </p>
        ) : null}
      </section>

      <section className="rl-dock" aria-label={tx('飞行时间轴')}>
        <div className="rl-dock-row">
          <button
            type="button"
            className="rl-play"
            aria-pressed={playing}
            aria-label={playing ? tx('暂停') : tx('播放')}
            onClick={() => {
              interact()
              if (!playing && !looping && timeRef.current >= mission.duration - 0.05) seek(0)
              setPlay(!playing)
            }}
          >
            <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
          </button>
          <span className="rl-clock">{missionClock(time)}</span>
          <div className="rl-track">
            <div className="rl-track-rail" aria-hidden="true">
              {looping ? null : (
                <i className="rl-loop-span" style={{ left: at(loopWindow.start), width: `${((loopWindow.end - loopWindow.start) / span) * 100}%` }} />
              )}
              <i className="rl-progress" style={{ width: at(Math.min(scope.end, Math.max(scope.start, time))) }} />
            </div>
            <input
              type="range"
              min={scope.start}
              max={scope.end}
              step={0.1}
              value={Math.min(scope.end, Math.max(scope.start, time))}
              aria-label={tx('飞行时间')}
              aria-valuetext={`${missionClock(time)} · ${phaseLabel}`}
              onChange={(event) => {
                interact()
                seek(Number(event.target.value))
              }}
            />
            <ol className="rl-marks">
              {marks.map((mark) => (
                <li key={mark.id} style={{ left: at(mark.time) }}>
                  <button
                    type="button"
                    data-phase={mark.id}
                    aria-current={mark.id === phase ? 'step' : undefined}
                    onClick={() => {
                      interact()
                      if (looping) seek(mark.time - (mark.id === 'touchdown' ? 0.05 : 0))
                      else jumpTo(mark.id as PhaseId)
                    }}
                  >
                    <span>{mark.label}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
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
                {value === 0.25 ? '¼×' : `${value}×`}
              </button>
            ))}
          </div>
        </div>
        <div className="rl-dock-row rl-dock-sub">
          <div className="rl-cams" role="group" aria-label={tx('机位')}>
            {CAMERA_MODES.map((mode, index) => (
              <button
                key={mode}
                type="button"
                aria-pressed={cameraMode === mode}
                title={`${index + 1}`}
                onClick={() => {
                  interact()
                  chooseCamera(mode)
                }}
              >
                {tx(SHOT_LABELS[mode])}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="rl-scope"
            onClick={() => {
              interact()
              if (looping) {
                setLoop(false)
              } else startLanding(cameraMode === 'orbit' ? 'top' : cameraMode)
            }}
          >
            {looping ? tx('看整个飞行') : tx('回到最后 20 秒')}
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
      </section>

      <button
        type="button"
        className={`rl-ignite ${sample.engines > 0 ? 'is-lit' : ''}`}
        aria-label={tx('从点火开始看着陆')}
        onClick={() => {
          interact()
          setLoop(true)
          setCameraMode(cameraMode === 'orbit' ? 'top' : cameraMode)
          seek(mission.events.landingBurn + 0.05)
          setPlaybackSpeed(1)
          setPlay(true)
        }}
      >
        <strong>{sample.engines > 0 ? `${Math.round(throttle)}%` : tx('点火')}</strong>
        <small>{sample.engines > 0 ? tx('油门') : tx('着陆点火')}</small>
      </button>

      <p className="rl-disclaimer">{tx('教学模型 · 按公开尺寸自建 · 不是厂商图纸 · 无厂商标志')}</p>
      <p className="rl-note">{tx('飞行剖面、腿展开时刻和羽流形状为示意')}</p>

      {atmosphereMs === null ? (
        <div className="rl-status" role="status">
          {tx('正在计算大气')}
        </div>
      ) : null}
    </div>
  )
}
