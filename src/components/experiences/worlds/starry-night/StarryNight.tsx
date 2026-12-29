import './styles/StarryNight.css'

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, Bird, HouseLine, Equals, HandSwipeRight, Moon } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareCapture, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { worldPath } from '~/lib/world-urls'
import { STEPS, chapterOf, readPlace, type Chapter, type StepId } from './model'
import { Painter } from './painter'

const ID = 'starry-night'
/** How long the painting needs to shrink out from under the words, in ms. */
const STEP_BACK = 1900
const Village = lazy(() => import('./village/Village'))

export function StarryNight({ controls }: { controls: ExperienceControls }) {
  const [inVillage, setInVillage] = useState(false), [start, setStart] = useState<'whole' | undefined>()
  if (inVillage) return <Suspense fallback={null}><Village controls={controls} onBack={() => { setStart('whole'); setInVillage(false) }} /></Suspense>
  return <Painting controls={controls} start={start} onVillage={() => setInVillage(true)} />
}

function Painting({ controls, start, onVillage }: { controls: ExperienceControls; start?: 'whole'; onVillage: () => void }) {
  const tx = useExperienceI18n(), { locale } = useI18n()
  const incoming = useIncomingShareState()
  const [{ step, done }, setPlace] = useState(() => start ? { step: start as StepId, done: false } : readPlace(incoming))
  const [life, setLife] = useState(0), [blank, setBlank] = useState(false), [leaving, setLeaving] = useState(false)
  const host = useRef<HTMLDivElement>(null), painter = useRef<Painter | null>(null), place = useRef({ step, done })
  place.current = { step, done }

  useEffect(() => { controls.completeOnboarding() }, [controls])

  // A new picture when the page opens, and again if the graphics card lets go of the first.
  useEffect(() => {
    try {
      const made = new Painter(host.current!, place.current, () => setLife(n => n < 3 ? n + 1 : n))
      painter.current = made
      const finish = (id: StepId) => () => setPlace(now => now.step === id ? { step: id, done: true } : now)
      made.onArrive = finish('fly'); made.onLetGo = finish('hand')
      if (place.current.step === 'fly' && made.arrived) finish('fly')()
      made.onReady = () => host.current?.setAttribute('data-ready', 'true')
      return () => { painter.current = null; made.dispose() }
    } catch (error) {
      console.warn(`[${ID}]`, error)
      setBlank(true)
    }
  }, [life])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(false), STEP_BACK)
    return () => clearTimeout(timer)
  }, [leaving])

  const go = useCallback((next: StepId, level = false) => {
    setLeaving(next === 'whole' && place.current.step === 'fly' && !worldPrefersReducedMotion())
    setPlace({ step: next, done: level })
    painter.current?.set({ step: next, done: level })
  }, [])

  const press = (event: React.PointerEvent) => {
    if (!event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    painter.current?.press(event.clientX, event.clientY)
  }
  const sweep = (event: React.PointerEvent) => {
    if (!event.isPrimary) return
    const parts = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const part of parts.length ? parts : [event]) painter.current?.sweep(part.clientX, part.clientY)
  }
  const lift = (event: React.PointerEvent) => { if (event.isPrimary) painter.current?.lift() }

  useShareableState({ state: step === 'flat' && done ? { step, level: true } : { step } })
  useShareCapture(useCallback(() => painter.current?.snapshot() ?? null, []))

  const heads: Record<StepId, string> = {
    sky: tx('飞进《星月夜》'), flat: tx('它其实一动不动'), hand: tx('你来给它一阵风'), fly: tx('从柏树边上飞进去'), whole: tx('退回来，它又转起来了'),
  }
  const words: Record<StepId, readonly [title: string, text: string]> = {
    sky: [heads.sky, tx('颜料干了一百多年，整片天看上去还在转。')],
    flat: done
      ? [tx('只改方向，风就停了'), tx('颜色没换，位置没动，只是每一笔都横着放。')]
      : [heads.flat, tx('现在是原画的照片，没有一处在动。那是什么让它看起来在转？')],
    hand: done
      ? [tx('松开手，又流回他的旋涡'), tx('风往哪边吹，是笔触的方向说了算。再划一下试试。')]
      : [heads.hand, tx('按住天空，朝你想要的方向划过去。')],
    fly: done
      ? [tx('到了跟前，只剩短短的笔触'), tx('每一笔都比前一笔多拐一点点。圆圈是眼睛自己连起来的。')]
      : [heads.fly, tx('越过村子，往旋涡中心去。')],
    whole: [heads.whole, tx('“日出前很久，我从窗口望出去，只有一颗晨星，看起来很大。”1889 年 5 月底 6 月初，梵高从疗养院写信给弟弟，不久画了它。村子是他添的。')],
  }
  const steps: Step<Chapter>[] = STEPS.map(id => ({
    id, chapter: chapterOf[id], title: id === step ? words[id][0] : heads[id], enter: () => go(id), seconds: id === 'fly' ? 14 : 9,
    show: id === 'flat' ? () => go('flat', true) : id === 'hand' ? () => painter.current?.borrow() : undefined,
  }))

  return (
    <WorldStage id={ID} label={heads.sky} controls={controls} shade="none">
      <div ref={host} className="sn-sky" data-step={leaving ? 'fly' : step} data-leaving={leaving || undefined} data-blank={blank || undefined}
        onPointerDown={press} onPointerMove={sweep} onPointerUp={lift} onPointerCancel={lift} />
      <WorldTitle key={`${step}${done}`} className={`sn-title is-${step}`} opening={step === 'sky'} title={words[step][0]} text={words[step][1]}
        more={step === 'sky' ? <small className="sn-note">{tx('流动是按每一笔的方向算出来的。伸手划一划。')}</small>
          : step === 'flat' && done ? <small className="sn-note">{tx('有人边看梵高的画边做脑成像。画面越像在动，大脑里管运动的那一块就越活跃。')}</small>
          : step === 'whole' ? <>
            <small className="sn-note">{tx('布面油画，1889 年，纽约现代艺术博物馆藏')}</small>
            <a className="sn-link" href={worldPath('cafe-terrace', locale)}>{tx('他怎么画夜里的蓝')}<span aria-hidden="true">→</span></a>
          </> : undefined}>
        {step === 'flat' && <Action outline icon={done ? ArrowCounterClockwise : Equals} onClick={() => go('flat', !done)}>{tx(done ? '放回去' : '把每一笔放平')}</Action>}
        {step === 'whole' && <Action outline icon={HouseLine} onClick={onVillage}>{tx('去想象中的村子走走')}</Action>}
      </WorldTitle>
      {blank && <Hint>{tx('这台设备的显卡画不出这么多笔触')}</Hint>}
      <StepBar world={ID} label={tx('选择看什么')} steps={steps} now={step} shown={done} chapters={[
        { id: 'look', label: tx('看笔触'), icon: Moon },
        { id: 'hand', label: tx('划一下'), icon: HandSwipeRight },
        { id: 'fly', label: tx('飞进去'), icon: Bird },
      ]} />
    </WorldStage>
  )
}
