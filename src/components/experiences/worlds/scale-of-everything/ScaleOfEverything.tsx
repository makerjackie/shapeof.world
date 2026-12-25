import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as Touch } from 'react'
import { ArrowRight, ArrowsIn, ArrowsOut, Minus, Pause, Plus, Rocket } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { getPublicWorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { localizePathname } from '~/lib/locale'
import { readNumber } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { assetUrl } from '~/lib/asset-host'
import { DECADES, HIGH, KNOWN, known, LOW, raised, say, START } from './axis'
import { Sound } from './sound'
import { MARKS, Theatre } from './theatre'
import { stopAt, STOPS } from './words'
import './styles/scale.css'

const BASE = '/assets/scale-of-everything/v2/'
const TICKS = Array.from({ length: DECADES + 1 }, (_, i) => LOW + i)
/** Words beside the ruler: a few places to aim for. */
const PLACES: [number, string][] = [[-14, '原子核'], [-10, '原子'], [-7.7, 'DNA'], [-4.8, '细胞'], [0.2, '人'], [3.5, '城市'], [7.3, '地球'], [12.6, '太阳系'], [16.7, '星星'], [21, '银河系'], [25, '宇宙网'], [27, '尽头']]

export function ScaleOfEverything({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), locale = useI18n().locale, english = locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const start = useMemo(() => readNumber(incoming, 'x', START, { min: LOW, max: HIGH }), [incoming])
  const [at, setAt] = useState(start), [opening, setOpening] = useState(!arrived), [flying, setFlying] = useState(false), [broken, setBroken] = useState(false), [ready, setReady] = useState(false), [near, setNear] = useState(() => known(start))
  useShareableState({ state: { x: Math.round(at * 100) / 100 } })

  const host = useRef<HTMLDivElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef<Record<string, HTMLSpanElement | null>>({}), corners = useRef<(HTMLSpanElement | null)[]>([]), knob = useRef<HTMLSpanElement>(null), track = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null), pages = useRef<HTMLSpanElement>(null), size = useRef<HTMLSpanElement>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Sound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new Sound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])
  useEffect(() => { if (theatre.current) theatre.current.calm = calm }, [calm])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(host.current!, start, assetUrl(BASE), worldPrefersReducedMotion()) } catch (error) { console.error(error); setBroken(true); return }
    let told = NaN, show = -1, wait = 0
    t.onReady = () => setReady(true)
    t.onNow = ({ x, speed }) => {
      const share = (x - LOW) / DECADES; if (knob.current) knob.current.style.setProperty('--at', share.toFixed(5))
      if (size.current) { const [n, unit] = say(10 ** x, english); const text = `${n} ${unitText.current(unit)}`; if (size.current.textContent !== text) size.current.textContent = text }
      const k = known(x, show); if (k !== show) { show = k; setNear(k) } if (bar.current) bar.current.style.width = `${((KNOWN[k][0] / 10 ** x) * Math.min(t.size.width, t.size.height)).toFixed(1)}px`
      sound.current?.update(x, speed); wait++
      if (Math.abs(x - told) > 0.045 || (Math.abs(speed) < 0.01 && Math.abs(x - told) > 0.004) || Number.isNaN(told)) { told = x; setAt(x) }
      if (wait % 24 === 0 && host.current) { const root = host.current.parentElement!; t.plain = root.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'; t.avoid = [...root.querySelectorAll('.wk-title, .se-rule, .se-known, .se-count, .wk-hint')].map(e => e.getBoundingClientRect()) }
    }
    t.onStep = (power, up, speed) => { sound.current?.step(power, speed); const e = pages.current; if (e) { e.dataset.turn = ''; void e.offsetWidth; e.dataset.turn = up ? 'up' : 'down' } }
    t.onArrive = () => setFlying(false)
    t.onMarks = (places, frames) => {
      for (const m of MARKS) { const e = marks.current[m.id], p = places[m.id]; if (!e) continue; e.dataset.on = p ? '1' : ''; if (p) e.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)` }
      for (let i = 0; i < 3; i++) { const e = corners.current[i], c = frames[i]; if (!e) continue; e.style.opacity = c ? String(Math.min(c.on, 1) * 0.72) : '0'; if (c) { e.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px)`; if (e.textContent !== `${c.text} ${metre.current}`) e.textContent = `${c.text} ${metre.current}` } }
    }
    ;(window as unknown as { __scale?: Theatre }).__scale = t
    return () => { t.dispose(); theatre.current = null }
  }, [start, english])
  const unitText = useRef((u: string) => u), metre = useRef('米'); unitText.current = tx; metre.current = english ? 'm' : '米'

  // Wheel, fingers, a drag up or down and the arrow keys all move along the same line. Set up once: the shell renders again on every touch, and fingers already down must not be forgotten.
  const shell = useRef(controls); shell.current = controls
  useEffect(() => {
    const e = host.current; if (!e) return
    const fingers = new Map<number, [number, number]>(); let apart = 0, last = 0
    const moved = () => { setOpening(false); setFlying(false); shell.current.registerInteraction() }
    const wheel = (w: WheelEvent) => { w.preventDefault(); const lines = w.deltaMode === 1 ? 32 : w.deltaMode === 2 ? 400 : 1; theatre.current?.nudge(Math.min(Math.max(w.deltaY * lines, -240), 240) * (w.ctrlKey ? 0.009 : 0.0021)); moved() }
    const down = (p: PointerEvent) => { if (theatre.current?.auto != null) { theatre.current.stop(); moved() } fingers.set(p.pointerId, [p.clientX, p.clientY]); e.setPointerCapture(p.pointerId); last = p.clientY; if (fingers.size === 2) { const [a, b] = [...fingers.values()]; apart = Math.hypot(a[0] - b[0], a[1] - b[1]) } }
    const move = (p: PointerEvent) => {
      if (!fingers.has(p.pointerId)) return; fingers.set(p.pointerId, [p.clientX, p.clientY])
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]); if (apart > 0 && now > 0) theatre.current?.nudge(-Math.log10(now / apart) * 1.5); apart = now; moved() }
      else if (fingers.size === 1) { const by = p.clientY - last; last = p.clientY; if (by) { theatre.current?.nudge((by / Math.min(e.clientWidth, e.clientHeight)) * -2.6); moved() } }
    }
    const up = (p: PointerEvent) => { fingers.delete(p.pointerId); apart = 0; const one = [...fingers.values()][0]; if (one) last = one[1] }
    const key = (k: KeyboardEvent) => { if ((k.target as HTMLElement | null)?.closest?.('input, textarea, [role="slider"]')) return; const by = k.key === 'ArrowUp' || k.key === 'ArrowRight' ? 0.25 : k.key === 'ArrowDown' || k.key === 'ArrowLeft' ? -0.25 : k.key === 'PageUp' ? 1 : k.key === 'PageDown' ? -1 : 0; if (by) { k.preventDefault(); theatre.current?.nudge(by); moved() } }
    e.addEventListener('wheel', wheel, { passive: false }); e.addEventListener('pointerdown', down); e.addEventListener('pointermove', move); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); window.addEventListener('keydown', key)
    return () => { e.removeEventListener('wheel', wheel); e.removeEventListener('pointerdown', down); e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', up); window.removeEventListener('keydown', key) }
  }, [])

  const fly = (to: number) => { setOpening(false); setFlying(true); theatre.current?.fly(to) }
  const halt = () => { setFlying(false); theatre.current?.stop() }
  const hold = (way: number) => ({
    onPointerDown: (p: Touch<HTMLButtonElement>) => { p.currentTarget.setPointerCapture(p.pointerId); setOpening(false); halt(); if (theatre.current) theatre.current.hold = way },
    onPointerUp: () => { if (theatre.current) theatre.current.hold = 0 }, onPointerCancel: () => { if (theatre.current) theatre.current.hold = 0 }, onLostPointerCapture: () => { if (theatre.current) theatre.current.hold = 0 },
    onKeyDown: (k: React.KeyboardEvent) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); setOpening(false); halt(); theatre.current?.nudge(way * 0.5) } }, onContextMenu: (m: React.MouseEvent) => m.preventDefault(),
  })
  const toRule = (p: Touch<HTMLElement>) => { const b = track.current!.getBoundingClientRect(), wide = b.width > b.height; setOpening(false); setFlying(false); theatre.current?.aim(LOW + DECADES * (wide ? (p.clientX - b.left) / b.width : 1 - (p.clientY - b.top) / b.height)) }

  const i = stopAt(at), stop = STOPS[i], door = stop.door ? getPublicWorldSummary(stop.door) : undefined, page = Math.min(Math.max(Math.floor(at + 1e-6), LOW), HIGH), done = page - LOW, last = at > HIGH - 0.02, first = at < LOW + 0.02
  return (
    <WorldStage id="scale-of-everything" label={tx('从原子到宇宙，要放大几次？')} controls={controls} shade="none">
      <div ref={host} className="se-stage" data-ready={ready || undefined} data-opening={opening || undefined} />
      {broken && <p className="se-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div className="se-marks" data-experience-overlay="true" aria-hidden="true">
        {MARKS.map(m => <span key={m.id} ref={e => { marks.current[m.id] = e }} data-side={m.side}><b>{tx(m.text)}</b></span>)}
        {[0, 1, 2].map(k => <span key={k} ref={e => { corners.current[k] = e }} className="se-corner" />)}
      </div>
      {opening ? (
        <WorldTitle opening kicker={tx('从这片荷塘出发')} title={tx('从原子到宇宙，要放大几次？')} text={tx('每次十倍，只要 41 次。往里，钻进一个原子核；往外，飞到宇宙的边。')}>
          <Action primary icon={Rocket} onClick={() => fly(HIGH)}>{tx('一口气飞到宇宙边')}</Action>
          <Action icon={ArrowsIn} onClick={() => fly(LOW)}>{tx('钻进原子核')}</Action>
        </WorldTitle>
      ) : (
        <WorldTitle title={tx(stop.title)} text={tx(stop.text)}>
          {flying ? <Action icon={Pause} onClick={halt}>{tx('停一下')}</Action> : last ? <Action primary icon={ArrowsIn} onClick={() => fly(LOW)}>{tx('掉头，一口气飞回原子核')}</Action> : first ? <Action primary icon={ArrowsOut} onClick={() => fly(HIGH)}>{tx('掉头，一口气飞到宇宙边')}</Action> : null}
          {door && !flying && <a key={door.id} className="wk-action se-door" href={localizePathname(`/${door.id}`, locale)}><span>{english ? door.translations.en.title : door.title}</span><ArrowRight aria-hidden="true" /></a>}
          {stop.note && <small className="se-note">{tx(stop.note)}</small>}
        </WorldTitle>
      )}
      <div className="se-count" data-experience-overlay="true" aria-live="off">
        <span ref={pages} className="se-page"><b>{raised(page)}</b><i>{tx('米')}</i></span>
        <span className="se-step">{tx('第 {n} 格，共 41 格').replace('{n}', String(done))}</span>
      </div>
      <div className="se-known" data-experience-overlay="true">
        <i ref={bar} /><b>{tx(KNOWN[near][1])}</b><small>{(() => { const [n, u] = say(KNOWN[near][0], english); return `${n} ${tx(u)}` })()}</small>
      </div>
      <div className="se-rule wk-glass" data-experience-overlay="true">
        <button type="button" className="wk-round" aria-label={tx('按住，一直往外飞')} title={tx('按住，一直往外飞')} {...hold(1)}><Plus aria-hidden="true" /></button>
        <div ref={track} className="se-track" role="slider" tabIndex={0} aria-label={tx('画面有多大')} aria-orientation="vertical" aria-valuemin={LOW} aria-valuemax={HIGH} aria-valuenow={Math.round(at * 10) / 10} aria-valuetext={`${raised(page)} ${tx('米')}`}
          onPointerDown={p => { p.currentTarget.setPointerCapture(p.pointerId); toRule(p) }} onPointerMove={p => { if (p.currentTarget.hasPointerCapture(p.pointerId)) toRule(p) }}
          onKeyDown={k => { const by = k.key === 'ArrowUp' || k.key === 'ArrowRight' ? 0.25 : k.key === 'ArrowDown' || k.key === 'ArrowLeft' ? -0.25 : k.key === 'PageUp' ? 3 : k.key === 'PageDown' ? -3 : 0; if (by) { k.preventDefault(); setOpening(false); halt(); theatre.current?.nudge(by) } else if (k.key === 'Home' || k.key === 'End') { k.preventDefault(); setOpening(false); halt(); theatre.current?.aim(k.key === 'Home' ? LOW : HIGH) } }}>
          {TICKS.map(n => <i key={n} data-big={(n % 5 === 0) || undefined} data-past={n <= page || undefined} style={{ '--at': (n - LOW) / DECADES } as React.CSSProperties} />)}
          {PLACES.map(([n, name]) => <em key={name} style={{ '--at': (n - LOW) / DECADES } as React.CSSProperties}>{tx(name)}</em>)}
          <span ref={knob} className="se-knob" style={{ '--at': (start - LOW) / DECADES } as React.CSSProperties}><span ref={size} /></span>
        </div>
        <button type="button" className="wk-round" aria-label={tx('按住，一直往里飞')} title={tx('按住，一直往里飞')} {...hold(-1)}><Minus aria-hidden="true" /></button>
      </div>
      <Hint>{tx('滚轮、双指，或者拖那把尺子')}</Hint>
    </WorldStage>
  )
}
