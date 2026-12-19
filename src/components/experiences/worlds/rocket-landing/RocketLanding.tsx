import { Component, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { GUIDE_AUTOPLAY_STATE_EVENT, replayGuide } from '~/components/experiences/GuideTour'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber } from '~/lib/share-state'

import { fixed, missionClock, thousands } from './format'
import { forcesAt, PHASE_IDS, phaseAt, referenceMission, referenceMissionBuildMs, sampleMission, type PhaseId } from './mission'
import { PHASE_COPY } from './phases'
import { RocketGuide } from './RocketGuide'
import { FlightScene, type LoopWindow, type SceneHandle } from './Scene'
import { SHOT_IDS, type CameraMode } from './shots'
import './styles/rocket-landing.css'

const WORLD_ID = 'rocket-landing'
const SPEEDS = [0.25, 1, 5, 20] as const
/** Land just after an event so the engines and readouts already show the new phase. */
const EVENT_LEAD = 0.25
/** The landing loop: the last 20 s of the landing burn, then a few seconds on the deck. */
const LOOP_BEFORE = 20
const LOOP_AFTER = 4
/**
 * Where the page opens, seconds before touchdown: the low tracking shot as the legs open (wide
 * screens) or the stern camera just before touchdown (tall screens). The posters are these
 * frames, so the first picture and the loading picture are the same.
 */
const OPENING_LANDSCAPE = -5
const OPENING_PORTRAIT = -2.2
const CAMERA_MODES: ReadonlyArray<CameraMode> = [...SHOT_IDS, 'orbit']
const SHOT_LABELS: Record<CameraMode, string> = {
  top: '箭上',
  legs: '仰拍',
  deck: '船尾',
  phone: '远观',
  orbit: '自由',
}
/** Readable aliases for hand-written links (`cam:onboard` and so on). */
const CAMERA_ALIASES: Record<string, CameraMode | 'auto'> = {
  auto: 'auto',
  top: 'top',
  onboard: 'top',
  legs: 'legs',
  low: 'legs',
  deck: 'deck',
  stern: 'deck',
  phone: 'phone',
  far: 'phone',
  orbit: 'orbit',
  free: 'orbit',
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

function heightReadout(metres: number) {
  const h = Math.max(0, metres)
  if (h >= 1000) return { value: (h / 1000).toFixed(2), unit: 'km' }
  if (h >= 100) return { value: Math.round(h).toString(), unit: 'm' }
  return { value: h.toFixed(1), unit: 'm' }
}

function speedText(value: number) {
  return value < 100 ? value.toFixed(1) : thousands(value)
}

function kiloNewtons(value: number) {
  return thousands(value / 1000)
}

function isPortrait() {
  return typeof window !== 'undefined' && window.innerWidth < window.innerHeight
}

export function RocketLanding({ controls, label }: { controls: ExperienceControls; label?: string }) {
  const tx = useExperienceI18n()
  const mission = useMemo(referenceMission, [])
  const touchdown = mission.events.touchdown
  const loopWindow = useMemo<LoopWindow>(() => ({ start: touchdown - LOOP_BEFORE, end: touchdown + LOOP_AFTER }), [touchdown])
  const incoming = useIncomingShareState()
  const shared = incoming.t !== undefined
  const [openingTime] = useState(() => touchdown + (isPortrait() ? OPENING_PORTRAIT : OPENING_LANDSCAPE))
  const initialTime = readNumber(incoming, 't', openingTime, { min: 0, max: mission.duration })
  const initialLoop = readBoolean(incoming, 'loop', !shared || initialTime >= loopWindow.start - 1e-6)
  const camIn = incoming.cam ? CAMERA_ALIASES[incoming.cam] : undefined
  const inLanding = initialTime >= loopWindow.start - 1e-6
  const initialAuto = camIn === 'auto' || (!camIn && !shared)
  const initialCamera: CameraMode = camIn && camIn !== 'auto' ? camIn : inLanding ? 'legs' : 'orbit'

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
  const autoCutRef = useRef(initialAuto && initialLoop)
  const [autoCut, setAutoCutState] = useState(initialAuto && initialLoop)
  const [activeShot, setActiveShot] = useState<CameraMode>(initialCamera)
  const [captureMode, setCaptureMode] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [atmosphereMs, setAtmosphereMs] = useState<number | null>(null)
  const [guideActive, setGuideActive] = useState(false)
  const [forcesOpen, setForcesOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  // Measured on this device after mount (rendering it during hydration would mismatch the server).
  const [missionMs, setMissionMs] = useState<number | null>(null)
  // Time from navigation to the first finished frame of the scene, for load checks.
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
  const setAutoCut = useCallback((value: boolean) => {
    autoCutRef.current = value
    setAutoCutState(value)
  }, [])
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
        setAutoCut(false)
        if (cameraModeRef.current !== 'orbit') {
          setCameraMode('orbit')
          sceneHandle.current?.resetCamera(false)
        }
      }
    },
    [mission.duration, loopWindow.start, setLoop, setAutoCut, setCameraMode],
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

  // The share card shows the frame on screen, not the poster.
  const captureFrame = useCallback(() => sceneHandle.current?.capture() ?? null, [])
  useShareCapture(captureFrame)

  const sample = sampleMission(mission, time)
  const phase = phaseAt(mission, time)
  const forces = forcesAt(mission, time)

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
    (mode: CameraMode | 'auto' = 'auto') => {
      setLoop(true)
      timeRef.current = mode === 'auto' ? openingTime : loopWindow.start
      setTime(timeRef.current)
      if (mode === 'auto') setAutoCut(true)
      else {
        setAutoCut(false)
        setCameraMode(mode)
      }
      setPlaybackSpeed(1)
      setPlay(true)
    },
    [loopWindow.start, openingTime, setLoop, setAutoCut, setCameraMode, setPlaybackSpeed, setPlay],
  )
  const chooseCamera = useCallback(
    (mode: CameraMode) => {
      if (mode !== 'orbit' && timeRef.current < loopWindow.start - 0.05) {
        // A landing shot needs the landing: go to the last seconds.
        setLoop(true)
        timeRef.current = loopWindow.start
        setTime(loopWindow.start)
      }
      setAutoCut(false)
      if (mode === 'orbit' && cameraModeRef.current === 'orbit') sceneHandle.current?.resetCamera(true)
      setCameraMode(mode)
    },
    [loopWindow.start, setLoop, setAutoCut, setCameraMode],
  )
  const chooseAuto = useCallback(() => {
    if (!loopRef.current) startLanding('auto')
    else setAutoCut(true)
    if (cameraModeRef.current === 'orbit') setCameraMode('legs')
  }, [startLanding, setAutoCut, setCameraMode])
  const onGuideStep = useCallback(
    (id: PhaseId) => {
      setAutoCut(false)
      if (id === 'landingBurn' || id === 'legs' || id === 'touchdown') {
        setLoop(true)
        setCameraMode(id === 'touchdown' ? 'deck' : id === 'legs' ? 'legs' : 'phone')
        seek(id === 'landingBurn' ? loopWindow.start : mission.events[id] - (id === 'legs' ? 2 : 4))
      } else {
        jumpTo(id)
        setCameraMode('orbit')
        sceneHandle.current?.resetCamera(false)
      }
      setPlaybackSpeed(id === 'liftoff' ? 5 : 1)
      setPlay(true)
    },
    [jumpTo, seek, setLoop, setAutoCut, setCameraMode, setPlay, setPlaybackSpeed, loopWindow.start, mission],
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
        if (loopRef.current) seek(Math.min(loopWindow.end, Math.max(loopWindow.start, timeRef.current + dir * (event.shiftKey ? 5 : 1))))
        else jumpBy(dir)
      } else if (event.key >= '1' && event.key <= '5') {
        event.preventDefault()
        interact()
        chooseCamera(CAMERA_MODES[Number(event.key) - 1])
      } else if (event.key === '0' || event.key === 'a' || event.key === 'A') {
        event.preventDefault()
        interact()
        chooseAuto()
      } else if (event.key === 'r' || event.key === 'R' || event.key === 'Home') {
        event.preventDefault()
        interact()
        startLanding('auto')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact, jumpBy, seek, setPlay, chooseCamera, chooseAuto, startLanding, loopWindow])

  const phaseLabel = tx(PHASE_COPY[phase].label)
  useShareableState({
    state: { t: Math.round(time * 10) / 10, ph: phase, cam: autoCut ? 'auto' : cameraMode, loop: looping ? 1 : 0 },
    summary: `${tx('火箭回收')} · ${phaseLabel} · ${missionClock(time)}`,
  })

  const height = heightReadout(sample.altitude)
  const touchedDown = time >= touchdown
  const rising = !touchedDown && sample.verticalSpeed > 0.05
  const toTouchdown = touchdown - time
  const landingPhase = phase === 'landingBurn' || phase === 'legs' || phase === 'touchdown'
  const scope = looping ? loopWindow : { start: 0, end: mission.duration }
  const span = scope.end - scope.start
  const at = (t: number) => `${(((t - scope.start) / span) * 100).toFixed(3)}%`
  const shownShot = autoCut && looping ? activeShot : cameraMode
  const throttlePercent = sample.engines > 0 ? Math.round(sample.throttle * 100) : null

  const onRangeKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
    interact()
    const dir = event.key === 'ArrowRight' ? 1 : -1
    seek(Math.min(scope.end, Math.max(scope.start, timeRef.current + dir * (event.shiftKey ? 10 : 1))))
  }

  return (
    <div
      ref={rootRef}
      className={`rl-world ${captureMode ? 'is-capture' : ''} ${guideActive ? 'is-guided' : ''} ${looping ? 'is-landing' : 'is-flight'} ${firstFrameMs === null ? 'is-loading' : 'is-live'}`}
      role="region"
      aria-label={label}
      data-phase={phase}
      data-time={time.toFixed(1)}
      data-camera={cameraMode}
      data-shot={shownShot}
      data-auto={autoCut ? '1' : '0'}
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
          autoCutRef={autoCutRef}
          reducedMotion={reducedMotion}
          handle={sceneHandle}
          onInteract={interact}
          onTakeCamera={() => {
            setAutoCut(false)
            setCameraMode('orbit')
          }}
          onShotChange={setActiveShot}
          onEnded={() => setPlay(false)}
          onAtmosphereReady={setAtmosphereMs}
          onFirstFrame={() => setFirstFrameMs(performance.now())}
        />
      </SceneBoundary>
      {captureMode ? null : (
        <picture className="rl-poster" aria-hidden="true">
          <source media="(max-width: 720px)" srcSet="/assets/posters/mobile/rocket-landing.webp" type="image/webp" />
          <img src="/assets/posters/desktop/rocket-landing.webp" alt="" decoding="async" />
        </picture>
      )}
      <RocketGuide onStep={onGuideStep} />

      <header className="rl-heading" aria-live="polite">
        <span className="rl-kicker">
          {tx('火箭回收')} · {missionClock(time)}
          {landingPhase && toTouchdown > 0 ? ` · ${tx('距触地')} ${toTouchdown.toFixed(1)} s` : ''}
        </span>
        <h2>
          <button type="button" className="rl-title" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)}>
            {phaseLabel}
          </button>
        </h2>
        <p className={detailsOpen ? 'is-open' : ''}>{tx(PHASE_COPY[phase].line)}</p>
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
            <dt>{touchedDown ? tx('触地速度') : rising ? tx('上升') : tx('下降')}</dt>
            <dd>
              {touchedDown ? fixed(mission.landing.touchdownSink, 1) : speedText(Math.abs(sample.verticalSpeed))}
              <small>m/s</small>
            </dd>
          </div>
          <div data-readout="throttle">
            <dt>{tx('油门')}</dt>
            <dd>
              {throttlePercent === null ? '—' : throttlePercent}
              <small>{throttlePercent === null ? '' : '%'}</small>
            </dd>
          </div>
          <div data-readout="prop">
            <dt>{tx('一级推进剂')}</dt>
            <dd>
              {fixed(sample.propellant / 1000, 1)}
              <small>t</small>
            </dd>
          </div>
          <div data-readout="speed" className="rl-extra">
            <dt>{tx('水平速度')}</dt>
            <dd>
              {speedText(Math.abs(sample.horizontalSpeed))}
              <small>m/s</small>
            </dd>
          </div>
          <div data-readout="engines" className="rl-extra">
            <dt>{tx('发动机')}</dt>
            <dd>{`${sample.engines}/9`}</dd>
          </div>
        </dl>
        {landingPhase && !touchedDown ? (
          <p className="rl-callout">
            {tx('最小推力 ÷ 重力')} = <strong>{fixed(forces.minThrustToWeight, 2)}</strong> &gt; 1{tx('：它悬停不了')}
          </p>
        ) : null}
        {forcesOpen ? (
          <table className="rl-forces" aria-label={tx('受力（竖直方向）')}>
            <caption>{tx('受力（竖直方向，向上为正）')}</caption>
            <tbody>
              <tr>
                <th scope="row">{tx('质量')}</th>
                <td>
                  {fixed(forces.mass / 1000, 1)} t
                  <small>
                    {' '}
                    = {fixed(forces.dryMass / 1000, 1)} + {fixed(forces.propellant / 1000, 1)}
                  </small>
                </td>
              </tr>
              <tr>
                <th scope="row">{tx('推力')}</th>
                <td>{kiloNewtons(forces.thrustUp)} kN</td>
              </tr>
              <tr>
                <th scope="row">{tx('重力')}</th>
                <td>−{kiloNewtons(forces.weight)} kN</td>
              </tr>
              <tr>
                <th scope="row">{forces.retro ? tx('阻力（反推时只算 25%，示意）') : tx('阻力')}</th>
                <td>{kiloNewtons(forces.dragUp)} kN</td>
              </tr>
              <tr className="rl-forces-sum">
                <th scope="row">{tx('合力')}</th>
                <td>{kiloNewtons(forces.netUp)} kN</td>
              </tr>
              <tr className="rl-forces-sum">
                <th scope="row">{tx('加速度 = 合力 ÷ 质量')}</th>
                <td>{fixed(forces.accelUp, 1)} m/s²</td>
              </tr>
              <tr>
                <th scope="row">{tx('推力 ÷ 重力')}</th>
                <td>{fixed(forces.thrustToWeight, 2)}</td>
              </tr>
            </tbody>
          </table>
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
              <i className="rl-thumb" style={{ left: at(Math.min(scope.end, Math.max(scope.start, time))) }} />
              {looping
                ? null
                : PHASE_IDS.map((id) => <i key={id} className={`rl-tick ${id === phase ? 'is-current' : ''}`} style={{ left: at(mission.events[id]) }} />)}
            </div>
            <input
              type="range"
              min={scope.start}
              max={scope.end}
              step={0.1}
              value={Math.min(scope.end, Math.max(scope.start, time))}
              aria-label={tx('飞行时间')}
              aria-valuetext={`${missionClock(time)} · ${phaseLabel}`}
              onKeyDown={onRangeKey}
              onChange={(event) => {
                interact()
                seek(Number(event.target.value))
              }}
            />
            {looping ? (
              <ol className="rl-marks">
                {[
                  { id: 'legs', time: mission.events.legs, label: tx('落腿') },
                  { id: 'touchdown', time: touchdown, label: tx('着陆') },
                ].map((mark) => (
                  <li key={mark.id} style={{ left: at(mark.time) }}>
                    <button
                      type="button"
                      data-phase={mark.id}
                      aria-label={`${mark.label} · ${missionClock(mark.time)}`}
                      aria-current={mark.id === phase ? 'step' : undefined}
                      onClick={() => {
                        interact()
                        seek(mark.time - (mark.id === 'touchdown' ? 0.05 : 0))
                      }}
                    >
                      {mark.label}
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}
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
        {looping ? null : (
          <div className="rl-dock-row rl-phases" role="group" aria-label={tx('阶段')}>
            {PHASE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-current={id === phase ? 'step' : undefined}
                onClick={() => {
                  interact()
                  jumpTo(id)
                }}
              >
                {tx(PHASE_COPY[id].label)}
              </button>
            ))}
          </div>
        )}
        <div className="rl-dock-row rl-dock-sub">
          <div className="rl-cams" role="group" aria-label={tx('机位')}>
            <button
              type="button"
              className="rl-auto"
              aria-pressed={autoCut && looping}
              title={tx('自动剪辑：远观、箭上、仰拍、船尾轮流（按 0）')}
              onClick={() => {
                interact()
                chooseAuto()
              }}
            >
              {tx('自动')}
            </button>
            {CAMERA_MODES.map((mode, index) => (
              <button
                key={mode}
                type="button"
                aria-pressed={!(autoCut && looping) && cameraMode === mode}
                data-showing={shownShot === mode ? 'true' : undefined}
                title={`${index + 1}`}
                onClick={() => {
                  interact()
                  chooseCamera(mode)
                }}
              >
                {tx(SHOT_LABELS[mode])}
              </button>
            ))}
            {cameraMode === 'orbit' && !autoCut ? (
              <button
                type="button"
                className="rl-reset"
                onClick={() => {
                  interact()
                  sceneHandle.current?.resetCamera(true)
                }}
              >
                {tx('复位')}
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="rl-mobile-speed"
            aria-label={tx('倍速')}
            onClick={() => {
              interact()
              const index = SPEEDS.indexOf(speed as (typeof SPEEDS)[number])
              setPlaybackSpeed(SPEEDS[(index + 1) % SPEEDS.length])
            }}
          >
            {speed === 0.25 ? '¼×' : `${speed}×`}
          </button>
          <button
            type="button"
            className="rl-forces-toggle"
            aria-pressed={forcesOpen}
            onClick={() => {
              interact()
              setForcesOpen(!forcesOpen)
            }}
          >
            {tx('受力')}
          </button>
          <button
            type="button"
            className="rl-scope"
            onClick={() => {
              interact()
              if (looping) {
                setLoop(false)
                setAutoCut(false)
              } else startLanding('auto')
            }}
          >
            {looping ? tx('看整个飞行') : tx('回到着陆')}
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
          setAutoCut(false)
          setCameraMode(cameraMode === 'orbit' ? 'phone' : cameraMode)
          seek(mission.events.landingBurn + 0.05)
          setPlaybackSpeed(1)
          setPlay(true)
        }}
      >
        <strong>{throttlePercent === null ? tx('点火') : `${throttlePercent}%`}</strong>
        <small>{throttlePercent === null ? tx('着陆点火') : tx('油门')}</small>
      </button>

      <p className="rl-disclaimer">{tx('教学模型 · 按公开尺寸自建 · 不是厂商图纸 · 无厂商标志')}</p>
      <p className="rl-note">{tx('示意：飞行剖面、腿展开时刻、羽流和烟的形状')}</p>

      {atmosphereMs === null ? (
        <div className="rl-status" role="status">
          {tx('正在计算大气')}
        </div>
      ) : null}
    </div>
  )
}
