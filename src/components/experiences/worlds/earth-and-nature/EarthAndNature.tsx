import './styles/EarthAndNature.css'

import { ArrowRight } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { DoHint, useFiveBeats, type Beat } from '~/components/experiences/five-beat'
import { Action, WorldTitle } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'

import {
  GRID,
  RAIN_MAX,
  RAIN_MIN,
  createLandscape,
  maxHeight,
  paintHardRock,
  pressUplift,
  step,
  type Landscape,
} from './landscape-model'
import { LandscapeScene } from './landscape-scene'

/** 时间比例：按住 1 秒 = 20 万年。 */
const YEARS_PER_SECOND = 200_000
/** 一帧最多前进的年数，掉帧时不让一步跨太大。 */
const MAX_STEP_YEARS = 8_000
/** 手掌的半径（格子）：约 9 公里。 */
const PALM_CELLS = 22
const ROCK_BRUSH_CELLS = 2.6
/** 按满一百五十万年，进入“看”：到这时山顶已经长不动了（模型里约 4,400 米封顶）。 */
const SEE_AT_YEARS = 1_500_000
const HALF_MILLION = 500_000
/** 泰山主峰海拔（米），拿来比山高。 */
const MOUNT_TAI_M = 1545
/** 北京市面积（平方米），拿来比冲走的岩石。 */
const BEIJING_M2 = 16_410e6
const HISTORY_SAMPLES = 160
/** 开场那条山脉：抬升 180 万年，先算好一段，剩下的边算边给人看。 */
const OPENING_YEARS = 1_800_000
const OPENING_STEP = 15_000
const OPENING_READY = 600_000

type Tool = 'uplift' | 'rock'

/** 沿一条斜线抬升一段时间，雨同时在刻：开场和海报里的山脉。 */
function growRange(landscape: Landscape, until: number): Landscape {
  while (landscape.years < until) {
    for (let k = 0; k <= 12; k += 1) {
      const t = k / 12
      pressUplift(landscape, GRID * (0.34 + 0.34 * t), GRID * (0.62 - 0.22 * t), PALM_CELLS * 0.8, 0.6)
    }
    step(landscape, OPENING_STEP)
  }
  return landscape
}

function isCaptureMode(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('capture') === '1'
}

type Readout = {
  years: number
  summit: number
  erodedM3: number
  history: Array<number>
}

export function EarthAndNature({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const en = locale === 'en'

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
  const handRef = useRef<HTMLDivElement>(null)

  const { beat, goto } = useFiveBeats(controls, { start: 'ask' })
  const [tool, setTool] = useState<Tool>('uplift')
  const [rain, setRain] = useState(1)
  const [paused, setPaused] = useState(false)
  const [pressing, setPressing] = useState(false)
  const [released, setReleased] = useState(false)
  /** 头 50 万年和最近 50 万年各长高多少米。 */
  const [growth, setGrowth] = useState({ first: 0, last: 0 })
  const [autoPushing, setAutoPushing] = useState(false)
  const [readout, setReadout] = useState<Readout>({ years: 0, summit: 0, erodedM3: 0, history: [] })
  const [webglFailed, setWebglFailed] = useState(false)

  const [capture] = useState(isCaptureMode)
  const [initialLandscape] = useState(() => growRange(createLandscape(), capture || worldPrefersReducedMotion() ? OPENING_YEARS : OPENING_READY))
  const landscapeRef = useRef<Landscape>(initialLandscape)
  const live = useRef({
    beat: 'ask' as Beat,
    tool: 'uplift' as Tool,
    rain: 1,
    paused: false,
    press: null as { x: number; y: number } | null,
    keyPress: false,
    /** 点了“按不住？”以后，替他一直按住地块中心，直到进入“看”。 */
    autoPress: false,
    history: [] as Array<number>,
    /** 上一次给山顶曲线取样时的模拟年份。 */
    lastSample: 0,
    interacted: false,
    /** 山顶在平地、50 万年、100 万年时的高度。 */
    marks: [] as Array<number>,
    capture,
  })

  useEffect(() => {
    live.current.beat = beat
    live.current.tool = tool
    live.current.rain = rain
    live.current.paused = paused
  }, [beat, tool, rain, paused])

  const markInteraction = useCallback(() => {
    if (live.current.interacted) return
    live.current.interacted = true
    controls.registerInteraction()
  }, [controls])

  // 场景和动画循环：模拟一直在跑，雨一直在下。
  useEffect(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    let scene: LandscapeScene
    try {
      scene = new LandscapeScene(canvas, GRID)
    } catch {
      setWebglFailed(true)
      return
    }
    let reducedMotion = worldPrefersReducedMotion()
    const stopObserving = observeWorldReducedMotion(() => {
      reducedMotion = worldPrefersReducedMotion()
    })

    const resize = () => scene.resize(root.clientWidth, root.clientHeight)
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(root)

    let frameId = 0
    let last = performance.now()
    let lastReadout = 0
    let glow = 0
    const tick = (now: number) => {
      // rAF 的时间戳可能比 performance.now() 稍早，第一帧会是负数。
      const seconds = Math.max(0, Math.min(0.05, (now - last) / 1000))
      last = now
      const state = live.current
      const landscape = landscapeRef.current

      let pushing = false
      const target = state.press
        ? scene.pick(state.press.x, state.press.y)
        : state.keyPress || state.autoPress
          ? { gx: (GRID - 1) / 2, gy: (GRID - 1) / 2 }
          : null
      if (state.beat === 'ask' && landscape.years < OPENING_YEARS) growRange(landscape, landscape.years + OPENING_STEP)
      if (target && state.beat !== 'ask') {
        if (state.tool === 'rock' && state.beat === 'lab') paintHardRock(landscape, target.gx, target.gy, ROCK_BRUSH_CELLS)
        else {
          pressUplift(landscape, target.gx, target.gy, PALM_CELLS)
          pushing = true
        }
      }

      // 五拍里时间只在按住的时候走（按住 1 秒 = 20 万年），一松手就停；
      // “看”和“懂”停住，结论卡上的读数和“看”的时候一样。实验室里时间一直走。
      const advancing = state.beat === 'lab' || (state.beat === 'do' && pushing)
      if (!state.paused && !state.capture && advancing) {
        const years = Math.min(MAX_STEP_YEARS, YEARS_PER_SECOND * seconds)
        step(landscape, years, state.rain)
        if (landscape.years - state.lastSample >= 20_000) {
          state.lastSample = landscape.years
          state.history.push(maxHeight(landscape))
          if (state.history.length > HISTORY_SAMPLES) state.history.shift()
        }
      }

      if (state.beat === 'do' && landscape.years >= state.marks.length * HALF_MILLION) state.marks.push(maxHeight(landscape))
      if (state.beat === 'do' && landscape.years >= SEE_AT_YEARS) {
        state.beat = 'see'
        setGrowth({ first: state.marks[1] - state.marks[0], last: maxHeight(landscape) - state.marks[2] })
        if (state.autoPress) {
          state.autoPress = false
          setAutoPushing(false)
          setPressing(false)
        }
        goto('see')
      }

      const wantGlow = state.capture || state.beat === 'see' ? 1 : 0
      glow += (wantGlow - glow) * Math.min(1, seconds * 3)

      const card = cardRef.current
      const top = topRef.current
      scene.render(landscape, {
        riverGlow: glow,
        focus: glow,
        opening: state.beat === 'ask' ? 1 : 0,
        rain: state.rain,
        bottomInset: card?.offsetHeight ? card.offsetHeight + 24 : 30,
        // 手机上标题在画面上方，电脑上在左边，不占高度。
        topInset: top && root.clientWidth <= 720 ? top.getBoundingClientRect().bottom - root.getBoundingClientRect().top : 90,
        reducedMotion,
      }, seconds)

      // “按住这里”：贴在地块中心，没按的时候才出现。
      const hint = hintRef.current
      if (hint) {
        const show = state.beat === 'do' && !state.press && !state.keyPress && !state.autoPress
        hint.hidden = !show
        if (show) {
          const centre = (GRID - 1) / 2
          const at = scene.project(centre, centre, landscape.height[Math.round(centre) * GRID + Math.round(centre)])
          hint.style.transform = `translate(${at.x}px, ${at.y}px)`
        }
      }
      const hand = handRef.current
      if (hand) {
        hand.hidden = !state.press
        if (state.press) hand.style.transform = `translate(${state.press.x}px, ${state.press.y}px)`
      }

      if (now - lastReadout > 180) {
        lastReadout = now
        setReadout({
          years: landscape.years,
          summit: maxHeight(landscape),
          erodedM3: landscape.erodedM3,
          history: state.history.slice(),
        })
      }
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frameId)
      observer.disconnect()
      stopObserving()
      scene.dispose()
    }
  }, [goto])

  // 拖不动（按不住）的人：点一下，替他按住地块中心。
  const autoPush = () => {
    live.current.autoPress = true
    setAutoPushing(true)
    setPressing(true)
    markInteraction()
  }

  const pointerPosition = (event: ReactPointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (live.current.beat === 'ask') return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // 合成事件或已经结束的指针没法捕获，按下照样生效。
    }
    live.current.press = pointerPosition(event)
    setReleased(false)
    setPressing(true)
    markInteraction()
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!live.current.press) return
    live.current.press = pointerPosition(event)
  }
  const onPointerUp = () => {
    if (!live.current.press) return
    live.current.press = null
    setReleased(true)
    setPressing(false)
  }

  // 键盘：聚焦画布后按住空格，等于按住地块中心。
  const onKeyDown = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (event.key !== ' ' || live.current.beat === 'ask') return
    event.preventDefault()
    live.current.keyPress = true
    setPressing(true)
    markInteraction()
  }
  const onKeyUp = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (event.key !== ' ') return
    live.current.keyPress = false
    setReleased(true)
    setPressing(false)
  }

  const restart = () => {
    landscapeRef.current = createLandscape()
    live.current.history = []
    live.current.lastSample = 0
    live.current.marks = []
  }

  const startFlat = () => {
    markInteraction()
    restart()
    setTool('uplift')
    setRain(1)
    setPaused(false)
    setReleased(false)
    goto('do')
  }

  const formatYears = (years: number) => {
    if (en) {
      if (years < 1_000_000) return `${Math.round(years / 1000).toLocaleString('en')} thousand years`
      return `${(years / 1_000_000).toFixed(1)} million years`
    }
    if (years < 100_000_000) return `${Math.round(years / 10_000).toLocaleString('zh-CN')} 万年`
    return `${(years / 100_000_000).toFixed(2)} 亿年`
  }
  const formatMetres = (metres: number) => `${Math.round(metres).toLocaleString(en ? 'en' : 'zh-CN')} m`
  const taiRatio = (readout.summit / MOUNT_TAI_M).toFixed(1)
  const beijingMetres = Math.round(readout.erodedM3 / BEIJING_M2)
  const metres = (value: number) => Math.round(value / 10) * 10
  const slowed = growth.last < growth.first * 0.8

  const sparkline = (() => {
    const values = readout.history
    if (values.length < 2) return null
    const top = Math.max(500, ...values) * 1.1
    const points = values
      .map((value, index) => `${((index / (HISTORY_SAMPLES - 1)) * 100).toFixed(1)},${(30 - (value / top) * 28).toFixed(1)}`)
      .join(' ')
    return (
      <svg className="ean-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points} />
      </svg>
    )
  })()

  const stats = (
    <div className="ean-stats" aria-live="off">
      <div>
        <small>{tx('已过去')}</small>
        <strong>{formatYears(readout.years)}</strong>
      </div>
      <div>
        <small>{tx('最高峰')}</small>
        <strong>{formatMetres(readout.summit)}</strong>
        <em>≈ {taiRatio} {tx('座泰山')}</em>
      </div>
      <div className="ean-stats-chart">
        <small>{tx('山顶高度的变化')}</small>
        {sparkline}
      </div>
    </div>
  )

  return (
    <div ref={rootRef} className={`oss-experience ean-experience is-${beat}${pressing ? ' is-pressing' : ''}${capture ? ' is-capture' : ''}`}>
      <canvas
        ref={canvasRef}
        className="ean-canvas"
        tabIndex={0}
        aria-label={tx('一块正在下雨的地。按住地面把它推高；聚焦后也可以按住空格键。')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      />
      {webglFailed && <p className="ean-fallback">{tx('这台设备没能启动三维画面。换一个浏览器，或者打开硬件加速再试。')}</p>}

      <div ref={hintRef} className="ean-hint" hidden aria-hidden="true">
        <span className="ean-hint-ring" />
        <span className="ean-hint-text">{tx('按住这里，把地推高')}</span>
      </div>
      <div ref={handRef} className="ean-hand" hidden aria-hidden="true">
        <span className="ean-hand-ring" />
        <span className="ean-hand-text">
          {tool === 'rock' && beat === 'lab' ? tx('你在画硬岩') : tx('你的手：把地往上推')}
        </span>
      </div>

      <div ref={topRef} className="ean-title">
        {beat === 'ask' && (
          <WorldTitle title={tx('雨怎么刻出这些山谷？')} text={tx('没有人画过它们。从一块平地推起，看雨自己动手。')}>
            <Action primary icon={ArrowRight} onClick={startFlat}>{tx('从一块平地开始')}</Action>
          </WorldTitle>
        )}
        {beat === 'do' && <WorldTitle title={tx('按住地面，把它推高')} text={tx('雨一直在下。按住 1 秒，就过去 20 万年。')} />}
        {beat === 'see' && (
          <WorldTitle
            title={slowed ? tx('山长到头了') : tx('山谷是雨自己刻的')}
            text={slowed
              ? <>{tx('头 50 万年长高')} {metres(growth.first).toLocaleString(en ? 'en' : 'zh-CN')} {tx('米，最近 50 万年只长')} {metres(growth.last).toLocaleString(en ? 'en' : 'zh-CN')} {tx('米。山越高越陡，雨削得越狠，最后推多少就削多少。')}</>
              : tx('你一直在推，雨也一直在削。山越高越陡，雨削得越狠。')}
          >
            <Action primary icon={ArrowRight} onClick={() => goto('lab')}>{tx('换个雨量试试')}</Action>
            <Action onClick={startFlat}>{tx('从平地重来')}</Action>
          </WorldTitle>
        )}
        {beat === 'lab' && (
          <WorldTitle
            title={tool === 'rock' ? tx('在河谷上画一道硬岩') : tx('雨越大，山越矮')}
            text={tool === 'rock' ? tx('看河流怎样对付它。') : tx('拖动降雨，再推一座山，比比能长多高。')}
          />
        )}
      </div>

      <div ref={cardRef} className="ean-card" aria-live="polite" hidden={beat === 'ask'}>
        {beat === 'do' && (
          <DoHint
            hint={pressing ? tx('别松手') : released ? tx('继续按住，山还没长成') : tx('按住地面不放')}
            tail={tx('，手指可以拖动。')}
            fallback={autoPushing ? undefined : { label: tx('按不住？点这里替你按住'), onClick: autoPush }}
          >
            {stats}
          </DoHint>
        )}

        {beat === 'see' && (
          <>
            <p>{tx('这些河也没人画。雨水往低处流，汇得越多冲得越狠，就刻出了树枝一样的山谷。')}</p>
            {stats}
            <p className="ean-note">{tx('河流冲刷模型（Whipple & Tucker 1999）。地形是算出来的，高度放大 2.6 倍。')}</p>
          </>
        )}

        {beat === 'lab' && (
          <>
            <div className="ean-tools" role="group" aria-label={tx('手指的作用')}>
              <button type="button" aria-pressed={tool === 'uplift'} onClick={() => setTool('uplift')}>{tx('推高地面')}</button>
              <button type="button" aria-pressed={tool === 'rock'} onClick={() => setTool('rock')}>{tx('画一道硬岩')}</button>
            </div>
            <label className="ean-slider">
              <span>{tx('降雨')}</span>
              <input
                type="range"
                min={RAIN_MIN}
                max={RAIN_MAX}
                step={0.05}
                value={rain}
                onChange={(event) => setRain(Number(event.target.value))}
              />
              <output>
                {rain < 0.6 ? tx('干旱') : rain < 1.4 ? tx('普通') : rain < 2.2 ? tx('多雨') : tx('季风')} · ×{rain.toFixed(1)}
              </output>
            </label>
            {stats}
            <p className="ean-note">
              {tx('冲进海里的岩石，已经够把整个北京市铺高')} {beijingMetres.toLocaleString(en ? 'en' : 'zh-CN')} {tx('米。')}
            </p>
            <div className="ean-row">
              <button type="button" className="ean-ghost" onClick={() => setPaused((value) => !value)}>
                {paused ? tx('继续') : tx('暂停')}
              </button>
              <button type="button" className="ean-ghost" onClick={restart}>{tx('换一块新地')}</button>
              <button type="button" className="ean-skip" onClick={startFlat}>{tx('从头再走一遍')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
