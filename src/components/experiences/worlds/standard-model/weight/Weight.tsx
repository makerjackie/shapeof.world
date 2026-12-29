import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as Key, type PointerEvent as Touch } from 'react'
import { ArrowCounterClockwise, ArrowDown, ArrowsHorizontal, FrameCorners, Info, Lightning, Scales } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import type { ParticleId } from '../particle-data'
import { Wall } from '../wall/Wall'
import { Facts } from './Facts'
import { Hum } from './hum'
import { LEVELS, sayKg, sayWidth, type Level } from './journey'
import { Stage, type Scene } from './stage'
import { drawn, full, levels, opening, take, wall, type Words } from './words'
import day from './art/day.webp'
import bare from './art/bare.webp'
import lit from './art/lit.webp'
import near from './art/near.webp'
import skin1 from './art/skin1.webp'
import skin2 from './art/skin2.webp'
import cell1 from './art/cell1.webp'
import cell2 from './art/cell2.webp'
import crowd from './art/crowd.webp'
import water1 from './art/water1.webp'
import water2 from './art/water2.webp'
import './weight.css'

const ART = { day, bare, lit, near, skin1, skin2, cell1, cell2, crowd, water1, water2 }
export const STEPS = ['scale', 'dive', 'take', 'full', 'wall'] as const
export type StepId = typeof STEPS[number]
type Chapter = 'weight' | 'energy' | 'wall'

/** Which ink the words need on the picture behind them. */
const night = (step: StepId) => step === 'dive' || step === 'take' || step === 'full'

export function Weight({ controls, en, step, particle, onStep, onParticle }: {
  controls: ExperienceControls; en: boolean; step: StepId; particle: ParticleId | null
  onStep: (step: StepId) => void; onParticle: (id: ParticleId | null) => void
}) {
  const say = (words: Words) => words[en ? 1 : 0], calm = useWorldReducedMotion()
  const [level, setLevel] = useState<Level>('foot'), [arrived, setArrived] = useState(false), [empty, setEmpty] = useState(false)
  const [facts, setFacts] = useState(false), [broken, setBroken] = useState(false), [ready, setReady] = useState(false), [pressed, setPressed] = useState(false)
  const host = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), hum = useRef<Hum | null>(null)
  const kg = useRef<HTMLParagraphElement>(null), bottle = useRef<HTMLSpanElement>(null), width = useRef<HTMLElement>(null), number = useRef<HTMLElement>(null)
  /** Something is being pressed; and the press that emptied it has not been let go of yet. */
  const down = useRef(false), stale = useRef(false)
  const sideways = useRef(false), now = useRef(step), english = useRef(en); now.current = step; english.current = en
  useShareCapture(useCallback(() => stage.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's own sound.
  const { muted } = useSiteBgm(), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) hum.current?.setOn(false); else if (hum.current) hum.current.setOn(true) }, [muted])
  useEffect(() => {
    const player = hum.current = new Hum(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); player.dispose(); hum.current = null }
  }, [])

  // Made before anything else in the page asks for it, so that a link to a later step opens on that step.
  useLayoutEffect(() => {
    let s: Stage
    try { s = stage.current = new Stage(host.current!, ART) } catch (error) { console.error(error); setBroken(true); return }
    s.calm = worldPrefersReducedMotion(); if (import.meta.env.DEV) (window as unknown as { __weight?: Stage }).__weight = s
    s.onReady = () => setReady(true); s.onLevel = setLevel; s.onArrive = () => setArrived(true); s.onEmpty = () => { stale.current = down.current; down.current = false; setEmpty(true); setPressed(false) }
    s.onFrame = ({ kg: weight, places, log, speed, energy }) => {
      const at = now.current
      if (number.current) { const text = sayKg(Math.max(weight, 0)); if (number.current.textContent !== text) number.current.textContent = text }
      // Over the dial, or beside it on a phone held sideways.
      if (kg.current) kg.current.style.transform = sideways.current ? `translate(${(places.dial[0] - places.dial[2] - 58).toFixed(1)}px, ${(places.dial[1] + 10).toFixed(1)}px)` : `translate(${places.dial[0].toFixed(1)}px, ${(places.dial[1] - places.dial[2] - 14).toFixed(1)}px)`
      if (bottle.current) bottle.current.style.transform = `translate(${places.bottle[0].toFixed(1)}px, ${places.bottle[1].toFixed(1)}px)`
      if (width.current) { const text = sayWidth(log, english.current); if (width.current.textContent !== text) width.current.textContent = text }
      hum.current?.update(at === 'wall' ? 0 : energy, at === 'take' ? 1 : at === 'full' ? 0.35 : at === 'dive' ? Math.min(Math.max((-13.6 - log) / 1, 0), 1) : 0, at === 'dive' ? speed : 0)
    }
    if (now.current !== 'wall') s.go(now.current as Scene, { fresh: true })
    return () => { s.dispose(); stage.current = null }
  }, [])
  useEffect(() => { if (stage.current) stage.current.calm = calm }, [calm])

  // Every step starts from its own beginning, whichever way the visitor came.
  const first = useRef(true)
  useLayoutEffect(() => {
    setFacts(false); setPressed(false); setEmpty(false); setArrived(step === 'take' || step === 'full')
    const s = stage.current, fresh = first.current; first.current = false
    if (step === 'wall') { s?.sleep(); return }
    s?.go(step as Scene, { fresh })
  }, [step])

  // The picture keeps to the part of the page that the words and the bar leave free.
  useLayoutEffect(() => {
    if (step === 'wall') return
    const box = host.current; if (!box) return
    const fit = () => {
      const w = box.clientWidth, h = box.clientHeight, frame = box.getBoundingClientRect(), root = box.parentElement!; if (!w || !h) return
      const title = root.querySelector('.wk-title')?.getBoundingClientRect(), bar = root.querySelector('.wk-steps')?.getBoundingClientRect(), hold = root.querySelector('.smw-hold')?.getBoundingClientRect()
      const low = h <= 510 && w > h, upright = !low && (w <= 720 || w / h < 0.9), floor = (hold && upright ? hold.top : bar?.top ?? frame.bottom) - frame.top - (low ? 8 : 18), top = low ? 46 : 76
      sideways.current = low
      const words = title ? title.right - frame.left : 0
      if (step === 'dive') return stage.current?.resize(w, h, upright ? { left: 0, right: w, top: h * 0.32, bottom: floor } : { left: w * 0.3, right: w, top: top * 0.6, bottom: floor })
      stage.current?.resize(w, h, upright ? { left: w * 0.05, right: w * 0.95, top: (title ? title.bottom - frame.top : 120) + (step === 'take' ? 74 : 34), bottom: floor }
        : { left: Math.max(step === 'scale' ? w * 0.46 : w * 0.34, low ? words + 14 : 0), right: w * 0.97, top: step === 'take' && !low ? top + 70 : top, bottom: floor })
    }
    fit(); const watch = new ResizeObserver(fit); watch.observe(box); const title = box.parentElement!.querySelector('.wk-title'); if (title) watch.observe(title)
    return () => watch.disconnect()
  }, [step, en, empty])

  // The wheel moves along the way in.
  useEffect(() => {
    const box = host.current; if (!box || step !== 'dive') return
    const wheel = (e: WheelEvent) => { e.preventDefault(); const lines = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1; stage.current?.nudge(Math.min(Math.max(e.deltaY * lines, -200), 200) * -0.006); controls.registerInteraction() }
    let y: number | null = null
    const down = (e: PointerEvent) => { if (e.button) return; y = e.clientY; box.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => { if (y === null || Math.abs(e.clientY - y) < 1) return; stage.current?.nudge((y - e.clientY) * 0.016); y = e.clientY }
    const up = () => { y = null }
    const key = (e: KeyboardEvent) => { if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.defaultPrevented || document.querySelector('dialog[open]')) return; e.preventDefault(); stage.current?.nudge(e.key === 'ArrowUp' ? 0.6 : -0.6) }
    box.addEventListener('wheel', wheel, { passive: false }); box.addEventListener('pointerdown', down); box.addEventListener('pointermove', move); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); window.addEventListener('keydown', key)
    return () => { box.removeEventListener('wheel', wheel); box.removeEventListener('pointerdown', down); box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); window.removeEventListener('keydown', key) }
  }, [step])

  const hold = (on: boolean) => { down.current = on; setPressed(on); stage.current?.hold(on) }
  const holding = step !== 'take' || empty ? {} : {
    onPointerDown: (e: Touch<HTMLElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); hold(true) },
    onPointerUp: () => hold(false), onPointerCancel: () => hold(false), onLostPointerCapture: () => hold(false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
  // The press that emptied it ends on a button that now says "put it back". Only a new press counts.
  const keys = step !== 'take' ? {} : empty ? {
    onPointerDownCapture: () => { stale.current = false },
    onKeyDown: (e: Key<HTMLElement>) => { if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); else stale.current = false },
    onClickCapture: (e: React.MouseEvent) => { if (stale.current && e.detail > 0) { stale.current = false; e.preventDefault(); e.stopPropagation() } },
  } : {
    onKeyDown: (e: Key<HTMLElement>) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hold(true) } },
    onKeyUp: (e: Key<HTMLElement>) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(false) } }, onBlur: () => hold(false),
  }
  const restart = () => { setEmpty(false); setPressed(false); setArrived(step !== 'dive'); if (step === 'wall') onParticle(null); else stage.current?.go(step as Scene, { again: true }) }

  const chapters = [
    { id: 'weight' as const, label: en ? 'Your weight' : '体重', icon: Scales }, { id: 'energy' as const, label: en ? 'The energy' : '能量', icon: Lightning }, { id: 'wall' as const, label: en ? 'The wall' : '粒子墙', icon: FrameCorners },
  ]
  const steps: Step<Chapter>[] = [
    { id: 'scale', chapter: 'weight', title: say(opening.title), enter: () => onStep('scale') },
    { id: 'dive', chapter: 'weight', title: en ? 'All the way into a proton' : '一路钻进质子', enter: () => onStep('dive'), show: () => stage.current?.rush(), seconds: 21 },
    { id: 'take', chapter: 'energy', title: say(take.title), enter: () => onStep('take'), show: () => stage.current?.empty(), seconds: 8 },
    { id: 'full', chapter: 'energy', title: say(full.title), enter: () => onStep('full') },
    { id: 'wall', chapter: 'wall', title: say(wall.title), enter: () => onStep('wall') },
  ]
  const here = levels[level], words = step === 'scale' ? opening : step === 'dive' ? here : step === 'take' ? (empty ? { title: take.afterTitle, text: take.afterText } : take) : step === 'full' ? full : wall
  const note = step === 'take' ? take.thought : step === 'dive' && level === 'proton' ? drawn : null

  return (
    <WorldStage id="standard-model" label={en ? 'What your weight is made of' : '你的体重从哪儿来'} controls={controls} shade="none">
      <div ref={host} className="smw-stage" data-ready={ready || undefined} data-step={step} data-tone={night(step) ? 'night' : 'day'} data-pressed={pressed || undefined} hidden={step === 'wall'} {...holding} />
      {broken && step !== 'wall' && <p className="smw-broken" role="status">{en ? 'This device cannot draw the picture. The words and the wall still work.' : '这台设备画不出这个画面。文字和粒子墙还能看。'}</p>}
      {step === 'wall' && <Wall en={en} open={particle} onOpen={id => { controls.registerInteraction(); onParticle(id) }} title={say(wall.title)} text={say(wall.text)} />}
      {step !== 'wall' && (
        <WorldTitle key={step === 'dive' ? level : step + empty} opening={step === 'scale'} title={say(words.title)} text={say(words.text)}
          more={note && <p className="smw-note">{say(note)}</p>} />
      )}
      {step === 'take' && <>
        <p ref={kg} className="smw-kg" data-experience-overlay="true" aria-hidden="true"><span><strong ref={number}>60</strong>{en ? 'kg' : '公斤'}</span></p>
        <span ref={bottle} className="smw-bottle" data-on={empty || undefined} data-experience-overlay="true"><b>{say(take.bottle)}</b></span>
        <div className="smw-hold" data-experience-overlay="true" data-pressed={pressed || undefined} {...holding} {...keys}>
          {empty ? <Action outline icon={ArrowCounterClockwise} onClick={restart}>{say(take.again)}</Action> : <Action outline icon={ArrowDown} onClick={() => {}}>{say(take.button)}</Action>}
        </div>
        <span className="smw-heard" role="status">{empty ? (en ? '0.67 kilograms' : '0.67 公斤') : ''}</span>
      </>}
      {step === 'dive' && <p className="smw-width" data-experience-overlay="true"><ArrowsHorizontal aria-hidden="true" /><span>{en ? 'Picture width' : '画面宽'}</span><b ref={width} /></p>}
      <StepBar world="standard-model" label={en ? 'Steps' : '步骤'} chapters={chapters} steps={steps} now={step} shown={step === 'dive' ? arrived : step === 'take' ? empty : false} />
      <Tools>
        {step !== 'wall' && <Tool icon={Info} label={en ? 'How the numbers were worked out' : '这些数是怎么算的'} onClick={() => setFacts(true)} />}
        {step !== 'scale' && step !== 'wall' && <Tool icon={ArrowCounterClockwise} label={en ? 'Start this step again' : '这一步重来'} onClick={restart} />}
      </Tools>
      {facts && <Facts en={en} onClose={() => setFacts(false)} />}
    </WorldStage>
  )
}
