import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { GUIDE_AUTOPLAY_STATE_EVENT, replayGuide, setGuideAutoplay } from '~/components/experiences/GuideTour'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n/index'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'

import { ClassroomCard } from './ClassroomCard'
import { classroomQuestions, type ClassroomMoment, type ClassroomQuestion } from './classroom'
import { fixed, missionClock, signed, thousands } from './format'
import { ForcesPanel } from './ForcesPanel'
import { forceTable } from './force-panel'
import { COMPARE_OFFSETS, type CompareOffset } from './ignition-compare'
import { IgnitionCompare, type CompareView } from './IgnitionCompare'
import { forcesAt, PHASE_IDS, phaseAt, referenceMission, referenceMissionBuildMs, sampleMission, type PhaseId } from './mission'
import { PHASE_COPY } from './phases'
import { createDisplayMission } from './play-display'
import { heldMoment, pilotSetup, type PilotLevel } from './play-mode'
import { usePilotText } from './pilot-copy'
import { PilotBrief, PilotControls, PilotResult } from './PilotPanel'
import { readPilotLink, usePilot, type PilotLink } from './usePilot'
import { RocketGuide, type GuidePanel, type GuideStop } from './RocketGuide'
import { FlightScene, type LoopWindow, type SceneHandle } from './Scene'
import { cutList, OPENING, SHOT_IDS, shotAt, type CameraMode } from './shots'
import { MISSION } from './vehicle-spec'
import './styles/rocket-landing.css'

const WORLD_ID = 'rocket-landing'
const SPEEDS = [0.25, 1, 5, 20] as const
/** Land just after an event so the engines and readouts already show the new phase. */
const EVENT_LEAD = 0.25
/** The landing loop: the last 20 s of the landing burn, then a few seconds on the deck. */
const LOOP_BEFORE = 20
const LOOP_AFTER = 4
/**
 * Where the page opens, seconds before touchdown (shots.ts OPENING). The posters are that frame,
 * so the first picture and the loading picture are the same.
 */
const OPENING_LANDSCAPE = OPENING.beforeTouchdown
const OPENING_PORTRAIT = OPENING.beforeTouchdown
/**
 * The opening, counted from when the page started to load: the picture and the title alone,
 * then (at TITLE_ONLY_MS) the fewest controls (play, timeline, the main buttons) and one line
 * of hint; everything else when the user moves, taps or presses a key, once the first
 * touchdown has played, or at MINIMAL_UNTIL_MS at the latest.
 */
const TITLE_ONLY_MS = 3500
const MINIMAL_UNTIL_MS = 14000
/** The first touchdown of the opening has played this long before the rest fades in, s. */
const REVEAL_AFTER_TOUCHDOWN = 1.5
/** The hint line stays this long unless the user does something first, ms. */
const HINT_MS = 10000
/** Shared with the shell's GhostHint: once seen, the hint does not come back. */
const HINT_KEY = `oneworld.ghost.${WORLD_ID}.v1`
/** The poster fades out over this long once the live picture is ready; playback starts after it, ms. */
const POSTER_FADE_MS = 200
/** On phones, these seconds around touchdown the instruments shrink to one line (the fire and deck are there). */
const CLEAR_BEFORE = 4
const CLEAR_AFTER = 2.5
const CAMERA_MODES: ReadonlyArray<CameraMode> = [...SHOT_IDS, 'orbit']
/** The three cameras on and near the droneship frame the last seconds only. */
const SHIP_SHOTS: ReadonlySet<CameraMode> = new Set<CameraMode>(['legs', 'deck', 'phone'])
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

type IntroStage = 'title' | 'minimal' | 'full'

/**
 * Free-camera state the share link can carry (`va`, `ve`, `vd`: azimuth and elevation in
 * degrees, distance in metres). The scene handle may provide it; until it does, links keep the
 * free camera but not its exact view.
 */
type FreeView = { azimuth: number; elevation: number; distance: number }
type ViewHandle = SceneHandle & { getFreeView?: () => FreeView | null; setFreeView?: (view: FreeView) => void }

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

function isPortrait() {
  return typeof window !== 'undefined' && window.innerWidth < window.innerHeight
}

function hintSeen() {
  try {
    return window.localStorage.getItem(HINT_KEY) === 'done'
  } catch {
    return true
  }
}

function rememberHint() {
  try {
    window.localStorage.setItem(HINT_KEY, 'done')
  } catch {
    /* private mode: it may show again */
  }
}

/** Phones (portrait, or held sideways): panels sit with the instruments instead of at the side. */
const COMPACT_QUERY = '(max-width: 700px), (orientation: landscape) and (max-height: 500px)'

function useCompactLayout() {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY)
    const sync = () => setCompact(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  return compact
}

/** Marks a sideways-scrolling row whose end is out of view, for the fade and arrow hint. */
function useScrollHint<T extends HTMLElement>(...deps: Array<unknown>) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => {
      const more = element.scrollWidth - element.clientWidth - element.scrollLeft > 4
      const holder = element.parentElement
      if (holder) holder.dataset.more = more ? 'true' : 'false'
    }
    update()
    element.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    for (const child of Array.from(element.children)) observer.observe(child)
    return () => {
      element.removeEventListener('scroll', update)
      observer.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return ref
}

export function RocketLanding({ controls, label }: { controls: ExperienceControls; label?: string }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const english = locale === 'en'
  const mission = useMemo(referenceMission, [])
  // The scene draws this copy, so the game can swap a flight in without the scene rebuilding
  // anything (play-display.ts). Panels and readouts keep reading the reference flight.
  const display = useMemo(() => createDisplayMission(mission), [mission])
  const questions = useMemo(() => classroomQuestions(mission), [mission])
  const touchdown = mission.events.touchdown
  const loopWindow = useMemo<LoopWindow>(() => ({ start: touchdown - LOOP_BEFORE, end: touchdown + LOOP_AFTER }), [touchdown])
  const incoming = useIncomingShareState()
  const pilotLink = useMemo(() => readPilotLink(incoming), [incoming])
  const shared = 't' in incoming || pilotLink !== null
  const [openingTime] = useState(() => touchdown + (isPortrait() ? OPENING_PORTRAIT : OPENING_LANDSCAPE))
  const initialTime = readNumber(incoming, 't', openingTime, { min: 0, max: mission.duration })
  const initialLoop = readBoolean(incoming, 'loop', !shared || initialTime >= loopWindow.start - 1e-6)
  // Through readOption: looking the raw string up directly would find `constructor` and friends too.
  const camKey = readOption(incoming, 'cam', Object.keys(CAMERA_ALIASES), '')
  const camIn = camKey ? CAMERA_ALIASES[camKey] : undefined
  const inLanding = initialTime >= loopWindow.start - 1e-6
  const initialAuto = camIn === 'auto' || (!camIn && !shared)
  // A ship camera asked for outside the landing seconds falls back to the free camera.
  const initialCamera: CameraMode =
    camIn && camIn !== 'auto' && (inLanding || !SHIP_SHOTS.has(camIn)) ? camIn : inLanding ? 'legs' : 'orbit'
  const compareIn = readOption(incoming, 'cmp', ['none', 'w', ...COMPARE_OFFSETS.map(String)], 'none')
  const initialPanel: GuidePanel = readBoolean(incoming, 'f', false) ? 'forces' : compareIn !== 'none' ? 'compare' : 'none'
  // `cmp:w` opens the window page; `cmp:0.5/1/2` the held-throttle page with that offset.
  const initialView: CompareView = compareIn !== 'none' && compareIn !== 'w' ? 'fixed' : 'window'
  const initialOffset: CompareOffset = COMPARE_OFFSETS.find((value) => String(value) === compareIn) ?? 1
  const questionIn = readOption(incoming, 'q', questions.map((q) => String(q.id)), '')
  const initialQuestion = questions.find((q) => String(q.id) === questionIn)?.id ?? null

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
  /** The opening film is on its chase-drone shot (示意: no such drone flies at a landing). */
  const [chase, setChase] = useState(false)
  const [captureMode, setCaptureMode] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [atmosphereMs, setAtmosphereMs] = useState<number | null>(null)
  const [guideActive, setGuideActive] = useState(false)
  const [panel, setPanel] = useState<GuidePanel>(initialPanel)
  const [compareView, setCompareView] = useState<CompareView>(initialView)
  const [compareOffset, setCompareOffset] = useState<CompareOffset>(initialOffset)
  const [question, setQuestion] = useState<ClassroomQuestion['id'] | null>(initialQuestion)
  const [detailsOpen, setDetailsOpen] = useState(false)
  /** The opening: the title alone, then the fewest controls, then everything. */
  const [stage, setStage] = useState<IntroStage>(shared ? 'full' : 'title')
  const stageRef = useRef<IntroStage>(stage)
  const [hint, setHint] = useState(false)
  /** A ship camera asked for outside the landing seconds: offer the jump instead of making it. */
  const [cameraPrompt, setCameraPrompt] = useState<CameraMode | 'auto' | null>(null)
  // Measured on this device after mount (rendering it during hydration would mismatch the server).
  const [missionMs, setMissionMs] = useState<number | null>(null)
  // Time from navigation to the first finished frame of the scene, for load checks.
  const [firstFrameMs, setFirstFrameMs] = useState<number | null>(null)
  const sceneHandle = useRef<SceneHandle | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const compact = useCompactLayout()
  // The shell hands over a new `controls` object whenever it renders; read it through a ref so
  // the callbacks below (and the memoized scene) keep one identity.
  const controlsRef = useRef(controls)
  controlsRef.current = controls
  /** The game is on (usePilot): the normal keys, Esc layers and HUD updates step aside. */
  const pilotActiveRef = useRef(false)
  const autoplayRef = useRef(false)
  const tookControlRef = useRef(false)
  const hintRef = useRef(false)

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
  const showHint = useCallback((value: boolean) => {
    if (!value && hintRef.current) rememberHint()
    hintRef.current = value
    setHint(value)
  }, [])
  const seek = useCallback(
    (value: number) => {
      const next = Math.min(mission.duration, Math.max(0, value))
      timeRef.current = next
      setTime(next)
      // Leaving the last seconds for the earlier flight stops the loop; a ship camera has
      // nothing to film there, so the camera goes free (the onboard camera rides along).
      if (next < loopWindow.start - 0.05) {
        if (loopRef.current) {
          setLoop(false)
          setAutoCut(false)
        }
        if (SHIP_SHOTS.has(cameraModeRef.current)) {
          setCameraMode('orbit')
          sceneHandle.current?.resetCamera(false)
        }
      }
    },
    [mission.duration, loopWindow.start, setLoop, setAutoCut, setCameraMode],
  )
  /** Anything the user does: the whole interface is there from now on, and the hint goes. */
  const interact = useCallback(() => {
    controlsRef.current.registerInteraction()
    tookControlRef.current = true
    setStage('full')
    showHint(false)
  }, [showHint])
  /** End the tour from outside (Esc, the game) with its own exit control, after pausing autoplay. */
  const exitGuide = useCallback(() => {
    const selector = `.guide-tour[data-guide-world="${WORLD_ID}"]`
    const guide = document.querySelector<HTMLElement>(selector)
    if (!guide) return false
    if (guide.dataset.guideAutoplay === 'true') flushSync(() => setGuideAutoplay(WORLD_ID, false))
    document.querySelector<HTMLButtonElement>(`${selector} .guide-stage-exit, ${selector} .guide-close, ${selector} .guide-skip`)?.click()
    return true
  }, [])

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const capture = query.get('capture') === '1'
    setCaptureMode(capture)
    setMissionMs(referenceMissionBuildMs())
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(media.matches)
    // The opening plays from the first finished frame (the clock waits for the picture); a
    // shared moment, a capture and reduced motion hold still and show the controls at once.
    autoplayRef.current = !capture && !media.matches && !shared
    const timers: Array<number> = []
    if (!autoplayRef.current) {
      setStage('full')
      // Reduced motion still gets the one-line hint (it does not move); captures and shared
      // moments do not.
      if (!capture && !shared && !hintSeen()) showHint(true)
    } else {
      // The fewest controls come with the first frame (onFirstFrame); this is the backstop.
      const since = performance.now()
      timers.push(window.setTimeout(() => setStage('full'), Math.max(0, MINIMAL_UNTIL_MS - since)))
    }
    const sync = () => {
      setReducedMotion(media.matches)
      if (media.matches) setPlay(false)
    }
    media.addEventListener('change', sync)
    // Any key, anywhere on the page (Tab from the site header included), brings in every
    // control at once (synchronously, before the browser moves the focus), so keyboard users
    // never tab past hidden ones.
    const reveal = () => {
      if (stageRef.current !== 'full') flushSync(() => setStage('full'))
    }
    window.addEventListener('keydown', reveal, true)
    return () => {
      media.removeEventListener('change', sync)
      window.removeEventListener('keydown', reveal, true)
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [setPlay, shared, showHint])

  useEffect(() => {
    stageRef.current = stage
  }, [stage])

  // The hint line goes by itself after a while.
  useEffect(() => {
    if (!hint) return
    const id = window.setTimeout(() => showHint(false), HINT_MS)
    return () => window.clearTimeout(id)
  }, [hint, showHint])

  // The first touchdown of the opening has played: bring in the rest.
  useEffect(() => {
    if (stage === 'minimal' && time >= touchdown + REVEAL_AFTER_TOUCHDOWN && time <= touchdown + LOOP_AFTER) setStage('full')
  }, [stage, time, touchdown])

  const onTakeCamera = useCallback(() => {
    setAutoCut(false)
    setCameraMode('orbit')
  }, [setAutoCut, setCameraMode])
  // The game runs its own clock; the end of its flight is not the end of the timeline.
  const onEnded = useCallback(() => {
    if (!pilotActiveRef.current) setPlay(false)
  }, [setPlay])
  const cuts = useMemo(() => cutList(MISSION.legsLead), [])
  // The scene names the public camera for each film shot ("远观" for the chase drone): tell the
  // chase apart from the cut list itself, at the moment the scene cuts.
  const onShotChange = useCallback(
    (shot: CameraMode) => {
      setActiveShot(shot)
      setChase(!pilotActiveRef.current && autoCutRef.current && loopRef.current !== null && shotAt(cuts, timeRef.current - touchdown) === 'chase')
    },
    [cuts, touchdown],
  )
  const onFirstFrame = useCallback(() => {
    const now = performance.now()
    setFirstFrameMs(now)
    // Start once the poster has faded, so the two never show different moments at once.
    window.setTimeout(() => {
      if (autoplayRef.current && !tookControlRef.current) setPlay(true)
    }, POSTER_FADE_MS)
    // The fewest controls come in once the live picture is up (not before it on a slow phone:
    // r4 play review, 4x CPU), and no earlier than TITLE_ONLY_MS into the page.
    if (autoplayRef.current) {
      window.setTimeout(
        () => {
          setStage((current) => (current === 'title' ? 'minimal' : current))
          if (!tookControlRef.current && !hintSeen()) showHint(true)
        },
        Math.max(POSTER_FADE_MS + 600, TITLE_ONLY_MS - now),
      )
    }
  }, [setPlay, showHint])

  // A shared free view, once the scene can take it.
  useEffect(() => {
    if (firstFrameMs === null || initialCamera !== 'orbit') return
    const azimuth = readNumber(incoming, 'va', NaN, { min: -360, max: 360 })
    const elevation = readNumber(incoming, 've', NaN, { min: -90, max: 90 })
    const distance = readNumber(incoming, 'vd', NaN, { min: 8, max: 250_000 })
    if (![azimuth, elevation, distance].every(Number.isFinite)) return
    ;(sceneHandle.current as ViewHandle | null)?.setFreeView?.({ azimuth, elevation, distance })
    // Only once, when the first frame is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstFrameMs])

  // The tour caption takes the heading's place while it runs.
  useEffect(() => {
    const onState = (event: Event) => {
      const detail = (event as CustomEvent<{ worldId?: string; active?: boolean }>).detail
      if (detail?.worldId === WORLD_ID) setGuideActive(Boolean(detail.active))
    }
    window.addEventListener(GUIDE_AUTOPLAY_STATE_EVENT, onState)
    return () => window.removeEventListener(GUIDE_AUTOPLAY_STATE_EVENT, onState)
  }, [])
  // After the tour: back to real time (an act may have left 5x), and with reduced motion, still.
  useEffect(() => {
    if (looping && speedRef.current === 20) setPlaybackSpeed(5)
  }, [looping, setPlaybackSpeed])
  const wasGuided = useRef(false)
  useEffect(() => {
    if (wasGuided.current && !guideActive) {
      setPlaybackSpeed(1)
      if (reducedMotion) setPlay(false)
    }
    wasGuided.current = guideActive
  }, [guideActive, reducedMotion, setPlaybackSpeed, setPlay])
  // Phones: the tour caption and an open panel share the screen; the panel gets what the caption
  // leaves above the timeline (r4 play review: act 7 printed over the window panel).
  useEffect(() => {
    const root = rootRef.current
    if (!guideActive || !compact || !root) return
    const update = () => {
      const caption = root.querySelector('.guide-stage-copy')
      const dock = root.querySelector('.rl-dock')
      if (!caption || !dock) return
      const room = dock.getBoundingClientRect().top - caption.getBoundingClientRect().bottom - 16
      root.style.setProperty('--rl-guide-room', `${Math.max(96, Math.floor(room))}px`)
    }
    update()
    const observer = new ResizeObserver(update)
    const watch = () => {
      observer.disconnect()
      const caption = root.querySelector('.guide-stage-copy')
      const dock = root.querySelector('.rl-dock')
      if (caption) observer.observe(caption)
      if (dock) observer.observe(dock)
      update()
    }
    // The caption is a new element every act.
    const mutations = new MutationObserver(watch)
    mutations.observe(root, { childList: true, subtree: true })
    watch()
    return () => {
      observer.disconnect()
      mutations.disconnect()
      root.style.removeProperty('--rl-guide-room')
    }
  }, [guideActive, compact])

  // Heights for the panels: the classroom card (left) stops above the instruments; the side
  // panel (right, beside the readouts) may come down to the timeline.
  useEffect(() => {
    const hud = hudRef.current
    const root = rootRef.current
    if (!hud || !root) return
    const update = () => {
      const bottom = root.getBoundingClientRect().bottom
      root.style.setProperty('--rl-hud-h', `${Math.ceil(bottom - hud.getBoundingClientRect().top)}px`)
      const dock = hud.querySelector('.rl-dock')
      if (dock) root.style.setProperty('--rl-dock-h', `${Math.ceil(bottom - dock.getBoundingClientRect().top)}px`)
    }
    const observer = new ResizeObserver(update)
    observer.observe(hud)
    observer.observe(root)
    const dock = hud.querySelector('.rl-dock')
    if (dock) observer.observe(dock)
    return () => observer.disconnect()
  }, [])

  // The canvas loop owns time; the panel reads it ten times a second.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!pilotActiveRef.current) setTime(timeRef.current)
    }, 100)
    return () => window.clearInterval(id)
  }, [])

  // The share card shows the frame on screen, not the poster.
  const captureFrame = useCallback(() => sceneHandle.current?.capture() ?? null, [])
  useShareCapture(captureFrame)

  const sample = sampleMission(mission, time)
  const phase = phaseAt(mission, time)
  const forces = forcesAt(mission, time)
  // The golden line divides the numbers as shown (the same rounding as the forces panel).
  const shownForces = forceTable(forces)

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
      setCameraPrompt(null)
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
  const applyCamera = useCallback(
    (mode: CameraMode) => {
      setAutoCut(false)
      // The free camera starts from the overview that frames the stage (again: animated).
      if (mode === 'orbit') sceneHandle.current?.resetCamera(cameraModeRef.current === 'orbit')
      setCameraMode(mode)
    },
    [setAutoCut, setCameraMode],
  )
  const outsideLanding = () => timeRef.current < loopWindow.start - 0.05
  const chooseCamera = useCallback(
    (mode: CameraMode) => {
      setCameraPrompt(null)
      // The ship cameras only film the last seconds: offer the jump, do not make it.
      if (SHIP_SHOTS.has(mode) && outsideLanding()) {
        setCameraPrompt(mode)
        return
      }
      applyCamera(mode)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applyCamera, loopWindow.start],
  )
  const chooseAuto = useCallback(() => {
    setCameraPrompt(null)
    if (outsideLanding()) {
      setCameraPrompt('auto')
      return
    }
    // Inside the landing seconds: cut from here, without moving the time.
    setLoop(true)
    setAutoCut(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setLoop, setAutoCut, loopWindow.start])
  const acceptCameraPrompt = useCallback(() => {
    const mode = cameraPrompt
    setCameraPrompt(null)
    if (!mode) return
    setLoop(true)
    timeRef.current = loopWindow.start
    setTime(loopWindow.start)
    if (mode === 'auto') setAutoCut(true)
    else applyCamera(mode)
  }, [cameraPrompt, loopWindow.start, setLoop, setAutoCut, applyCamera])
  /** Put the picture at a moment, paused, with a camera and a panel: tour acts and classroom jumps. */
  const goTo = useCallback(
    (target: number, camera: CameraMode, nextPanel: GuidePanel, play: boolean) => {
      setStage('full')
      setCameraPrompt(null)
      setAutoCut(false)
      const at = Math.min(mission.duration, Math.max(0, target))
      const inWindow = at >= loopWindow.start - 1e-6
      setLoop(inWindow)
      timeRef.current = at
      setTime(at)
      const shot: CameraMode = SHIP_SHOTS.has(camera) && !inWindow ? 'orbit' : camera
      setCameraMode(shot)
      if (shot === 'orbit') sceneHandle.current?.resetCamera(false)
      setPanel(nextPanel)
      setPlay(play)
    },
    [mission.duration, loopWindow.start, setLoop, setAutoCut, setCameraMode, setPlay],
  )
  const onGuideStep = useCallback(
    (stop: GuideStop) => {
      setQuestion(null)
      if (stop.panel === 'compare') setCompareView('window')
      // Reduced motion: every act holds still on its first frame; the viewer presses play.
      goTo(mission.events[stop.at.event] + stop.at.offset, stop.camera, stop.panel, !reducedMotion)
      setPlaybackSpeed(reducedMotion ? 1 : stop.speed)
    },
    [mission, goTo, setPlaybackSpeed, reducedMotion],
  )
  /** The game's entry, filled in once usePilot has run below (the classroom card opens it too). */
  const pilotEnterRef = useRef<((level: PilotLevel, link?: PilotLink) => void) | null>(null)
  const goToMoment = useCallback(
    (moment: ClassroomMoment) => {
      interact()
      if (moment.play) {
        // An attempt in the game, paused where it stops in the air (or touches down).
        const setup = pilotSetup(mission)
        const ignition = heldMoment(setup).best + moment.play.fromBest
        pilotEnterRef.current?.(moment.play.level, { level: moment.play.level, ignition, throttle: [], result: true, mine: false, atOutcome: true })
        return
      }
      goTo(moment.t, moment.camera, 'forces', false)
    },
    [interact, goTo, mission],
  )
  const togglePlay = useCallback(() => {
    if (!playingRef.current && !loopRef.current && timeRef.current >= mission.duration - 0.05) seek(0)
    setPlay(!playingRef.current)
  }, [mission.duration, seek, setPlay])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (pilotActiveRef.current) return
      const host = rootRef.current?.closest('.experience-stage') ?? rootRef.current
      if (!ownsExperienceStageInput(host, event)) return
      if (event.key === ' ') {
        event.preventDefault()
        interact()
        togglePlay()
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
      } else if (event.key === '0' || event.key === 'a' || event.key === 'A') {
        event.preventDefault()
        interact()
        chooseAuto()
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault()
        interact()
        setPanel((open) => (open === 'forces' ? 'none' : 'forces'))
      } else if (event.key === 'r' || event.key === 'R' || event.key === 'Home') {
        event.preventDefault()
        interact()
        startLanding('auto')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact, jumpBy, seek, togglePlay, chooseCamera, chooseAuto, startLanding, loopWindow])

  // Esc closes one layer at a time: the world's own (prompt, panel, classroom card, hint), then
  // the tour, then the shell's immersive view, as the tour does it: capture phase, and
  // preventDefault so the shell leaves this Esc alone. (The tour's own Esc is skipped while a
  // button has the focus, and the shell never leaves immersive on Esc: r4 play review.)
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || pilotActiveRef.current) return
      const host = rootRef.current?.closest('.experience-stage') ?? rootRef.current
      if (!host || host.closest('[inert]')) return
      const immersive = Boolean(host.closest('[data-overlays-hidden="true"]'))
      if (!immersive && (cameraPrompt || panel !== 'none' || question !== null || hint)) {
        event.preventDefault()
        if (cameraPrompt) setCameraPrompt(null)
        else if (panel !== 'none') setPanel('none')
        else if (question !== null) {
          setQuestion(null)
          rootRef.current?.querySelector<HTMLElement>('.rl-class-toggle')?.focus({ preventScroll: true })
        } else showHint(false)
        return
      }
      if (guideActive) {
        event.preventDefault()
        exitGuide()
        rootRef.current?.querySelector<HTMLElement>('.rl-guide')?.focus({ preventScroll: true })
        return
      }
      if (immersive) {
        event.preventDefault()
        document.querySelector<HTMLButtonElement>('.experience-overlay-toggle[aria-pressed="true"]')?.click()
      }
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [cameraPrompt, panel, question, hint, showHint, guideActive, exitGuide])

  const toTouchdown = touchdown - time
  // The last twentieth of a second reads as touchdown, not "0.0 s to touchdown · legs".
  const shownPhase: PhaseId = phase === 'legs' && toTouchdown < 0.05 ? 'touchdown' : phase
  const phaseLabel = tx(PHASE_COPY[shownPhase].label)
  const view = cameraMode === 'orbit' && !autoCut ? ((sceneHandle.current as ViewHandle | null)?.getFreeView?.() ?? null) : null
  const shareState: ShareState = { t: Math.round(time * 10) / 10, ph: phase, cam: autoCut ? 'auto' : cameraMode, loop: looping ? 1 : 0 }
  if (panel === 'forces') shareState.f = 1
  if (panel === 'compare') shareState.cmp = compareView === 'window' ? 'w' : compareOffset
  if (question !== null) shareState.q = question
  if (view) {
    shareState.va = Math.round(view.azimuth * 10) / 10
    shareState.ve = Math.round(view.elevation * 10) / 10
    shareState.vd = Math.round(view.distance)
  }
  // --- "你来点火": the game (usePilot.ts, play-mode.ts) ------------------------------------------
  const px = usePilotText()
  const pilotLabels = useMemo(
    () => ({
      down: px('下降速度'),
      up: px('上升速度'),
      still: px('竖直速度'),
      stop: px('照现在的油门：会在 {h} 米高处停住，又往上飞'),
      hit: px('照现在的油门：会以 {v} 米每秒撞上甲板'),
      dry: px('照现在的油门：推进剂会在半空用完'),
      land: px('照现在的油门：能落稳'),
    }),
    [px],
  )
  const takeView = useCallback(
    () => ({
      time: timeRef.current,
      camera: cameraModeRef.current,
      autoCut: autoCutRef.current,
      loop: loopRef.current !== null,
      speed: speedRef.current,
      playing: playingRef.current,
    }),
    [],
  )
  const giveView = useCallback(
    (camera: CameraMode) => {
      setCameraPrompt(null)
      setLoop(true)
      setAutoCut(false)
      setCameraMode(camera)
      speedRef.current = 0
      setPlay(true)
    },
    [setLoop, setAutoCut, setCameraMode, setPlay],
  )
  const restoreView = useCallback(
    (view: { time: number; camera: CameraMode; autoCut: boolean; loop: boolean; speed: number; playing: boolean }) => {
      timeRef.current = view.time
      setTime(view.time)
      setLoop(view.loop)
      setAutoCut(view.autoCut)
      setCameraMode(view.camera)
      if (view.camera === 'orbit') sceneHandle.current?.resetCamera(false)
      setPlaybackSpeed(view.speed || 1)
      setPlay(view.playing)
    },
    [setLoop, setAutoCut, setCameraMode, setPlaybackSpeed, setPlay],
  )
  // The classroom card stays chosen (hidden while the game runs, back afterwards).
  const clearLayers = useCallback(() => {
    setPanel('none')
    setCameraPrompt(null)
    setDetailsOpen(false)
    showHint(false)
    exitGuide()
  }, [showHint, exitGuide])
  const pilot = usePilot({
    mission,
    display,
    timeRef,
    speedRef,
    cameraModeRef,
    rootRef,
    reducedMotion,
    live: firstFrameMs !== null,
    link: pilotLink,
    labels: pilotLabels,
    takeView,
    giveView,
    restoreView,
    applyCamera,
    clearLayers,
    interact,
  })
  pilotActiveRef.current = pilot.active
  pilotEnterRef.current = pilot.enter
  const pilotUi = pilot.ui
  const pilotSetupNow = pilot.session.current?.setup ?? null
  const pilotLevelTitle = pilotUi ? px(pilotUi.level === 1 ? '第一关' : pilotUi.level === 2 ? '第二关' : '自动控制') : ''
  const pilotState = pilot.active ? pilot.shareState() : null
  const pilotShare = pilotState && question !== null ? { ...pilotState, q: question } : pilotState
  useShareableState({
    state: pilotShare ?? shareState,
    summary: pilotShare ? `${tx('火箭回收')} · ${px('你来点火')} · ${pilotLevelTitle}` : `${tx('火箭回收')} · ${phaseLabel} · ${missionClock(time)}`,
  })
  const enterPilot = (level: PilotLevel = 1) => {
    interact()
    pilot.enter(level)
  }
  const pilotCameras = (
    <div className="rl-cams" role="group" aria-label={tx('机位')}>
      {(['phone', 'deck', 'legs', 'top', 'orbit'] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={cameraMode === mode}
          title={`${CAMERA_MODES.indexOf(mode) + 1}`}
          onClick={() => {
            interact()
            applyCamera(mode)
          }}
        >
          {tx(SHOT_LABELS[mode])}
        </button>
      ))}
    </div>
  )

  const extrasRef = useScrollHint<HTMLDivElement>(looping, english, stage)
  const camsRef = useScrollHint<HTMLDivElement>(looping, english, cameraMode, autoCut, stage)
  const phasesRef = useScrollHint<HTMLDivElement>(looping, english, stage)

  const height = heightReadout(sample.altitude)
  const touchedDown = time >= touchdown
  const vertical = sample.verticalSpeed
  const landingPhase = phase === 'landingBurn' || phase === 'legs' || phase === 'touchdown'
  const scope = looping ? loopWindow : { start: 0, end: mission.duration }
  const span = scope.end - scope.start
  const at = (t: number) => `${(((t - scope.start) / span) * 100).toFixed(3)}%`
  // While the opening's chase drone flies no camera button lights up (it is none of them).
  // 20x only for the whole flight: the landing loop is 24 s long (r4 play review).
  const speeds: ReadonlyArray<number> = looping ? SPEEDS.filter((value) => value !== 20) : SPEEDS
  const filmChase = chase && autoCut && looping && !pilot.active
  const shownShot = autoCut && looping ? (filmChase ? null : activeShot) : cameraMode
  const throttlePercent = sample.engines > 0 ? Math.round(sample.throttle * 100) : null
  const horizontal = sample.horizontalSpeed
  const colon = english ? ': ' : '：'
  // Phones, the last seconds playing: the instruments step out of the fire and the deck.
  const clear =
    compact && panel === 'none' && question === null && looping && playing && time > touchdown - CLEAR_BEFORE && time < touchdown + CLEAR_AFTER
  const activeQuestion = questions.find((q) => q.id === question) ?? null

  const panelView =
    panel === 'forces' ? (
      <ForcesPanel forces={forces} landing={landingPhase} onClose={() => setPanel('none')} />
    ) : panel === 'compare' ? (
      <IgnitionCompare
        mission={mission}
        view={compareView}
        onView={(value) => {
          interact()
          setCompareView(value)
        }}
        offset={compareOffset}
        onOffset={(value) => {
          interact()
          setCompareOffset(value)
        }}
        onClose={() => setPanel('none')}
      />
    ) : null

  // The scene is built once and not re-rendered by the HUD's ten updates a second. Each render
  // of it used to hand the post-processing composer new children, and @react-three/postprocessing
  // then built a new set of effect passes without disposing of the old ones (the effects kept
  // them alive through their change listeners): about 25 MB of heap a minute, production build
  // included (memprobe in the C2 report). Only reduced motion (rare) rebuilds it.
  const sceneError = tx('三维画面未能启动，请重新载入或开启浏览器硬件加速。')
  const sceneView = useMemo(
    () => (
      <SceneBoundary message={sceneError}>
        <FlightScene
          mission={display}
          timeRef={timeRef}
          playingRef={playingRef}
          speedRef={speedRef}
          loopRef={loopRef}
          cameraModeRef={cameraModeRef}
          autoCutRef={autoCutRef}
          reducedMotion={reducedMotion}
          handle={sceneHandle}
          onInteract={interact}
          onTakeCamera={onTakeCamera}
          onShotChange={onShotChange}
          onEnded={onEnded}
          onAtmosphereReady={setAtmosphereMs}
          onFirstFrame={onFirstFrame}
        />
      </SceneBoundary>
    ),
    [sceneError, display, reducedMotion, interact, onTakeCamera, onShotChange, onEnded, onFirstFrame],
  )

  const onRangeKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    // Space plays and pauses from the timeline too (a range input has no use for it).
    if (event.key === ' ') {
      event.preventDefault()
      event.stopPropagation()
      interact()
      togglePlay()
      return
    }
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
      className={[
        'rl-world',
        captureMode ? 'is-capture' : '',
        guideActive ? 'is-guided' : '',
        looping ? 'is-landing' : 'is-flight',
        firstFrameMs === null ? 'is-loading' : 'is-live',
        stage === 'full' ? '' : `is-intro is-intro-${stage}`,
        panel !== 'none' && !pilot.active ? 'has-panel' : '',
        activeQuestion && !guideActive && !pilot.active ? 'has-question' : '',
        clear && !pilot.active ? 'is-clear' : '',
        pilot.active ? 'is-pilot' : '',
        pilotUi?.result ? 'has-result' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="region"
      aria-label={label}
      data-phase={phase}
      data-time={time.toFixed(1)}
      data-camera={cameraMode}
      data-shot={shownShot}
      data-auto={autoCut ? '1' : '0'}
      data-panel={panel}
      data-stage={stage}
      data-pilot={pilotUi ? pilotUi.level : undefined}
      data-pilot-outcome={pilotUi?.outcome ?? undefined}
      data-ready={atmosphereMs !== null}
      data-atmosphere-ms={atmosphereMs === null ? '' : Math.round(atmosphereMs)}
      data-mission-ms={missionMs === null ? '' : Math.round(missionMs)}
      data-first-frame-ms={firstFrameMs === null ? '' : Math.round(firstFrameMs)}
      onPointerDown={interact}
      onWheel={interact}
      onPointerMove={(event) => {
        // A mouse moving over the picture brings in the whole interface (not a finger: that is a drag).
        if (event.pointerType === 'mouse' && stage !== 'full') setStage('full')
      }}
      onKeyDown={() => setStage('full')}
    >
      {sceneView}
      {captureMode ? null : (
        <picture className="rl-poster" aria-hidden="true">
          <source media="(max-width: 720px)" srcSet="/assets/posters/mobile/rocket-landing.webp" type="image/webp" />
          <img src="/assets/posters/desktop/rocket-landing.webp" alt="" decoding="async" />
        </picture>
      )}
      <RocketGuide onStep={onGuideStep} />

      {pilotUi && pilotSetupNow ? (
        <PilotBrief setup={pilotSetupNow} ui={pilotUi} reducedMotion={reducedMotion} onLevel={pilot.chooseLevel} onExit={pilot.exit} />
      ) : null}
      <header className="rl-heading" aria-live="polite" hidden={pilot.active}>
        {filmChase ? <span className="rl-shot-tag">{tx('伴飞镜头（示意）')}</span> : null}
        <span className="rl-kicker">
          {tx('火箭回收')} · {missionClock(time)}
          {landingPhase && toTouchdown >= 0.05 ? ` · ${tx('距触地')} ${toTouchdown.toFixed(1)} s` : ''}
        </span>
        <h2>
          <button
            type="button"
            className="rl-title"
            // Only phones fold the description behind the title; on wide screens it is always shown.
            tabIndex={compact ? 0 : -1}
            aria-expanded={compact ? detailsOpen : undefined}
            onClick={() => setDetailsOpen(!detailsOpen)}
          >
            {phaseLabel}
          </button>
        </h2>
        <p className={detailsOpen ? 'is-open' : ''}>{tx(PHASE_COPY[shownPhase].line)}</p>
        <p className="rl-note rl-note-top">{tx('示意：伴飞镜头、飞行剖面、落腿时刻、火焰和烟、平台外形、海况、积碳')}</p>
      </header>

      <div className="rl-hud" ref={hudRef}>
        {pilotUi ? (
          <PilotControls
            ui={pilotUi}
            refs={pilot.readouts}
            canIgnite={pilot.canIgnite}
            best={pilot.best}
            onIgnite={(event) => pilot.ignite(event?.timeStamp)}
            onPercent={pilot.setPercent}
            onSpeed={pilot.setSpeed}
            onPause={pilot.togglePause}
            onRestart={pilot.restart}
            cameras={pilotCameras}
          />
        ) : (
          <>
        <div className="rl-hud-row">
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
                <dt>{touchedDown ? tx('触地竖直速度') : vertical > 0.05 ? tx('上升') : vertical < -0.05 ? tx('下降') : tx('竖直速度')}</dt>
                <dd>
                  {touchedDown ? fixed(mission.landing.touchdownSink, 1) : speedText(Math.abs(vertical))}
                  <small>m/s</small>
                </dd>
              </div>
              <div data-readout="throttle" data-off={throttlePercent === null ? 'true' : undefined}>
                <dt>{tx('油门（按流量）')}</dt>
                <dd>
                  {throttlePercent === null ? '—' : throttlePercent}
                  <small>{throttlePercent === null ? '' : '%'}</small>
                </dd>
              </div>
              <div data-readout="prop">
                <dt>
                  {tx('一级推进剂')}
                  <span className="rl-tbd">{tx('（待核对）')}</span>
                </dt>
                <dd>
                  {fixed(sample.propellant / 1000, 1)}
                  <small>t</small>
                </dd>
              </div>
              <div data-readout="speed" className="rl-extra">
                <dt>{tx('水平速度')}</dt>
                <dd>
                  {Math.abs(horizontal) < 100 ? signed(horizontal, 1) : signed(horizontal)}
                  <small>
                    m/s{Math.abs(horizontal) >= 0.05 ? ` ${horizontal > 0 ? tx('向前') : tx('往回')}` : ''}
                  </small>
                </dd>
              </div>
              <div data-readout="engines" className="rl-extra">
                <dt>{tx('发动机')}</dt>
                <dd>{`${sample.engines}/9`}</dd>
              </div>
            </dl>
            {!looping && cameraMode === 'orbit' && !touchedDown ? (
              <p className="rl-callout is-quiet rl-legend">
                <i aria-hidden="true" />
                {tx('细灰线：整个飞行的轨迹')}
              </p>
            ) : null}
            {touchedDown ? (
              <p className="rl-callout is-quiet">{tx('触地时竖直 1.4 m/s 是制导设定的目标（示意）；连水平漂移合起来是 1.5 m/s。')}</p>
            ) : landingPhase ? (
              <p className="rl-callout">
                {tx('最小推力')}
                <span className="rl-kn"> {thousands(shownForces.minThrust)} kN</span> ÷ {tx('重力')}
                <span className="rl-kn"> {thousands(shownForces.weight)} kN</span> = <strong>{fixed(shownForces.minThrustToWeight, 2)}</strong> &gt; 1
                {tx('：它悬停不了')}
              </p>
            ) : null}
          </section>
          {compact ? panelView : null}
        </div>

        {cameraPrompt ? (
          <div className="rl-prompt" role="alertdialog" aria-label={tx('机位')}>
            <p>
              {cameraPrompt === 'auto'
                ? tx('自动剪辑用的是船上的机位，只拍着陆前 20 秒。')
                : `${tx(SHOT_LABELS[cameraPrompt])}${colon}${tx('船上的机位只拍着陆前 20 秒。')}`}
            </p>
            <button
              type="button"
              className="rl-prompt-go"
              onClick={() => {
                interact()
                acceptCameraPrompt()
              }}
            >
              {tx('跳到着陆前 20 秒')}
            </button>
            <button
              type="button"
              onClick={() => {
                interact()
                setCameraPrompt(null)
              }}
            >
              {tx('留在')} {missionClock(time)}
            </button>
          </div>
        ) : null}

        {hint ? (
          <p className="rl-hint" role="note">
            {compact ? tx('拖画面换角度，拖时间轴回看') : tx('拖动画面换个角度，拖时间轴回看任何一刻，按空格暂停。')}
          </p>
        ) : null}

        <section className="rl-dock" aria-label={tx('飞行时间轴')}>
          <div className="rl-dock-row rl-timeline">
            <button
              type="button"
              className="rl-play"
              aria-pressed={playing}
              aria-label={playing ? tx('暂停') : tx('播放')}
              onClick={() => {
                interact()
                togglePlay()
              }}
            >
              <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
            </button>
            <span className="rl-clock">{missionClock(time)}</span>
            <div className="rl-track">
              {looping ? (
                <ol className="rl-marks">
                  {[
                    { id: 'legs', time: mission.events.legs, label: tx('落腿') },
                    { id: 'touchdown', time: touchdown, label: tx('着陆') },
                  ].map((mark) => (
                    <li key={mark.id} data-mark={mark.id} style={{ left: at(mark.time) }}>
                      <button
                        type="button"
                        data-phase={mark.id}
                        aria-label={`${mark.label} · ${missionClock(mark.time)}`}
                        aria-current={mark.id === shownPhase ? 'step' : undefined}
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
            </div>
            <div className="rl-speeds" role="group" aria-label={tx('倍速')}>
              {speeds.map((value) => (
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
            {/* Phones: one button cycles the speed, in this row so it is always on screen. */}
            <button
              type="button"
              className="rl-mobile-speed"
              aria-label={`${tx('倍速')} ${speed === 0.25 ? '¼×' : `${speed}×`}`}
              onClick={() => {
                interact()
                const index = speeds.indexOf(speed)
                setPlaybackSpeed(speeds[(index + 1) % speeds.length])
              }}
            >
              {speed === 0.25 ? '¼×' : `${speed}×`}
            </button>
            {/* Phones: the throttle dial sits at the end of the timeline, out of the picture. */}
            <button type="button" className={`rl-ignite ${sample.engines > 0 ? 'is-lit' : ''}`} aria-label={px('你来点火')} onClick={() => enterPilot(1)}>
              <strong>{throttlePercent === null ? tx('点火') : `${throttlePercent}%`}</strong>
              <small>{throttlePercent === null ? px('你来点火') : tx('油门')}</small>
            </button>
          </div>
          {looping ? null : (
            <div className="rl-scroll rl-scroll-phases">
              <div className="rl-dock-row rl-phases" role="group" aria-label={tx('阶段')} ref={phasesRef}>
                {PHASE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={id === phase ? 'step' : undefined}
                    onClick={() => {
                      interact()
                      setCameraPrompt(null)
                      jumpTo(id)
                      // A free camera left over from another moment may not see the stage: reframe.
                      if (cameraModeRef.current === 'orbit') sceneHandle.current?.resetCamera(false)
                    }}
                  >
                    {tx(PHASE_COPY[id].label)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="rl-dock-row rl-dock-sub">
            <div className="rl-scroll rl-scroll-cams">
              <div className="rl-cams" role="group" aria-label={tx('机位')} ref={camsRef}>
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
                    data-ship={SHIP_SHOTS.has(mode) ? 'true' : undefined}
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
            </div>
            <div className="rl-scroll rl-scroll-extras">
              <div className="rl-extras" ref={extrasRef}>
                <button type="button" className="rl-pilot-toggle" onClick={() => enterPilot(1)}>
                  {px('你来点火')}
                </button>
                <button
                  type="button"
                  className="rl-forces-toggle"
                  aria-pressed={panel === 'forces'}
                  title={tx('受力（按 F）')}
                  onClick={() => {
                    interact()
                    setPanel(panel === 'forces' ? 'none' : 'forces')
                  }}
                >
                  {tx('受力')}
                </button>
                <button
                  type="button"
                  className="rl-compare-toggle"
                  aria-pressed={panel === 'compare'}
                  onClick={() => {
                    interact()
                    // Phones: the window panel and the classroom card do not share the screen.
                    if (compact && panel !== 'compare') setQuestion(null)
                    setPanel(panel === 'compare' ? 'none' : 'compare')
                  }}
                >
                  {tx('点火窗口')}
                </button>
                <button
                  type="button"
                  className="rl-class-toggle"
                  aria-pressed={question !== null}
                  onClick={() => {
                    interact()
                    if (question === null) {
                      if (compact && panel === 'compare') setPanel('none')
                      setQuestion(1)
                      // The focus goes into the card (its first tab), so Tab walks the card next.
                      window.requestAnimationFrame(() =>
                        rootRef.current?.querySelector<HTMLElement>('.rl-class-tabs button[aria-pressed="true"]')?.focus({ preventScroll: true }),
                      )
                    } else setQuestion(null)
                  }}
                >
                  {tx('课堂')}
                </button>
                <button
                  type="button"
                  className="rl-scope"
                  onClick={() => {
                    interact()
                    setCameraPrompt(null)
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
                    setCameraPrompt(null)
                    replayGuide(WORLD_ID)
                    // The focus goes to the tour's "next" control (r4 play review: a dozen Tabs).
                    window.setTimeout(() => document.querySelector<HTMLElement>(`.guide-tour[data-guide-world="${WORLD_ID}"] .guide-stage-continue`)?.focus({ preventScroll: true }), 120)
                  }}
                >
                  {tx('导览')}
                </button>
              </div>
            </div>
          </div>
        </section>

          </>
        )}

        <footer className="rl-footer">
          <p className="rl-disclaimer">{tx('教学模型 · 按公开尺寸自建 · 不是厂商图纸 · 无厂商标志')}</p>
          <p className="rl-note rl-note-foot">{tx('示意：伴飞镜头、飞行剖面、落腿时刻、火焰和烟、平台外形、海况、积碳')}</p>
        </footer>
      </div>

      {/* After the dock in the page order, so Tab goes from the button that opened them into them. */}
      {activeQuestion && !guideActive && !pilot.active ? (
        <ClassroomCard
          questions={questions}
          active={activeQuestion.id}
          time={time}
          onSelect={(id) => {
            interact()
            setQuestion(id)
          }}
          onMoment={goToMoment}
          onClose={() => setQuestion(null)}
        />
      ) : null}

      {compact || panel === 'none' || pilot.active ? null : <aside className="rl-side">{panelView}</aside>}

      {pilotUi?.result && pilot.summary && pilotSetupNow && pilot.session.current ? (
        <aside className="rl-side rl-pilot-side">
          <PilotResult
            setup={pilotSetupNow}
            run={pilot.session.current.run}
            summary={pilot.summary}
            attempts={pilot.attempts}
            autopilotFrom={pilot.session.current.autopilotFrom}
            approximate={pilot.session.current.approximate}
            onRestart={pilot.restart}
            onNext={pilotUi.level < 3 ? pilot.next : null}
            onAutopilot={pilotUi.level < 3 ? pilot.autopilot : null}
            onTakeOver={pilotUi.level < 3 && pilot.summary.ignition !== null ? pilot.takeOver : null}
            onCopy={pilot.copyLink}
            copied={pilot.copied}
            onClose={pilot.closeResult}
          />
        </aside>
      ) : null}

      {atmosphereMs === null ? (
        <div className="rl-status" role="status">
          {tx('正在计算大气')}
        </div>
      ) : null}
    </div>
  )
}
