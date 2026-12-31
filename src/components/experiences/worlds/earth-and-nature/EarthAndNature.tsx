import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import './styles/EarthAndNature.css'

import { ArrowCounterClockwise, CloudRain, HandPalm, Info, Mountains, PencilSimpleLine } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Card, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'

import { GRID, PALM_M, RAIN_MAX, RAIN_MIN } from './landscape-model'
import { LandscapeScene, type Shot } from './landscape-scene'
import { SAMPLE_YEARS, STILL, type Drive, type Frame, type Ground } from './simulation'
import {
  CATCH_UP_SPEED,
  GROWN_YEARS,
  HOLD_SPEED,
  RAIN_SETTLE_YEARS,
  REST_SPEED,
  REST_YEARS,
  STEPS,
  VALLEYS_YEARS,
  growthLately,
  hasStalled,
  type StepId,
} from './story'
import { openValley } from './valley'

const WORLD_ID = 'earth-and-nature'
type Chapter = 'valley' | 'push' | 'rain' | 'free'
type Hand = 'uplift' | 'rock'

const CENTRE = [(GRID - 1) / 2, (GRID - 1) / 2] as const
/** 泰山主峰海拔（米），拿来比山高。 */
const MOUNT_TAI_M = 1545
/** 北京市面积（平方米），拿来比冲走的岩石。 */
const BEIJING_M2 = 16_410e6

/** 每一步的镜头。竖屏离得远一些，在 look() 里再调。 */
const SHOTS: Record<StepId, Shot> = {
  open: { x: 1.5, z: 0.5, y: 1.4, turn: -6, down: 15.5, far: 29 },
  push: { x: 0, z: 1, y: 0.9, turn: 4, down: 30, far: 31 },
  limit: { x: 0, z: 0, y: 1.9, turn: 9, down: 17, far: 25 },
  rain: { x: 0, z: 0, y: 1.9, turn: 3, down: 18, far: 27 },
  rest: { x: 0, z: 0, y: 1.7, turn: -7, down: 17, far: 26 },
  free: { x: 0, z: 0.5, y: 1.2, turn: 4, down: 26, far: 31 },
}
/** 地还平着的时候，站高一点往下看；山长起来，镜头跟着放低。 */
const OVER_PLAIN = { y: 0.2, down: 30, far: 30 }

type Live = {
  step: StepId
  done: boolean
  hand: Hand
  rain: number
  /** 手指按着的屏幕位置。 */
  press: { x: number; y: number } | null
  keyPress: boolean
  /** 替他按着：按到这一步做完为止。 */
  auto: boolean
  /** 地一直在这里往上推（格点）。 */
  at: readonly [number, number]
  /** 快进到这个年份，好让这一步接得上。 */
  catchUp: number
  /** 时间停在这个年份。 */
  until: number
  /** 改雨量时的年份和山高。 */
  changed: { years: number; summit: number } | null
  playing: boolean
  zoom: number
  spin: number
}

function isCaptureMode(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('capture') === '1'
}

export function EarthAndNature({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const en = locale === 'en'
  const incoming = useIncomingShareState()
  const [capture] = useState(isCaptureMode)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const titleRef = useRef<HTMLDivElement>(null)
  const peakRef = useRef<HTMLDivElement>(null)
  const heightRef = useRef<HTMLElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<LandscapeScene | null>(null)
  const valleyRef = useRef<ReturnType<typeof openValley> | null>(null)
  const frameRef = useRef<Frame | null>(null)
  const groundRef = useRef<Ground | null>(null)

  const [step, setStep] = useState<StepId>(() => (capture ? 'open' : readOption(incoming, 'step', STEPS, 'open')))
  const [done, setDone] = useState(false)
  const [hand, setHand] = useState<Hand>('uplift')
  const [rain, setRain] = useState(() => readNumber(incoming, 'rain', 1, { min: RAIN_MIN, max: RAIN_MAX }))
  const [playing, setPlaying] = useState(false)
  const sounds = useWorldSounds(recordings)
  useEffect(() => {
    const raining = step === 'rain' || (step === 'free' && playing)
    if (raining) sounds.bed('rain', .51 + rain / RAIN_MAX * .84, 1, 3400 + rain * 3700)
    else sounds.bed('rain', 0)
  }, [step, playing, rain, sounds])
  const lift = () => {
    haptic('tap', .44)
    sounds.play('gravel', .94)
  }
  const [card, setCard] = useState(false)
  const [failed, setFailed] = useState(false)
  const [facts, setFacts] = useState({ years: 0, summit: 0, erodedM3: 0, history: [] as ReadonlyArray<number> })
  const [fall, setFall] = useState({ from: 0, to: 0 })

  const live = useRef<Live>({
    step,
    done: false,
    hand: 'uplift',
    rain,
    press: null,
    keyPress: false,
    auto: false,
    at: CENTRE,
    catchUp: 0,
    until: Infinity,
    changed: null,
    playing: false,
    zoom: 1,
    spin: 0,
  })

  const finish = useCallback((value: boolean) => {
    if (live.current.done === value) return
    live.current.done = value
    setDone(value)
  }, [])

  const pickRain = useCallback((value: number) => {
    live.current.rain = value
    setRain(value)
  }, [])

  /** 换一块地。手、雨和进度都从头来。 */
  const begin = useCallback((ground: Ground, catchUp = 0) => {
    const state = live.current
    groundRef.current = ground
    frameRef.current = null
    state.at = CENTRE
    state.catchUp = catchUp
    state.until = Infinity
    state.changed = null
    valleyRef.current?.start(ground, STILL)
  }, [])

  /** 走到某一步：先把别处留下的收干净，再把地备好。 */
  const go = useCallback((next: StepId, saved?: { years: number; at: readonly [number, number]; rain: number }) => {
    const state = live.current
    const frame = frameRef.current
    const own = groundRef.current === 'flat' && frame !== null
    const mild = state.rain === 1
    state.step = next
    state.auto = false
    state.press = null
    state.keyPress = false
    state.playing = false
    state.hand = 'uplift'
    state.spin = 0
    state.zoom = 1
    state.until = Infinity
    state.changed = null
    setStep(next)
    setHand('uplift')
    setPlaying(false)
    setCard(false)
    finish(false)
    pickRain(1)

    if (next === 'open') {
      if (groundRef.current !== 'range') begin('range')
    } else if (next === 'push' || next === 'free') {
      if (!own || frame.years > 0) begin('flat')
    } else if (next === 'limit') {
      if (!own || !mild || frame.years < VALLEYS_YEARS * 0.6) begin('flat', VALLEYS_YEARS * 1.2)
    } else if (next === 'rest' && own && frame.years >= GROWN_YEARS && frame.summit >= 2600) {
      // 松手，松的是刚才那座山，不另外换一座。
      state.until = frame.years + REST_YEARS
    } else if (!own || !mild || frame.years < GROWN_YEARS || frame.summit < 2600) {
      if (own && mild && frame.years < GROWN_YEARS && frame.years > 0) state.catchUp = GROWN_YEARS
      else begin('flat', GROWN_YEARS)
    }
    if (saved && saved.years > 0 && next !== 'open') {
      begin('flat', saved.years)
      state.at = saved.at
      pickRain(saved.rain)
    }
  }, [begin, finish, pickRain])

  // 打开页面：从链接里说的那一步开始。
  const opened = useRef(false)
  useEffect(() => {
    const canvas = canvasRef.current
    const root = canvas?.parentElement
    if (!canvas || !root) return
    let scene: LandscapeScene
    try {
      scene = new LandscapeScene(canvas, frame => valleyRef.current?.giveBack(frame))
    } catch {
      setFailed(true)
      return
    }
    sceneRef.current = scene
    const valley = openValley(frame => {
      opened.current = true
      frameRef.current = frame
      scene.receive(frame)
    })
    valleyRef.current = valley
    groundRef.current = null
    const cell = (key: string) => readNumber(incoming, key, CENTRE[0], { min: GRID * 0.12, max: GRID * 0.88 })
    go(live.current.step, opened.current ? undefined : {
      years: readNumber(incoming, 'age', 0, { min: 0, max: 400 }) * 10_000,
      at: [cell('x'), cell('y')],
      rain: readNumber(incoming, 'rain', 1, { min: RAIN_MIN, max: RAIN_MAX }),
    })

    let still = worldPrefersReducedMotion()
    const stopObserving = observeWorldReducedMotion(() => { still = worldPrefersReducedMotion() })
    const resize = () => scene.resize(root.clientWidth, root.clientHeight)
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(root)

    let request = 0
    let last = performance.now()
    let lastFacts = 0
    let sent = ''
    let ring = 0
    let clock = 0
    let titleBottom = 0
    const tick = (now: number) => {
      request = requestAnimationFrame(tick)
      const seconds = Math.max(0, Math.min(0.25, (now - last) / 1000))
      last = now
      clock += seconds
      const state = live.current
      const frame = frameRef.current
      const years = frame?.years ?? 0

      // 手在哪里。
      const touching = state.press ? scene.pick(state.press.x, state.press.y) : null
      const holding = touching !== null || state.keyPress || state.auto
      if (touching && state.hand === 'uplift') state.at = touching
      if (state.catchUp > 0 && frame && years >= state.catchUp - 1) {
        state.catchUp = 0
        state.changed = null
        if (state.step === 'rest') state.until = years + REST_YEARS
      }

      // 时间：按住才走；“下雨”那一步一直有东西在推，“松手”那一步没人推。
      let drive: Drive = STILL
      if (state.catchUp > 0) drive = { push: state.at, rock: null, rain: state.rain, speed: CATCH_UP_SPEED, until: state.catchUp }
      else if (state.step === 'rain') drive = { push: state.at, rock: null, rain: state.rain, speed: HOLD_SPEED * 1.4, until: state.changed ? state.changed.years + RAIN_SETTLE_YEARS * 2.4 : holding ? Infinity : years }
      else if (state.step === 'rest') drive = { push: null, rock: null, rain: 1, speed: REST_SPEED, until: state.until }
      else if (state.step === 'free' && state.hand === 'rock') drive = { push: null, rock: touching, rain: state.rain, speed: state.playing ? HOLD_SPEED : 0, until: Infinity }
      else if (state.step !== 'open') drive = { push: holding ? state.at : null, rock: null, rain: state.rain, speed: holding || state.playing ? HOLD_SPEED : 0, until: Infinity }
      const wanted = JSON.stringify(drive)
      if (wanted !== sent) {
        sent = wanted
        valley.drive(drive)
      }

      // 这一步做完了没有。
      if (frame && state.catchUp === 0 && !state.done) {
        if (state.step === 'push' && years >= VALLEYS_YEARS) finish(true)
        if (state.step === 'limit' && hasStalled(frame.history)) finish(true)
        if (state.step === 'rain' && state.changed && years >= state.changed.years + RAIN_SETTLE_YEARS) {
          setFall({ from: state.changed.summit, to: frame.summit })
          finish(true)
        }
        if (state.step === 'rest' && Number.isFinite(state.until) && years >= state.until - 1) finish(true)
      }
      if (state.auto && state.done) state.auto = false

      // 画面。
      const width = root.clientWidth
      const height = root.clientHeight
      const running = drive.speed > 0 && years < drive.until
      const rising = state.step === 'open' && (!frame || years < 2_100_000)
      const upright = width / height < 0.8
      const short = height <= 510 && !upright
      const aim = SHOTS[state.step]
      // 松手以后镜头不抬高，留在低处看它变矮。
      const grown = state.step === 'open' || (state.step === 'rest' && state.catchUp === 0) ? 1 : Math.min(1, (frame?.summit ?? 0) / 3400)
      // 雨少的时候山会高出很多，镜头退一点。
      const tall = 1 + Math.max(0, (frame?.summit ?? 0) - 4300) / 6500
      const mix = (plain: number, peak: number) => plain + (peak - plain) * grown * grown * (3 - 2 * grown)
      const wander = state.step === 'open' && !still ? Math.sin(clock * 0.07) * 5 : 0
      const showRing = state.step !== 'open' && !state.done && state.step !== 'rest' && state.step !== 'rain'
      const wantRing = holding ? 1 : showRing && state.catchUp === 0 ? 0.75 : 0
      ring += (wantRing - ring) * Math.min(1, seconds * 6)
      const pulse = still || holding ? 0 : (clock % 1.8) / 1.8
      scene.render({
        shot: {
          ...aim,
          y: mix(OVER_PLAIN.y, aim.y) * tall,
          turn: aim.turn + state.spin + wander,
          far: mix(OVER_PLAIN.far, aim.far) * tall * state.zoom * (upright ? 1.22 : width / height < 1.45 || short ? 1.1 : 1),
          down: mix(OVER_PLAIN.down, aim.down) + (upright ? 3 : 0),
        },
        inset: {
          top: upright ? Math.max(60, titleBottom) : 40,
          bottom: short ? 96 : state.step === 'rain' || state.step === 'free' ? 150 : 90,
          left: upright ? 0 : width * (state.step === 'open' ? (short ? 0.5 : 0.2) : short ? 0.4 : 0.14),
        },
        peak: frame && state.step !== 'open' && frame.summit > 260 ? frame.peak : null,
        // 读数在山顶上面 72 像素高，还要让开顶栏；“自己来”那一步，中间多一排切换。
        headroom: upright ? titleBottom + 74 : short ? 124 : state.step === 'free' ? 220 : 136,
        storm: rising ? 0.8 : running ? (state.step === 'rain' || state.step === 'free' ? 0.45 + Math.min(1, state.rain / 2.2) * 0.55 : state.step === 'rest' ? 0.6 : 0.8) : 0,
        rain: state.rain,
        hand: touching && state.hand === 'rock' ? touching : state.at,
        handShow: capture ? 0 : ring * (holding ? 1 : 1 - pulse * pulse),
        handRadiusKm: state.hand === 'rock' ? 1.05 : holding ? 3.1 : 1.6 + pulse * 2,
        flow: state.step === 'push' && state.done && !holding ? 1 : state.step === 'push' ? 0.35 : 0,
        lines: holding && state.hand === 'uplift' ? ring : 0,
        still,
      }, seconds)

      const peak = peakRef.current
      if (peak) {
        const show = frame !== null && state.step !== 'open' && frame.summit > 260
        peak.hidden = !show
        if (show) {
          const at = scene.project(...frame.peak, 0.12)
          peak.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`
          if (heightRef.current) heightRef.current.textContent = Math.round(frame.summit).toLocaleString(en ? 'en' : 'zh-CN')
        }
      }
      const hint = hintRef.current
      if (hint) {
        const show = (state.step === 'push' || state.step === 'free') && !holding && !state.done && state.catchUp === 0 && years < 1
        hint.hidden = !show
        if (show) {
          const at = scene.project(...CENTRE)
          hint.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`
        }
      }
      if (now - lastFacts > 250) {
        lastFacts = now
        const title = titleRef.current?.firstElementChild?.getBoundingClientRect()
        titleBottom = title ? title.bottom - root.getBoundingClientRect().top : 0
        if (frame) setFacts(before => (before.years === frame.years && before.history.length === frame.history.length ? before : { years: frame.years, summit: frame.summit, erodedM3: frame.erodedM3, history: frame.history }))
      }
    }
    request = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(request)
      observer.disconnect()
      stopObserving()
      valley.close()
      scene.dispose()
      sceneRef.current = null
      valleyRef.current = null
      frameRef.current = null
    }
  }, [capture, en, finish, go, incoming])

  useShareCapture(useCallback(() => sceneRef.current?.capture() ?? null, []))
  useShareableState({
    state: {
      step,
      ...(rain !== 1 ? { rain } : {}),
      ...((step === 'limit' || step === 'rain' || step === 'free') && facts.years > 0
        ? { age: Math.min(400, Math.round(facts.years / 10_000)), x: Math.round(live.current.at[0]), y: Math.round(live.current.at[1]) }
        : {}),
    },
  })

  // 一根手指按住是推地；两根手指，或者鼠标右键，是转和缩放。
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const turning = useRef(false)
  const place = (event: ReactPointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // 合成事件或已经结束的指针没法捕获，按下照样生效。
    }
    const at = place(event)
    pointers.current.set(event.pointerId, at)
    const state = live.current
    turning.current = pointers.current.size > 1 || event.button === 2 || state.step === 'open' || state.step === 'rest' || !sceneRef.current?.pick(at.x, at.y)
    state.press = turning.current ? null : at
    if (!turning.current) {
      state.auto = false
      if (state.step !== 'rain') lift()
    }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    const at = place(event)
    const state = live.current
    if (turning.current) {
      const others = [...pointers.current].filter(([id]) => id !== event.pointerId).map(([, p]) => p)
      const share = 1 / (others.length + 1)
      state.spin = Math.max(-32, Math.min(32, state.spin - (at.x - before.x) * 0.16 * share))
      if (others.length > 0) {
        const was = Math.hypot(before.x - others[0].x, before.y - others[0].y)
        const is = Math.hypot(at.x - others[0].x, at.y - others[0].y)
        zoom(was / Math.max(1, is))
      }
    } else state.press = at
    pointers.current.set(event.pointerId, at)
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId)
    live.current.press = null
  }
  const zoom = (by: number) => { live.current.zoom = Math.max(0.55, Math.min(1.25, live.current.zoom * by)) }
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      zoom(Math.exp(event.deltaY * 0.0012))
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => canvas.removeEventListener('wheel', wheel)
  }, [])

  // 键盘：聚焦画面后按住空格，等于按住地面。
  const onKeyDown = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (event.key !== ' ' || live.current.step === 'open' || live.current.step === 'rest') return
    event.preventDefault()
    if (!event.repeat && live.current.step !== 'rain') lift()
    live.current.keyPress = true
  }
  const letGo = () => { live.current.keyPress = false }

  const changeRain = (value: number) => {
    const state = live.current
    const frame = frameRef.current
    if (state.step === 'rain' && frame && state.catchUp === 0) {
      // 雨量没变就接着等。不然一直点“下一步”，永远等不到山变矮。
      if (state.changed && value === state.rain) return
      // 从改动前的山高算起；连着拖的时候只记第一次。
      const settled = !state.changed || frame.years > state.changed.years + RAIN_SETTLE_YEARS
      state.changed = { years: frame.years, summit: settled ? frame.summit : state.changed!.summit }
      finish(false)
    }
    pickRain(value)
  }
  const pour = () => {
    // 从别人的链接打开，雨已经最大，没有什么好演示的，直接往下走。
    if (live.current.rain === RAIN_MAX && !live.current.changed) return go('rest')
    let from = live.current.rain
    let begun = 0
    const more = () => {
      if (live.current.step !== 'rain') return
      // 山还在长，等它长到头再下大雨。
      if (live.current.catchUp > 0) { requestAnimationFrame(more); return }
      if (!begun) { begun = performance.now(); from = live.current.rain }
      const t = worldPrefersReducedMotion() ? 1 : Math.min(1, (performance.now() - begun) / 900)
      changeRain(Math.round((from + (RAIN_MAX - from) * t * t * (3 - 2 * t)) * 20) / 20)
      if (t < 1) requestAnimationFrame(more)
    }
    more()
  }
  const press = () => { lift(); live.current.auto = true }

  const metres = (value: number) => `${(Math.round(value / 10) * 10).toLocaleString(en ? 'en' : 'zh-CN')} ${tx('米')}`
  const lately = growthLately(facts.history)
  const steps = useMemo<Step<Chapter>[]>(() => [
    { id: 'open', chapter: 'valley', title: tx('雨刻出山谷'), enter: () => go('open'), seconds: 9 },
    { id: 'push', chapter: 'push', title: tx('按住地面，把它推高'), enter: () => go('push'), show: press, seconds: 6 },
    { id: 'limit', chapter: 'push', title: tx('一直按，它会一直长吗？'), enter: () => go('limit'), show: press, seconds: 7 },
    { id: 'rain', chapter: 'rain', title: tx('把雨下大'), enter: () => go('rain'), show: pour, seconds: 7 },
    { id: 'rest', chapter: 'rain', title: tx('松手以后'), enter: () => go('rest'), seconds: 16 },
    { id: 'free', chapter: 'free', title: tx('推一座你自己的山'), enter: () => go('free'), seconds: 12 },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [tx, go])

  const words: Record<StepId, { title: string; text: string }> = {
    open: { title: tx('雨刻出山谷'), text: tx('没有人画过它们。推起一块地，看雨自己动手。') },
    push: done
      ? { title: tx('这些河，没有人画'), text: tx('雨水往低处流，汇得越多，冲得越深。山谷就长成了树枝的样子。') }
      : { title: tx('按住地面，把它推高'), text: tx('雨一直在下。按住 1 秒，就过去 20 万年。') },
    limit: done
      ? { title: tx('山长到头了'), text: tx('山越高越陡，雨削得越快。现在你推多少，雨就削掉多少。') }
      : { title: tx('一直按，它会一直长吗？'), text: tx('按住别松手，盯着山顶的数字。') },
    rain: done
      ? { title: fall.to < fall.from ? tx('雨越大，山越矮') : tx('雨越小，山越高'), text: `${tx('地底下推得一样快，山顶却从')} ${metres(fall.from)} ${tx('变成了')} ${metres(facts.summit)}${tx('。')}` }
      : { title: tx('把雨下大'), text: tx('地还在往上推，快慢不变。只动雨量，看山顶。') },
    rest: done
      ? { title: tx('山，是推着才高的'), text: tx('没人再推，雨就把它磨成了丘陵。真的山慢得多，阿巴拉契亚山脉已经磨了三亿年。') }
      : { title: tx('松手以后'), text: tx('没有东西再推它了，雨还在下。') },
    free: { title: hand === 'rock' ? tx('画一道硬岩') : tx('推一座你自己的山'), text: hand === 'rock' ? tx('在河上画一笔，再让时间走，看河怎么过去。') : tx('按在哪里，山就长在哪里。') },
  }
  const { title, text } = words[step]

  return (
    <WorldStage id={WORLD_ID} label={tx('雨刻出山谷')} controls={controls} shade="none">
      <canvas
        ref={canvasRef}
        className="ean-canvas"
        data-step={step}
        tabIndex={0}
        aria-label={tx('一片正在下雨的山地。按住地面把它推高；聚焦后也可以按住空格键。')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={event => event.preventDefault()}
        onKeyDown={onKeyDown}
        onKeyUp={letGo}
        onBlur={letGo}
      />
      {failed && <p className="ean-fallback">{tx('这台设备没能启动三维画面。换一个浏览器，或者打开硬件加速再试。')}</p>}
      {!capture && (
        <>
          <div ref={peakRef} className="ean-peak" hidden>
            <span><b ref={heightRef} />{tx('米')}</span>
          </div>
          <div ref={hintRef} className="ean-hint" hidden aria-hidden="true"><span>{tx('按住这里')}</span></div>
          <div ref={titleRef} className="ean-title">
            <WorldTitle key={`${step}${done}${hand}`} opening={step === 'open'} title={title} text={text} />
          </div>
          {(step === 'rain' || step === 'free') && (
            <Transport
              label={tx('雨量')}
              min={RAIN_MIN}
              max={RAIN_MAX}
              step={0.05}
              value={rain}
              onChange={changeRain}
              start={tx('雨量')}
              readout={rain < 0.6 ? tx('干旱') : rain < 1.4 ? tx('普通') : rain < 2.2 ? tx('多雨') : tx('季风')}
              {...(step === 'free' ? {
                playing,
                playLabel: playing ? tx('让时间停下') : tx('让时间走'),
                onPlay: () => { if (playing) sounds.stop(); live.current.playing = !playing; setPlaying(!playing) },
              } : {})}
            />
          )}
          {step === 'free' && (
            <Tabs
              label={tx('手指的作用')}
              tabs={[{ id: 'uplift', label: tx('推高地面') }, { id: 'rock', label: tx('画硬岩') }]}
              value={hand}
              onChange={(next: Hand) => { live.current.hand = next; setHand(next) }}
            />
          )}
          {card && (
            <Card title={tx('这座山')} onClose={() => setCard(false)} closeLabel={tx('关闭')}>
              <Chart history={facts.history} label={tx('山顶高度的变化')} />
              <dl className="ean-facts">
                <div><dt>{tx('已经过去')}</dt><dd>{en ? `${(facts.years / 1e6).toFixed(2)} million years` : `${Math.round(facts.years / 10_000).toLocaleString('zh-CN')} 万年`}</dd></div>
                <div><dt>{lately < 0 ? tx('最近 50 万年变矮') : tx('最近 50 万年长高')}</dt><dd>{metres(Math.abs(lately))}</dd></div>
                <div><dt>{tx('和泰山比')}</dt><dd>{(facts.summit / MOUNT_TAI_M).toFixed(1)} {tx('倍高')}</dd></div>
                <div><dt>{tx('冲进海里的岩石')}</dt><dd>{tx('够把北京市埋进')} {Math.round(facts.erodedM3 / BEIJING_M2).toLocaleString(en ? 'en' : 'zh-CN')} {tx('米深')}</dd></div>
              </dl>
              <p className="ean-note">{tx('地形是用河流侵蚀模型算出来的，不是真实地点。画面里高度放大了 1.35 倍，细小的冲沟是示意。')}</p>
            </Card>
          )}
          <Tools>
            {step !== 'open' && <Tool icon={Info} label={tx('这座山')} pressed={card} onClick={() => setCard(value => !value)} />}
            {step !== 'open' && <Tool icon={ArrowCounterClockwise} label={tx('从平地重来')} onClick={() => go(step === 'free' ? 'free' : 'push')} />}
          </Tools>
          <StepBar
            world={WORLD_ID}
            label={tx('选择看哪一段')}
            chapters={[
              { id: 'valley', label: tx('山谷'), icon: Mountains },
              { id: 'push', label: tx('推高'), icon: HandPalm },
              { id: 'rain', label: tx('下雨'), icon: CloudRain },
              { id: 'free', label: tx('自己来'), icon: PencilSimpleLine },
            ]}
            steps={steps}
            now={step}
            shown={done}
          />
        </>
      )}
    </WorldStage>
  )
}

/** 山顶高度随时间的变化。 */
function Chart({ history, label }: { history: ReadonlyArray<number>; label: string }) {
  const { locale } = useI18n()
  const top = Math.max(1000, Math.ceil(Math.max(0, ...history) / 1000) * 1000)
  const span = Math.max(50, history.length - 1)
  const points = history.map((value, index) => `${((index / span) * 100).toFixed(2)},${(60 - (value / top) * 56).toFixed(2)}`).join(' ')
  const age = span * SAMPLE_YEARS
  return (
    <figure className="ean-chart">
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" role="img" aria-label={label}><polyline points={points} /></svg>
      <figcaption>
        <span>{label}</span>
        <span>{top.toLocaleString(locale === 'en' ? 'en' : 'zh-CN')} m · {locale === 'en' ? `${(age / 1e6).toFixed(1)} Myr` : `${Math.round(age / 10_000)} 万年`}</span>
      </figcaption>
    </figure>
  )
}
