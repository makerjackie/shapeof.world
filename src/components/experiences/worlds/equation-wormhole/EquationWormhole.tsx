import { ArrowsClockwise, ArrowsIn, ArrowUUpLeft, BeachBall, Footprints, HandPalm, HouseLine, Info } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { ownsExperienceStageInput } from '~/components/experiences/experience-input'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { haptic } from '~/lib/app-bridge'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { ambience } from './ambience'
import { atPass, blackout, equation, finished, Journey, restore } from './journey'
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
  const fingers = useRef(new Map<number, [number,number]>())
  const { step, travel, seen, end, holding } = visit
  useShareableState({ state: path.share() })
  useShareCapture(useCallback(() => capture.current?.() ?? null, []))

  useEffect(() => {
    const element = canvas.current!
    const sound = ambience()
    let stage: Stage | undefined, active = true, loaded = false, shown = false
    let last = 0, elapsed = 0, frame = 0, calm = worldPrefersReducedMotion(), heldFrame = false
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
      path.tick(dt, calm)
      if (!calm) elapsed += dt
      try {
        // In reduced motion the courtyard is still while we wait for
        // the final drop and caption. Keep only the audio clock alive.
        const still = calm && path.end >= blackout
        const area = still && heldFrame ? 0 : stage.draw(path.pose,elapsed,path.cast())
        heldFrame = still
        sound.mix(area,elapsed,path.end)
        if (!shown) { setReady(true); shown = true }
      } catch (e) { fail(e) }
      if ((!calm && !path.silent) || path.moving) schedule()
      else last = 0
    }
    const resize = () => {
      heldFrame = false
      path.resize(element.clientWidth,element.clientHeight)
      stage?.resize()
      schedule()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    const show = () => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = last = 0 }
      else schedule()
    }
    const create = () => {
      try {
        heldFrame = false
        const current = stage = new Stage(element, calm || path.silent)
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
    path.onCue = (name, weight, pan) => {
      if (name === 'cross') haptic('tap',weight)
      else if (name === 'close') {
        if (weight) haptic('thud',weight)
        else sound.hit('close')
      } else {
        if (name === 'brick' || name === 'snow') haptic('thud',weight)
        sound.hit(name,weight,pan)
      }
    }
    path.onFrame = schedule
    capture.current = () => {
      if (!loaded || !stage) return null
      stage.draw(path.pose, elapsed, path.cast())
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
      path.onChange = path.onFrame = path.onCue = undefined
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
      if (info || !ownsExperienceStageInput(node.closest('.experience-stage'), e)) return
      if (step === 'close' && path.end > 0 && !path.silent && [' ','ArrowRight','ArrowLeft'].includes(e.key)) {
        e.preventDefault()
        return
      }
      if (step === 'close' && e.key === ' ' && !path.silent) {
        e.preventDefault()
        path.hold()
        return
      }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      path.nudge(e.key === 'ArrowUp' ? .1 : -.1)
    }
    const lift = (e: KeyboardEvent) => { if (e.key === ' ') path.drop() }
    const stop = () => {
      fingers.current.clear()
      path.release(true)
      path.drop()
    }
    node.addEventListener('wheel', scroll, { passive:false })
    document.addEventListener('keydown',keys)
    document.addEventListener('keyup',lift)
    window.addEventListener('blur',stop)
    return () => {
      node.removeEventListener('wheel',scroll)
      document.removeEventListener('keydown',keys)
      document.removeEventListener('keyup',lift)
      window.removeEventListener('blur',stop)
    }
  }, [step, info, path])

  const across = step === 'cross' && atPass(travel)
  const quiet = step === 'close' && end > 0 && end < finished
  const reveal = end >= equation
  const steps: Step<Chapter>[] = [
    { id: 'court', chapter: 'court', title: tx('院子里这个圆的，通向哪儿？'), enter: () => path.enter('court') },
    { id: 'walk', chapter: 'walk', title: tx('侧过来看呢？'), enter: () => path.enter('walk'), show: () => path.show() },
    { id: 'throw', chapter: 'throw', title: tx('扔个球试试'), enter: () => path.enter('throw'), show: () => path.show(), seconds: 9 },
    { id: 'cross', chapter: 'cross', title: tx('走进去看看'), enter: () => path.enter('cross'), show: () => path.show() },
    { id: 'back', chapter: 'back', title: tx('回头看看'), enter: () => path.enter('back'), show: () => path.show() },
    { id: 'size', chapter: 'size', title: tx('把它捏小一点'), enter: () => path.enter('size'), show: () => path.show() },
    { id: 'length', chapter: 'size', title: tx('把里面拉长'), enter: () => path.enter('length'), show: () => path.show() },
    { id: 'edge', chapter: 'size', title: tx('推一推边缘'), enter: () => path.enter('edge'), show: () => path.show() },
    { id: 'close', chapter: 'close', title: tx('松开手会怎样？'), enter: () => path.enter('close'), show: () => path.show() },
  ]
  const active = steps.find(item => item.id === step)!
  let title = active.title, text = ''
  if (step === 'court') text = tx('雨刚停。圆里还在下雪。')
  if (step === 'walk') {
    if (seen) title = tx('哪一面都能进')
    text = seen ? tx('木框只剩一条边，虫洞还是圆的。') : tx('左右拖动，绕着两个洞口走一圈。')
  }
  if (step === 'throw') {
    text = tx('抓起红球，朝雪山扔过去。')
    if (path.latest?.landed) {
      title = tx('落在雪地里了')
      text = tx('点雪地还能再扔。看，什么滚回来了？')
    }
    if (path.latest?.thawing) {
      title = tx('雪在砖上化了')
      text = tx('拖动地面换个位置，点雪地再扔。')
    }
  }
  if (step === 'cross') {
    if (across) title = tx('脚下已经是雪了')
    text = across ? tx('方程允许这样的虫洞。至今还没人观测到。') : tx('按住画面往上推，往下拉就能退回来。')
  }
  if (step === 'back') {
    text = tx('往旁边一划，转过身。')
    if (path.shown) {
      title = tx('院子也在球里')
      text = path.latest?.homeAgain ? tx('灯还亮着，红球滚回了竹椅旁。') : tx('透过洞口，还能看见亮着灯的窗和竹椅。')
    }
  }
  if (step === 'size') text = tx('两指捏合，或拖着洞口的边往里收。')
  if (step === 'length') {
    text = tx('按住球心往下拉。数数看，有几个院子？')
    if (visit.throat > 1.15) {
      title = tx('还是同一个院子')
      text = tx('路拉长了，光绕了好几圈才到眼前。')
    }
  }
  if (step === 'edge') {
    text = tx('贴着边往右推，看院子弯到哪儿。')
    if (visit.edge > .12) {
      title = tx('院子也绕了过来')
      text = tx('边缘弯得更缓，连远一点的光也拐了弯。')
    }
  }
  if (step === 'close') {
    if (holding) title = tx('就这样撑住它')
    text = holding ? tx('试着松开手。') : tx('按住洞口，松手就当撤去支撑。')
    if (reveal) text = tx('要撑住它，需要一种特殊的物质，没人见过这么多。')
  }

  const stretch = () => {
    const [a,b] = fingers.current.values()
    if (a && b) path.scale(Math.hypot(a[0]-b[0],a[1]-b[1]))
  }
  const release = (id: number, cancelled: boolean) => {
    if (!fingers.current.delete(id)) return
    path.release(cancelled)
    fingers.current.clear()
  }

  return (
    <WorldStage id={ID} label={tx('院子里的虫洞')} controls={controls} shade="none">
      <div className="ew-view" data-step={step} data-snow={across || step === 'back' || undefined}
        data-quiet={quiet || undefined} data-reveal={reveal || undefined} data-hold={holding || undefined} data-ready={ready || undefined}>
        <canvas ref={canvas} aria-label={tx('雨后的院子和雪山之间，有一个球形洞口。')}
          onPointerDown={e => {
            if (e.button !== 0 || (!e.isPrimary && step !== 'size')) return
            const el = e.currentTarget, box = el.getBoundingClientRect()
            const x = e.clientX-box.left, y = e.clientY-box.top
            el.setPointerCapture(e.pointerId)
            fingers.current.set(e.pointerId,[x,y])
            if (fingers.current.size === 1) path.press(x,y)
            else stretch()
          }}
          onPointerMove={e => {
            if (!fingers.current.has(e.pointerId)) return
            const el = e.currentTarget, box = el.getBoundingClientRect()
            const x = e.clientX-box.left, y = e.clientY-box.top
            fingers.current.set(e.pointerId,[x,y])
            if (fingers.current.size > 1) stretch()
            else path.drag(x,y,el.clientWidth,el.clientHeight)
          }}
          onPointerUp={e => release(e.pointerId,false)}
          onPointerCancel={e => release(e.pointerId,true)}
          onLostPointerCapture={e => release(e.pointerId,true)} />
        {(!ready || broken) && <picture aria-hidden="true">
          <source media="(max-width: 720px)" srcSet="/assets/posters/mobile/equation-wormhole.webp" />
          <img src="/assets/posters/equation-wormhole.webp" alt="" />
        </picture>}
      </div>
      {(!quiet || reveal) && <WorldTitle opening={step === 'court'} key={reveal ? 'equation' : title}
        title={reveal ? <span className="ew-equation" aria-label={tx('要撑住这样的洞口，喉部附近需要违反类光能量条件。')}>
          <i>T</i><sub>μν</sub> <i>k</i><sup>μ</sup> <i>k</i><sup>ν</sup> &lt; 0
        </span> : title}
        text={broken ? tx('画面没能载入。请检查网络和浏览器的图形加速。') : text} />}
      <StepBar world={ID} label={tx('选择看哪里')} steps={steps} now={step} shown={path.shown}
        chapters={[
          { id: 'court', label: tx('院子里'), icon: HouseLine },
          { id: 'walk', label: tx('绕着看'), icon: ArrowsClockwise },
          { id: 'throw', label: tx('扔个球'), icon: BeachBall },
          { id: 'cross', label: tx('走进去'), icon: Footprints },
          { id: 'back', label: tx('回头看'), icon: ArrowUUpLeft },
          { id: 'size', label: tx('捏一捏'), icon: ArrowsIn },
          { id: 'close', label: tx('撑不住'), icon: HandPalm },
        ]} />
      <Tools><Tool icon={Info} label={tx('关于这个虫洞')} pressed={info} onClick={() => setInfo(true)} /></Tools>
      {info && <Explain title={tx('关于这个虫洞')} closeLabel={tx('关闭')} onClose={() => setInfo(false)}>
        <p>{tx('这是一种假想的虫洞，洞口是直径两米的球面。没有人观测到过虫洞。')}</p>
        <p>{tx('光沿弯曲的空间传播。穿过去的光带来雪山，擦着洞口绕回来的光带来院子。')}</p>
        <p>{tx('模型里各处的钟走得一样快，静止的院子不受虫洞的潮汐拉扯。移动时仍可能受力。')}</p>
        <p>{tx('球在洞中沿最直的路走。到了雪地，再按当地的重力下落。')}</p>
        <p>{tx('把两头之间的路拉长，光就能多绕几圈，同一座院子会反复出现。')}</p>
        <p>{tx('最后的式子说，沿某些光线方向，能量密度和压力的和要小于零。普通物质做不到。')}</p>
        <small>{tx('两地都是虚构的。近景、弹跳和融雪是示意。最后假设撤去支撑，静态方程没说洞口何时会合上。')}</small>
      </Explain>}
    </WorldStage>
  )
}
