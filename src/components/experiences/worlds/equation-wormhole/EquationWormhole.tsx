import { Footprints, HouseLine, Info, ArrowsClockwise } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { ambience } from './ambience'
import { atPass, Journey, restore } from './journey'
import type { Chapter } from './projection'
import { Stage } from './stage'
import './styles/EquationWormhole.css'

const ID = 'equation-wormhole'

export function EquationWormhole({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [visit, setVisit] = useState(() => restore(incoming))
  const [path] = useState(() => new Journey(visit))
  const [ready, setReady] = useState(false), [broken, setBroken] = useState(false)
  const [info, setInfo] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null), capture = useRef<() => string | null>(null)
  const { step, yaw, travel, seen } = visit
  useShareableState({ state: step === 'court' ? {} : { trip: step, az: yaw, ...(step === 'cross' ? { at: travel } : { seen }) } })
  useShareCapture(useCallback(() => capture.current?.() ?? null, []))

  useEffect(() => {
    const element = canvas.current!
    const sound = ambience()
    let stage: Stage | undefined, active = true, loaded = false, shown = false
    let last = 0, elapsed = 0, frame = 0, calm = worldPrefersReducedMotion()
    const fail = (e: unknown) => {
      if (!active) return
      console.error(e)
      loaded = false
      setBroken(true)
    }
    const schedule = () => {
      if (!frame && active && loaded && !document.hidden) frame = requestAnimationFrame(paint)
    }
    function paint(now: number) {
      frame = 0
      if (!stage || !loaded || document.hidden) return
      const dt = last ? Math.min(.08, (now - last) / 1000) : 0
      last = now
      path.tick(calm ? 2 : dt)
      if (!calm) elapsed += dt
      try {
        sound.mix(stage.draw(path.pose, elapsed), elapsed)
        if (!shown) { setReady(true); shown = true }
      } catch (e) { fail(e) }
      if (!calm || path.moving) schedule()
    }
    const resize = () => { stage?.resize(); schedule() }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    const show = () => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = last = 0 }
      else schedule()
    }
    const create = () => {
      try {
        const current = stage = new Stage(element, calm)
        current.resize()
        current.ready.then(() => {
          if (!active || current !== stage) return
          loaded = true
          setBroken(false)
          schedule()
        }).catch(e => { if (current === stage) fail(e) })
      } catch (e) { fail(e) }
    }
    const lost = (e: Event) => {
      e.preventDefault()
      loaded = false
      shown = false
      setReady(false)
      stage?.dispose()
      stage = undefined
    }
    document.addEventListener('visibilitychange', show)
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', create)
    const stop = observeWorldReducedMotion(() => { calm = worldPrefersReducedMotion(); schedule() })
    path.onChange = setVisit
    path.onFrame = schedule
    capture.current = () => {
      if (!loaded || !stage) return null
      stage.draw(path.pose, elapsed)
      return element.toDataURL('image/jpeg', .94)
    }
    create()
    return () => {
      active = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      sound.dispose()
      document.removeEventListener('visibilitychange', show)
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', create)
      stop()
      stage?.dispose()
      capture.current = null
      path.onChange = path.onFrame = undefined
    }
  }, [path])

  useEffect(() => {
    const node = canvas.current!
    const scroll = (e: WheelEvent) => {
      if (info || step !== 'cross' || e.ctrlKey) return
      e.preventDefault()
      path.nudge(e.deltaY * (e.deltaMode === 1 ? .029 : .0013))
    }
    // Claim stage keys on the document before the site's window-level
    // shortcut uses ArrowDown to navigate away from this world.
    const keys = (e: KeyboardEvent) => {
      if (info || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
      if (!ownsExperienceStageInput(node.closest('.experience-stage'), e)) return
      e.preventDefault()
      path.nudge(e.key === 'ArrowUp' ? .1 : -.1)
    }
    node.addEventListener('wheel', scroll, { passive: false })
    document.addEventListener('keydown', keys)
    return () => { node.removeEventListener('wheel', scroll); document.removeEventListener('keydown', keys) }
  }, [step, info, path])

  const across = step === 'cross' && atPass(travel)
  const reached = step === 'cross' && travel >= .999
  const steps: Step<Chapter>[] = [
    { id: 'court', chapter: 'court', title: tx('院子里这个圆的，通向哪儿？'), enter: () => path.enter('court') },
    { id: 'walk', chapter: 'walk', title: tx('侧过来看呢？'), enter: () => path.enter('walk'), show: () => path.show() },
    { id: 'cross', chapter: 'cross', title: tx('走进去看看'), enter: () => path.enter('cross'), show: () => path.show() },
  ]
  const title = step === 'court' ? steps[0].title : step === 'walk'
    ? seen ? tx('哪一面都能进') : steps[1].title
    : across ? tx('脚下已经是雪了') : steps[2].title
  const text = step === 'court' ? tx('雨刚停。圆里还在下雪。') : step === 'walk'
    ? seen ? tx('平面的门侧过来就看不见了。球形洞口怎么绕都在。') : tx('左右拖动，绕着两个洞口走一圈。')
    : across ? tx('方程允许这样的虫洞。至今还没人观测到。') : tx('按住画面往上推，往下拉就能退回来。')

  return (
    <WorldStage id={ID} label={tx('院子里的虫洞')} controls={controls} shade="none">
      <div className="ew-view" data-step={step} data-snow={reached || undefined} data-ready={ready || undefined}>
        <canvas ref={canvas} aria-label={tx('雨后的院子和雪山之间，有一个球形洞口。')}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            path.press(e.clientX, e.clientY)
          }}
          onPointerMove={e => {
            const el = e.currentTarget
            if (el.hasPointerCapture(e.pointerId)) path.drag(e.clientX, e.clientY, el.clientWidth, el.clientHeight)
          }}
          onLostPointerCapture={() => path.release()} />
        {(!ready || broken) && <picture aria-hidden="true">
          <source media="(max-width: 720px)" srcSet="/assets/posters/mobile/equation-wormhole.webp" />
          <img src="/assets/posters/equation-wormhole.webp" alt="" />
        </picture>}
      </div>
      <WorldTitle opening={step === 'court'} key={title} title={title}
        text={broken ? tx('画面没能载入。请检查网络和浏览器的图形加速。') : text} />
      <StepBar world={ID} label={tx('选择看哪里')} steps={steps} now={step} shown={step === 'walk' ? seen : reached}
        chapters={[
          { id: 'court', label: tx('院子里'), icon: HouseLine },
          { id: 'walk', label: tx('绕着看'), icon: ArrowsClockwise },
          { id: 'cross', label: tx('走进去'), icon: Footprints },
        ]} />
      <Tools><Tool icon={Info} label={tx('关于这个虫洞')} pressed={info} onClick={() => setInfo(true)} /></Tools>
      {info && <Explain title={tx('关于这个虫洞')} closeLabel={tx('关闭')} onClose={() => setInfo(false)}>
        <p>{tx('这是一种假想的虫洞，洞口是直径两米的球面。没有人观测到过虫洞。')}</p>
        <p>{tx('光沿弯曲的空间传播。穿过去的光带来雪山，擦着洞口绕回来的光带来院子。')}</p>
        <p>{tx('模型里各处的钟走得一样快，静止的院子不受虫洞的潮汐拉扯。移动时仍可能受力。')}</p>
        <small>{tx('院子和雪山是虚构的。近景、倒影和行走速度是示意。')}</small>
      </Explain>}
    </WorldStage>
  )
}
