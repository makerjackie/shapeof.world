import { useCallback, useEffect, useRef, useState } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Pin } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { loadBuilding } from './assets'
import { createBuilding, type BuildingView, type View } from './engine'
import type { Figure } from './crowd'
import { showsWard } from './focus'
import { bloodOf, trailOf } from './lines'
import { URGENT, ZHOU, type Change } from './model'
import { along, bays, FLOORS, lengthOf, type Point } from './places'
import { nightOf, roomFor, screenOf, shotFor, startOf, type NightState } from './story'
import { bindView } from './orbit'
import { ranks } from './words'

export type Doorway = { id: string; label: string; floor: number; x: number; y: number }
type Props = {
  /** Stable while the clock and camera are at rest. */
  snapshot: NightState
  /** Moves the night on and returns what to draw. */
  tick: (dt: number, still: boolean) => NightState
  onView: (view: View) => void
  onReset: () => void
  onPerson: (id: number | null) => void
  onDoor: (id: string) => void
  doors: readonly Doorway[]
  /** Zhou's way through the building, drawn once his night is over. */
  trail: Change | null
  /** The two waits, written beside the trail. */
  waits: readonly [string, string]
  picked: number | null
  pickedDoor?: string
  label: string
  failed: string
}
const seats = { x: -8.1, y: 2.6, z: -6 }, beds = { x: 1.4, y: 2.9, z: -6 }
const aside = { queue: 0, stuck: 0 }
/** Metres of column for a minute in a chair. */
const TALL = .0095, CHIPS = 9

export function Building(props: Props) {
  const tx = useExperienceI18n(), reduced = useWorldReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null), layer = useRef<HTMLDivElement>(null), view = useRef<BuildingView | null>(null)
  const latest = useRef({ ...props, reduced }); latest.current = { ...props, reduced }
  const invalidate = useRef<(() => void) | null>(null)
  useEffect(() => { invalidate.current?.() }, [props.snapshot, props.picked, props.pickedDoor, props.label, reduced])
  const [ready, setReady] = useState(false), [failure, setFailure] = useState(false), [generation, setGeneration] = useState(0)
  const capture = useCallback(() => {
    if (!view.current || !canvas.current) return null
    draw(view.current, canvas.current, latest.current.tick(0, true), 0, false, true)
    invalidate.current?.()
    return canvas.current.toDataURL('image/jpeg', .9)
  }, [])
  useShareCapture(capture)

  function draw(engine: BuildingView, node: HTMLCanvasElement, s: NightState, dt: number, cut: boolean, photo = false) {
    const w = node.clientWidth, h = node.clientHeight, { picked } = latest.current
    const hidden = node.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    const hero = engine.crowd()?.hero() ?? { x: -12, y: 0 }, tapped = picked === null ? null : engine.crowd()?.figures.find(f => f.path?.id === picked) ?? null
    const door = latest.current.doors.find(d => d.id === latest.current.pickedDoor)
    const selected = door ? { x: door.x, y: FLOORS[door.floor] } : tapped
    const shot = shotFor(s.stop, s.minute, hero, screenOf(w, h), selected, s.change), room = roomFor(s.stop, w, h, hidden, !!selected)
    engine.render({ stop: s.stop, picked: tapped?.floor ?? door?.floor, night: nightOf(s.change), minute: s.minute, shot, room, view: s.view, dt, still: latest.current.reduced || dt === 0, cut }, photo)
    return shot
  }

  useEffect(() => {
    const node = canvas.current!, abort = new AbortController()
    let engine: BuildingView | null = null, frame = 0, before = 0, suspended = false, off = () => {}, last = ''
    let orbit: ReturnType<typeof bindView> | null = null
    // While paused, finish the camera move and anyone already on their
    // way to a bed. Then leave both the GPU and the labels alone.
    // The shell samples two rendered frames after the canvas becomes
    // visible. A WebGL back buffer can be discarded between those reads.
    let quiet = 0, warm = 0
    const animate = (at: number) => {
      frame = 0
      if (!engine || document.hidden || suspended) return
      const dt = before ? Math.min((at - before) / 1000, .1) : 0
      before = at
      const s = latest.current.tick(dt, latest.current.reduced), shot = draw(engine, node, s, dt || .001, last === '')
      last = s.stop
      orbit?.base(shot.x, shot.y)
      if (layer.current) annotate(layer.current, engine, s, s.stop !== 'board' || showsWard(shot))
      quiet = s.running ? 0 : quiet + dt
      warm += dt
      if (s.running || warm < .36 || (latest.current.reduced ? !dt : quiet < 2.6)) frame = requestWorldFrame(animate)
      else before = 0
    }
    const wake = () => {
      quiet = 0
      before = 0
      if (document.hidden || suspended) { if (frame) cancelWorldFrame(frame); frame = 0 }
      else if (!frame) frame = requestWorldFrame(animate)
    }
    const lost = (e: Event) => { e.preventDefault(); suspended = true; wake(); view.current = null; engine?.dispose(); engine = null }
    const back = () => setGeneration(n => n + 1)
    node.addEventListener('webglcontextlost', lost); node.addEventListener('webglcontextrestored', back); document.addEventListener('visibilitychange', wake)
    loadBuilding(abort.signal).then(building => {
      if (abort.signal.aborted) return
      engine = view.current = createBuilding(node, building)
      orbit = bindView(node, () => latest.current.tick(0, false).view, (x, y) => engine?.unproject(x, y) ?? { x: 0, y: 0 }, v => latest.current.onView(v), (x, y) => {
        if (!engine || node.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true') return
        latest.current.onPerson(nearest(engine, x, y))
      }, () => latest.current.onReset())
      const refresh = invalidate.current = () => {
        quiet = 0
        if (!frame) wake()
      }
      const resize = new ResizeObserver(refresh), overlay = new MutationObserver(refresh)
      resize.observe(node)
      const page = node.closest('.experience-page')
      if (page) overlay.observe(page, { attributes: true, attributeFilter: ['data-overlays-hidden'] })
      const stopPlayback = subscribeWorldPlayback({ onResume: wake, onPause: () => { before = 0 } })
      off = () => { invalidate.current = null; resize.disconnect(); overlay.disconnect(); stopPlayback(); orbit?.off() }
      setReady(true); wake()
    }).catch(e => { if (!abort.signal.aborted) { console.warn(e); setFailure(true) } })
    return () => {
      abort.abort(); off(); if (frame) cancelWorldFrame(frame)
      document.removeEventListener('visibilitychange', wake); node.removeEventListener('webglcontextlost', lost); node.removeEventListener('webglcontextrestored', back)
      engine?.dispose(); view.current = null
    }
  }, [generation])

  function nearest(engine: BuildingView, x: number, y: number) {
    let best: Figure | null = null, distance = Math.max(20, .55 / engine.metres())
    for (const f of engine.crowd()?.figures ?? []) {
      if (!f.path || f.shown < .5) continue
      const p = engine.project(f.x, f.y + (f.lie > .5 ? .75 : f.sit > .5 ? .7 : .95), f.z), d = Math.hypot(p.x - x, p.y - y)
      if (d < distance) { distance = d; best = f }
    }
    return best?.path?.id ?? null
  }

  /** Words on the picture: Zhou's name, the two counts, an arrow over everyone who should be upstairs, and his way through the building. */
  function annotate(root: HTMLElement, engine: BuildingView, s: NightState, countBeds: boolean) {
    const crowd = engine.crowd(), get = (name: string) => root.querySelector<HTMLElement>(`[data-mark="${name}"]`)
    if (!crowd) return
    const wide = root.clientWidth, inside = (x: number, half: number) => Math.min(wide - half - 8, Math.max(half + 8, x))
    const put = (el: HTMLElement | null, x: number, y: number, z: number, on: boolean, dy = 0, keep = false) => {
      if (!el) return null
      if (!on) { el.removeAttribute('data-on'); return null }
      const p = engine.project(x, y, z); p.y += dy
      if (keep) {
        // His route in and out of triage crosses the controls on short phones.
        const triage = s.stop === 'triage' && screenOf(wide, root.clientHeight) === 'low'
        const margin = triage ? .38 * wide + el.offsetWidth / 2 : -4
        if (p.x < margin || p.x > wide + 4 || (triage && p.y > root.clientHeight - 90)) { el.removeAttribute('data-on'); return null }
        p.x = inside(p.x, el.offsetWidth / 2)
      }
      el.toggleAttribute('data-on', true)
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
      return p
    }
    const trail0 = latest.current.trail !== null, zhou = crowd.hero(), told = s.stop !== 'hospital' && s.stop !== 'rooms', counts = crowd.count(s.minute)
    // How urgent, and how long in a chair so far: a column over everyone who has seen the triage nurse. It stops growing when they are called.
    const waiting = s.stop === 'triage' ? crowd.figures.filter(f => f.path && f.shown > .4 && s.minute >= f.path.sit && (f.sit > .5 || s.minute >= f.path.enter) && s.minute < (f.path.id === URGENT || f.path.id === ZHOU ? f.path.scan?.[0] ?? f.path.decided : f.path.enter + 12) && f.path.enter > startOf('triage')) : []
    let column = 0
    for (let i = 0; i < CHIPS; i++) {
      const f = waiting[i], el = get('chip' + i), path = f?.path
      put(el, f?.x ?? 0, (f?.y ?? 0) + (f && f.lie > .5 ? 1.2 : f && f.sit > .5 ? 1.36 : 1.8), f?.z ?? 0, !!f)
      if (!el || !path) continue
      const minutes = Math.floor(Math.min(s.minute, path.enter) - path.sit), tall = minutes * TALL / engine.metres(), [n, bar, rank] = el.children as unknown as HTMLElement[], text = String(minutes)
      if (n.textContent !== text) n.textContent = text
      if (el.dataset.level !== String(path.level)) { el.dataset.level = String(path.level); rank.textContent = tx(ranks[path.level]) }
      bar.style.height = tall.toFixed(1) + 'px'
      if (path.id === ZHOU) column = tall + 40
    }
    put(get('unit'), -6.05, 2.42, -6, waiting.length > 0)
    const name = get('zhou'), tag = put(name, zhou.x - (column && zhou.sit > .5 ? 8 * engine.metres() : 0), zhou.y + (zhou.lie > .5 ? 1.32 : zhou.sit > .5 ? 1.45 : 1.88), zhou.z, zhou.shown > .4 && s.stop !== 'rooms', -column, true)
    // Two counts and the clock, never more. Close to Zhou's bed they would only be in the way.
    const far = countBeds && engine.metres() * wide > 16, home = engine.project(beds.x, beds.y, beds.z).x
    for (const [id, spot, on] of [['queue', seats, s.stop !== 'exam' && s.stop !== 'triage' && far && counts.queue > 0], ['stuck', beds, far && s.stop !== 'triage' && s.stop !== 'exam' && counts.stuck > 0]] as const) {
      const el = get(id), p = put(el, spot.x, spot.y, spot.z, told && on && !trail0)
      if (!p || !el) { aside[id] = 0; continue }
      const half = el.offsetWidth / 2, need = half + (name?.offsetWidth ?? 0) / 2 + 6
      // Counts enter with their beds, especially when the camera pulls back.
      if (p.x < half + 6 || p.x > wide - half - 6) { el.removeAttribute('data-on'); aside[id] = 0; continue }
      let x = p.x
      if (tag && Math.abs(tag.y - 18 - p.y + 13) < 34 && Math.abs(tag.x - p.x) < need) {
        // To the right of his name, unless the other count already stands there and the left has room.
        const left = tag.x - need
        x = tag.x + need
        if (left === inside(left, half) && (x !== inside(x, half) || (id === 'queue' && counts.stuck > 0 && x + half * 2 > home))) x = left
      }
      aside[id] += (x - p.x - aside[id]) * (latest.current.reduced ? 1 : .18)
      el.style.transform = `translate(${(p.x + aside[id]).toFixed(1)}px,${p.y.toFixed(1)}px)`
    }
    for (const [name, n] of [['queue', counts.queue], ['stuck', counts.stuck]] as const) { const b = get(name)?.querySelector('b'); if (b && b.textContent !== String(n)) b.textContent = String(n) }
    const up = s.stop === 'board' || s.stop === 'morning' || s.stop === 'change' ? crowd.boarders(s.minute) : []
    for (let i = 0; i < 7; i++) { const f = up[i]; put(get('up' + i), f?.x ?? 0, (f?.y ?? 0) + 1.22, f?.z ?? 0, !!f && f !== zhou) }
    const lines = root.querySelector('svg.hospital-lines')!, line = (points: Point[]) => 'M' + points.map(p => { const q = engine.project(...p); return q.x.toFixed(1) + ' ' + q.y.toFixed(1) }).join('L')
    const trail = latest.current.trail === null ? null : trailOf(latest.current.trail), way = lines.querySelector('[data-line="way"]')!
    way.setAttribute('d', trail ? line(trail.way) : '')
    for (const id of ['chair', 'bed'] as const) {
      const rest = trail?.rests.find(q => q.id === id), dot = lines.querySelector(`[data-line="${id}"]`)!
      dot.setAttribute('r', rest ? (Math.sqrt(rest.minutes) * .95).toFixed(1) : '0')
      if (rest) { const q = engine.project(...rest.at); dot.setAttribute('cx', q.x.toFixed(1)); dot.setAttribute('cy', q.y.toFixed(1)) }
      put(get('wait-' + id), rest?.at[0] ?? 0, rest?.at[1] ?? 0, rest?.at[2] ?? 0, !!rest, rest ? -Math.sqrt(rest.minutes) * .95 - 8 : 0, true)
    }
    const blood = s.stop === 'exam' || (s.stop === 'change' && s.change === 'early') ? bloodOf(s.change, s.minute) : null, tube = lines.querySelector('[data-line="tube"]')!, drop = lines.querySelector('[data-line="drop"]')!
    tube.setAttribute('d', blood ? line(blood.way) : '')
    drop.toggleAttribute('data-answer', !!blood?.answer)
    const at = blood ? along(blood.way, lengthOf(blood.way) * blood.k).p : null, spot = at && engine.project(...at)
    drop.setAttribute('r', spot ? '5.5' : '0'); if (spot) { drop.setAttribute('cx', spot.x.toFixed(1)); drop.setAttribute('cy', spot.y.toFixed(1)) }
    // Let the dot and the word take the name's place for the instant
    // the sample leaves the bay or the result reaches it.
    name?.toggleAttribute('data-sample', !!(tag && spot && Math.abs(tag.y - 19 - spot.y) < 25 && Math.abs(tag.x - spot.x) < 78))
    for (const id of ['blood', 'answer']) {
      const el = get(id)
      const p = put(el, at?.[0] ?? 0, at?.[1] ?? 0, at?.[2] ?? 0, !!blood && blood.answer === (id === 'answer'))
      if (!el || !p) continue
      el.toggleAttribute('data-left', p.x + el.offsetWidth + 18 > wide)
    }
    for (const door of latest.current.doors) put(get('door-' + door.id), door.x, FLOORS[door.floor] + door.y, -3.4, true)
    const picked = latest.current.picked, who = picked === null ? null : crowd.figures.find(f => f.path?.id === picked)
    put(get('picked'), who?.x ?? 0, (who?.y ?? 0) + (who && who.lie > .5 ? .75 : .95), who?.z ?? 0, !!who && who !== zhou && who.shown > .4)
  }
  if (failure) return <p className="hospital-failed" role="alert">{props.failed}</p>
  return (
    <>
      <canvas ref={canvas} className="hospital-view" role="img" aria-label={props.label} data-ready={ready || undefined} />
      <div ref={layer} className="hospital-marks" data-experience-overlay="true">
        <svg className="hospital-lines" aria-hidden="true">
          <path data-line="tube" /><circle data-line="drop" r="0" />
          <path data-line="way" /><circle data-line="chair" r="0" /><circle data-line="bed" r="0" />
        </svg>
        <span data-mark="wait-chair" className="hospital-wait">{props.waits[0]}</span>
        <span data-mark="wait-bed" className="hospital-wait">{props.waits[1]}</span>
        <span data-mark="blood" className="hospital-blood">{tx('血样')}</span><span data-mark="answer" className="hospital-blood">{tx('结果')}</span>
        <i data-mark="picked" className="hospital-ring" aria-hidden="true" />
        {Array.from({ length: bays.length + 1 }, (_, i) => <i key={i} data-mark={'up' + i} className="hospital-up" aria-hidden="true"><svg viewBox="0 0 12 14"><path d="M6 13V2M1.5 6.5 6 2l4.5 4.5" /></svg></i>)}
        {Array.from({ length: CHIPS }, (_, i) => <span key={i} data-mark={'chip' + i} className="hospital-chip"><b /><i /><em /></span>)}
        <span data-mark="unit" className="hospital-unit">{tx('候诊分钟数')}</span>
        <span data-mark="queue" className="hospital-count">{tx('候诊')} <b /></span>
        <span data-mark="stuck" className="hospital-count">{tx('等床')} <b /></span>
        <button type="button" data-mark="zhou" className="hospital-name" onClick={() => props.onPerson(-1)}>{tx('老周')}</button>
        {props.doors.map(door => <span key={door.id} data-mark={'door-' + door.id} className="hospital-door"><Pin label={door.label} always onClick={() => props.onDoor(door.id)} /></span>)}
      </div>
    </>
  )
}
