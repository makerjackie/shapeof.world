import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'

import { encodeShareState, withShareState, type ShareState } from '~/lib/share-state'
import { isWorldPaused } from '~/lib/world-playback'

import { missionClock } from './format'
import { guidanceThrottle, simulateIgnition } from './landing-burn'
import type { Mission } from './mission'
import { FlightPicture, showReference } from './play-display'
import {
  clampPercent,
  decodeThrottle,
  DEFAULT_PLAY_SPEED,
  encodeThrottleWithin,
  heldMoment,
  LEVEL2_START_PERCENT,
  percentToThrottle,
  PilotRun,
  pilotSetup,
  PLAY_MAX,
  PLAY_SPEEDS,
  replay,
  summarize,
  windowInGame,
  type PilotLevel,
  type PilotSetup,
  type PilotSummary,
  type ThrottleStep,
} from './play-mode'
import { newPilotReadouts, writePilotReadouts, writePilotThrottle, type PilotReadoutRefs, type PilotUi } from './PilotPanel'
import type { ChartAttempt } from './PilotChart'
import type { CameraMode } from './shots'
import { STAGE1 } from './vehicle-spec'

/**
 * What a link can carry about an attempt (`pl`, `ig`, `th0`…, `res`, `ap`); `atOutcome` (the
 * classroom card) opens it paused where it stops or touches down rather than at its end.
 */
export type PilotLink = {
  level: PilotLevel
  ignition: number | null
  throttle: Array<ThrottleStep>
  result: boolean
  mine: boolean
  atOutcome?: boolean
  /** The throttle steps were thinned to fit the link: the replay is close, not exact. */
  approximate?: boolean
}

const THROTTLE_KEYS = 8
const THROTTLE_CHUNK = 60
/** A held ↑ or ↓ moves the throttle a percent this often, s of game time (two integrator steps). */
const HOLD_STEP = 0.04
/** The result card opens this long after the outcome, s of game time (the touchdown is seen first). */
const RESULT_DELAY = 1.2

export function readPilotLink(incoming: Record<string, string>): PilotLink | null {
  const level = Number(incoming.pl)
  if (level !== 1 && level !== 2 && level !== 3) return null
  const raw = incoming.ig === undefined ? NaN : Number(incoming.ig)
  const ignition = Number.isFinite(raw) && raw >= 0 && raw < PLAY_MAX ? Math.round(raw * 1000) / 1000 : null
  let text = ''
  for (let i = 0; i < THROTTLE_KEYS; i++) text += incoming[`th${i}`] ?? ''
  return {
    level,
    ignition,
    throttle: level === 2 ? decodeThrottle(text) : [],
    result: incoming.res === '1',
    mine: incoming.ap === '1',
    approximate: incoming.ax === '1',
  }
}

type Restore = { time: number; camera: CameraMode; autoCut: boolean; loop: boolean; speed: number; playing: boolean }

type Session = {
  setup: PilotSetup
  run: PilotRun
  level: PilotLevel
  clock: number
  /** performance.now() at the last frame. */
  last: number
  speed: number
  paused: boolean
  percent: number
  hold: -1 | 0 | 1
  holdFrom: number
  holdCount: number
  resultShown: boolean
  predictAt: number
  autopilotFrom: { at: number; mine: boolean } | null
  /** Opened from a link whose throttle record was thinned to fit. */
  approximate: boolean
  /** The last finished attempt of each level, for the charts. */
  previous: Partial<Record<PilotLevel, PilotRun>>
  restore: Restore
}

export type PilotHost = {
  mission: Mission
  display: Mission
  timeRef: RefObject<number>
  speedRef: RefObject<number>
  cameraModeRef: RefObject<CameraMode>
  rootRef: RefObject<HTMLElement | null>
  reducedMotion: boolean
  /** The scene is live (its first finished frame is up). */
  live: boolean
  link: PilotLink | null
  /** Translations for the loop. */
  labels: { down: string; up: string; still: string; stop: string; hit: string; dry: string; land: string }
  takeView: () => Restore
  /** Hand the picture to the game: loop on, automatic cuts off, this camera, clock frozen (the game runs it). */
  giveView: (camera: CameraMode) => void
  restoreView: (view: Restore) => void
  applyCamera: (mode: CameraMode) => void
  /** Close the world's own layers (panels, the classroom card, the tour) before the game starts. */
  clearLayers: () => void
  interact: () => void
}

export function usePilot(host: PilotHost) {
  const [ui, setUi] = useState<PilotUi | null>(null)
  const [copied, setCopied] = useState(false)
  const session = useRef<Session | null>(null)
  const readouts = useRef<PilotReadoutRefs>(newPilotReadouts())
  const hostRef = useRef(host)
  hostRef.current = host
  const picture = useMemo(() => new FlightPicture(host.mission), [host.mission])

  const publish = useCallback((patch: Partial<PilotUi>) => setUi((current) => (current ? { ...current, ...patch } : current)), [])

  /** The game clock now, between frames (a press lands where it was made, not at the next frame). */
  const clockAt = useCallback((stamp?: number) => {
    const s = session.current
    if (!s) return 0
    if (s.paused || isWorldPaused()) return s.clock
    const now = stamp ?? performance.now()
    return Math.min(s.run.end, s.clock + Math.max(0, Math.min(0.1, (now - s.last) / 1000)) * s.speed)
  }, [])

  const start = useCallback(
    (level: PilotLevel, options: { autopilotFrom?: { at: number; mine: boolean }; link?: PilotLink } = {}) => {
      const h = hostRef.current
      const s = session.current
      if (!s) return
      // Keep the finished attempt for the comparison charts.
      if (s.run.outcome !== null) s.previous[s.run.level] = s.run
      const link = options.link
      let run: PilotRun
      let autopilotFrom: Session['autopilotFrom'] = null
      if (link) {
        run = replay(s.setup, link.level, link.ignition, link.throttle)
        if (link.level === 3) autopilotFrom = { at: run.ignition ?? s.setup.referenceIgnition, mine: link.mine }
      } else if (level === 3) {
        autopilotFrom = options.autopilotFrom ?? { at: s.setup.referenceIgnition, mine: false }
        run = new PilotRun(s.setup, 3, { autopilotFrom: autopilotFrom.at }).finish()
      } else run = new PilotRun(s.setup, level)
      picture.begin(h.display, run)
      if (link) picture.complete()
      s.run = run
      s.level = run.level
      s.autopilotFrom = autopilotFrom
      s.approximate = Boolean(link?.approximate)
      s.percent = LEVEL2_START_PERCENT
      s.hold = 0
      s.resultShown = Boolean(link?.result && run.outcome !== null)
      s.clock = link?.result && run.outcome !== null ? (link.atOutcome ? (run.outcomeTime ?? run.end) : run.end) : 0
      s.last = performance.now()
      // A shared attempt and reduced motion wait for a press; otherwise the fall starts at once.
      s.paused = Boolean(link) || h.reducedMotion
      h.timeRef.current = s.clock
      picture.update(s.clock)
      setCopied(false)
      setUi((current) => ({
        level: run.level,
        attempt: (current?.attempt ?? 0) + 1,
        lit: run.ignition !== null,
        outcome: s.resultShown ? run.outcome : null,
        result: s.resultShown,
        speed: s.speed,
        paused: s.paused,
        percent: link?.level === 2 ? (link.throttle[link.throttle.length - 1]?.percent ?? LEVEL2_START_PERCENT) : LEVEL2_START_PERCENT,
        bestKnown: current?.bestKnown ?? false,
      }))
    },
    [picture],
  )

  const enter = useCallback(
    (level: PilotLevel, link?: PilotLink) => {
      const h = hostRef.current
      h.interact()
      if (!session.current) {
        h.clearLayers()
        const restore = h.takeView()
        // The far camera (a boat 2.6 km off) follows the stage all the way down and ends on the
        // stage, the droneship and the deck between them: what the outcome needs to show.
        h.giveView('phone')
        session.current = {
          setup: pilotSetup(h.mission),
          run: new PilotRun(pilotSetup(h.mission), level),
          level,
          clock: 0,
          last: performance.now(),
          speed: DEFAULT_PLAY_SPEED,
          paused: false,
          percent: LEVEL2_START_PERCENT,
          hold: 0,
          holdFrom: 0,
          holdCount: 0,
          resultShown: false,
          predictAt: 0,
          autopilotFrom: null,
          approximate: false,
          previous: {},
          restore,
        }
        // The result card draws the ignition window: about 30 ms on a laptop, four times that on
        // a slow phone, then cached. Work it out now, while the stage changes anyway, rather than
        // in the frame the card opens.
        windowInGame(session.current.setup)
      }
      start(level, { link })
    },
    [start],
  )

  const exit = useCallback(() => {
    const h = hostRef.current
    const s = session.current
    if (!s) return
    session.current = null
    showReference(h.display, h.mission)
    h.restoreView(s.restore)
    setUi(null)
  }, [])

  const ignite = useCallback(
    (stamp?: number) => {
      const s = session.current
      if (!s || s.run.level === 3) return
      hostRef.current.interact()
      if (s.paused) {
        // A press while paused starts the clock instead (reduced motion, shared attempts).
        s.paused = false
        s.last = performance.now()
        publish({ paused: false })
        return
      }
      const t = clockAt(stamp)
      if (!s.run.ignite(t, s.percent)) return
      if (s.run.level === 1) s.run.finish()
      publish({ lit: true })
    },
    [clockAt, publish],
  )

  const setPercent = useCallback(
    (value: number) => {
      const s = session.current
      if (!s || s.run.level !== 2 || s.run.outcome !== null) return
      const percent = clampPercent(value)
      if (percent === s.percent) return
      s.percent = percent
      if (s.run.ignition !== null) s.run.setThrottle(clockAt(), percent)
      writePilotThrottle(readouts.current, percent)
      publish({ percent })
    },
    [clockAt, publish],
  )

  const setSpeed = useCallback(
    (speed: number) => {
      const s = session.current
      if (!s) return
      s.speed = speed
      publish({ speed })
    },
    [publish],
  )

  const togglePause = useCallback(() => {
    const s = session.current
    if (!s) return
    hostRef.current.interact()
    s.clock = clockAt()
    s.paused = !s.paused
    s.last = performance.now()
    publish({ paused: s.paused })
  }, [clockAt, publish])

  const restart = useCallback(() => {
    const s = session.current
    if (!s) return
    hostRef.current.interact()
    start(s.level === 3 && s.autopilotFrom?.mine ? 3 : s.level, s.level === 3 ? { autopilotFrom: s.autopilotFrom ?? undefined } : {})
  }, [start])

  const chooseLevel = useCallback((level: PilotLevel) => start(level), [start])
  const next = useCallback(() => {
    const s = session.current
    if (s && s.level < 3) start((s.level + 1) as PilotLevel)
  }, [start])
  const autopilot = useCallback(() => start(3), [start])
  const takeOver = useCallback(() => {
    const s = session.current
    const mine = s?.run.ignition ?? null
    if (s && mine !== null && s.level !== 3) start(3, { autopilotFrom: { at: mine, mine: true } })
  }, [start])
  const closeResult = useCallback(() => publish({ result: false }), [publish])

  const shareState = useCallback((): ShareState | null => {
    const s = session.current
    if (!s) return null
    const state: ShareState = { pl: s.run.level, cam: hostRef.current.cameraModeRef.current }
    if (s.run.level === 3) {
      if (s.autopilotFrom?.mine) {
        state.ig = s.autopilotFrom.at
        state.ap = 1
      }
    } else if (s.run.ignition !== null) state.ig = s.run.ignition
    if (s.run.level === 2 && s.run.ignition !== null) {
      // Up to eight keys of 60 characters (the whole link stays under the 600 the shell allows).
      const { text, exact } = encodeThrottleWithin(s.run.throttleSteps, THROTTLE_KEYS * THROTTLE_CHUNK)
      for (let i = 0; i < THROTTLE_KEYS && i * THROTTLE_CHUNK < text.length; i++) state[`th${i}`] = text.slice(i * THROTTLE_CHUNK, (i + 1) * THROTTLE_CHUNK)
      if (!exact) state.ax = 1
    }
    if (s.run.outcome !== null && s.resultShown) state.res = 1
    return state
  }, [])

  const copyLink = useCallback(() => {
    const state = shareState()
    if (!state) return
    const url = withShareState(window.location.href, encodeShareState(state))
    void navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => setCopied(false),
    )
  }, [shareState])

  // A shared attempt opens once the scene is up (the picture must start from the reference).
  const linked = useRef(false)
  useEffect(() => {
    if (linked.current || !host.live || !host.link) return
    linked.current = true
    enter(host.link.level, host.link)
  }, [host.live, host.link, enter])

  // The game clock, the picture and the readouts: one requestAnimationFrame loop while playing.
  const active = ui !== null
  useEffect(() => {
    if (!active) return
    let frame = 0
    const tick = (now: number) => {
      const s = session.current
      const h = hostRef.current
      if (s) {
        const real = Math.max(0, Math.min(0.1, (now - s.last) / 1000))
        s.last = now
        const run = s.run
        if (!s.paused && !isWorldPaused()) {
          const t = Math.min(run.end, s.clock + real * s.speed)
          // A held ↑ / ↓ moves the throttle a percent every HOLD_STEP of game time.
          if (s.hold !== 0 && run.level === 2 && run.ignition !== null && run.outcome === null) {
            const due = Math.floor((t - s.holdFrom) / HOLD_STEP)
            while (s.holdCount < due && run.outcome === null) {
              s.holdCount++
              s.percent = clampPercent(s.percent + s.hold)
              run.setThrottle(s.holdFrom + s.holdCount * HOLD_STEP, s.percent)
            }
          }
          s.clock = t
        }
        picture.update(s.clock)
        h.timeRef.current = s.clock
        h.speedRef.current = 0
        const point = run.pointAt(s.clock)
        writePilotReadouts(readouts.current, point, h.labels, missionClock(s.setup.start + s.clock))
        writePilotThrottle(
          readouts.current,
          s.resultShown
            ? null
            : run.level === 2
              ? // A replayed attempt shows its own throttle; a live one shows the setting at once.
                run.outcome !== null && point.firing
                ? point.throttle * 100
                : s.percent
              : point.firing
                ? point.throttle * 100
                : run.level === 1 && run.ignition === null
                  ? s.setup.heldThrottle * 100
                  : null,
        )
        // Level 2 after the press: where the current setting would take it.
        const predictor = readouts.current.predictor
        if (predictor) {
          if (run.level === 2 && run.ignition !== null && run.outcome === null && point.firing) {
            if (now - s.predictAt > 200) {
              s.predictAt = now
              const state = { h: point.h, v: point.v, m: point.m }
              const result = simulateIgnition(state, state.h, { ...s.setup.burn, throttle: percentToThrottle(s.percent), dt: 0.05 })
              const empty = result.finalMass <= STAGE1.dryMass + 1
              const text =
                empty && result.outcome !== 'climb'
                  ? h.labels.dry
                  : result.outcome === 'climb'
                    ? h.labels.stop.replace('{h}', Math.round(result.stopAltitude).toString())
                    : result.outcome === 'crash'
                      ? h.labels.hit.replace('{v}', Math.round(result.impactSpeed).toString())
                      : h.labels.land
              predictor.textContent = text
              predictor.dataset.tone = empty || result.outcome === 'crash' ? 'late' : result.outcome === 'climb' ? 'early' : 'ok'
            }
          } else if (predictor.textContent) {
            predictor.textContent = ''
            delete predictor.dataset.tone
          }
        }
        if (run.outcome !== null && !s.resultShown && s.clock >= Math.min(run.end, (run.outcomeTime ?? 0) + RESULT_DELAY)) {
          s.resultShown = true
          publish({ outcome: run.outcome, result: true, bestKnown: true })
        }
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [active, picture, publish])

  // `?rlpilot` (development and screenshots, not in links): window.__rlPilot moves the game clock.
  useEffect(() => {
    if (!active || !new URLSearchParams(window.location.search).has('rlpilot')) return
    const handle = {
      seek: (t: number) => {
        const s = session.current
        if (!s) return
        s.clock = Math.max(0, Math.min(s.run.end, t))
        s.paused = true
        publish({ paused: true })
      },
      state: () => {
        const s = session.current
        return (
          s && {
            clock: s.clock,
            level: s.level,
            ignition: s.run.ignition,
            outcome: s.run.outcome,
            outcomeTime: s.run.outcomeTime,
            touchdown: s.run.touchdown,
            stop: s.run.stop,
            end: s.run.end,
            percent: s.percent,
            paused: s.paused,
          }
        )
      },
      ignite: (t: number) => {
        const s = session.current
        if (s && s.run.ignite(t, s.percent)) {
          if (s.run.level === 1) s.run.finish()
          publish({ lit: true })
        }
      },
      percent: (value: number) => setPercent(value),
      /** The link the copy button would give (to test that it restores the attempt). */
      link: () => {
        const state = shareState()
        return state ? withShareState(window.location.href, encodeShareState(state)) : null
      },
      play: () => {
        const s = session.current
        if (!s) return
        s.paused = false
        s.last = performance.now()
        publish({ paused: false })
      },
      /** A steady hand for screenshots: every frame, the guidance's setting to the nearest percent. */
      bot: () => {
        const tick = () => {
          const s = session.current
          if (!s || s.run.level !== 2 || s.run.outcome !== null) return
          if (s.run.ignition !== null) {
            const p = s.run.pointAt(s.clock)
            setPercent(Math.round(guidanceThrottle({ h: p.h, v: p.v, m: p.m }, s.setup.burn) * 100))
          }
          window.requestAnimationFrame(tick)
        }
        tick()
      },
    }
    ;(window as unknown as { __rlPilot?: typeof handle }).__rlPilot = handle
    return () => {
      delete (window as unknown as { __rlPilot?: typeof handle }).__rlPilot
    }
  }, [active, publish, setPercent, shareState])

  // Keys while playing: capture phase, ahead of the world's other keys and the shell's.
  useEffect(() => {
    if (!active) return
    const owns = (event: KeyboardEvent) => {
      const root = hostRef.current.rootRef.current
      if (!root || event.altKey || event.ctrlKey || event.metaKey) return false
      if (root.closest('[inert], [data-panel-open="true"]')) return false
      const target = event.target instanceof Element ? event.target : null
      if (target && target !== document.body && !root.contains(target)) return false
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return false
      return true
    }
    const onDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !owns(event)) return
      const s = session.current
      if (!s) return
      const key = event.key
      let handled = true
      if (key === ' ' || key === 'Spacebar') {
        if (!event.repeat) {
          if (s.run.outcome !== null && s.resultShown) restart()
          else ignite(event.timeStamp)
        }
      } else if (key === 'ArrowUp' || key === 'ArrowDown') {
        if (s.run.level === 2 && !event.repeat) {
          const direction = key === 'ArrowUp' ? 1 : -1
          setPercent(s.percent + direction)
          s.hold = direction
          s.holdFrom = clockAt(event.timeStamp)
          s.holdCount = 0
        }
      } else if (key === 'PageUp' || key === 'PageDown') {
        if (s.run.level === 2) setPercent(s.percent + (key === 'PageUp' ? 10 : -10))
      } else if (key === 'r' || key === 'R') restart()
      else if (key === 'p' || key === 'P') togglePause()
      else if (key === 'Escape') exit()
      else if (key >= '1' && key <= '5') {
        const modes: ReadonlyArray<CameraMode> = ['top', 'legs', 'deck', 'phone', 'orbit']
        hostRef.current.applyCamera(modes[Number(key) - 1])
      } else handled = false
      if (handled) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    const onUp = (event: KeyboardEvent) => {
      const s = session.current
      if (s && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) s.hold = 0
    }
    const onBlur = () => {
      if (session.current) session.current.hold = 0
    }
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [active, clockAt, exit, ignite, restart, setPercent, togglePause])

  const s = session.current
  const summary: PilotSummary | null = useMemo(
    () => (ui?.result && s && s.run.outcome !== null ? summarize(s.run) : null),
    // A new attempt or a new result is a new summary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ui?.result, ui?.attempt, ui?.outcome],
  )
  const attempts: Array<ChartAttempt> = []
  if (s && ui?.result) {
    attempts.push({ run: s.run, tone: s.run.level === 3 ? 'auto' : 'you' })
    if (s.run.level === 3) {
      const mine = s.previous[2] ?? s.previous[1]
      if (mine) attempts.unshift({ run: mine, tone: 'you' })
    } else if (s.run.level === 2 && s.previous[1]) attempts.unshift({ run: s.previous[1], tone: 'other' })
  }

  return {
    ui,
    active,
    session,
    readouts,
    summary,
    attempts,
    copied,
    best: ui?.level === 1 && ui.bestKnown && s ? (heldMoment(s.setup).altitude / 1000).toFixed(2) : null,
    canIgnite: Boolean(s && ui && !ui.lit && ui.outcome === null && ui.level !== 3),
    enter,
    exit,
    ignite,
    setPercent,
    setSpeed,
    togglePause,
    restart,
    chooseLevel,
    next,
    autopilot,
    takeOver,
    closeResult,
    copyLink,
    shareState,
    speeds: PLAY_SPEEDS,
  }
}
