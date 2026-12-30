import './styles/BoidsFlocking.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowBendUpRight, ArrowCounterClockwise, Bird, Eye, Prohibit, ToggleLeft } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareCapture, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { Flock } from './flock'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { STEPS, chapterOf, isRule, readPlace, rulesAt, type Chapter, type StepId } from './model'

const ID = 'boids-flocking'

export function BoidsFlocking({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [{ step, done }, setPlace] = useState(() => readPlace(incoming))
  const [life, setLife] = useState(0), [blank, setBlank] = useState(false)
  const host = useRef<HTMLDivElement>(null), flock = useRef<Flock | null>(null), place = useRef({ step, done }), flown = useRef(0)
  place.current = { step, done }

  useEffect(() => { controls.completeOnboarding() }, [controls])

  // A new flock when the page opens, and once more if the graphics card lets go of the first.
  useEffect(() => {
    try {
      const made = new Flock(host.current!, place.current.step, () => setLife(n => n < 3 ? n + 1 : n))
      flock.current = made
      made.set(place.current.step, rulesAt(place.current.step, place.current.done))
      if (place.current.step === 'seven') made.join()
      return () => { flock.current = null; made.dispose() }
    } catch (error) {
      console.warn('[boids-flocking]', error)
      setBlank(true)
    }
  }, [life])

  const go = useCallback((next: StepId, off = false) => {
    const made = flock.current
    setPlace({ step: next, done: off }); flown.current = 0
    made?.set(next, rulesAt(next, off))
    if (next === 'seven') made?.join(); else made?.leave()
  }, [])
  const did = (value = true) => {
    setPlace({ step, done: value })
    flock.current?.set(step, rulesAt(step, value))
  }

  // The falcon follows the pointer. On the falcon's own page the mouse need not be pressed.
  const wings = useWorldSounds(recordings)
  const lastPass = useRef(-Infinity)
  const scatter = () => {
    const t = performance.now()
    if (t - lastPass.current < 670) return
    lastPass.current = t
    haptic('tick', .42)
    wings.play('flurry', .84)
  }
  const held = useRef(false)
  const lead = (event: React.PointerEvent, start = false) => {
    if (!event.isPrimary) return
    if (start) { held.current = true; event.currentTarget.setPointerCapture(event.pointerId) }
    const now = place.current
    if (!held.current && !(now.step === 'falcon' && event.pointerType === 'mouse')) return
    if (now.step === 'seven' && !now.done) return
    if (start && (now.step === 'sky' || now.step === 'falcon' || now.step === 'seven')) scatter()
    if (now.step === 'sky') go('falcon')
    flock.current?.point(event.clientX, event.clientY)
    if (++flown.current > 24 && place.current.step === 'falcon' && !place.current.done) setPlace({ step: 'falcon', done: true })
  }
  const release = (event: React.PointerEvent) => {
    if (!event.isPrimary) return
    held.current = false
    if (event.type === 'pointerleave' || event.pointerType !== 'mouse' || place.current.step !== 'falcon') flock.current?.leave()
  }

  useShareableState({ state: done && isRule(step) ? { step, off: true } : { step } })
  useShareCapture(useCallback(() => flock.current?.snapshot() ?? null, []))

  const words: Record<StepId, readonly [title: string, text: string]> = {
    sky: [tx('谁在指挥这群鸟？'), tx('傍晚，成千上万只椋鸟回到湖边过夜，聚成一团，一起转弯，拉长了又合拢。')],
    falcon: done
      ? [tx('裂开，绕过去，再合上'), tx('没有谁喊口令。离鹰近的先躲，旁边的跟着躲。')]
      : [tx('放一只鹰进去'), tx('在天上划一下，鹰就跟着你飞。')],
    follow: done
      ? [tx('方向没了，散成一锅粥'), tx('鸟还是那些鸟，只是谁也不看邻居往哪飞。')]
      : [tx('跟着邻居飞'), tx('每只鸟都朝身边几只的方向飞。关掉这一条，看看会怎样。')],
    space: done
      ? [tx('谁也不让谁，挤成一团团'), tx('还在一起飞，可是翅膀都快打在一起了。')]
      : [tx('挨太近就躲开'), tx('离得太近，就往旁边让一点。关掉这一条，看看会怎样。')],
    stay: done
      ? [tx('没人往回靠，慢慢飘散'), tx('方向还差不多，队伍却越拉越稀。')]
      : [tx('落在外面就靠拢'), tx('同伴都在一边，就往那边靠一点。关掉这一条，看看会怎样。')],
    seven: done
      ? [tx('没有谁在指挥'), tx('一只拐弯，看着它的几只跟上，再传给看着它们的几只。谁都只看身边六七只，一整群就转过来了。')]
      : [tx('每只鸟只看身边六七只'), tx('在罗马，研究者给鸟群拍立体照片，算出每只鸟平均只跟最近的六七只。鸟群挤还是松，都一样。')],
  }
  const show: Partial<Record<StepId, () => void>> = {
    falcon: () => { flock.current?.fly(); scatter(); did() },
    follow: did, space: did, stay: did,
    seven: () => { flock.current?.turn(); scatter(); did() },
  }
  const steps: Step<Chapter>[] = STEPS.map(id => ({ id, chapter: chapterOf[id], title: id === step ? words[id][0] : { sky: tx('谁在指挥这群鸟？'), falcon: tx('放一只鹰进去'), follow: tx('跟着邻居飞'), space: tx('挨太近就躲开'), stay: tx('落在外面就靠拢'), seven: tx('每只鸟只看身边六七只') }[id], enter: () => go(id), show: show[id] && (() => show[id]!()), seconds: 8 }))

  return (
    <WorldStage id={ID} label={tx('谁在指挥这群鸟？')} controls={controls} shade="none">
      <div ref={host} className="bf-sky" data-step={step} data-blank={blank || undefined}
        onPointerDown={event => lead(event, true)} onPointerMove={event => lead(event)} onPointerUp={release} onPointerCancel={release} onPointerLeave={release} />
      <WorldTitle key={`${step}${done}`} opening={step === 'sky'} title={words[step][0]} text={words[step][1]}
        more={step === 'sky' || step === 'seven' ? <small className="bf-note">{tx(step === 'sky' ? '画面是按三条规则实时算出的示意，鸟画大了。' : '橙色是标记，拐弯的消息放慢了。')}</small> : undefined}>
        {isRule(step) && <Action outline icon={done ? ArrowCounterClockwise : Prohibit} onClick={() => did(!done)}>{tx(done ? '放回来' : '关掉这一条')}</Action>}
        {step === 'seven' && (done
          ? <Action outline icon={ArrowCounterClockwise} onClick={() => go('seven')}>{tx('回到那只鸟')}</Action>
          : <Action outline icon={ArrowBendUpRight} onClick={show.seven!}>{tx('让它拐个弯')}</Action>)}
      </WorldTitle>
      {blank && <Hint>{tx('这台设备的显卡画不了这么多鸟')}</Hint>}
      <StepBar world={ID} label={tx('选择看什么')} steps={steps} now={step} shown={done} chapters={[
        { id: 'dusk', label: tx('看鸟群'), icon: Bird },
        { id: 'rules', label: tx('关规则'), icon: ToggleLeft },
        { id: 'one', label: tx('跟一只'), icon: Eye },
      ]} />
    </WorldStage>
  )
}
