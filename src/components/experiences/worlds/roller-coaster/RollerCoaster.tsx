import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowCounterClockwise,
  CircleNotch,
  Disc,
  ArrowsInLineVertical,
  Wrench,
  Pause,
  Play,
  TrendDown,
  TrendUp,
  PencilSimple,
  Armchair,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, Pin, Tabs, StepBar, Tool, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useShareCapture, useShareableState, useIncomingShareState } from '~/components/experiences/useShareableState'
import { useNextWorld } from '~/components/experiences/next-world'
import { useExperienceI18n } from '~/i18n/experience'
import { markWorldContact } from '~/lib/app-bridge'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { isPreset, type Design } from './line'
import { Viewfinder } from './Viewfinder'
import { openRide, publish } from './share'
import { hands } from './drag'
import { Scene } from './Scene'
import { RideSound } from './sound'
import type { Chapter, Page } from './ride'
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
  const incoming = useIncomingShareState()
  const next = useNextWorld()
  const plane = /(?:^|\/)flight\./.test(next?.image ?? '') || /飞机|heavy fly/i.test(next?.title ?? '')
  const [ride] = useState(() => openRide(incoming)),
    scene = useRef<Scene | null>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [ui, setUI] = useState(ride.status),
    [failed, fail] = useState(false)
  const flag = useRef<HTMLDivElement>(null),
    left = useRef<HTMLDivElement>(null),
    right = useRef<HTMLDivElement>(null)
  const dots = useRef<(HTMLDivElement | null)[]>([])
  const gripA = useRef<HTMLDivElement>(null),
    gripB = useRef<HTMLDivElement>(null)
  const actionPoint = useRef<HTMLDivElement>(null),
    marksRef = useRef<(HTMLDivElement | null)[]>([])
  const high = useRef<HTMLSpanElement>(null),
    fast = useRef<HTMLSpanElement>(null)
  const invalidate = useRef<() => void>(() => {})
  const redraw = useCallback(() => invalidate.current(), [])
  useShareableState({
    state: publish(ride),
    summary: ride.park ? tx('我在海边造了一条过山车，来坐一趟。') : tx('把一个正圆捏成水滴，看看座位还会推你多重。'),
    question: ride.park ? tx('这列车能跑到终点吗？') : tx('过山车为什么不掉下来？'),
  })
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
        ...marks.pins.map((p, i) => [dots.current[i], p] as const),
        [flag.current, marks.second],
        [actionPoint.current, marks.handle],
        ...marks.contacts.map((p, i) => [marksRef.current[i], p] as const),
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
      if (ride.page === 'spring') {
        writeReading(high.current, Math.max(0, ride.riderLoad))
      } else if (high.current) {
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
    markWorldContact()
    ride.demonstrate()
    redraw()
  }
  const title = tx('过山车没有发动机，凭什么跑完全程？')
  const steps: Step<Chapter>[] = [
    { id: 'lift', chapter: 'lift', title, enter: enter('lift'), show },
    { id: 'drop', chapter: 'drop', title: tx('第二坡能一样高吗？'), enter: enter('drop'), show, seconds: 13 },
    { id: 'spring', chapter: 'spring', title: tx('一根弹簧'), enter: enter('spring'), show, seconds: 9 },
    { id: 'loops', chapter: 'loops', title: tx('圈为什么像水滴？'), enter: enter('loops'), show },
    { id: 'top', chapter: 'loops', title: tx('倒过来，怎么还坐得稳？'), enter: enter('top'), show },
    { id: 'wheels', chapter: 'wheels', title: tx('三排轮子'), enter: enter('wheels'), show },
    { id: 'build', chapter: 'build', title: tx('你来造'), enter: enter('build'), show, seconds: 16 },
    { id: 'ride', chapter: 'ride', title: tx('坐上去'), enter: enter('ride'), seconds: 29 },
  ]
  const { page, ready, rewind, shown, tall, playing, pressure, finished, passed } = ui
  const preset = (['gentle', 'wild', 'short'] as const).find((k) => isPreset(ui.heights, k))
  const stopped = ui.phase === 'stalled' || ui.phase === 'return'
  const done = ui.phase === 'parked'
  const riding = page === 'ride' && !calm && playing && !ui.paused && ['coast', 'braking', 'lights'].includes(ui.phase)
  const operate = (fn: () => void) => () => {
    fn()
    redraw()
  }
  const pause = operate(() => {
    ride.paused = !ride.paused
  })
  function words() {
    if (page === 'build')
      return (
        <WorldTitle
          title={done ? tx('跑完了，灯亮了') : stopped ? tx('差一点，往回滑了') : playing ? tx('它能跑多远？') : tx('你来造一条过山车')}
          text={
            done
              ? tx('点分享，把这条轨道送给朋友坐。')
              : stopped
                ? tx('把拦住车的坡拉低些，再放车。')
                : playing
                  ? tx('头排越重，轨道越红。变轻的地方会变蓝。')
                  : tx('上下拖动圆点，改好坡再放车。')
          }
        >
          <Action outline icon={playing && !ui.paused ? Pause : Play} onClick={playing ? pause : operate(() => ride.runLine())}>
            {playing ? (ui.paused ? tx('继续') : tx('暂停')) : finished ? tx('再放一次') : tx('放车')}
          </Action>
        </WorldTitle>
      )
    if (page === 'ride')
      return (
        <WorldTitle
          title={
            done
              ? plane
                ? tx('飞机没有轨道，靠什么拐弯？')
                : tx('灯都亮了，下一站去哪儿？')
              : stopped
                ? tx('这道坡太高了')
                : ui.seat === 'front'
                  ? tx('坐在头排')
                  : tx('坐在尾排')
          }
          text={
            done
              ? undefined
              : stopped
                ? tx('回去把坡拉低，或换一条线路。')
                : calm
                  ? tx('从旁边看，头排和尾排在不同时刻越过坡顶。')
                  : tx('拖动画面看四周。换到另一排，过坡的感觉一样吗？')
          }
        >
          {stopped && (
            <Action outline icon={PencilSimple} onClick={enter('build')}>
              {tx('回去改坡')}
            </Action>
          )}
          {done && (
            <Action outline icon={ArrowCounterClockwise} onClick={enter('ride')}>
              {tx('再坐一趟')}
            </Action>
          )}
        </WorldTitle>
      )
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
    if (page === 'spring')
      return (
        <WorldTitle
          title={ui.flying ? tx('肚子一空，座位没在推你') : ui.light ? tx('快到坡顶，身体变轻了') : tx('谷底，座位把你往上推')}
          text={
            ui.flying
              ? tx('轨道向下弯得急，人偶离座了。压杆接住了它。')
              : finished
                ? tx('往上掰坡顶，让人偶离座试试。')
                : tx('看座下的弹簧。按住画面，随时停下。')
          }
          more={<Facts rows={[[tx('座位推力'), <span ref={high} />, tx('倍体重')]]} />}
        />
      )
    if (page === 'wheels')
      return (
        <WorldTitle
          title={ui.caught ? tx('下轮扣住了轨道') : ui.airborne ? tx('轮子离开了轨道') : tx('轮子为什么有三排？')}
          text={
            ui.caught
              ? tx('坡顶要把车往下拉，这时轮到下轮出力。')
              : ui.airborne
                ? tx('车还想往前，轨道已向下弯。装回下轮再看。')
                : tx('上轮承重，侧轮导向。取下蓝色的下轮试试。')
          }
        >
          <Action
            outline
            icon={Wrench}
            onClick={() => {
              markWorldContact()
              ride.testAxle(!ride.axle.fixed)
              redraw()
            }}
          >
            {ui.wheels ? tx('取下下轮') : tx('装回下轮')}
          </Action>
        </WorldTitle>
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
              : tx('车快，座位就得推你向下拐。向右拖慢，看人偶。')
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
      <canvas
        tabIndex={0}
        className="rc-viewport"
        data-page={page}
        data-ready={ready || undefined}
        ref={canvas}
        aria-label={steps.find((step) => step.id === page)?.title}
      />
      <div key={page + (ready ? 'top' : '')} className="rc-copy" data-page={page} data-riding={riding || undefined}>
        {words()}
      </div>
      {page === 'build' && (
        <>
          <Tabs<Design | 'custom'>
            label={tx('选择线路')}
            tabs={[
              { id: 'gentle', label: tx('温柔的') },
              { id: 'wild', label: tx('刺激的') },
              { id: 'short', label: tx('跑不完的') },
            ]}
            value={preset ?? 'custom'}
            onChange={(choice) => {
              if (choice !== 'custom') ride.preset(choice)
              redraw()
            }}
          />
          {!playing &&
            ui.heights.map((v, i) => {
              const title = [tx('第一座坡'), tx('第一个谷底'), tx('第二座坡'), tx('第二个谷底'), tx('第三座坡')][i]
              return (
                <div
                  className="rc-mark rc-point"
                  data-handle={i}
                  key={i}
                  data-experience-overlay="true"
                  ref={(el) => {
                    dots.current[i] = el
                  }}
                  onKeyDown={(event) => {
                    const dy = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
                    if (!dy) return
                    event.preventDefault()
                    ride.change(i, v + dy * (event.shiftKey ? 0.25 : 1))
                    redraw()
                  }}
                >
                  <Pin
                    label={title + ' ' + v + ' ' + tx('米')}
                    onClick={operate(() => ride.change(i, v + (v >= (i % 2 ? 7 : 24) ? -1 : 1)))}
                  />
                </div>
              )
            })}
        </>
      )}
      {page === 'ride' && !done && !stopped && (
        <Tabs
          label={tx('选择座位')}
          tabs={[
            { id: 'front', label: tx('头排') },
            { id: 'back', label: tx('尾排') },
          ]}
          value={ui.seat}
          onChange={(choice) => {
            ride.switchSeat(choice)
            redraw()
          }}
        />
      )}
      {page === 'drop' && (
        <div className="rc-mark rc-flag" data-down={tall || undefined} data-experience-overlay="true" ref={flag}>
          <i />
        </div>
      )}
      {page === 'spring' && finished && !ui.flying && (
        <div className="rc-mark rc-flag" data-experience-overlay="true" ref={actionPoint}>
          <i />
        </div>
      )}
      {page === 'wheels' &&
        !playing &&
        !finished &&
        [tx('上轮'), tx('侧轮'), tx('下轮')].map((name, i) => (
          <div
            data-experience-overlay="true"
            className="rc-mark rc-wheel"
            data-wheel={i}
            ref={(el) => {
              marksRef.current[i] = el
            }}
            key={i}
          >
            <span>{name}</span>
          </div>
        ))}
      {page === 'wheels' && (
        <p className="rc-note" data-experience-overlay="true">
          {tx('轮组剖面，慢放。')}
        </p>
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
                  {ui.g[i].toFixed(1)} <small>{tx('倍体重')}</small>
                </strong>
              </div>
            </div>
          ))}
          <p className="rc-note" data-experience-overlay="true">
            {playing || finished ? tx('此刻的推力，弹簧已放大。') : tx('最重的一刻，弹簧已放大。')}
          </p>
        </>
      )}
      {failed && <p className="rc-note">{tx('无法显示三维画面，请检查浏览器的图形加速。')}</p>}
      {(page === 'top' || page === 'spring') && (
        <p className="rc-note" data-experience-overlay="true">
          {tx('座椅剖面，弹簧和离座间隙已放大。')}
        </p>
      )}
      <Viewfinder ride={ride} refresh={redraw} enabled={page === 'ride' && !calm && !finished}>
        {page === 'spring' && finished && <Tool icon={Play} label={tx('再过一遍')} onClick={operate(() => ride.startSpring())} />}
        {(page === 'drop' || page === 'spring' || page === 'wheels' || page === 'ride') && playing && (
          <Tool
            icon={ui.paused ? Play : Pause}
            label={ui.paused ? tx('继续') : tx('暂停')}
            onClick={() => {
              ride.paused = !ride.paused
              redraw()
            }}
          />
        )}
        {(page !== 'lift' || shown) && (
          <Tool
            icon={ArrowCounterClockwise}
            label={tx('重来')}
            onClick={page === 'build' ? operate(() => ride.preset('wild')) : enter(page)}
          />
        )}
      </Viewfinder>
      <StepBar
        world={WORLD}
        label={tx('选择体验')}
        steps={steps}
        now={page}
        shown={shown}
        chapters={[
          { id: 'lift', label: tx('上坡'), icon: TrendUp },
          { id: 'drop', label: tx('松手'), icon: TrendDown },
          { id: 'spring', label: tx('一根弹簧'), icon: ArrowsInLineVertical },
          { id: 'loops', label: tx('转圈'), icon: CircleNotch },
          { id: 'wheels', label: tx('三排轮子'), icon: Disc },
          { id: 'build', label: tx('你来造'), icon: PencilSimple },
          { id: 'ride', label: tx('坐上去'), icon: Armchair },
        ]}
      />
    </WorldStage>
  )
}
