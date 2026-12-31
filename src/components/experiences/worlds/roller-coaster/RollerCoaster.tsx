import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowCounterClockwise, CircleNotch, Pause, Play, TrendDown, TrendUp } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, StepBar, Tools, Tool, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { hands } from './drag'
import { Scene } from './Scene'
import { RideSound } from './sound'
import { Ride, type Chapter, type Page } from './ride'
import './styles/roller-coaster.css'

const WORLD = 'roller-coaster'

// The frame loop owns these two text nodes. Preserve them between updates so that
// the rest of the title does not have to be reconciled at the train's frame rate.
function writeReading(element: HTMLSpanElement | null, value: number) {
  if (!element) return
  const text = value.toFixed(1)
  const node = element.firstChild
  if (!node) element.textContent = text
  else if (node.nodeValue !== text) node.nodeValue = text
}

function Facts({ rows }: { rows: [string, ReactNode, string][] }) {
  return (
    <dl className="rc-facts">
      {rows.map(([label, value, unit]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {value}
            <small>{unit}</small>
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function RollerCoaster({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    calm = useWorldReducedMotion()
  const [ride] = useState(() => new Ride()),
    scene = useRef<Scene | null>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [ui, setUI] = useState(ride.status),
    [failed, fail] = useState(false)
  const flag = useRef<HTMLDivElement>(null),
    left = useRef<HTMLDivElement>(null),
    right = useRef<HTMLDivElement>(null)
  const gripA = useRef<HTMLDivElement>(null),
    gripB = useRef<HTMLDivElement>(null)
  const high = useRef<HTMLSpanElement>(null),
    fast = useRef<HTMLSpanElement>(null)
  const invalidate = useRef<() => void>(() => {})
  const redraw = useCallback(() => invalidate.current(), [])
  useShareCapture(useCallback(() => scene.current?.capture(ride) ?? null, [ride]))

  useEffect(() => {
    ride.calm = calm
    redraw()
  }, [calm, ride, redraw])
  useEffect(() => {
    const screen = canvas.current!
    let picture: Scene
    try {
      picture = scene.current = new Scene(screen, ride)
    } catch (e) {
      console.error(e)
      fail(true)
      return
    }
    const audio = new RideSound()
    let frame = 0,
      last = 0,
      stamp = '',
      afterglow = 0
    const queue = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(update)
    }
    const refresh = () => {
      afterglow = performance.now() + (picture.marks ? 920 : 2320)
      queue()
    }
    invalidate.current = refresh
    const controls = hands(screen, ride, picture, refresh)
    function resize() {
      const r = screen.getBoundingClientRect()
      if (!r.width || !r.height) return
      picture.resize(r.width, r.height)
      refresh()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(screen)
    resize()
    function update(now: number) {
      frame = 0
      const dt = last && !document.hidden && !isWorldPaused() ? Math.min(0.06, (now - last) * 0.001) : 0
      last = now
      ride.tick(dt)
      const drifting = !ride.calm && !ride.held && !ride.paused && now < afterglow
      const moving = ride.running && !ride.paused && !ride.held
      audio.update(ride)
      picture.draw(ride, dt, !drifting && !moving && (!screen.dataset.active || ride.held))
      const marks = picture.marks
      for (const [el, p] of [
        [flag.current, marks.second],
        [left.current, marks.left],
        [right.current, marks.right],
        [gripA.current, marks.opposite],
        [gripB.current, marks.loop],
      ] as const) {
        if (!el) continue
        const ready = picture.lens.progress > 0.76
        el.style.opacity = ready ? '1' : '0'
        el.style.transform = 'translate3d(' + p.x.toFixed(2) + 'px,' + p.y.toFixed(2) + 'px,0)'
      }
      if (high.current) {
        writeReading(high.current, ride.course.rail.at(ride.train.s).y)
        writeReading(fast.current, Math.abs(ride.train.v) * 3.6)
      }
      const status = ride.status,
        key = JSON.stringify(status)
      const changed = key !== stamp
      if (changed) {
        stamp = key
        setUI(status)
      }
      // Give newly mounted labels a frame to attach to the car, flag and loops.
      if (!isWorldPaused() && (changed || picture.lens.transition || drifting || moving)) queue()
      else last = 0
    }
    const visible = () => {
      last = 0
      refresh()
    }
    const unsubscribe = subscribeWorldPlayback({ onResume: visible })
    document.addEventListener('visibilitychange', visible)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls()
      unsubscribe()
      document.removeEventListener('visibilitychange', visible)
      audio.dispose()
      picture.dispose()
      scene.current = null
    }
  }, [ride, redraw])

  const enter = (p: Page) => () => {
    ride.enter(p)
    redraw()
  }
  const show = () => {
    ride.demonstrate()
    redraw()
  }
  const title = tx('过山车没有发动机，凭什么跑完全程？')
  const steps: Step<Chapter>[] = [
    { id: 'lift', chapter: 'lift', title, enter: enter('lift'), show },
    { id: 'drop', chapter: 'drop', title: tx('第二坡能一样高吗？'), enter: enter('drop'), show, seconds: 13 },
    { id: 'loops', chapter: 'loops', title: tx('圈为什么像水滴？'), enter: enter('loops'), show },
    { id: 'top', chapter: 'loops', title: tx('倒过来，怎么还坐得稳？'), enter: enter('top'), show },
  ]
  const { page, ready, rewind, shown, tall, playing, pressure, finished, passed } = ui
  function words() {
    if (page === 'lift')
      return ready ? (
        <WorldTitle title={tx('链条只拉这一次')} text={tx('车已经到了最高处。点一下车头，放它走。')} />
      ) : (
        <WorldTitle opening title={title} text={tx('抓住车头，沿红轨往上拖。')} />
      )
    if (page === 'drop')
      return (
        <WorldTitle
          title={passed ? tx('翻过第二坡了') : rewind ? tx('差一点，又滑回来了') : tall ? tx('两座坡一样高了') : tx('第二坡能一样高吗？')}
          text={
            passed
              ? tx('要翻过这座坡，还得剩点速度。把第二面旗拉到和第一面一样高。')
              : rewind
                ? tx('车轮和风一路消耗能量。把第二坡往下拖一点，再试试。')
                : tall
                  ? tx('下坡把高度换成速度，上坡再换回来。看看车能爬多高。')
                  : tx('尾光越长，车越快。按住能停，再把第二面旗往上拖。')
          }
          more={
            <Facts
              rows={[
                [tx('离地'), <span ref={high} />, tx('米')],
                [tx('时速'), <span ref={fast} />, tx('公里')],
              ]}
            />
          }
        />
      )
    if (page === 'loops')
      return (
        <WorldTitle
          title={tx('圈为什么像水滴？')}
          text={
            ui.shape < 0.5
              ? tx('底下转得太急，座位推得更重。把右圈往里捏。')
              : (playing || finished) && ui.shape === 1
                ? tx('车在底下快，在顶上慢。水滴圈底下弯得缓，顶上弯得急。')
                : tx('一样快地进圈，底下弯得缓，人就轻些。拉宽右圈试试。')
          }
        >
          <Action
            outline
            icon={playing && !ui.paused ? Pause : finished ? ArrowCounterClockwise : Play}
            onClick={() => {
              if (playing) ride.paused = !ride.paused
              else if (finished) ride.reshape(ride.shape)
              else ride.race()
              redraw()
            }}
          >
            {playing ? (ui.paused ? tx('继续') : tx('暂停')) : finished ? tx('回看最重的一刻') : tx('一起放车')}
          </Action>
        </WorldTitle>
      )
    const zero = Math.abs(pressure) < 0.001
    return (
      <WorldTitle
        title={zero ? tx('刚好不压座位') : pressure < 0 ? tx('现在靠压杆了') : tx('倒过来，怎么还坐得稳？')}
        text={
          zero
            ? tx('只靠重力，恰好就能拐过这个弯。')
            : pressure < 0
              ? tx('重力会让人比车落得快。压杆兜住人，下轮扣住轨道。')
              : tx('车冲得快，座位得推着你向下拐。向右拖慢，看金球。')
        }
        more={
          <Facts
            rows={[
              [tx('圈顶时速'), (ui.speed * 3.6).toFixed(1), tx('公里')],
              [pressure < 0 && !zero ? tx('压杆推力') : tx('座位推力'), zero ? '0' : Math.abs(pressure).toFixed(2), tx('倍体重')],
            ]}
          />
        }
      />
    )
  }
  return (
    <WorldStage id={WORLD} label={tx('过山车为什么不掉下来？')} controls={controls} shade="none">
      <canvas className="rc-viewport" data-page={page} data-ready={ready || undefined} ref={canvas} aria-label={title} />
      <div key={page + (ready ? 'top' : '')} className="rc-copy" data-page={page}>
        {words()}
      </div>
      {page === 'drop' && (
        <div className="rc-mark rc-flag" data-down={tall || undefined} data-experience-overlay="true" ref={flag}>
          <i />
        </div>
      )}
      {page === 'loops' && (
        <>
          {!playing &&
            !finished &&
            [gripA, gripB].map((ref, i) => (
              <div
                key={i}
                data-experience-overlay="true"
                aria-hidden="true"
                className="rc-mark rc-grip"
                data-left={i === 0 || undefined}
                data-in={ui.shape < 0.5 || undefined}
                ref={ref}
              >
                <i />
              </div>
            ))}
          {[left, right].map((ref, i) => (
            <div key={i} className="rc-mark rc-value" data-experience-overlay="true" ref={ref}>
              <div>
                <span>{i === 0 || ui.shape === 0 ? tx('正圆') : ui.shape === 1 ? tx('水滴') : tx('你的圈')}</span>
                <strong>
                  {ui.g[i].toFixed(1)} <small>g</small>
                </strong>
              </div>
            </div>
          ))}
          <p className="rc-note" data-experience-overlay="true">
            {playing || finished ? tx('此刻的推力相当于几倍体重，弹簧已放大。') : tx('最大推力相当于几倍体重，弹簧已放大。')}
          </p>
        </>
      )}
      {failed && <p className="rc-note">{tx('无法显示三维画面，请检查浏览器的图形加速。')}</p>}
      {page === 'top' && (
        <p className="rc-note" data-experience-overlay="true">
          {tx('金球代替你，弹簧和压杆已放大。')}
        </p>
      )}
      <Tools>
        {page === 'drop' && playing && (
          <Tool
            icon={ui.paused ? Play : Pause}
            label={ui.paused ? tx('继续') : tx('暂停')}
            onClick={() => {
              ride.paused = !ride.paused
              redraw()
            }}
          />
        )}
        {(page !== 'lift' || shown) && <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={enter(page)} />}
      </Tools>
      <StepBar
        world={WORLD}
        label={tx('选择体验')}
        steps={steps}
        now={page}
        shown={shown}
        chapters={[
          { id: 'lift', label: tx('上坡'), icon: TrendUp },
          { id: 'drop', label: tx('松手'), icon: TrendDown },
          { id: 'loops', label: tx('转圈'), icon: CircleNotch },
        ]}
      />
    </WorldStage>
  )
}
