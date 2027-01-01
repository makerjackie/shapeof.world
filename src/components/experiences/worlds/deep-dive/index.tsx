import { useCollector } from '~/components/cabinet/collect'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowFatLinesDown, ArrowLineUp, Coffee, Flashlight, HandSwipeLeft, Lamp, Mountains, Sparkle, Waves, WaveSine } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { atWhale, CUP_TRIAL, cupCloseUp, cupReturned, ease, GAP, jellyVisible, MAX_DEPTH, pairedView, PENGUIN, pushed, SCUBA, SNAILFISH, SPERM_WHALE, STOPS, tickAt, TITANIC, type Stop } from './model'
import { here, restore, share } from './journey'
import { Dive } from './scene'
import './styles/dive.css'

type Hand = {
  id: number; x: number; y: number; z: number
  mode: 'ready' | 'depth' | 'wake' | 'aim'
  tap: boolean
}

export function DeepDive({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [initial] = useState(() => restore(incoming))
  const [view, update] = useState(initial)
  const {depth:z, phase, deepest, lamp:lit, aimed, seen} = view
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Dive | null>(null)
  const [error, setError] = useState(false)
  const hand = useRef<Hand | null>(null)
  const step = here(view), opening = step === 'surface'
  const quiet = phase === 'landing'
  const approach = step === 'bottom' && phase === 'water'
  const onShelf = step === 'plain' && atWhale(z)
  const jelly = step === 'stars' && jellyVisible(z)
  const canLight = step === 'red' || jelly
  const recovered = cupReturned(z,deepest)
  const trial = deepest >= CUP_TRIAL || recovered
  const compared = step === 'compare'
  const home = phase === 'home'
  const collector = useCollector(), arriving = useRef(false)
  const push = useCallback((dive: Dive, depth: number) => {
    const from = dive.depth
    dive.drag(depth)
    if (dive.depth < MAX_DEPTH) arriving.current = false
    else if (from < MAX_DEPTH) arriving.current = collector.manual
  }, [collector])
  useEffect(() => {
    if (phase === 'floor' && arriving.current) {
      arriving.current = false
      void collector.give({ id: 'deep-dive' })
    }
    if (phase !== 'landing') arriving.current = false
  }, [collector, phase])
  const light = () => scene.current?.light(!lit)
  const go = (to: Stop) => { hand.current = null; scene.current?.enter(to) }

  useEffect(() => {
    const port = canvas.current!
    let dive: Dive
    try { dive = scene.current = new Dive(port,initial,update,() => setError(true)) }
    catch { setError(true); return }
    const scroll = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return
      e.preventDefault()
      const dy = e.deltaY*(e.deltaMode === 0 ? .42 : e.deltaMode === 1 ? 14 : 210)
      if (dy) push(dive, pushed(dive.depth,dy,port.clientHeight))
    }
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return
      const target = e.target as Element | null
      if (target?.closest('input,select,textarea,[contenteditable=true],[role=dialog],[role=menu],[role=slider]')) return
      if (port.closest('[inert],[data-panel-open=true]') || document.querySelector('dialog[open]')) return
      if (target && !port.closest('.experience-stage')?.contains(target) && target!==document.body && target!==document.documentElement) return
      const key = e.key
      if (key === 'Enter' && (target === document.body || target === port) && dive.wake()) { e.preventDefault(); return }
      if (key === 'Home') dive.enter('surface')
      else if (key === 'End') dive.enter('bottom')
      else if (['ArrowUp','ArrowDown','PageUp','PageDown'].includes(key)) {
        const delta = (key.endsWith('Up') ? -1 : 1)*(key.startsWith('Page') ? .54 : .062)
        push(dive, pushed(dive.depth,delta*port.clientHeight,port.clientHeight))
      } else return
      e.preventDefault()
    }
    // The shell also handles PageDown and ArrowDown at window level.
    // Claim only our own vertical movement first, leaving StepBar's keys intact.
    document.addEventListener('keydown',key)
    port.addEventListener('wheel',scroll,{passive:false})
    return () => {
      port.removeEventListener('wheel',scroll)
      document.removeEventListener('keydown',key)
      dive.dispose()
      scene.current = null
    }
  }, [initial, push])

  const measure = (z === MAX_DEPTH ? z : Math.min(MAX_DEPTH-1,Math.round(z))).toLocaleString('en-US')+' '+tx('米')
  const gap = Math.round(GAP).toLocaleString('en-US')
  const title = opening ? tx('海底有多深？')
    : step === 'red' ? lit ? tx('红色回来了') : tx('红色去哪了？')
    : step === 'cup' ? recovered ? tx('杯子没变回来') : z > 265 ? tx('杯子变小了') : tx('盯住这只杯子')
    : jelly ? tx('谁在发光？')
    : step === 'stars' ? z < STOPS.stars ? tx('阳光只剩一丝蓝') : tx('阳光到不了这里')
    : onShelf ? tx('一头鲸沉到了这里')
    : step === 'plain' ? tx('海里也会下雪')
    : step === 'trench' || approach ? z > 10905 ? tx('灯照到了泥沙') : tx('还没到底')
    : step === 'bottom' ? measure
    : step === 'compare' ? tx('还差 {gap} 米').replace('{gap}', gap)
    : home ? tx('又见到阳光了') : tx('开始上浮了')
  const text = opening ? tx('往上推，跟着奋斗者号下潜。松手就停。')
    : step === 'red' ? lit ? tx('海水先吸收红光，近处的灯补上了。') : tx('艇首的红箱子暗了。开灯看看。')
    : step === 'cup' ? recovered ? tx('水压把泡沫里的小气孔压塌了。')
      : tx('上推，再往回拉。看看水压对泡沫做了什么。')
    : jelly ? lit ? tx('灯下是深红色的冠水母。关掉灯看看。') : tx('蓝光绕着伞边跑。划一下旁边的水。')
    : step === 'stars' ? z < STOPS.stars ? tx('红箱子的颜色全靠艇灯。') : tx('灯光之外，一片漆黑。')
    : onShelf ? aimed ? tx('鲸骨里的油脂能养活一群生物几十年。') : tx('左右划动，把灯照到鲸骨上。')
    : step === 'plain' ? tx('生物碎屑从上面飘下来，成了深海动物的食物。')
    : step === 'trench' || approach ? z > 10905 ? tx('再往下，就到沟底了。') : z > 10280 ? tx('灯光只照亮眼前一小片水。') : tx('两边的岩壁越来越近。继续往上推。')
    : step === 'bottom' ? tx('奋斗者号坐底了。往上看。')
    : compared ? tx('从海面倒放一座珠穆朗玛峰。峰顶还够不到这里。')
    : home ? tx('回到海面，泡沫杯也没能恢复原样。') : tx('抛掉压载铁，浮力就把艇托了上去。')

  useShareableState({state:share(view),question:title,summary:step === 'bottom' || compared || home ? text : measure+' · '+text})
  useShareCapture(useCallback(() => scene.current?.capture() ?? null,[]))

  const showCup = () => scene.current?.sample()
  const showStars = () => { if (!jelly && !view.target) go('stars'); else scene.current?.light(false) }
  const showPlain = () => scene.current?.aim()
  const compare = () => scene.current?.compare()
  const ascend = () => scene.current?.ascend()
  const steps: Step<Stop>[] = [
    { id: 'surface', chapter: 'surface', title: tx('海面'), enter: () => go('surface') },
    { id: 'red', chapter: 'red', title: tx('红色没了'), enter: () => go('red'), show: () => scene.current?.light(true) },
    { id: 'cup', chapter: 'cup', title: tx('压扁'), enter: () => go('cup'), show: showCup },
    { id: 'stars', chapter: 'stars', title: tx('星空'), enter: () => go('stars'), show: showStars },
    { id: 'plain', chapter: 'plain', title: tx('平原'), enter: () => go('plain'), show: showPlain },
    { id: 'trench', chapter: 'trench', title: tx('海沟'), enter: () => go('trench') },
    { id: 'bottom', chapter: 'bottom', title: tx('沟底'), enter: () => go('bottom'), seconds: 11 },
    { id: 'compare', chapter: 'bottom', title: tx('倒放珠峰'), enter: compare },
    { id: 'return', chapter: 'bottom', title: tx('抛载上浮'), enter: ascend, show: ascend, seconds: 14 },
  ]
  const shown = step === 'red' ? seen || lit : step === 'cup' ? trial : step === 'stars' ? jelly && (seen || !lit)
    : step === 'plain' ? onShelf && aimed : step === 'return' ? home : false
  const note = step === 'red' ? tx('采样箱配色示意') : step === 'cup'
    ? recovered && pairedView(cupCloseUp(z)) > .6 ? tx('左杯留在船上 · 形变示意') : tx('泡沫杯近景 · 形变示意')
    : jelly ? tx('冠水母近景 · 发光示意') : onShelf ? tx('鲸落示意')
    : step === 'plain' ? tx('海雪大小示意')
    : step === 'trench' && z < 10800 ? tx('海沟宽度已压缩') : compared ? tx('按海拔比高 · 山体下段示意') : ''
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const grab = hand.current, port = e.currentTarget
    const { offsetX:x, offsetY:y } = e.nativeEvent
    if (!grab) {
      port.style.cursor = onShelf ? 'ew-resize' : canLight && scene.current?.onLight(x,y) ? 'pointer' : ''
      return
    }
    if (grab.id !== e.pointerId) return
    const dx = e.clientX-grab.x, dy = grab.y-e.clientY
    if (grab.mode === 'ready') {
      if (Math.hypot(dx,dy)<4) return
      const across = Math.abs(dx) > Math.abs(dy)
      grab.mode = across && onShelf ? 'aim' : across && jelly && !lit ? 'wake' : 'depth'
    }
    if (grab.mode === 'wake') scene.current?.disturb(x,y)
    else if (grab.mode === 'aim') scene.current?.aim((x/port.clientWidth-.16)/.78)
    else if (scene.current) push(scene.current, pushed(grab.z,dy,port.clientHeight))
  }

  return (
    <WorldStage id="deep-dive" label={tx('下潜一万米')} shade="none" controls={controls}>
      <canvas className="dive-port" ref={canvas} aria-label={tx('上推下潜，下拉上浮')} data-stage={approach ? 'trench' : step}
        data-dark={z > 80 || undefined} data-quiet={quiet || undefined}
        onPointerDown={e => {
          if (e.button !== 0 || hand.current) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const tap = !!scene.current?.onLight(e.nativeEvent.offsetX,e.nativeEvent.offsetY)
          hand.current = { id:e.pointerId, x:e.clientX, y:e.clientY, z:scene.current?.depth ?? z, mode:'ready', tap }
        }}
        onPointerMove={move}
        onPointerUp={e => {
          const grab = hand.current
          if (!grab || grab.id !== e.pointerId) return
          move(e)
          hand.current = null
          if (grab.mode !== 'ready') return
          if (jelly && !lit) scene.current?.disturb(e.nativeEvent.offsetX,e.nativeEvent.offsetY)
          else if (canLight && (grab.tap || jelly)) light()
          else if (onShelf) scene.current?.aim((e.nativeEvent.offsetX/e.currentTarget.clientWidth-.16)/.78)
          else if (phase === 'floor') compare()
          else if (compared) ascend()
          else scene.current?.drag(scene.current.depth)
        }}
        onLostPointerCapture={e => { if (hand.current?.id === e.pointerId) hand.current = null }} />
      {error && <p className="dive-error">{tx('三维画面加载失败，请刷新重试。')}</p>}
      {!quiet && <WorldTitle key={step+(home ? 'home' : '')} title={title} text={text} opening={opening || home}>
        {canLight && <Action outline icon={Flashlight} onClick={light}>{lit ? tx('关灯') : tx('开灯')}</Action>}
        {step === 'cup' && !trial && <Action outline icon={ArrowFatLinesDown} onClick={showCup}>{tx('下潜再回来')}</Action>}
        {onShelf && <Action outline icon={HandSwipeLeft} onClick={showPlain}>{tx('移动灯光')}</Action>}
        {phase === 'floor' && step === 'bottom' && <Action outline icon={Mountains} onClick={compare}>{tx('倒放珠峰')}</Action>}
        {compared && <Action outline icon={ArrowLineUp} onClick={ascend}>{tx('抛载上浮')}</Action>}
      </WorldTitle>}
      {!quiet && !compared && (step !== 'bottom' || approach) && !home && <Depth depth={z} measure={measure} />}
      {note && !quiet && <small className="dive-note" data-experience-overlay="true">{note}</small>}
      <StepBar world="deep-dive" label={tx('选择深度')} chapters={[
        { id:'surface', label:tx('海面'), icon:Waves },
        { id:'red', label:tx('红色没了'), icon:Lamp },
        { id:'cup', label:tx('压扁'), icon:Coffee },
        { id:'stars', label:tx('星空'), icon:Sparkle },
        { id:'plain', label:tx('平原'), icon:WaveSine },
        { id:'trench', label:tx('海沟'), icon:Mountains },
        { id:'bottom', label:tx('沟底'), icon:ArrowFatLinesDown },
      ]} steps={steps} now={step} shown={shown} />
    </WorldStage>
  )
}
export { DeepDive as worldRenderer }

function Depth({ depth, measure }: { depth:number; measure:string }) {
  const tx = useExperienceI18n()
  const pos = tickAt(depth), end = tickAt(MAX_DEPTH)
  const marks = [
    [SCUBA,tx('水肺潜水纪录')],[PENGUIN,tx('帝企鹅')],[SPERM_WHALE,tx('抹香鲸')],
    [TITANIC,tx('泰坦尼克号')],[SNAILFISH,tx('深渊狮子鱼')],
  ] as const
  const closest = marks.reduce((a,b) => Math.abs(tickAt(a[0])-pos) < Math.abs(tickAt(b[0])-pos) ? a : b)
  const y = (tickAt(closest[0])-pos)*11
  return <div className="dive-depth" data-experience-overlay="true">
    <div aria-hidden="true" className="dive-ticks">
      {Array.from({length: 27}, (_,i) => {
        const tick = Math.floor(pos)+i-13
        return tick < 0 || tick > end ? null :
          <i key={i} className={tick%5===0 ? 'long' : ''} style={{transform:'translateY('+(tick-pos)*11+'px)'}} />
      })}
    </div>
    <output aria-live="off">{measure}</output>
    {Math.abs(y)<14 && <span style={{opacity:1-ease(4,14,Math.abs(y))}}>{closest[1]}</span>}
  </div>
}
