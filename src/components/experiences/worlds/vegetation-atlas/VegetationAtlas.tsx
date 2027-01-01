import { useCollector } from '~/components/cabinet/collect'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Compass, Mountains, Thermometer } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Hint, StepBar, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { openLink, type StepId } from './links'
import { BELTS, FOOT, kilometresNorth, MAX_WARMING, METRES_PER_DEGREE, temperature, TOP, treeline, tundraLeft } from './model'
import { moveRail, Rail } from './Rail'
import { LINE, Mountain } from './scene/Mountain'
import './styles/vegetation-atlas.css'

const WORLD_ID = 'vegetation-atlas'
type Chapter = 'climb' | 'line' | 'north'
const START = 820

export function VegetationAtlas({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), still = useWorldReducedMotion()
  const incoming = useIncomingShareState()
  const first = useMemo(() => openLink(incoming, typeof window === 'undefined' ? '' : window.location.hash), [incoming])
  const canvas = useRef<HTMLCanvasElement>(null), rail = useRef<HTMLDivElement>(null), mountain = useRef<Mountain | null>(null)
  const [step, setStep] = useState<StepId>(first.step), [ready, setReady] = useState(false), [failed, setFailed] = useState(false)
  const [climbed, setClimbed] = useState(false), [warming, setWarming] = useState(0), [height, setHeight] = useState(FOOT)
  /** What the picture is heading for by itself: a climb or a warming that the visitor may interrupt. */
  const ride = useRef<{ what: 'height' | 'warming'; to: number; speed: number } | null>(null)
  const latest = useRef({ step, tx, locale })
  latest.current = { step, tx, locale }

  const collector = useCollector(), ascent = useRef(false)
  const sounds = useWorldSounds(recordings)
  const read = useCallback((h: number, w: number) => {
    const { step, tx, locale } = latest.current, number = (v: number) => Math.round(v).toLocaleString(locale === 'en' ? 'en-US' : 'zh-CN')
    if (ascent.current && step === 'climb' && h >= treeline(w) - 0.5) {
      ascent.current = false
      void collector.give({ id: 'vegetation-atlas' })
    }
    // Warming is about the line, not about where the camera is.
    if (step === 'warm') h = Math.min(TOP, treeline(w))
    const cooler = h - w * METRES_PER_DEGREE, belt = cooler < BELTS.conifer ? 0 : cooler < BELTS.birch ? 1 : cooler < BELTS.tundra ? 2 : 3
    // Above the last birches there are no more branches in reach.
    const trees = Math.min(1, Math.max(0, (BELTS.tundra - cooler) / (BELTS.tundra - BELTS.conifer)))
    sounds.bed('canopy', .98 * trees, 1, 4700 + 9000 * trees)
    const metres = Math.round(h / 10) * 10 >= TOP - 6 ? TOP : Math.round(h / 10) * 10, degrees = temperature(h) + w
    const km = Math.round(kilometresNorth(h) / 50) * 50
    moveRail(rail.current, h, w, {
      belt, height: `${number(metres)} ${tx('米')}`,
      note: step === 'warm' ? tx('能长树的线') : step === 'north' ? `${tx('往北')} ${number(km)} ${tx('公里')}` : `${tx('年均')} ${degrees < -.05 ? '−' : ''}${Math.abs(degrees).toFixed(1)}°C`,
    })
  }, [collector, sounds])

  useEffect(() => {
    let raf = 0, before = 0, stopped = false, shown = ''
    let scene: Mountain
    try { scene = new Mountain(canvas.current!) } catch { setFailed(true); return }
    mountain.current = scene
    if (import.meta.env.DEV) (window as unknown as { __va: Mountain }).__va = scene
    scene.onReading = ({ height, warming }) => { const key = `${height.toFixed(1)}/${warming.toFixed(3)}/${latest.current.step}/${latest.current.locale}`; if (key !== shown) { shown = key; read(height, warming) } }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(.25, before ? (now - before) / 1000 : 1 / 60); before = now
      if (document.hidden) return
      const go = ride.current
      if (go) {
        const value = scene.goal[go.what], next = scene.still ? go.to : value + Math.sign(go.to - value) * Math.min(Math.abs(go.to - value), go.speed * dt)
        scene.goal[go.what] = next
        if (go.what === 'warming') setWarming(Math.round(next * 10) / 10)
        if (next === go.to) ride.current = null
      }
      scene.frame(dt)
    }
    const resize = new ResizeObserver(() => scene.resize()); resize.observe(canvas.current!)
    scene.build().then(() => { if (!stopped) { setReady(true); raf = requestAnimationFrame(tick) } }, error => { console.error('[vegetation-atlas]', error); setFailed(true) })
    return () => { stopped = true; cancelAnimationFrame(raf); resize.disconnect(); scene.dispose(); mountain.current = null }
  }, [read])
  useEffect(() => { if (mountain.current) mountain.current.still = still }, [still, ready])

  const go = useCallback((next: StepId, at?: { height?: number; warming?: number }, jump = false) => {
    const scene = mountain.current
    ascent.current = false
    ride.current = null
    setStep(next); setWarming(at?.warming ?? 0); setClimbed(false)
    if (!scene) return
    const height = at?.height ?? (next === 'foot' ? FOOT : next === 'climb' ? START : next === 'line' || next === 'warm' ? LINE : TOP)
    Object.assign(scene.goal, { height, warming: at?.warming ?? 0, turn: 0, tilt: 0 }); setHeight(Math.round(height / 10) * 10)
    if (next === 'climb' && height > 1900) setClimbed(true)
    scene.look(next === 'foot' ? 'foot' : next === 'warm' ? 'far' : 'climb', jump)
  }, [])
  // The picture is ready: set it up for the step a link names.
  useEffect(() => { if (ready) go(first.step, first, true) }, [ready, first, go])

  const rustled = useRef(-1000)
  const climb = useCallback((to: number, by = 0) => {
    const scene = mountain.current
    if (!scene) return
    ride.current = null
    const { step } = latest.current
    if (step === 'foot' || step === 'warm') { setStep('climb'); setWarming(0); scene.goal.warming = 0; scene.look('climb') }
    const from = scene.goal.height
    scene.goal.height = Math.min(TOP, Math.max(FOOT, by ? scene.goal.height + by : to))
    if (!collector.manual || (step !== 'climb' && step !== 'foot')) ascent.current = false
    else if (from < BELTS.conifer && scene.goal.height > from) ascent.current = true
    const now = performance.now()
    if (from < BELTS.tundra && from !== scene.goal.height && now - rustled.current > 600) {
      rustled.current = now
      haptic('tick', .2)
      sounds.play('leaf', .88)
    }
    setHeight(Math.round(scene.goal.height / 10) * 10)
    if (scene.goal.height > 2150) setClimbed(true)
  }, [collector, sounds])

  const drag = useRef<{ id: number; x: number; y: number; height: number; turn: number; moved: boolean } | null>(null)
  const down = (event: PointerEvent) => {
    const scene = mountain.current
    if (!scene || drag.current) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, height: scene.goal.height, turn: scene.goal.turn, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent) => {
    const from = drag.current, scene = mountain.current
    if (!from || !scene || from.id !== event.pointerId) return
    const box = event.currentTarget.getBoundingClientRect(), dx = event.clientX - from.x, dy = event.clientY - from.y
    if (!from.moved && Math.hypot(dx, dy) < 5) return
    from.moved = true
    scene.goal.turn = Math.min(.5, Math.max(-.5, from.turn - dx / box.width * .9))
    if (step === 'warm') { scene.goal.tilt = Math.min(.12, Math.max(-.12, dy / box.height * .3)); return }
    if (Math.abs(dy) > 8 || step !== 'foot') climb(from.height - dy / box.height * 1500)
  }
  const up = (event: PointerEvent) => { if (drag.current?.id === event.pointerId) drag.current = null }
  useEffect(() => {
    const node = canvas.current
    const wheel = (event: WheelEvent) => { event.preventDefault(); if (latest.current.step !== 'warm') climb(0, -Math.sign(event.deltaY) * Math.min(90, Math.abs(event.deltaY)) * 1.1) }
    node?.addEventListener('wheel', wheel, { passive: false })
    return () => node?.removeEventListener('wheel', wheel)
  }, [climb])
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof Element && event.target.closest('input, select, textarea, [role="slider"], [role="dialog"], [role="menu"]')) return
      if (latest.current.step === 'warm' || canvas.current?.closest('[inert], [data-panel-open="true"]')) return
      event.preventDefault(); climb(0, event.key === 'ArrowUp' ? 50 : -50)
    }
    // Ahead of the page, where the down arrow means the next world.
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [climb])

  const warm = (value: number) => { ride.current = null; setWarming(value); if (mountain.current) mountain.current.goal.warming = value }
  useShareableState({ state: step === 'warm' ? { step, warm: warming } : step === 'foot' ? { step } : { step, h: height } })
  useShareCapture(useCallback(() => { const scene = mountain.current; if (!scene) return null; scene.frame(0); return scene.canvas.toDataURL('image/jpeg', .9) }, []))

  const left = tundraLeft(warming) * 100, rounded = left > 9.5 ? Math.round(left / 5) * 5 : left > 1 ? Math.round(left) : 0
  const words: Record<StepId, { title: string; text: string }> = {
    foot: { title: tx('爬一座山，树会换几批？'), text: tx('这是长白山。山脚是望不到头的大森林，山顶一棵树也没有。') },
    climb: climbed
      ? { title: tx('换了三批，然后没有树了'), text: tx('阔叶林、针叶林、岳桦林，一批比一批矮。过了 2000 米，只剩贴着地长的小灌木和花。') }
      : { title: tx('往上拖，爬上去'), text: tx('每往上 100 米，气温降约 0.6 度。冷到一定程度，树就换一批。') },
    line: { title: tx('到 2000 米，树停住了'), text: tx('挡住树的是冷。世界各地的高山上，生长季平均降到 6 度上下，树就长不上去了。最后这批岳桦，被常年的西风压得贴着地长。') },
    warm: warming < .25
      ? { title: tx('气候要是暖几度呢？'), text: tx('现在的树线在 2000 米。调暖一点，看它往哪儿走。') }
      : { title: tx(rounded ? '暖 {n} 度，苔原只剩约 {p}%' : '暖 {n} 度，苔原没有了').replace('{n}', warming.toFixed(1).replace('.0', '')).replace('{p}', String(rounded)), text: tx('树一路往上长，山却越往上越小。退到山顶的花，再没有更高的地方可去。') },
    north: { title: tx('爬这座山，等于往北走 1700 多公里'), text: tx('在平地上，要走那么远才会冷这么多。山顶开着的仙女木，也开在北极。') },
  }
  const chapterOf: Record<StepId, Chapter> = { foot: 'climb', climb: 'climb', line: 'line', warm: 'line', north: 'north' }
  const show: Partial<Record<StepId, () => void>> = {
    climb: () => { ascent.current = false; setClimbed(true); ride.current = { what: 'height', to: TOP, speed: 175 }; setHeight(TOP) },
    warm: () => { setWarming(.3); ride.current = { what: 'warming', to: 2, speed: .55 } },
  }
  const steps: Step<Chapter>[] = (['foot', 'climb', 'line', 'warm', 'north'] as const).map(id => ({ id, chapter: chapterOf[id], title: words[id].title, enter: () => go(id), show: show[id], seconds: id === 'climb' ? 14 : 8 }))

  return (
    <WorldStage id={WORLD_ID} label={tx('植被之间')} controls={controls} shade="none">
      <div className="va-world" data-ready={ready || undefined} data-step={step}>
        <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} />
        {failed && <p className="va-failed">{tx('这台设备画不出这座山。换一个新一点的浏览器再试。')}</p>}
      </div>
      <WorldTitle key={`${step}${step === 'climb' && climbed}`} opening={step === 'foot'} title={words[step].title} text={words[step].text} />
      <Rail ref={rail} label={tx('高度')} quiet={step === 'foot'} onHeight={climb} names={[tx('阔叶林'), tx('针叶林'), tx('岳桦林'), tx('苔原')]} />
      {step === 'warm' && <Transport label={tx('变暖几度')} value={warming} max={MAX_WARMING} step={.1} start={tx('现在')} end={tx('暖 4 度')} readout={`+${warming.toFixed(1)}°C`} onChange={warm} note={tx('树完全跟上之后的样子。真的树慢得多：160 年只上移了约 80 米。')} />}
      <StepBar world={WORLD_ID} label={tx('爬山的步骤')} steps={steps} now={step} shown={step === 'climb' ? climbed : step === 'warm' && warming >= .25} chapters={[
        { id: 'climb', label: tx('爬山'), icon: Mountains }, { id: 'line', label: tx('树线'), icon: Thermometer }, { id: 'north', label: tx('往北'), icon: Compass },
      ]} />
      {step !== 'warm' && <Hint>{tx(step === 'foot' ? '高度是真的，水平距离压短了' : '上下拖，爬山；左右拖，看四周')}</Hint>}
    </WorldStage>
  )
}
