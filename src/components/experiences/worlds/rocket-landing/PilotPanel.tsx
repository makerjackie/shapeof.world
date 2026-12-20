import { useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'

import { engineThrust, gravityAt, RETURNING_STAGE } from './flight-model'
import { ambientPressure } from './atmosphere'
import { fixed, MINUS, templateParts, thousands } from './format'
import { usePilotText } from './pilot-copy'
import { PilotChart, ThrottleChart, type ChartAttempt } from './PilotChart'
import { TOPPLE_SPEED } from './play-display'
import {
  heldMoment,
  PLAY_SPEEDS,
  THROTTLE_MAX_PERCENT,
  THROTTLE_MIN_PERCENT,
  windowInGame,
  type PilotLevel,
  type PilotOutcome,
  type PilotPoint,
  type PilotRun,
  type PilotSetup,
  type PilotSummary,
} from './play-mode'
import { STAGE1 } from './vehicle-spec'
import './styles/pilot.css'

/** What the game's controls show; the numbers that change every frame are written by refs. */
export type PilotUi = {
  level: PilotLevel
  attempt: number
  lit: boolean
  outcome: PilotOutcome | null
  /** The result card is open. */
  result: boolean
  speed: number
  paused: boolean
  /** Level 2: the throttle setting, percent. */
  percent: number
  /** Level 1: the best height is shown once the first attempt has ended. */
  bestKnown: boolean
}

/** Elements the game loop writes into every frame (no React render for a changing number). */
export type PilotReadoutRefs = {
  altitude: HTMLElement | null
  altitudeUnit: HTMLElement | null
  speedLabel: HTMLElement | null
  speed: HTMLElement | null
  propellant: HTMLElement | null
  ratio: HTMLElement | null
  throttle: HTMLElement | null
  lever: HTMLElement | null
  predictor: HTMLElement | null
  clock: HTMLElement | null
}

export function newPilotReadouts(): PilotReadoutRefs {
  return { altitude: null, altitudeUnit: null, speedLabel: null, speed: null, propellant: null, ratio: null, throttle: null, lever: null, predictor: null, clock: null }
}

function setText(element: HTMLElement | null, text: string) {
  if (element && element.textContent !== text) element.textContent = text
}

/** Write one frame of the game's readouts. `labels` are already translated. */
export function writePilotReadouts(
  refs: PilotReadoutRefs,
  point: PilotPoint,
  labels: { down: string; up: string; still: string },
  missionClock: string,
): void {
  const h = point.h
  if (h >= 1000) {
    setText(refs.altitude, (h / 1000).toFixed(2))
    setText(refs.altitudeUnit, 'km')
  } else {
    setText(refs.altitude, h >= 100 ? Math.round(h).toString() : h.toFixed(1))
    setText(refs.altitudeUnit, 'm')
  }
  const v = point.v
  setText(refs.speedLabel, v > 0.05 ? labels.up : v < -0.05 ? labels.down : labels.still)
  const speed = Math.abs(v)
  setText(refs.speed, speed < 100 ? speed.toFixed(1) : Math.round(speed).toString())
  setText(refs.propellant, fixed(Math.max(0, point.m - STAGE1.dryMass) / 1000, 2))
  if (point.firing) {
    const thrust = engineThrust(RETURNING_STAGE.propulsion, point.throttle, ambientPressure(h))
    setText(refs.ratio, fixed(thrust / (point.m * gravityAt(h)), 2))
  } else setText(refs.ratio, '—')
  setText(refs.clock, missionClock)
}

/** The setting on the lever (and the dial's figure), percent. */
export function writePilotThrottle(refs: PilotReadoutRefs, percent: number | null): void {
  setText(refs.throttle, percent === null ? '' : `${Math.round(percent)}%`)
  if (refs.lever) {
    const share = percent === null ? 0 : (percent - THROTTLE_MIN_PERCENT) / (THROTTLE_MAX_PERCENT - THROTTLE_MIN_PERCENT)
    refs.lever.style.setProperty('--rl-lever', share.toFixed(3))
  }
}

function Sentence({ text, values }: { text: string; values: Record<string, string> }): ReactNode {
  return templateParts(text, values).map((part, index) => (part.value ? <b key={index}>{part.text}</b> : part.text))
}

const LEVEL_TITLES: Record<PilotLevel, string> = { 1: '第一关', 2: '第二关', 3: '自动控制' }
const LEVEL_RULES: Record<PilotLevel, string> = {
  1: '只能点一次火，油门固定在 {k}，不能调。什么时候点，它才正好停在甲板上？',
  2: '点火以后能调油门，60% 到 100%（↑ ↓ 键，或拖油门杆）。最低档的推力也大于重力，所以它悬停不了。早一点、晚一点点火都试试。',
  3: '参考飞行的制导：在 {alt} 千米点火，之后每一步算出“正好在甲板上把速度降到 1.4 米每秒”要的减速度，换成油门。看它怎么一路调。',
}

/** Top left: which level, its rule, the way out. */
export function PilotBrief({
  setup,
  ui,
  reducedMotion,
  onLevel,
  onExit,
}: {
  setup: PilotSetup
  ui: PilotUi
  reducedMotion: boolean
  onLevel: (level: PilotLevel) => void
  onExit: () => void
}) {
  const tx = usePilotText()
  const values = { k: `${Math.round(setup.heldThrottle * 100)}%`, alt: fixed(heldMoment(setup).altitude / 1000, 1) }
  return (
    <section className="rl-pilot-brief" aria-label={tx('你来点火')}>
      <header className="rl-pilot-brief-head">
        <h2>{tx('你来点火')}</h2>
        <div className="rl-pilot-levels" role="group" aria-label={tx('关卡')}>
          {([1, 2, 3] as const).map((level) => (
            <button key={level} type="button" aria-pressed={ui.level === level} onClick={() => onLevel(level)}>
              {tx(LEVEL_TITLES[level])}
            </button>
          ))}
        </div>
        <button type="button" className="rl-panel-close" aria-label={tx('退出“你来点火”')} title={tx('退出（Esc）')} onClick={onExit}>
          ×
        </button>
      </header>
      <p className="rl-pilot-rule">
        <Sentence text={tx(LEVEL_RULES[ui.level])} values={values} />
      </p>
      <p className="rl-pilot-keys">
        {ui.level === 2 ? tx('空格点火 · ↑ ↓ 调油门 · R 重来 · P 暂停') : ui.level === 1 ? tx('空格点火 · R 重来 · P 暂停') : tx('R 重来 · P 暂停')}
      </p>
      {ui.paused && !ui.lit && ui.level !== 3 ? (
        <p className="rl-pilot-wait">{reducedMotion ? tx('已减少动态效果：按 ▶ 或空格开始下落。') : tx('暂停中：按 ▶ 或空格开始。')}</p>
      ) : null}
    </section>
  )
}

/** The lever: drag or tap along it, or use the keys while it has the focus. */
function ThrottleLever({
  percent,
  disabled,
  refs,
  onPercent,
  label,
}: {
  percent: number
  disabled: boolean
  refs: RefObject<PilotReadoutRefs>
  onPercent: (percent: number) => void
  label: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const fromPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = track.current?.getBoundingClientRect()
    if (!box) return
    const share = 1 - (event.clientY - box.top) / Math.max(1, box.height)
    onPercent(THROTTLE_MIN_PERCENT + Math.min(1, Math.max(0, share)) * (THROTTLE_MAX_PERCENT - THROTTLE_MIN_PERCENT))
  }
  const onKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'PageUp' ? 10 : event.key === 'PageDown' ? -10 : event.key === 'Home' ? 100 : event.key === 'End' ? -100 : 0
    if (step === 0) return
    event.preventDefault()
    onPercent(percent + step)
  }
  return (
    <div
      ref={(element) => {
        track.current = element
        if (refs.current) refs.current.lever = element
      }}
      className="rl-pilot-lever"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={THROTTLE_MIN_PERCENT}
      aria-valuemax={THROTTLE_MAX_PERCENT}
      aria-valuenow={Math.round(percent)}
      aria-valuetext={`${Math.round(percent)}%`}
      aria-disabled={disabled}
      aria-orientation="vertical"
      onKeyDown={onKey}
      onPointerDown={(event) => {
        if (disabled) return
        dragging.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        fromPointer(event)
      }}
      onPointerMove={(event) => {
        if (dragging.current) fromPointer(event)
      }}
      onPointerUp={(event) => {
        dragging.current = false
        event.currentTarget.releasePointerCapture(event.pointerId)
      }}
      onPointerCancel={() => {
        dragging.current = false
      }}
    >
      <span className="rl-pilot-lever-fill" aria-hidden="true" />
      <span className="rl-pilot-lever-tick is-top" aria-hidden="true">
        100%
      </span>
      <span className="rl-pilot-lever-tick is-bottom" aria-hidden="true">
        60%
      </span>
    </div>
  )
}

/** Bottom: the four readouts, the ignition button in the thumb zone, the lever, the clock. */
export function PilotControls({
  ui,
  refs,
  canIgnite,
  best,
  onIgnite,
  onPercent,
  onSpeed,
  onPause,
  onRestart,
  cameras,
}: {
  ui: PilotUi
  refs: RefObject<PilotReadoutRefs>
  canIgnite: boolean
  /** Level 1, once the first attempt is over: where the one moment is (km). */
  best: string | null
  onIgnite: (event: ReactPointerEvent<HTMLButtonElement> | null) => void
  onPercent: (percent: number) => void
  onSpeed: (speed: number) => void
  onPause: () => void
  onRestart: () => void
  cameras: ReactNode
}) {
  const tx = usePilotText()
  const bind = (key: keyof PilotReadoutRefs) => (element: HTMLElement | null) => {
    if (refs.current) refs.current[key] = element
  }
  const done = ui.outcome !== null
  const ignite = done ? tx('再来一次') : ui.level === 3 ? tx('自动') : ui.lit ? tx('已点火') : tx('点火')
  return (
    <>
      <div className="rl-pilot-bar">
        <section className="rl-readouts rl-pilot-readouts" aria-label={tx('飞行读数')}>
          <dl>
            <div data-readout="alt">
              <dt>{tx('高度')}</dt>
              <dd>
                <span ref={bind('altitude')} />
                <small ref={bind('altitudeUnit')} />
              </dd>
            </div>
            <div data-readout="descent">
              <dt ref={bind('speedLabel')}>{tx('下降速度')}</dt>
              <dd>
                <span ref={bind('speed')} />
                <small>m/s</small>
              </dd>
            </div>
            <div data-readout="prop">
              <dt>
                {tx('剩余推进剂')}
                <span className="rl-tbd">{tx('（待核对）')}</span>
              </dt>
              <dd>
                <span ref={bind('propellant')} />
                <small>t</small>
              </dd>
            </div>
            <div data-readout="ratio">
              <dt>{tx('推重比')}</dt>
              <dd>
                <span ref={bind('ratio')} />
              </dd>
            </div>
          </dl>
          <p className="rl-pilot-predict" ref={bind('predictor')} aria-live="off" />
          {best ? (
            <p className="rl-pilot-best">
              <Sentence text={tx('最佳点火高度：{h} 千米')} values={{ h: best }} />
            </p>
          ) : null}
        </section>
        <div className="rl-pilot-stick">
          {ui.level !== 1 ? (
            <ThrottleLever percent={ui.percent} disabled={ui.level === 3 || done} refs={refs} onPercent={onPercent} label={tx('油门')} />
          ) : null}
          <button
            type="button"
            className={`rl-pilot-ignite ${ui.lit && !done ? 'is-lit' : ''} ${done ? 'is-again' : ''}`}
            disabled={!done && !canIgnite}
            aria-label={done ? tx('再来一次（空格）') : tx('点火（空格）')}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.preventDefault()
              if (done) onRestart()
              else onIgnite(event)
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              if (done) onRestart()
              else onIgnite(null)
            }}
          >
            <strong>{ignite}</strong>
            <small ref={bind('throttle')} />
          </button>
        </div>
      </div>
      <div className="rl-pilot-row">
        <button type="button" className="rl-play" aria-pressed={!ui.paused} aria-label={ui.paused ? tx('继续') : tx('暂停')} title={tx('暂停（P）')} onClick={onPause}>
          <span aria-hidden="true">{ui.paused ? '▶' : '❚❚'}</span>
        </button>
        <span className="rl-clock" ref={bind('clock')} />
        <div className="rl-speeds" role="group" aria-label={tx('倍速')}>
          {PLAY_SPEEDS.map((value) => (
            <button key={value} type="button" aria-pressed={ui.speed === value} onClick={() => onSpeed(value)}>
              {value === 0.25 ? '¼×' : value === 0.5 ? '½×' : '1×'}
            </button>
          ))}
        </div>
        <button type="button" className="rl-pilot-restart" title={tx('重来（R）')} onClick={onRestart}>
          {tx('重来')}
        </button>
        <div className="rl-scroll rl-scroll-cams rl-pilot-cams">{cameras}</div>
      </div>
    </>
  )
}

const OUTCOME_TITLES: Record<PilotOutcome, string> = {
  landed: '落稳了',
  crash: '撞上甲板',
  climb: '停在半空，又往上飞',
  dry: '推进剂用完了',
  unlit: '没有点火',
}

const seconds = (value: number) => fixed(Math.abs(value), Math.abs(value) < 0.1 ? 3 : 2)
const km = (metres: number) => fixed(metres / 1000, 2)
const speedText = (value: number) => (value < 100 ? fixed(value, 1) : thousands(value))
const percent = (k: number) => `${Math.round(k * 100)}%`

/** The result card: what happened, the numbers, why, and the chart. */
export function PilotResult({
  setup,
  run,
  summary,
  attempts,
  autopilotFrom,
  approximate,
  onRestart,
  onNext,
  onAutopilot,
  onTakeOver,
  onCopy,
  copied,
  onClose,
}: {
  setup: PilotSetup
  run: PilotRun
  summary: PilotSummary
  attempts: ReadonlyArray<ChartAttempt>
  /** Level 3: where the guidance took over (s after the start), and whether that was the player's moment. */
  autopilotFrom: { at: number; mine: boolean } | null
  /** Opened from a link whose throttle record had to be thinned. */
  approximate: boolean
  onRestart: () => void
  onNext: (() => void) | null
  onAutopilot: (() => void) | null
  onTakeOver: (() => void) | null
  onCopy: () => void
  copied: boolean
  onClose: () => void
}) {
  const tx = usePilotText()
  const s = summary
  const moment = heldMoment(setup)
  const window = windowInGame(setup)
  const facts: Array<{ text: string; values: Record<string, string> }> = []
  if (s.ignition !== null && s.ignitionAltitude !== null) {
    if (s.level === 1 && s.fromBest !== null) {
      facts.push(
        Math.abs(s.fromBest) < 0.0005
          ? { text: '在 {h} 千米点火，正好是最佳时刻。', values: { h: km(s.ignitionAltitude) } }
          : { text: s.fromBest < 0 ? '在 {h} 千米点火，比最佳时刻早 {d} 秒。' : '在 {h} 千米点火，比最佳时刻晚 {d} 秒。', values: { h: km(s.ignitionAltitude), d: seconds(s.fromBest) } },
      )
    } else if (s.offset !== null) {
      facts.push(
        Math.abs(s.offset) < 0.0005
          ? { text: '在 {h} 千米点火，和参考飞行同一刻。', values: { h: km(s.ignitionAltitude) } }
          : { text: s.offset < 0 ? '在 {h} 千米点火，比参考飞行早 {d} 秒。' : '在 {h} 千米点火，比参考飞行晚 {d} 秒。', values: { h: km(s.ignitionAltitude), d: seconds(s.offset) } },
      )
    }
  }
  if (s.outcome === 'climb' && s.stopAltitude !== null) facts.push({ text: '在 {h} 米高处速度到零，接着往上飞。', values: { h: Math.round(s.stopAltitude).toString() } })
  else if (s.touchdownSpeed !== null) {
    facts.push(
      s.outcome === 'landed'
        ? { text: '触地速度 {v} 米每秒（着陆腿按能吸收 3 米每秒算，示意）。', values: { v: speedText(s.touchdownSpeed) } }
        : s.touchdownSpeed > TOPPLE_SPEED
          ? { text: '以 {v} 米每秒撞上甲板（倒下的画面是示意）。', values: { v: speedText(s.touchdownSpeed) } }
          : { text: '以 {v} 米每秒撞上甲板，超过着陆腿能吸收的 3 米每秒（示意）。', values: { v: speedText(s.touchdownSpeed) } },
    )
  }
  if (s.outcome === 'dry' && s.dryAltitude !== null) facts.push({ text: '推进剂在 {h} 米高处烧完。', values: { h: Math.round(s.dryAltitude).toString() } })

  let why: { text: string; values: Record<string, string> } | null = null
  if (s.level === 1) {
    if (s.outcome === 'climb' && s.minThrust !== null && s.weight !== null) {
      const fmin = Math.round(s.minThrust / 1000)
      const w = Math.round(s.weight / 1000)
      why = {
        text: '点早了：这一档推力在半空就把它刹停了。它悬停不了：就算收到最低档，推力 {fmin} 千牛也大于重力 {w} 千牛（{fmin} ÷ {w} = {ratio}），只能往上飞。',
        values: { fmin: thousands(fmin), w: thousands(w), ratio: fixed(fmin / w, 2) },
      }
    } else if (s.outcome === 'crash') why = { text: '点晚了：剩下的高度不够，这一档油门减不下来。', values: {} }
    else if (s.outcome === 'landed') why = { text: '按准了：速度和高度一起到零。油门不调时，能落稳的时刻只有约 {w} 秒宽，所以真的火箭要边烧边调油门（第二关）。', values: { w: fixed(moment.late - moment.early, 2) } }
    else if (s.outcome === 'unlit') why = { text: '没点火：以 {v} 米每秒撞上甲板。', values: { v: speedText(s.touchdownSpeed ?? 0) } }
  } else if (s.level === 2 || (s.level === 3 && autopilotFrom?.mine)) {
    const need = s.need ? percent(s.need.throttle) : ''
    if (s.outcome === 'landed') why = { text: s.level === 3 ? '自动控制从这一刻也能落稳：每一步重算要的油门。' : '落稳了：点火时刻在窗口里，油门也跟上了。', values: {} }
    else if (s.outcome === 'climb') why = { text: '油门开大了：它在半空就停住了。悬停不了（最低档的推力也大于重力），只能往上飞。', values: {} }
    else if (s.verdict === 'late') why = { text: '点得太晚：从这一刻开到 100% 也减不下来。', values: {} }
    else if (s.verdict === 'propellant' || s.outcome === 'dry')
      why = {
        text: '点得太早：烧得久，一部分推进剂只用来托住重量；点着以后迎面的空气刹车也只剩约四分之一（模型的示意数），{fuel} 吨推进剂不够烧到底。',
        values: { fuel: fixed((s.propellantAtIgnition ?? 0) / 1000, 1) },
      }
    else if (s.outcome === 'crash') why = { text: '点火时刻在窗口里（从这一刻一档 {need} 就能落稳），但油门小了。', values: { need } }
  } else if (s.level === 3) {
    why = {
      text: '自动控制在 {h} 千米点火（参考飞行就在这里点；这时一档不变要 {need}，上下都有余量），之后每 0.02 秒重算一次要的油门，一路在 {kmin} 到 {kmax} 之间调，以 {v} 米每秒触地。',
      values: {
        h: km(s.ignitionAltitude ?? 0),
        need: s.need ? percent(s.need.throttle) : '',
        kmin: percent(s.lowestThrottle ?? 0),
        kmax: percent(s.highestThrottle ?? 0),
        v: speedText(s.touchdownSpeed ?? 0),
      },
    }
  }

  const windowLine =
    s.level === 1
      ? { text: '油门不调：只有约 {w} 秒宽的一刻能落稳。第二关油门能调，窗口宽到提前 {early} 秒到推迟 {late} 秒。', values: { w: fixed(moment.late - moment.early, 2), early: fixed(Math.abs(window.early), 1), late: fixed(window.late, 1) } }
      : { text: '窗口：提前 {early} 秒到推迟 {late} 秒点火都能落稳（一档油门算的，和“点火窗口”面板一样）；油门不调时只有约 {w} 秒。', values: { early: fixed(Math.abs(window.early), 1), late: fixed(window.late, 1), w: fixed(moment.late - moment.early, 2) } }

  return (
    <section className={`rl-panel rl-pilot-result is-${s.outcome}`} aria-label={tx('结果')} aria-live="polite">
      <header className="rl-panel-head">
        <h3>{tx(OUTCOME_TITLES[s.outcome])}</h3>
        <button type="button" className="rl-panel-close" aria-label={tx('关闭')} onClick={onClose}>
          ×
        </button>
      </header>
      <ul className="rl-pilot-facts">
        {facts.map((fact, index) => (
          <li key={index}>
            <Sentence text={tx(fact.text)} values={fact.values} />
          </li>
        ))}
      </ul>
      {approximate ? <p className="rl-compare-note">{tx('这个链接里的油门记录简化过（原来那次调得太勤，链接装不下），结果和原来可能差一点。')}</p> : null}
      {why ? (
        <p className="rl-pilot-why">
          <Sentence text={tx(why.text)} values={why.values} />
        </p>
      ) : null}
      <PilotChart setup={setup} attempts={attempts} show={s.level === 1 ? 'moment' : 'window'} />
      {s.level !== 1 ? <ThrottleChart attempts={attempts.filter((a) => a.run.ignition !== null)} /> : null}
      <p className="rl-pilot-legend">
        <i className="is-fall" aria-hidden="true" /> {tx('不点火的下落')} <i className="is-you" aria-hidden="true" /> {tx('你的这次')}
        {attempts.some((a) => a.tone === 'other') ? (
          <>
            {' '}
            <i className="is-other" aria-hidden="true" /> {tx('你上一关的那次')}
          </>
        ) : null}
        {attempts.some((a) => a.tone === 'auto') ? (
          <>
            {' '}
            <i className="is-auto" aria-hidden="true" /> {tx('自动控制')}
          </>
        ) : null}
      </p>
      <p className="rl-pilot-axes">{tx('横轴是下降速度，纵轴是高度（按 √高度 画，匀减速是一条直线）。')}</p>
      <p className="rl-pilot-window">
        <Sentence text={tx(windowLine.text)} values={windowLine.values} />
      </p>
      <p className="rl-compare-note">{tx('示意：只算竖直方向；点火后保留的阻力（25%）和点火时剩的推进剂（7.75 吨）是模型的示意数，窗口的早端取决于它们。')}</p>
      <div className="rl-pilot-actions">
        <button type="button" className="rl-pilot-primary" onClick={onRestart}>
          {tx('再来一次')}
        </button>
        {onNext ? (
          <button type="button" onClick={onNext}>
            {tx('下一关')}
          </button>
        ) : null}
        {onAutopilot ? (
          <button type="button" onClick={onAutopilot}>
            {tx('看自动控制')}
          </button>
        ) : null}
        {onTakeOver ? (
          <button type="button" onClick={onTakeOver}>
            {tx('让自动控制从你的点火时刻接手')}
          </button>
        ) : null}
        <button type="button" onClick={onCopy}>
          {copied ? tx('链接已复制') : tx('复制这一次的链接')}
        </button>
      </div>
    </section>
  )
}
