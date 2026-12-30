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
import './styles/Wormhole.css'

const ID = 'wormhole'

export function Wormhole({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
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
        // Keep the final courtyard still while the reader has the caption.
        // In reduced motion the last drop only needs the audio clock.
        const still = path.end >= (calm ? blackout : equation)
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
        const current = stage = new Stage(element, calm || path.end >= equation)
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
      if (name === 'limit') haptic('tick', weight)
      else if (name === 'cross') haptic('tap', weight)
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
    { id: 'length', chapter: 'size', title: tx('把里面的路拉长'), enter: () => path.enter('length'), show: () => path.show() },
    { id: 'edge', chapter: 'size', title: tx('推一推边缘'), enter: () => path.enter('edge'), show: () => path.show() },
    { id: 'close', chapter: 'close', title: tx('松开手会怎样？'), enter: () => path.enter('close'), show: () => path.show() },
  ]
  const active = steps.find(item => item.id === step)!
  let title = active.title, text = ''
  if (step === 'court') text = tx('雨刚停。圆里还在下雪。')
  if (step === 'walk') {
    if (seen) title = tx('哪一面都能进')
    text = seen ? tx('侧着看，木框变成线，虫洞还是圆的。') : tx('左右拖动，绕着它们走一圈。')
  }
  if (step === 'throw') {
    text = tx('抓起红球，朝雪山扔过去。')
    if (path.latest?.landed) {
      title = tx('落在雪地里了')
      text = tx('看，什么滚回来了？点雪地再扔一次。')
    }
    if (path.latest?.thawing) {
      title = tx('雪在砖上化了')
      text = tx('拖动地面换个位置，点雪地再扔。')
    }
  }
  if (step === 'cross') {
    if (across) title = tx('脚下已经是雪了')
    text = across ? tx('方程允许这样的虫洞。至今没人观测到。') : tx('往上推，走进去。往下拉，退回来。')
  }
  if (step === 'back') {
    text = tx('往旁边一划，转过身。')
    if (path.shown) {
      title = tx('院子也在球里')
      text = path.latest?.homeAgain ? tx('灯还亮着，红球滚回了竹椅旁。') : tx('窗里亮着灯，竹椅也还在。')
    }
  }
  if (step === 'size') text = tx('两指捏合，或把洞口的边往里拖。')
  if (step === 'length') {
    text = tx('按住中间往下拉。数数看，有几个院子？')
    if (visit.throat > 1.15) {
      title = tx('还是同一个院子')
      text = tx('路长了，光能绕好几圈才到眼前。')
    }
  }
  if (step === 'edge') {
    text = tx('贴着边往右推，看院子弯到哪儿。')
    if (visit.edge > .12) {
      title = tx('院子也绕了过来')
      text = tx('边缘弯得更缓，离洞口远些的光也拐了弯。')
    }
  }
  if (step === 'close') {
    if (holding) title = tx('就这样撑住它')
    text = holding ? tx('试着松开手。') : tx('按住洞口，松手就当撤去支撑。')
    if (reveal) text = tx('要撑住它，得有一种往外推的东西，至今没人见过。')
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
      <div className="wormhole-view" data-step={step} data-snow={across || step === 'back' || undefined}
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
          <source media="(max-width: 720px)" srcSet="/assets/posters/mobile/wormhole.webp" />
          <img src="/assets/posters/wormhole.webp" alt="" />
        </picture>}
      </div>
      {(!quiet || reveal) && <WorldTitle opening={step === 'court'} key={reveal ? 'equation' : title}
        title={reveal ? <span className="wormhole-equation" aria-label={tx('沿某个方向，能量密度加上压力得小于零。')}>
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
        <p>{tx('这里的洞口像个直径两米的球。这样的虫洞只在方程里出现过。')}</p>
        <p>{tx('穿过洞口的光让你看见雪山。擦着边绕回来的光让你看见院子。')}</p>
        <p>{tx('模型里，各处静止的钟走得一样快。虫洞不会拉扯静止的院子，走进去的人却可能感受到拉扯。')}</p>
        <p>{tx('球在洞里沿最直的路飞。出了洞，重力把它拉向雪地。')}</p>
        <p>{tx('把路拉长，光能多绕几圈，你就会看见好几个一模一样的院子。')}</p>
        <p>{tx('最后的式子给出了撑住洞口的一个条件。用普通物质来算，左边的数不会小于零。')}</p>
        <small>{tx('两地都是虚构的。近景、弹跳和融雪是示意。最后假设撤去支撑，模型没有给出洞口合上的时间。')}</small>
      </Explain>}
    </WorldStage>
  )
}
