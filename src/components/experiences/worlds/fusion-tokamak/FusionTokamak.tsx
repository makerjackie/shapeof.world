import { Component, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'

import { SCENE_COPY, UI } from './copy'
import { degrees, duration, factor, length, speed } from './format'
import { FusionScene, type SceneHandle, type SceneStats } from './Scene'
import {
  PITCH_RANGE,
  SCENE_IDS,
  TIME_SCALE,
  helixTheory,
  mirrorTheory,
  tokamakTheory,
  torusTheory,
  type SceneId,
} from './scenes'
import './styles/fusion-tokamak.css'

class SceneBoundary extends Component<{ children: ReactNode; message: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <div className="ft-error">{this.props.message}</div> : this.props.children
  }
}

type Readout = { key: string; label: string; value: string }

export function FusionTokamak({ controls, label }: { controls: ExperienceControls; label?: string }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [scene, setScene] = useState<SceneId>(() => readOption(incoming, 'sc', SCENE_IDS, 'helix'))
  const [pitches, setPitches] = useState<Record<SceneId, number>>(() => {
    const initial = Object.fromEntries(SCENE_IDS.map((id) => [id, PITCH_RANGE[id].initial])) as Record<SceneId, number>
    const shared = readOption(incoming, 'sc', SCENE_IDS, 'helix')
    const range = PITCH_RANGE[shared]
    initial[shared] = readNumber(incoming, 'p', range.initial, { min: range.min, max: range.max })
    return initial
  })
  const pitch = pitches[scene]
  const [playing, setPlaying] = useState(true)
  const playingRef = useRef(true)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [captureMode, setCaptureMode] = useState(false)
  const [stats, setStats] = useState<SceneStats>({ simTime: 0, statuses: [], ready: false })
  const statsRef = useRef<SceneStats>({ simTime: 0, statuses: [], ready: false })
  const sceneHandle = useRef<SceneHandle | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const interact = useCallback(() => controls.registerInteraction(), [controls])

  const setPlay = useCallback((value: boolean) => {
    playingRef.current = value
    setPlaying(value)
  }, [])

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    setCaptureMode(query.get('capture') === '1')
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      setReducedMotion(media.matches)
      if (media.matches) setPlay(false)
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [setPlay])

  // The canvas owns the simulation; the panel samples it four times a second.
  useEffect(() => {
    const id = window.setInterval(() => setStats({ ...statsRef.current, statuses: [...statsRef.current.statuses] }), 250)
    return () => window.clearInterval(id)
  }, [])

  const chooseScene = useCallback(
    (next: SceneId) => {
      interact()
      setScene(next)
    },
    [interact],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const stage = rootRef.current?.closest('.experience-stage') ?? rootRef.current
      if (!ownsExperienceStageInput(stage, event)) return
      const index = ['1', '2', '3', '4'].indexOf(event.key)
      if (index >= 0) {
        event.preventDefault()
        chooseScene(SCENE_IDS[index])
      } else if (event.key === ' ') {
        event.preventDefault()
        interact()
        setPlay(!playingRef.current)
      } else if (event.key === 'r' || event.key === 'R' || event.key === 'Home') {
        event.preventDefault()
        interact()
        sceneHandle.current?.resetCamera()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [chooseScene, interact, setPlay])

  const copy = SCENE_COPY[scene]
  useShareableState({
    state: { sc: scene, p: pitch },
    summary: `${tx(UI.title)} · ${tx(copy.label)}`,
  })

  const range = PITCH_RANGE[scene]
  const statusText = (status: string | undefined) =>
    status === 'escaped' ? tx(UI.escaped) : status === 'wall' ? tx(UI.wall) : status === 'running' ? tx(UI.inside) : '—'

  const readouts: Array<Readout> = []
  if (scene === 'helix') {
    const t = helixTheory(pitch)
    readouts.push(
      { key: 'speed', label: tx(UI.speed), value: speed(t.speed) },
      { key: 'B', label: tx(UI.field), value: `${t.B} T` },
      { key: 'radius', label: tx(UI.radius), value: length(t.radius) },
      { key: 'period', label: tx(UI.period), value: duration(t.period) },
      { key: 'pitch', label: tx(UI.pitchLength), value: length(t.pitchLength) },
    )
  } else if (scene === 'mirror') {
    const t = mirrorTheory(pitch)
    readouts.push(
      { key: 'ratio', label: tx(UI.mirrorRatio), value: String(t.mirrorRatio) },
      { key: 'cone', label: tx(UI.lossCone), value: degrees(t.cone) },
      { key: 'verdict', label: tx(UI.verdict), value: tx(t.leaks ? UI.leaks : UI.reflects) },
      { key: 'status', label: tx(UI.status), value: statusText(stats.statuses[0]) },
    )
  } else if (scene === 'torus') {
    const t = torusTheory()
    readouts.push(
      { key: 'ion', label: tx(UI.ionDrift), value: speed(t.ion) },
      { key: 'electron', label: tx(UI.electronDrift), value: speed(Math.abs(t.electron)) },
      { key: 'status', label: `${tx(UI.ion)} · ${tx(UI.status)}`, value: statusText(stats.statuses[0]) },
    )
  } else {
    const t = tokamakTheory(pitch)
    readouts.push(
      { key: 'q', label: tx(UI.safetyFactor), value: t.q.toFixed(2) },
      { key: 'boundary', label: tx(UI.trapBoundary), value: t.boundary.toFixed(2) },
      { key: 'orbit', label: tx(UI.orbit), value: tx(t.trapped ? UI.trapped : UI.passing) },
      ...(t.trapped
        ? [
            { key: 'width', label: tx(UI.bananaWidth), value: length(t.width) },
            { key: 'bounce', label: tx(UI.bounce), value: duration(t.bounce) },
          ]
        : []),
      { key: 'gyro', label: tx(UI.radius), value: length(t.gyroRadius) },
    )
  }
  const legend =
    scene === 'torus'
      ? [
          { key: 'ion', label: tx(UI.ion), color: '#ff9f5a' },
          { key: 'electron', label: tx(UI.electron), color: '#6cc6ff' },
        ]
      : scene === 'tokamak'
        ? [
            { key: 'alpha', label: tx(UI.alpha), color: '#ffb347' },
            { key: 'centre', label: tx(UI.centre), color: '#7ef0c6' },
          ]
        : []
  readouts.push(
    { key: 'slow', label: tx(UI.slowdown), value: `${factor(1 / TIME_SCALE[scene])}×` },
    { key: 'time', label: tx(UI.simTime), value: duration(stats.simTime) },
  )

  return (
    <div
      ref={rootRef}
      className={`ft-world ${captureMode ? 'is-capture' : ''}`}
      role="region"
      aria-label={label}
      data-scene={scene}
      data-ready={stats.ready}
      onPointerDown={interact}
      onWheel={interact}
    >
      <SceneBoundary message={tx(UI.failed)}>
        <FusionScene
          scene={scene}
          pitch={pitch}
          playingRef={playingRef}
          reducedMotion={reducedMotion}
          handle={sceneHandle}
          statsRef={statsRef}
          onInteract={interact}
        />
      </SceneBoundary>

      <section className="ft-title" aria-live="polite">
        <span className="ft-kicker">{tx(UI.title)}</span>
        <h2>{tx(copy.title)}</h2>
        <p>{tx(copy.line)}</p>
      </section>

      <div className="ft-bottom">
      <aside className="ft-panel" aria-label={tx(UI.readouts)}>
        <dl>
          {readouts.map((item) => (
            <div key={item.key} data-readout={item.key}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
        {range.max > range.min ? (
          <label className="ft-slider">
            <span>
              {tx(scene === 'tokamak' ? UI.pitchRatio : UI.angle)}
              <strong>{scene === 'tokamak' ? pitch.toFixed(2) : `${pitch.toFixed(0)}°`}</strong>
            </span>
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={range.step}
              value={pitch}
              aria-label={tx(scene === 'tokamak' ? UI.pitchRatio : UI.angle)}
              onChange={(event) => {
                interact()
                const value = Number(event.target.value)
                setPitches((current) => ({ ...current, [scene]: value }))
              }}
            />
          </label>
        ) : null}
        {legend.length > 0 ? (
          <ul className="ft-legend">
            {legend.map((item) => (
              <li key={item.key} style={{ '--ft-swatch': item.color } as CSSProperties}>
                {item.label}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="ft-note">{tx(copy.note)}</p>
      </aside>

      <nav className="ft-dock" aria-label={tx(UI.scenes)}>
        <div className="ft-tabs" role="group">
          {SCENE_IDS.map((id, index) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === scene}
              data-scene={id}
              onClick={() => chooseScene(id)}
              title={`${index + 1}`}
            >
              {tx(SCENE_COPY[id].label)}
            </button>
          ))}
        </div>
        <div className="ft-actions">
          <button
            type="button"
            aria-pressed={playing}
            onClick={() => {
              interact()
              setPlay(!playing)
            }}
          >
            {playing ? tx(UI.pause) : tx(UI.play)}
          </button>
          <button
            type="button"
            onClick={() => {
              interact()
              sceneHandle.current?.relaunch()
            }}
          >
            {tx(UI.relaunch)}
          </button>
          <button
            type="button"
            onClick={() => {
              interact()
              sceneHandle.current?.resetCamera()
            }}
          >
            {tx(UI.resetView)}
          </button>
        </div>
        <p className="ft-meta">
          <span>{tx(UI.hint)}</span>
          <span>{tx(UI.pseudo)}</span>
        </p>
      </nav>
      </div>
    </div>
  )
}
