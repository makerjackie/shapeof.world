import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowCounterClockwise, ArrowRight, Drop, Factory, PencilSimple, Shuffle } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tabs, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { localizePathname } from '~/lib/locale'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import bloodUrl from './art/blood.bin?url'
import nucleus from './art/nucleus.bin?url'
import pore from './art/pore.bin?url'
import ribosome from './art/ribosome.bin?url'
import { SLOWED } from './blood'
import { FILM, sceneAt } from './film'
import { after, changed, letterAt, message, names, OPEN, outcome, read, SICKLE, START, THE_ONE, wordAt } from './gene'
import { LOW, readPlace, savePlace, type Live, type StepId } from './place'
import { Theatre } from './theatre'
import { blood, loose, outcomes, shot, swap, type Say } from './words'
import './styles/dna-to-protein.css'

type Chapter = 'swap' | 'make' | 'blood' | 'free'
const ID = 'dna-to-protein', spots = Array.from({ length: OPEN }, (_, i) => i)
const chapterOf: Record<StepId, Chapter> = { open: 'swap', swap: 'swap', make: 'make', blood: 'blood', one: 'blood', malaria: 'blood', free: 'free' }

export function DnaToProtein({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) live.current = readPlace(incoming, worldPrefersReducedMotion())
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [broken, setBroken] = useState(false), [out, setOut] = useState(false), away = useRef(false)
  /** Has the thing to try at this step been tried? */
  const [tried, setTried] = useState(() => live.current.step === 'swap' ? live.current.change !== null : live.current.step === 'blood' ? live.current.oxygen < LOW : live.current.step === 'malaria' && live.current.copies > 0)
  const set = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  useEffect(() => { controls.completeOnboarding() }, [controls])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), pin = useRef<HTMLElement>(null), tag = useRef<HTMLSpanElement>(null), told = useRef(0), glide = useRef<number | null>(null)
  useShareableState({ state: savePlace(ui) })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const tick = useCallback((dt: number) => {
    const t = theatre.current, l = live.current; if (!t) return
    // The button on the letter goes wherever the letter goes.
    const ride = (el: HTMLElement | null, at: { x: number; y: number } | null) => { if (!el) return; el.toggleAttribute('data-on', !!at); if (at) el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)` }
    ride(pin.current, t.pin()); ride(tag.current, t.hero()); if (t.out !== away.current) { away.current = t.out; setOut(t.out) }
    if (glide.current !== null && !t.out) { l.oxygen = l.still ? glide.current : Math.max(glide.current, l.oxygen - dt * 0.55); if (l.oxygen <= glide.current) glide.current = null; told.current = 1 }
    told.current += dt; if (told.current < 0.1) return; told.current = 0
    show(old => old.film === l.film && old.run === l.run && old.oxygen === l.oxygen ? old : { ...l })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { nucleus, pore, ribosome, blood: bloodUrl }, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onTick = tick; return () => { t.dispose(); theatre.current = null }
  }, [tick])

  const go = (step: StepId) => {
    const was = live.current.step, later = was !== 'open' && was !== 'swap', { still } = live.current; glide.current = null
    const patch: Record<StepId, Partial<Live>> = {
      open: { change: null }, swap: { change: later ? SICKLE : null }, make: { change: SICKLE, film: 0, run: !still },
      blood: { change: SICKLE, copies: 2, oxygen: 1 }, one: { copies: 1, oxygen: 0.25 }, malaria: { copies: 0, oxygen: 0.5 }, free: { change: null, at: THE_ONE },
    }
    setOut(false); away.current = false; setTried(step === 'swap' && later); set({ malaria: step === 'malaria', at: THE_ONE, step, ...patch[step] }); theatre.current?.go(was); if (theatre.current?.out) { away.current = true; setOut(true) }
  }
  const exchange = (at: number) => { const to = after(letterAt(at, ui.change)); setTried(true); set({ at, change: to === message[START + at] ? null : { at, letter: to } }) }
  /** The famous letter knows only two states here. */
  const flip = () => { setTried(true); set({ change: live.current.change ? null : SICKLE }) }

  const { step } = ui, titles: Record<StepId, string> = { open: '30 亿个字母，错一个会怎样？', swap: '换一个字母', make: shot.read.title, blood: '拿走氧气', one: blood.one.title, malaria: '它为什么没消失', free: outcomes.none.title }
  const shows: Partial<Record<StepId, () => void>> = {
    swap: () => { if (!live.current.change) flip() }, make: () => { const t = theatre.current; if (!t || live.current.still) set({ film: FILM, run: false }); else t.hurry = true },
    blood: () => { setTried(true); glide.current = 0.2 }, malaria: () => { setTried(true); set({ copies: 1 }) },
  }
  const steps: Step<Chapter>[] = (Object.keys(titles) as StepId[]).map(id => ({ id, chapter: chapterOf[id], title: tx(titles[id]), enter: () => go(id), show: shows[id], seconds: id === 'make' ? FILM + 2 : 8 }))
  const say = (s: Say) => ({ title: tx(s.title), text: tx(s.text) })

  return (
    <WorldStage id={ID} label={tx('30 亿个字母，错一个会怎样？')} controls={controls} shade={step === 'open' ? 'side' : 'ends'}>
      <div ref={host} className="dp-stage" data-step={step}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="dp-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {step === 'open' && <WorldTitle opening title={tx('30 亿个字母，错一个会怎样？').replace('，', '，\n').replace('. ', '.\n')} text={tx('红细胞本来都是圆的。中间这个成了镰刀，起因只是 DNA 里换了一个字母。')} />}
      {step === 'swap' && swapView()}
      {step === 'make' && makeView()}
      {(step === 'blood' || step === 'one' || step === 'malaria') && bloodView()}
      {step === 'free' && freeView()}
      <Hint>{tx('颜色是加的 · 拖动旋转')}</Hint>
      <StepBar world={ID} label={tx('选择看什么')} steps={steps} now={step} shown={step === 'make' ? ui.film >= FILM : tried}
        chapters={[{ id: 'swap', label: tx('换一个'), icon: PencilSimple }, { id: 'make', label: tx('怎么造'), icon: Factory }, { id: 'blood', label: tx('血里'), icon: Drop }, { id: 'free', label: tx('随便换'), icon: Shuffle }]} />
    </WorldStage>
  )

  function swapView() {
    const on = !!ui.change, name = on ? 'after' : tried ? 'back' : 'before'
    return (
      <>
        <WorldTitle key={name} {...say(swap[name])} />
        <button ref={pin as RefObject<HTMLButtonElement>} type="button" className="dp-pin" data-new={on || undefined} data-tried={tried || undefined} aria-pressed={on} aria-label={tx(on ? '把 T 换回 A' : '把 A 换成 T')} data-experience-overlay="true" onClick={flip}><span>{tx(on ? '换回 A' : '换成 T')}</span></button>
      </>
    )
  }

  function makeView() {
    const scene = sceneAt(ui.film), end = ui.film >= FILM, on = !!ui.change, words = scene === 'fibre' && !on ? loose : shot[scene]
    const play = () => { if (end) set({ film: 0, run: true, change: SICKLE }); else set({ run: !ui.run }) }
    return (
      <>
        <WorldTitle key={words.title} {...say(words)}>
          {scene === 'read' && <a className="wk-action dp-link" href={localizePathname('/cell-machines', locale)}>{tx('核糖体怎么走每一步')}<ArrowRight aria-hidden="true" /></a>}
        </WorldTitle>
        <span ref={pin as RefObject<HTMLSpanElement>} className="dp-ring" aria-hidden="true" />
        {end && <Tabs label={tx('那个字母')} value={on ? 'T' : 'A'} onChange={k => set({ change: k === 'T' ? SICKLE : null })} tabs={[{ id: 'A', label: tx('原来的 A') }, { id: 'T', label: tx('换成的 T') }]} />}
        <Transport label={tx('从字母到纤维')} value={Math.round(ui.film * 10) / 10} min={0} max={FILM} step={0.1} onChange={v => { if (theatre.current) theatre.current.hurry = false; set({ film: v, run: false, ...(v < 20 ? { change: SICKLE } : {}) }) }} playing={ui.run} onPlay={play} playLabel={tx(ui.run ? '暂停' : '播放')} start={tx('字母')} end={tx('纤维')} />
      </>
    )
  }

  function bloodView() {
    const { copies, oxygen, malaria } = ui, low = oxygen < LOW
    const words = out ? blood.leave : malaria ? [blood.ill0, blood.ill1, blood.ill2][copies] : step === 'one' ? [blood.none, blood.one, blood.two][copies] : low ? blood.low : tried ? blood.again : blood.rich
    return (
      <>
        <WorldTitle key={words.title} {...say(words)} />
        {!malaria && <span ref={tag} className="dp-tag" aria-hidden="true"><i>{tx('刚才那个')}</i></span>}
        {step !== 'blood' && <Tabs label={tx('两份基因')} value={String(copies)} onChange={k => { setTried(true); set({ copies: Number(k) as 0 | 1 | 2 }) }} tabs={[{ id: '0', label: tx('都没变') }, { id: '1', label: tx('变了一份') }, { id: '2', label: tx('两份都变') }].slice(step === 'one' ? 1 : 0)} />}
        {step === 'blood' && <Transport label={tx('血里的氧气')} value={oxygen} min={0} max={1} step={0.01} onChange={v => { glide.current = null; if (v < LOW) setTried(true); set({ oxygen: v }) }} start={tx('氧气少')} end={tx('氧气多')} note={tx('血流放慢了约 {n} 倍，多少细胞变弯是示意').replace('{n}', String(SLOWED))} />}
      </>
    )
  }

  function freeView() {
    const c = ui.change, what = outcome(c), n = Math.floor((c?.at ?? ui.at) / 3) + 1, was = read(wordAt(n)), word = changed(n, c), now = read(word), words = outcomes[what]
    const fill = (s: string) => tx(s).replace('{word}', word).replace('{was}', tx(names[was])).replace('{now}', tx(names[now])).replace('{n}', String(n - 1)).replace('{got}', String(n - 1))
    return (
      <>
        <WorldTitle title={fill(words.title)} text={fill(words.text)}>
          {what !== 'none' && <Action outline icon={ArrowCounterClockwise} onClick={() => set({ change: null })}>{tx('改回去')}</Action>}
        </WorldTitle>
        <div className="dp-gene wk-glass" role="group" aria-label={tx('基因开头的字母')} data-experience-overlay="true">
          {Array.from({ length: OPEN / 3 }, (_, w) => { const amino = read(changed(w + 1, c)), mine = c && Math.floor(c.at / 3) === w; return (
            <div key={w} className="dp-word" data-changed={mine || undefined}>
              <div>{spots.slice(w * 3, w * 3 + 3).map(i => { const l = letterAt(i, c); return <button key={i} type="button" data-letter={l} data-new={c?.at === i || undefined} aria-label={`${i + 1} ${l} → ${after(l)}`} onClick={() => exchange(i)}>{l}</button> })}</div>
              <small>{mine && what === 'start' ? '–' : mine && amino !== read(wordAt(w + 1)) ? <b>{tx(names[amino])}</b> : tx(names[amino])}</small>
            </div>
          ) })}
        </div>
      </>
    )
  }
}
