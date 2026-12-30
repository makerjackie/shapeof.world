/**
 * The bar at the bottom of a world: back, the chapters, and the one filled button of the page. The button
 * stays where it is from the first step to the last, so anyone can see the whole world by pressing the same
 * spot; the tabs are there for everyone who would rather choose. Right arrow and space press it, left arrow
 * goes back. The wheel and swipes stay with the picture.
 *
 * The world keeps its own state and says where the visitor is (`now`), so links, tabs and things picked in
 * the picture can all move them and the button carries on from there.
 */
import { ArrowRight, CaretLeft, ListBullets, X } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { useI18n } from '~/i18n'
import { useRegisterExperienceCapabilities } from '../ExperienceCapabilities'
import { GUIDE_AUTOPLAY_EVENT, GUIDE_AUTOPLAY_STATE_EVENT, GUIDE_LAST_STEP_EVENT } from '../guide-events'
import { useNextWorld } from '../next-world'
import { Action } from '../world-ui'
import { useWorldCue } from './feedback'
import type { Mode } from './index'
import { chapterStrip, openChapter, press, type Step } from './steps'

const SECONDS = 7

export function StepBar<Chapter extends string>({ world, label, chapters, steps, now, shown = false }: {
  /** The world's id. */
  world: string
  label: string
  chapters: readonly Mode<Chapter>[]
  steps: readonly Step<Chapter>[]
  /** The id of the step the visitor is at. */
  now: string
  /** True once the thing to try at this step has been done, by the visitor or by the button. */
  shown?: boolean
}) {
  const { t, locale } = useI18n(), next = useNextWorld()
  const cue = useWorldCue()
  const bar = useRef<HTMLElement>(null), row = useRef<HTMLDivElement>(null), left = useRef<Record<string, string>>({})
  const [playing, setPlaying] = useState(false)
  const [menu, setMenu] = useState<Chapter | null>(null)
  const at = Math.max(0, steps.findIndex(step => step.id === now)), { chapter } = steps[at], coming = press(steps, now, shown)
  useRegisterExperienceCapabilities(`steps:${world}`, { hasGuide: true })
  useEffect(() => { left.current[chapter] = now }, [chapter, now])
  useEffect(() => { setMenu(null) }, [chapter])

  const forward = () => {
    if (coming === 'show') steps[at].show!()
    else if (coming !== 'leave') steps[coming].enter()
    else if (next) next.follow()
    else steps[0].enter()
  }
  const byHand = (move: () => void) => () => { setPlaying(false); move() }
  const moves = {
    forward: byHand(() => {
      if (coming !== 'leave') cue('next')
      forward()
    }),
    back: byHand(() => { if (at > 0) steps[at - 1].enter() }),
  }
  const latest = useRef({ ...moves, advance: forward })
  latest.current = { ...moves, advance: forward }

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const space = event.key === ' ', on = space || event.key === 'ArrowRight'
      if ((!on && event.key !== 'ArrowLeft') || event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      // A focused control keeps its own keys: arrows move a slider, the space bar presses a button.
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="menu"], [role="dialog"], [role="tab"], [role="spinbutton"], [role="listbox"], [role="combobox"]')) return
      if (space && target?.closest('button, a, summary, [role="button"]')) return
      const stage = bar.current?.closest('.experience-stage')
      if (stage && target && !stage.contains(target) && target !== document.body && target !== document.documentElement) return
      if (bar.current?.closest('[inert], [data-panel-open="true"]') || document.querySelector('dialog[open]')) return
      event.preventDefault()
      latest.current[on ? 'forward' : 'back']()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const seconds = steps[at].seconds ?? SECONDS
  // In the picture-only view the page's play button walks through the steps by itself.
  useEffect(() => {
    const play = (event: Event) => {
      const wish = (event as CustomEvent<{ worldId?: string; playing?: boolean }>).detail
      if (wish?.worldId === world) setPlaying(!!wish.playing)
    }
    window.addEventListener(GUIDE_AUTOPLAY_EVENT, play)
    return () => window.removeEventListener(GUIDE_AUTOPLAY_EVENT, play)
  }, [world])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_STATE_EVENT, { detail: { worldId: world, playing, active: true } }))
    if (!playing) return
    // Keep the current experiment while the visitor is in another tab.
    let timer = 0
    const schedule = () => {
      window.clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(() => coming === 'leave' ? setPlaying(false) : latest.current.advance(), seconds * 1000)
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', schedule) }
  }, [world, playing, now, shown, coming, seconds])

  const last = coming === 'leave'
  const starting = at === 0 && !(steps[0].show && shown)
  const reported = useRef<string | null>(null)
  useEffect(() => {
    if (!last || reported.current === world) return
    reported.current = world
    window.dispatchEvent(new CustomEvent(GUIDE_LAST_STEP_EVENT, { detail: { worldId: world, stepCount: steps.length } }))
  }, [last, world, steps.length])

  const titles = chapters.map(item => item.label).join('\n')
  useLayoutEffect(() => {
    const box = row.current
    if (!box) return
    const tabs = Array.from(box.querySelectorAll<HTMLElement>('.wk-steps-tab'))
    const selected = tabs.findIndex(item => item.hasAttribute('data-here'))
    if (selected < 0) return
    const buttons = tabs.map(tab => tab.querySelector('button')!)
    const labels = buttons.map(b => b.querySelector('span')!)
    const edges = () => {
      box.toggleAttribute('data-left', box.scrollLeft > 1)
      box.toggleAttribute('data-right', box.scrollWidth - box.clientWidth - box.scrollLeft > 1)
    }
    // Measure text and icons, never the widths we just assigned to the tabs.
    // This keeps a font swap from starting another layout on every frame.
    let previous = ''
    const fit = (smooth: boolean) => {
      const gap = parseFloat(getComputedStyle(box).columnGap) || 0
      const sizes = buttons.map((button, i) => {
        const css = getComputedStyle(button)
        const icon = button.querySelector('svg')?.getBoundingClientRect().width ?? 0
        return Math.max(44, Math.ceil(labels[i].scrollWidth + (parseFloat(css.paddingInlineStart) || 0)
          + (parseFloat(css.paddingInlineEnd) || 0) + (icon ? icon + (parseFloat(css.columnGap) || 0) : 0)))
      })
      const stamp = [box.clientWidth, gap, ...sizes].join('/')
      if (previous === stamp) return
      previous = stamp
      const { count, start } = chapterStrip(box.clientWidth, sizes, gap, selected)
      if (count < tabs.length) box.style.setProperty('--wk-slots', String(count))
      else box.style.removeProperty('--wk-slots')
      box.toggleAttribute('data-paged', count < tabs.length)
      const animate = smooth && !!window.matchMedia && !worldPrefersReducedMotion()
      box.scrollTo?.({ left: tabs[start].offsetLeft, behavior: animate ? 'smooth' : 'instant' })
      edges()
    }
    fit(true)
    box.addEventListener('scroll', edges, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit(false))
    for (const element of [box, ...labels]) observer?.observe(element)
    return () => { observer?.disconnect(); box.removeEventListener('scroll', edges) }
  }, [chapter, last, titles])

  return (
    <nav ref={bar} className="wk-steps wk-glass" aria-label={label} data-chapter={chapter} data-step={now} data-experience-overlay="true">
      <button type="button" className="wk-round wk-steps-back" aria-label={t('steps.back')} title={t('steps.back')} disabled={at === 0} onClick={moves.back}><CaretLeft aria-hidden="true" /></button>
      <span className="wk-step-status" aria-live="polite" aria-atomic="true">{at + 1} / {steps.length} · {steps[at].title}</span>
      <div ref={row} className="wk-steps-tabs">
        {chapters.map(({ id, label: name, icon: Glyph }) => {
          const here = id === chapter, own = steps.filter(step => step.chapter === id), place = own.findIndex(step => step.id === now)
          // In long chapters individual marks can be less than two pixels
          // wide on a phone. Keep the whole current tab as one large target.
          const dense = here && own.length > 12
          const caption = (locale === 'en' ? 'Choose a step · ' : '选择步骤 · ') + name
          const Icon = dense ? ListBullets : Glyph
          return (
            <div key={id} className="wk-steps-tab" data-here={here || undefined}>
              <button type="button" aria-current={here ? 'step' : undefined} aria-label={here ? `${dense ? caption : name}, ${place + 1} / ${own.length}` : undefined}
                aria-haspopup={dense ? 'dialog' : undefined} title={dense ? caption : undefined}
                disabled={own.length === 0} onClick={byHand(() => {
                  if (dense) setMenu(id)
                  else steps[openChapter(steps, id, now, left.current[id])]?.enter()
                })}><Icon aria-hidden="true" /><span>{name}</span></button>
              {dense && <div className="wk-long-progress" aria-hidden="true"><i style={{ transform: 'scaleX(' + ((place + (own[place]?.show && !shown ? .5 : 1)) / own.length) + ')' }} /></div>}
              {dense && menu === id && <StepList title={caption} steps={own} position={place} close={() => setMenu(null)} />}
              {here && !dense && own.length > 1 && (
                <div className="wk-steps-marks" style={{ '--wk-count': own.length } as CSSProperties}>
                  {own.map((step, i) => <button key={step.id} type="button" aria-label={step.title} aria-current={i === place ? 'step' : undefined} title={step.title} onClick={byHand(step.enter)}
                    style={{ '--filled': i < place ? 1 : i > place ? 0 : step.show && !shown ? .5 : 1 } as CSSProperties} />)}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <button type="button" className="wk-next" data-leave={(last && !!next) || undefined} aria-label={last && next ? [t('experience.next'), next.title].filter(Boolean).join(': ') : undefined} onClick={moves.forward}>
        {last && next ? <><img src={next.image} alt="" /><span>{next.title && <small>{t('experience.next')}</small>}{next.title ?? t('experience.next')}</span></>
          : <span>{t(last ? 'steps.again' : starting ? 'steps.start' : 'steps.next')}</span>}
        <ArrowRight weight="bold" aria-hidden="true" />
      </button>
    </nav>
  )
}

type Choice = Pick<Step, 'id' | 'title' | 'enter'>

/** Optional stops share the chapter picker, but do not count towards a first visit. */
export function MoreSteps({ title, steps }: { title: string; steps: readonly Choice[] }) {
  const [open, setOpen] = useState(false)
  return <>
    <Action outline icon={ListBullets} onClick={() => setOpen(true)}>{title}</Action>
    {open && <StepList title={title} steps={steps} position={-1} close={() => setOpen(false)} />}
  </>
}

function StepList({ title, steps, position, close }: {
  title: string; steps: readonly Choice[]; position: number; close: () => void
}) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    const focus = node.querySelector<HTMLElement>('[aria-current]')
    const previous = document.activeElement
    if (typeof node.showModal === 'function') node.showModal()
    else node.setAttribute('open', '')
    focus?.focus({ preventScroll:true })
    focus?.scrollIntoView?.({ block:'center' })
    return () => {
      node.close?.()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll:true })
    }
  }, [])
  return (
    <dialog ref={dialog} className="wk-step-list" aria-label={title} onCancel={close}
      onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div>
        <header>{title}<button type="button" aria-label={t('moment.close')} onClick={close}><X aria-hidden="true" /></button></header>
        <div className="wk-step-choices">
          {steps.map((step, i) => (
            <button key={step.id} type="button" aria-current={i === position ? 'step' : undefined}
              onClick={() => { close(); step.enter() }}>
              {position >= 0 && <span>{String(i+1).padStart(2, '0')}</span>}{step.title}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}
