import './styles/page.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsInLineHorizontal, EnvelopeSimple, Footprints, Lamp } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { ScopedWorld } from '~/components/experiences/scoped-world/ScopedWorld'
import { useIncomingShareState, useShareCapture, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tabs, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPath } from '~/lib/world-urls'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import paintingUrl from './art/painting.webp?url'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { PLACES, STEPS, chapterOf, drained, readPlace, viewOf, type Chapter, type PlaceId, type StepId } from './model'
import { mount } from './runtime'
import html from './stage.html?raw'
import css from './styles/street.css?raw'

const ID = 'cafe-terrace'
const dictionary = {}

export function CafeTerrace({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n()
  const incoming = useIncomingShareState()
  const [first] = useState(() => readPlace(incoming))
  const [step, setStep] = useState<StepId>(first.step), [yellow, setYellow] = useState(first.yellow)
  const [joined, setJoined] = useState(false), [spot, setSpot] = useState<PlaceId>('table'), [failed, setFailed] = useState(false)
  const host = useRef<HTMLDivElement>(null), frame = useRef(0)
  const now = useRef({ step, spot, yellow })
  now.current = { step, spot, yellow }
  const [touch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)

  useEffect(() => { controls.completeOnboarding() }, [controls])

  const tell = useCallback((action: string, detail: object) => {
    host.current?.querySelector('.scoped-world-stage')?.shadowRoot?.dispatchEvent(new CustomEvent('cafe-command', { detail: { action, ...detail } }))
  }, [])
  useEffect(() => {
    const element = host.current!, fail = () => setFailed(true), ready = () => {
      // What was said before the street was there is lost, and a link can open at any step: say it again.
      const { step, spot, yellow } = now.current
      tell('view', { name: viewOf(step, spot), instant: true }); tell('walk', { on: step === 'walk' }); tell('yellow', { value: step === 'yellow' ? yellow : 1, instant: true })
      element.setAttribute('data-ready', 'true')
    }
    element.addEventListener('cafe-failed', fail); element.addEventListener('cafe-ready', ready)
    return () => { element.removeEventListener('cafe-failed', fail); element.removeEventListener('cafe-ready', ready) }
  }, [tell])
  const sound = useWorldSounds(recordings)
  const previous = useRef<PlaceId | undefined>(undefined)
  useEffect(() => {
    if (step !== 'walk' || failed) {
      previous.current = undefined
      sound.stop()
      return
    }
    const level = { table: 1, street: .78, lane: .4, roofs: .25 }[spot]
    sound.bed('terrace', level, 1, 1300 + 7400 * level)
    if (previous.current !== spot) {
      haptic('tick', .42)
      sound.play(spot === 'table' ? 'cup' : 'step', .89)
      previous.current = spot
    }
  }, [sound, step, spot, failed])

  // The street follows the page: where to stand, whether the visitor walks, how much yellow is left.
  useEffect(() => { tell('view', { name: viewOf(step, spot) }) }, [step, spot, tell])
  useEffect(() => { tell('walk', { on: step === 'walk' }) }, [step, tell])
  useEffect(() => { tell('yellow', { value: step === 'yellow' ? yellow : 1 }) }, [step, yellow, tell])

  const stop = () => { cancelAnimationFrame(frame.current) }
  useEffect(() => stop, [])
  const go = (next: StepId) => { stop(); setJoined(false); setYellow(1); setStep(next) }
  /** Turns the yellow down for someone who has not touched the slider. */
  const drain = () => {
    stop()
    if (worldPrefersReducedMotion()) { setYellow(0); return }
    const from = yellow, began = performance.now()
    const run = (now: number) => {
      const u = Math.min(1, (now - began) / 1500)
      setYellow(from * (1 - u * u * (3 - 2 * u)))
      if (u < 1) frame.current = requestAnimationFrame(run)
    }
    frame.current = requestAnimationFrame(run)
  }

  const gone = drained(yellow)
  useShareableState({ state: step === 'yellow' && gone ? { step, yellow: 0 } : { step } })
  useShareCapture(useCallback(() => { let image: string | null = null; tell('snapshot', { done: (url: string) => { image = url } }); return image }, [tell]))

  const heads: Record<StepId, string> = {
    street: tx('夜间露天咖啡座'), yellow: tx('把黄色抽掉'), same: tx('这两块蓝，其实一样'), letter: tx('一幅没有黑色的夜景'), walk: tx('走进去，自己逛逛'),
  }
  const words: Record<StepId, readonly [title: string, text: string]> = {
    street: [heads.street, tx('梵高画了一个夜晚，写信告诉妹妹：这里面没有黑色。')],
    yellow: gone
      ? [tx('天的蓝，也跟着灰了'), tx('天的蓝一点没改，只是旁边的黄都换成了蓝。没有黄衬着，它就不亮了。')]
      : [heads.yellow, tx('往左拖，看看天空会怎样。')],
    same: joined
      ? [tx('并到一起，就看不出差别了'), tx('变的是旁边的颜色，不是它自己。黄把蓝衬得更蓝，蓝也把黄衬得更黄。')]
      : [heads.same, tx('衬着黄，它又蓝又亮。衬着蓝，它就发灰。')],
    letter: [heads.letter, tx('“这是一幅没有黑色的夜景，只有美丽的蓝、紫和绿。”巷子深处暗得像黑，他说那是深蓝和紫。')],
    walk: [heads.walk, tx(touch ? '拖动看四周，左下角摇杆走路。画里没有的室内、小巷和屋顶，是我们想象的。' : '拖动看四周，W A S D 走路。画里没有的室内、小巷和屋顶，是我们想象的。')],
  }
  const show: Partial<Record<StepId, () => void>> = { yellow: drain, same: () => setJoined(true) }
  const steps: Step<Chapter>[] = STEPS.map(id => ({ id, chapter: chapterOf[id], title: id === step ? words[id][0] : heads[id], enter: () => go(id), show: show[id], seconds: 9 }))
  const spots: Record<PlaceId, string> = { table: tx('桌边'), street: tx('街角'), lane: tx('小巷'), roofs: tx('屋顶') }

  return (
    <WorldStage id={ID} label={heads.street} controls={controls} shade="none">
      <div ref={host} className="ct-street" data-step={step}>
        <ScopedWorld id={ID} label={heads.street} controls={controls} html={html} css={css} mount={mount} dictionary={dictionary} nativeLocale fullBleed />
      </div>
      {step === 'same' && <div className="ct-split" data-joined={joined || undefined} aria-hidden="true"><i /><i /></div>}
      {step === 'letter' && <figure className="ct-letter">
        <img src={paintingUrl} width={900} height={1129} alt={tx('梵高《夜间露天咖啡座》原画')} />
      </figure>}
      <WorldTitle key={`${step}${step === 'yellow' ? gone : ''}${joined}`} className={`ct-title is-${step}`} opening={step === 'street'} title={words[step][0]} text={words[step][1]}
        more={step === 'street' ? <small className="ct-note">{tx('三维街道是照画搭的示意，不是当年的广场。')}</small>
          : step === 'letter' ? <>
            <small className="ct-note">{tx('1888 年 9 月 14 日前后，写给妹妹威廉明娜。画藏于荷兰克勒勒-米勒博物馆。')}</small>
            <a className="ct-link" href={worldPath('starry-night', locale)}>{tx('第二年他又画了一片夜空')}<span aria-hidden="true">→</span></a>
          </> : undefined}>
        {step === 'same' && <Action outline icon={joined ? ArrowCounterClockwise : ArrowsInLineHorizontal} onClick={() => setJoined(!joined)}>{tx(joined ? '再分开' : '并到一起')}</Action>}
      </WorldTitle>
      {step === 'yellow' && <Transport label={tx('还剩多少黄色')} value={yellow} onChange={value => { stop(); setYellow(value) }} start={tx('没有黄')} end={tx('原来的黄')} />}
      {step === 'walk' && <Tabs label={tx('去哪里看看')} value={spot} onChange={setSpot} tabs={PLACES.map(id => ({ id, label: spots[id] }))} />}
      {failed && <Hint>{tx('这台设备画不出三维街道，其余内容照常能看')}</Hint>}
      <StepBar world={ID} label={tx('选择看什么')} steps={steps} now={step} shown={step === 'yellow' ? gone : joined} chapters={[
        { id: 'colour', label: tx('看颜色'), icon: Lamp },
        { id: 'letter', label: tx('读他的信'), icon: EnvelopeSimple },
        { id: 'walk', label: tx('走进去'), icon: Footprints },
      ]} />
    </WorldStage>
  )
}
