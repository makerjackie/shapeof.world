import { ArrowsIn, ArrowsOut } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Hint, StepBar, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { clamp, ease, flight, lerp } from './model'
import { theatre } from './theatre'
import './styles/webb.css'

type Chapter = 'pack' | 'unfold'
type Grab = { pointer: number; x: number; start: number; direction: number }

// One reversible path, including closing the fairing and leaving the launcher.
// Never interpolate individual mesh transforms or carry a pose across a seek.
function view(at: number) {
  return { close: clamp(at+2), release: clamp(at+1), time: clamp(at) }
}

export function WebbTelescope({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof theatre> | null>(null)
  const [broken, setBroken] = useState(false)
  const [chapter,setChapter] = useState<Chapter>('pack')
  const [at,show] = useState(-2)
  const live = useRef(-2)
  const moving = useRef(0), hand = useRef<Grab | null>(null)
  const [playing,setPlaying] = useState(false)
  const playbackTarget = useRef<0 | 1>(1)

  useEffect(() => {
    try {
      stage.current = theatre(canvas.current!, () => view(live.current))
    } catch (error) {
      console.error(error)
      setBroken(true)
    }
    return () => {
      cancelAnimationFrame(moving.current)
      stage.current?.dispose()
      stage.current = null
    }
  }, [])

  const place = (value: number, automatic = false) => {
    const from = live.current
    if (from === value) return
    live.current = value
    stage.current?.invalidate()
    // The 3D rig follows every frame. While playing, update the controls only
    // at chapter edges, a new date or a subpixel move of the transport thumb.
    if (!automatic || Number.isInteger(from) || Number.isInteger(value) ||
      (value > 0 && (Math.floor(value*512) !== Math.floor(from*512) || flight(value).day !== flight(from).day))) {
      show(value)
    }
  }
  const stop = () => {
    cancelAnimationFrame(moving.current)
    moving.current = 0
    show(live.current)
    setPlaying(false)
  }
  const travel = (to: number, duration: number, tour = false, arrived?: () => void) => {
    stop()
    hand.current = null
    const from = live.current
    const finish = () => {
      place(to)
      stop()
      arrived?.()
    }
    if (from === to || worldPrefersReducedMotion()) return finish()
    let last = 0, elapsed = 0
    setPlaying(tour)
    const update = (now: number) => {
      if (last) elapsed += clamp(now-last,0,66)
      last = now
      const cursor = clamp(elapsed/duration)
      if (cursor === 1) return finish()
      // Individual hinges already ease in and out on the flight timeline.
      place(lerp(from,to,tour ? cursor : ease(0,1,cursor)),true)
      moving.current = requestAnimationFrame(update)
    }
    moving.current = requestAnimationFrame(update)
  }
  const seek = (value: number) => {
    stop()
    playbackTarget.current = value === 1 ? 0 : 1
    place(value)
  }
  const play = (to: 0 | 1) => {
    if (live.current < 0) return travel(0,880,false,() => play(to))
    playbackTarget.current = to
    travel(to,Math.max(820,21000*Math.abs(to-live.current)),true)
  }
  // Keep the fairing, separation and deployment on distinct stretches of
  // the path, including on a direct tab change or replay.
  const packUp = () => {
    if (live.current > 0) return travel(0,1500,false,packUp)
    setChapter('pack')
    if (live.current > -1) return travel(-1,990,false,packUp)
    travel(-2,1030)
  }
  const launch = () => {
    if (live.current < -1) return travel(-1,980,false,launch)
    setChapter('unfold')
    playbackTarget.current = 1
    travel(0,1440)
  }
  const crossing = () => chapter === 'pack' ? live.current > -1 : live.current < 0
  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    // Resting a finger during separation must not skip the rest of the shot.
    if (!crossing()) stop()
    hand.current = { pointer: e.pointerId, x: e.clientX, start: live.current, direction: chapter==='unfold' ? 1 : 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const drag = (e: PointerEvent<HTMLCanvasElement>) => {
    const grip = hand.current
    if (!grip || e.pointerId !== grip.pointer) return
    if (crossing()) {
      grip.x = e.clientX
      return
    }
    if (moving.current) {
      stop()
      grip.start = live.current
    }
    const dx = e.clientX-grip.x
    const width = e.currentTarget.clientWidth
    const packing = chapter==='pack'
    // An integer travel makes returning to the same CSS pixel reciprocal,
    // even after the far endpoint has snapped to exactly 100%.
    const distance = packing ? Math.min(248, Math.round(width*.32)) : Math.min(810, Math.round(width*.76))
    if (!grip.direction) {
      if (Math.abs(dx) < 1) return
      // Either half can lead the closing motion. The same grip can back out.
      grip.direction = grip.start <= -1.999 ? Math.sign(dx) : grip.start >= -1.001 ? -Math.sign(dx)
        : grip.x < e.currentTarget.getBoundingClientRect().left + width*.59 ? 1 : -1
    }
    const low = packing ? -2 : 0
    grip.start = clamp(grip.start,low,low+1)
    const delta = grip.direction * dx / distance
    const value = clamp(grip.start+delta,low,low+1)
    if (value !== grip.start+delta) {
      grip.x = e.clientX
      grip.start = value
    }
    playbackTarget.current = 1
    place(value)
  }
  const end = (e: PointerEvent<HTMLCanvasElement>) => {
    if (hand.current?.pointer !== e.pointerId) return
    hand.current = null
    if (crossing()) return
    if (chapter==='pack' && live.current > -1.085) travel(-1,210)
    if (chapter==='unfold' && live.current>.996) place(1)
    if (chapter==='unfold' && live.current<.004) place(0)
  }

  const pack = chapter==='pack'
  const question = tx('六米半的镜子，怎么塞进火箭？')
  const { day } = flight(at)
  const dayText = day === 0 ? tx('发射当天') : tx('发射后第 {n} 天').replace('{n}',String(day))
  const tabs = [
    { id:'pack', label: tx('装进去'), icon: ArrowsIn },
    { id:'unfold', label: tx('拆开'), icon: ArrowsOut },
  ] as const
  const steps: Step<Chapter>[] = [
    { id:'pack', chapter:'pack', title: question, enter: packUp,
      show: () => travel(-1, moving.current ? 820 : 1230) },
    { id:'unfold', chapter:'unfold', title: tx('展开韦布'), enter: launch,
      show: () => playing ? travel(1,1520) : play(1), seconds: 24 },
  ]
  const to = at === 1 ? 0 : at <= 0 ? 1 : playbackTarget.current
  const done = pack ? at===-1 : at===1
  const action = pack ? done ? tx('拖动分开整流罩') : tx('拖动合上整流罩') : tx('往右拖展开，往左拖折回。')

  return (
    <WorldStage id="webb-telescope" label={tx('折起来的望远镜')} controls={controls} shade="none">
      <canvas ref={canvas} className="webb-space" data-chapter={chapter} aria-label={action}
        onPointerDown={start} onPointerMove={drag} onPointerUp={end} onLostPointerCapture={end} onPointerCancel={end} />
      {broken && <p className="webb-error" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {pack ? <>
        <WorldTitle opening title={question} text={tx('火箭里留给韦布的空间，只有 4.57 米宽。')}
          more={<Hint>{action} · {tx('装配示意')}</Hint>} />
      </> : <>
        <WorldTitle title={dayText} text={action} />
        {at >= 0 && <Transport label={tx('展开进度')} value={clamp(at)} playing={playing}
          playLabel={playing ? tx('暂停') : to === 0 ? tx('折回去') : tx('展开韦布')}
          onPlay={() => playing ? stop() : play(to)}
          onChange={seek}
          note={tx('时间压缩，暗部提亮')} />}
      </>}
      <StepBar world="webb-telescope" label={tx('折起来的望远镜')} chapters={tabs} steps={steps} now={chapter} shown={done} />
    </WorldStage>
  )
}
export { WebbTelescope as worldRenderer }
