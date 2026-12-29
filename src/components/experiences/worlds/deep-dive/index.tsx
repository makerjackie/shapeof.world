import { useEffect, useRef, useState } from 'react'
import { Flashlight, Lamp, Sparkle, Waves } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { ease, MAX_DEPTH, PENGUIN, pushed, SCUBA, STOPS, stopAt, type Stop } from './model'
import { Dive } from './scene'
import './styles/dive.css'

export function DeepDive({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Dive | null>(null)
  const [depth, setDepth] = useState(0), [lit, setLit] = useState(false), [tried, setTried] = useState(false)
  const [error, setError] = useState(false)
  const drag = useRef<{ id: number; x: number; y: number; z: number; tap: boolean } | null>(null)
  const step = stopAt(depth), opening = step === 'surface', jelly = depth >= 530
  const lamp = (on: boolean) => {
    scene.current?.light(on); setLit(on)
    if (step === 'red' && on) setTried(true)
  }
  useEffect(() => {
    const port = canvas.current!
    const update = (z: number) => {
      setDepth(Math.round(z))
      if (stopAt(Math.round(z)) === 'surface') {
        setTried(false)
        setLit(false)
        scene.current?.light(false)
      }
    }
    let dive: Dive
    try { dive = scene.current = new Dive(port, update, () => setError(true)) }
    catch { setError(true); return }
    const scroll = (e: WheelEvent) => {
      if (e.ctrlKey) return
      e.preventDefault()
      const dy = e.deltaY * (e.deltaMode === 0 ? .42 : e.deltaMode === 1 ? 14 : 210)
      dive.seek(pushed(dive.depth, dy, port.clientHeight))
    }
    port.addEventListener('wheel', scroll, { passive: false })
    return () => { port.removeEventListener('wheel', scroll); dive.dispose(); scene.current = null }
  }, [])

  function go(to: Stop) {
    drag.current = null
    scene.current?.seek(STOPS[to], true)
    lamp(false)
    setTried(false)
  }
  const title = opening ? tx('海底有多深？')
    : step === 'red' ? (lit ? tx('红色回来了') : tx('红色去哪了？'))
    : jelly ? tx('谁在发光？') : tx('只剩下一点蓝')
  const text = opening ? tx('往上推，跟着奋斗者号下潜。松手就停。')
    : step === 'red' ? (lit ? tx('海水很快吸收红光。艇灯离箱子近。') : tx('艇首的红箱子暗了。开灯看看。'))
    : jelly ? tx('冠水母受惊时，伞边会闪过一圈蓝光。') : tx('再往下，阳光就快照不到了。')
  const steps: Step<Stop>[] = [
    { id: 'surface', chapter: 'surface', title: tx('海面'), enter: () => go('surface') },
    { id: 'red', chapter: 'red', title: tx('丢了红色'), enter: () => go('red'), show: () => lamp(true) },
    { id: 'stars', chapter: 'stars', title: tx('星空'), enter: () => go('stars'), show: () => go('stars') },
  ]
  return (
    <WorldStage id="deep-dive" label={tx('下潜一万米')} shade="none" controls={controls}>
      <canvas className="dive-port" ref={canvas} data-dark={step === 'stars' || undefined} aria-label={tx('上推下潜，下拉上浮')}
        onPointerDown={e => {
          if (e.button !== 0 || drag.current) return
          const z = scene.current?.depth ?? 0
          scene.current?.seek(z)
          e.currentTarget.setPointerCapture(e.pointerId)
          const tap = !!scene.current?.onLight(e.nativeEvent.offsetX, e.nativeEvent.offsetY)
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, z, tap }
        }}
        onPointerMove={e => {
          const hand = drag.current
          if (!hand) {
            const over = scene.current?.onLight(e.nativeEvent.offsetX, e.nativeEvent.offsetY)
            e.currentTarget.style.cursor = over ? 'pointer' : ''
            return
          }
          if (hand.id !== e.pointerId) return
          if (hand.tap && Math.hypot(e.clientX - hand.x, e.clientY - hand.y) < 5) return
          hand.tap = false
          scene.current?.seek(pushed(hand.z, hand.y - e.clientY, e.currentTarget.clientHeight))
        }}
        onPointerUp={e => {
          const hand = drag.current
          if (!hand || hand.id !== e.pointerId) return
          drag.current = null
          if (hand.tap && Math.hypot(e.clientX - hand.x, e.clientY - hand.y) < 5) lamp(!lit)
          else scene.current?.seek(pushed(hand.z, hand.y - e.clientY, e.currentTarget.clientHeight))
        }}
        onLostPointerCapture={e => { if (drag.current?.id === e.pointerId) drag.current = null }} />
      {error && <p className="dive-error">{tx('三维画面加载失败，请刷新重试。')}</p>}
      <WorldTitle key={step} title={title} text={text} opening={opening}>
        {!opening && <Action outline icon={Flashlight} onClick={() => lamp(!lit)}>{lit ? tx('关灯') : tx('开灯')}</Action>}
      </WorldTitle>
      <Depth depth={depth} />
      {(step === 'red' || jelly) && <small className="dive-note" data-experience-overlay="true">{jelly ? tx('冠水母近景 · 发光示意') : tx('采样箱配色示意')}</small>}
      <StepBar world="deep-dive" label={tx('选择深度')} chapters={[
        { id: 'surface', label: tx('海面'), icon: Waves },
        { id: 'red', label: tx('丢了红色'), icon: Lamp },
        { id: 'stars', label: tx('星空'), icon: Sparkle },
      ]} steps={steps} now={step} shown={step === 'stars' ? depth === MAX_DEPTH : lit || tried} />
    </WorldStage>
  )
}
export { DeepDive as worldRenderer }

function Depth({ depth }: { depth: number }) {
  const tx = useExperienceI18n()
  // A fixed pitch, so that the scale travels with the water without a change of gear.
  const scale = 5, spacing = 11
  const current = Math.floor(depth / scale)
  return <div className="dive-depth" data-experience-overlay="true">
    <div aria-hidden="true" className="dive-ticks">
      {Array.from({ length: 25 }, (_, i) => {
        const tick = (i + current - 12) * scale
        return tick < 0 || tick > MAX_DEPTH ? null :
          <i key={tick} className={tick % (5 * scale) === 0 ? 'long' : ''} style={{ transform: 'translateY(' + (tick-depth) / scale * spacing + 'px)' }} />
      })}
    </div>
    <output>{depth.toLocaleString('en-US')} {tx('米')}</output>
    {[SCUBA, PENGUIN].map(d => {
      const y = (d - depth) / scale * spacing
      if (Math.abs(y) > 112) return null
      return <span key={d} style={{ opacity: 1 - ease(66,112,Math.abs(y)), transform: 'translateY(' + y + 'px)' }}>
        {d === SCUBA ? tx('水肺潜水纪录') : tx('帝企鹅')} · {Math.round(d)} {tx('米')}
      </span>
    })}
  </div>
}
