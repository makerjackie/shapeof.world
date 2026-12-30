import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import './styles/frontscope.css'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowCounterClockwise, Cloud, CloudLightning, Eyes } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { film } from '~/components/experiences/world-kit/film'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { clamp, FRONTS, grip, hoursAway, journey, layout, LIFT, opening, rain, rainHours, ramp, surface, temperature, weather, wind, windowPath, type Kind, type Layout, type Weather } from './model'
import { Picture, type Shown } from './picture'
import { WeatherSound } from './sound'
import stripSun from './art/strip-sun.webp'
import stripDull from './art/strip-dull.webp'
import stripExtra from './art/strip-extra.webp'
import viewSun from './art/view-sun.webp'
import viewDull from './art/view-dull.webp'
import viewExtra from './art/view-extra.webp'
import frame from './art/frame.webp'
import plant from './art/plant.webp'
import tea from './art/tea.webp'

const WORLD_ID = 'frontscope'
const ART = { stripSun, stripDull, stripExtra, viewSun, viewDull, viewExtra }
const STEPS = ['open', 'push', 'warm', 'window', 'guess'] as const
type StepId = (typeof STEPS)[number]
type Chapter = 'cold' | 'warm' | 'window'
const KIND: Record<StepId, Kind> = { open: 'cold', push: 'cold', warm: 'warm', window: 'cold', guess: 'warm' }
const CHAPTER: Record<StepId, Chapter> = { open: 'cold', push: 'cold', warm: 'warm', window: 'window', guess: 'window' }
/** Where the guess begins: a thin sheet of ice over the whole sky, and a ring round the sun. */
const RING = .07
const isWindow = (step: StepId) => step === 'window' || step === 'guess'

export function Frontscope({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), still = useWorldReducedMotion(), incoming = useIncomingShareState()
  const canvas = useRef<HTMLCanvasElement>(null), picture = useRef<Picture | null>(null), sound = useRef<WeatherSound | null>(null)
  const handle = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null), cold = useRef<HTMLParagraphElement>(null), warm = useRef<HTMLParagraphElement>(null), note = useRef<HTMLParagraphElement>(null)
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'open'))
  const [done, setDone] = useState<Partial<Record<StepId, boolean>>>(() => ({ [step]: readBoolean(incoming, 'done', false) }))
  const cue = useWorldCue()
  const [answer, setAnswer] = useState<Kind | null>(() => step === 'guess' && readBoolean(incoming, 'done', false) ? 'warm' : null)
  const [failed, setFailed] = useState(false)
  /** Where the front is: kilometres in the side view, a share of the time at the window. */
  const [at, setAt] = useState(0)
  const place = useRef(0), run = useRef(0), drag = useRef<{ id: number; x: number; from: number } | null>(null), here = useRef(step); here.current = step
  const kind = KIND[step], window_ = isWindow(step)

  const size = useCallback((): Layout => layout(canvas.current?.clientWidth || 1440, canvas.current?.clientHeight || 900), [])
  const range = useCallback((id: StepId): readonly [number, number] => isWindow(id) ? [0, 1] : journey(KIND[id], size()), [size])
  const over = (id: StepId, value: number) => id === 'push' ? value > 215 : id === 'warm' ? value < -20 : id === 'window' ? value > .82 : false

  /** Puts the front somewhere; everything in the picture follows from that. */
  const move = useCallback((id: StepId, value: number, seconds = 0) => {
    place.current = value; setAt(value)
    picture.current?.go({ place: isWindow(id) ? 'window' : 'side', kind: KIND[id], s: isWindow(id) ? windowPath(KIND[id], value) : value, open: id === 'open' }, seconds)
    if (over(id, value)) setDone(was => was[id] ? was : { ...was, [id]: true })
  }, [])
  const halt = useCallback(() => { cancelAnimationFrame(run.current); run.current = 0 }, [])
  /** Moves it all the way for someone who would rather watch. */
  const play = useCallback((id: StepId, to: number, seconds: number) => {
    halt(); const from = place.current; if (still) { move(id, to); return }
    let begun = 0
    const tick = (now: number) => { begun ||= now; const t = clamp((now - begun) / 1000 / seconds), k = t < .12 ? t * t / .24 / .94 : (t - .06) / .94; move(id, from + (to - from) * k); run.current = t < 1 ? requestAnimationFrame(tick) : 0 }
    run.current = requestAnimationFrame(tick)
  }, [halt, move, still])

  const enter = useCallback((id: StepId, value?: number) => {
    halt(); drag.current = null; const first = id === 'open' ? opening(size()) : id === 'guess' ? RING : range(id)[0]
    if (value === undefined) { setDone(was => ({ ...was, [id]: false })); setAnswer(null) }
    setStep(id); move(id, value ?? first, 1.4)
  }, [halt, move, range, size])

  const choose = useCallback((picked: Kind) => { sound.current?.start(); setAnswer(picked); setDone(was => ({ ...was, guess: true })); play('guess', 1, 15) }, [play])
  const demo = useCallback((id: StepId) => {
    sound.current?.start(); setDone(was => ({ ...was, [id]: true }))
    if (id === 'guess') choose('warm'); else { if (over(id, place.current)) move(id, range(id)[0]); play(id, range(id)[1], id === 'push' ? 11 : 13) }
  }, [choose, move, play, range])

  // The words and buttons that belong to places in the picture follow it frame by frame, without React.
  const follow = useCallback((shown: Shown) => {
    const { width, up, ground, foot, town, blend, tall, low, s } = shown, hold = grip(shown.kind, shown), id = here.current
    const put = (node: HTMLElement | null, x: number, y: number, seen: number, turn = 0) => { if (!node) return; node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${turn ? ` rotate(${turn}deg)` : ''}`; node.style.opacity = seen.toFixed(2); node.style.visibility = seen < .02 ? 'hidden' : 'visible' }
    if (shown.place === 'side') {
      const halfOf = (node: Element | null | undefined, spare: number) => ((node as HTMLElement | null | undefined)?.offsetWidth || spare * 2) / 2, coldHalf = halfOf(cold.current, 58), warmHalf = halfOf(warm.current, 50), tagHalf = halfOf(tag.current?.firstElementChild, 60)
      const edge = tall ? 40 : 52, x = clamp(foot - hold.x, edge, width - edge); put(handle.current, x, ground - hold.y, id === 'open' ? 0 : 1); handle.current?.toggleAttribute('data-edge', foot - hold.x > width - edge + 2)
      put(tag.current, clamp(town, 70, width - 70), ground - shown.strip * .30 - (low ? 2 : 8), id === 'open' ? 0 : 1)
      // The name of the cold air lies low in it. The town keeps its place; on wide screens the name steps aside.
      const inside = blend > .5 ? (tall ? 5.6 : low ? 15 : 8.8) : (tall ? 3.3 : low ? 9.5 : 5.2), want = Math.max(foot - Math.max(inside * up, tall ? 118 : 0), tall ? 58 : 64), wx = foot + (tall ? 3.2 : 4.6) * up
      const beside = 118, off = want - town, aside = !tall && !low && Math.abs(off) < beside, cx = aside ? town + (off < 0 ? -beside : beside) : want
      put(cold.current, tall ? clamp(cx, coldHalf + 10, width - coldHalf - 52) : cx, tall ? ground + 18 : ground - (blend > .5 ? 1.9 : 2.6) * up, id === 'open' || cx < 40 ? 0 : ramp(1.5, 2.5, (foot - cx) / up) * (aside ? ramp(4, 26, Math.abs(off)) : tall ? 1 : ramp(.72, .9, (foot - cx) / (inside * up))))
      // Upright, the warm air's name keeps above the sign over the town; on a small phone held sideways it waits until the sign is clear.
      put(warm.current, Math.min(wx, width - Math.max(58, warmHalf + 8)), tall ? Math.min(ground - 5.7 * up, ground - shown.strip * .30 - 106) : ground - 4.1 * up, id === 'open' ? 0 : ramp(width + (tall ? -16 : 30), width - 50, wx) * (tall ? 1 : low ? ramp(2, 16, Math.abs(wx - town) - warmHalf - tagHalf) : id === 'warm' ? 1 : ramp(.4, 1.8, Math.abs(wx - town) / up)))
      const back = blend > .5 ? (tall ? 6.4 : 11.5) : (tall ? 4.4 : 7.4), high = surface(shown.kind, back * LIFT), half = halfOf(note.current?.firstElementChild, tall || low ? 98 : 112) * (blend > .5 ? .97 : .78), nx0 = clamp(foot - back * up, tall ? 92 : 150, width - (tall ? 108 : 90)), beyond = tagHalf + half + 6
      const nx = !tall && blend > .5 && Math.abs(nx0 - town) < beyond ? town + beyond : nx0, d = (foot - nx) / up
      // It gives way to the hand, and to the words on a small phone held sideways, where the steep line runs right under them.
      const spare = foot - hold.x - (low ? 22 : 28) - nx - half
      put(note.current, nx, ground - (blend > .5 ? .2667 : .8) * d * up, id === 'open' || high < .1 || (low && blend <= .5) ? 0 : ramp(1.6, 2.6, d) * ramp(tall ? 14 : 24, tall ? 12 : 21, d) * ramp(-14, 0, spare), blend > .5 ? 14.9 : 38.7)
    }
    sound.current?.update(rain(shown.kind, s), Math.abs(wind(shown.kind, s)) * .7, shown.place === 'window'); film({ shown })
  }, [])

  const first = useRef({ step, value: Object.hasOwn(incoming, 'at') ? readNumber(incoming, 'at', 0, { min: -420, max: 760 }) : undefined })
  useEffect(() => {
    const node = canvas.current; if (!node) return
    const { step: id, value } = first.current, [a, b] = range(id), known = value === undefined ? undefined : clamp(value, Math.min(a, b), Math.max(a, b)), begin = known ?? (id === 'open' ? opening(size()) : id === 'guess' ? RING : a)
    let made: Picture
    try { made = new Picture(node, { place: isWindow(id) ? 'window' : 'side', kind: KIND[id], s: isWindow(id) ? windowPath(KIND[id], begin) : begin, open: id === 'open' }, ART) } catch (error) { console.error('[frontscope]', error); setFailed(true); return }
    const noise = new WeatherSound(); sound.current = noise; picture.current = made; made.after = follow; made.thunder = near => noise.thunder(near); move(id, begin); made.start()
    // A turned phone keeps its step; the first picture finds its place again.
    const fit = new ResizeObserver(() => { if (here.current === 'open') move('open', opening(size())) }); fit.observe(node)
    return () => { fit.disconnect(); cancelAnimationFrame(run.current); made.stop(); noise.stop(); picture.current = sound.current = null }
  }, [follow, move, range, size])
  useEffect(() => { if (picture.current) picture.current.still = still }, [still])
  useShareCapture(useCallback(() => picture.current?.capture() ?? null, []))
  useShareableState({ state: step === 'open' ? { step } : { step, at: Math.round(at * 1000) / 1000, ...(done[step] ? { done: true } : {}) } })

  // ---- the hand
  const free = step !== 'open' && !(step === 'guess' && !answer)
  const down = (event: PointerEvent<HTMLElement>) => {
    if (!free || !event.isPrimary || event.button !== 0) return
    halt(); sound.current?.start(); drag.current = { id: event.pointerId, x: event.clientX, from: place.current }; event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.toggleAttribute('data-held', true)
  }
  const pull = (event: PointerEvent<HTMLElement>) => {
    const held = drag.current; if (held?.id !== event.pointerId) return
    const l = size(), [a, b] = range(step), low = Math.min(a, b), high = Math.max(a, b), whole = window_ ? 1 : (high - low) * l.along, dx = event.clientX - held.x
    move(step, clamp(held.from + (window_ ? dx / (l.width * .8) : dx / l.along * Math.max(1, whole / (l.width * .84))), low, high))
  }
  const up = (event: PointerEvent<HTMLElement>) => { if (drag.current?.id === event.pointerId) { drag.current = null; event.currentTarget.toggleAttribute('data-held', false) } }
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const [a, b] = range(step), low = Math.min(a, b), high = Math.max(a, b), by = { ArrowRight: 14, ArrowUp: 14, ArrowLeft: -14, ArrowDown: -14, PageUp: 70, PageDown: -70 }[event.key]
    const next = event.key === 'Home' ? low : event.key === 'End' ? high : by === undefined ? null : clamp(place.current + by, low, high); if (next === null) return
    event.preventDefault(); halt(); move(step, next)
  }
  const hand = { onPointerDown: down, onPointerMove: pull, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up }

  // ---- words
  const s = window_ ? windowPath(kind, at) : at, sky = weather(kind, s), hours = rainHours(kind, s), away = hoursAway(kind, s)
  const said: Record<Weather, string> = { sun: tx('晴'), near: tx('云压过来了'), storm: tx('暴雨'), rain: tx('雨小了'), clear: tx('雨过天晴'), cirrus: tx('高处有丝云'), veil: tx('太阳蒙了薄云'), grey: tx('天阴了'), steady: tx('小雨不停'), mild: tx('放晴，暖和了') }
  const wet = hours > .25 ? `${tx('雨下了')} ${Math.max(1, Math.round(hours))} ${tx(Math.round(hours) > 1 ? '小时' : '个小时')}` : ''
  const words = useMemo<Record<StepId, { title: string; text: string }>>(() => ({
    open: { title: tx('冷空气来了'), text: tx('它又冷又重，贴着地面往前钻。暖空气没处去，只能顺着它往上爬。') },
    push: { title: tx('把冷空气往前推'), text: done.push ? tx('暖空气被铲上天，越升越冷，水汽凝成云，落成雨。小镇头一个小时就凉了 9 度，后面还在降。冷锋的坡陡，雨来得猛，停得也快：大约 4 小时。') : tx('抓住那道斜线，推过小镇。看看暖空气被铲起来，天上会长出什么。') },
    warm: { title: tx('换暖空气来推'), text: done.warm ? tx('坡缓了三倍，暖空气慢慢往上爬。云铺出去 800 公里，雨细细地下了十来个小时，雨停了，天也暖了。') : tx('还是这道线，坡放平了。这回往左拉，让暖空气赶走冷空气。') },
    window: { title: tx('从窗口往外看'), text: done.window ? tx('冷锋来的时候，云像一堵墙，从天边越长越高。看见它，雨往往一两个小时就到。') : tx('还是这个小镇，冷锋正从远处过来。往后拨时间，看天怎么变。') },
    guess: { title: tx('换一天，猜猜谁要来'), text: !answer ? tx('薄云蒙住整片天，太阳套着一圈光。来的是冷锋，还是暖锋？') : `${tx(answer === 'warm' ? '猜对了，是暖锋。' : '这回是暖锋。冷锋来时，天边会有一堵云墙。')}${tx('坡顶那层薄冰云总是先到，光环就是它画的。云一层层变低、变灰，大约半天后，雨来了。')}` },
  }), [tx, done, answer])
  const show: Partial<Record<StepId, () => void>> = { push: () => demo('push'), warm: () => demo('warm'), window: () => demo('window'), guess: () => demo('guess') }
  const steps: Step<Chapter>[] = STEPS.map(id => ({ id, chapter: CHAPTER[id], title: words[id].title, enter: () => enter(id), show: show[id], seconds: id === 'open' ? 7 : 15 }))
  const when = sky === 'storm' || sky === 'rain' || sky === 'steady' ? wet || tx('开始下雨') : away > .5 ? `${tx('锋面还有')} ${Math.round(away)} ${tx(Math.round(away) > 1 ? '小时' : '个小时')}` : said[sky]

  return (
    <WorldStage id={WORLD_ID} label={tx('冷空气来了')} controls={controls} shade="none">
      <div className="fs" data-step={step} data-kind={kind} data-view={window_ ? 'window' : 'side'} data-free={free || undefined}>
        <canvas ref={canvas} className="fs-picture" aria-hidden="true" {...hand} />
        {failed && <p className="fs-failed">{tx('这台设备画不出这片天空，换个浏览器试试。')}</p>}
        <div key={window_ ? 'window' : 'side'} className="fs-turn" aria-hidden="true" />
        {window_ && <div className="fs-frame" aria-hidden="true" style={{ '--frame': `url(${frame})`, '--day': (.42 + .58 * (1 - rain(kind, s) * .7) * clamp(1 - .7 * ramp(-60, 0, kind === 'cold' ? s : -1e3) * (1 - ramp(120, 240, s)))).toFixed(3) } as CSSProperties}><img className="is-plant" src={plant} alt="" /><img className="is-tea" src={tea} alt="" /></div>}
      </div>

      {!window_ && <div className="fs-marks" data-experience-overlay="true">
        <p ref={cold} className="fs-air is-cold"><b>{tx('冷空气')}</b><span>{tx('重，贴着地面')}</span></p>
        <p ref={warm} className="fs-air is-warm"><b>{tx('暖空气')}</b><span>{tx('轻，往上走')}</span></p>
        <p ref={note} className="fs-slope"><span>{tx('真实坡度')} 1:{Math.round(1 / FRONTS[kind].slope)}<i>{tx('这里竖直放大 40 倍')}</i></span></p>
        <div ref={tag} className="fs-town" data-chill={temperature(kind, s) < 20 || undefined}><p><strong>{Math.round(temperature(kind, s))}°</strong><span>{wet && sky !== 'clear' && sky !== 'mild' ? wet : said[sky]}</span></p></div>
        <div ref={handle} className="fs-handle" role="slider" tabIndex={step === 'open' ? -1 : 0} aria-label={tx(kind === 'cold' ? '把冷空气往右推' : '让暖空气往左推')} aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(100 * clamp((at - range(step)[0]) / ((range(step)[1] - range(step)[0]) || 1)))} aria-valuetext={`${Math.round(temperature(kind, s))}°，${said[sky]}`} data-idle={!done[step] || undefined} onKeyDown={keys} {...hand}><Mark kind={kind} /></div>
      </div>}

      <WorldTitle key={step} opening={step === 'open'} title={words[step].title} text={words[step].text} />

      {step === 'guess' && !answer && <div className="fs-choice" role="group" aria-label={tx('来的是哪一种')} data-experience-overlay="true">
        {(['cold', 'warm'] as const).map(id => <button key={id} type="button" className="wk-glass" onClick={() => {
          if (id === 'warm') cue('correct')
          choose(id)
        }}><Mark kind={id} />{tx(id === 'cold' ? '冷锋' : '暖锋')}</button>)}
      </div>}
      {window_ && free && <Transport label={tx('时间')} value={at} start={tx('时间')} readout={when} onChange={value => { halt(); sound.current?.start(); move(step, value) }} />}

      {step !== 'open' && <Tools><Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => enter(step)} /></Tools>}
      <StepBar world={WORLD_ID} label={tx('选择看哪一段')} steps={steps} now={step} shown={!!done[step]} chapters={[
        { id: 'cold', label: tx('冷锋'), icon: CloudLightning },
        { id: 'warm', label: tx('暖锋'), icon: Cloud },
        { id: 'window', label: tx('认云'), icon: Eyes },
      ]} />
    </WorldStage>
  )
}

/** The signs from a weather map: a triangle for a cold front, half a disc for a warm one, both pointing the way it moves. */
function Mark({ kind }: { kind: Kind }) {
  return <svg className={`fs-mark is-${kind}`} viewBox="0 0 24 24" aria-hidden="true">{kind === 'cold' ? <path d="M8 4.5v15l11-7.5z" /> : <path d="M16 4.5v15a7.5 7.5 0 0 1 0-15z" />}</svg>
}
