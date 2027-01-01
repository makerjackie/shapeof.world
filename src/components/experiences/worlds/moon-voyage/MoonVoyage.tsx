import { useCollector } from '~/components/cabinet/collect'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowClockwise, ArrowCounterClockwise, CameraRotate, Crosshair, Eye, Moon, Parachute, Pause, Play, RocketLaunch, Stack, VideoCamera } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { getSiteBgmController } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { pieces, stopAt, STOPS, type PieceId } from './acts-parts'
import ascent from './art/ascent.mp3?url&no-inline'
import cabin from './art/cabin.mp3?url&no-inline'
import engine from './art/engine.mp3?url&no-inline'
import hardware from './art/hardware.mp3?url&no-inline'
import eagle from './art/eagle.bin?url'
import landing from './art/landing.mp3?url&no-inline'
import launch from './art/launch.mp3?url&no-inline'
import near from './art/near.bin?url'
import plain from './art/plain.bin?url'
import site from './art/site.bin?url'
import { aboveMoon } from './arrival'
import { westCrater } from './acts-moon'
import { canTakeOver, readFlight, readRide, takeOver, writeFlight } from './crew'
import { deploymentAt, firstSplit, ignition, release } from './ascent'
import { atFrame, drop, FPS, frameAt, windowAt } from './inspection'
import { comparison, thrustCue } from './replay'
import { handover, hoverLeft, limits } from './lander'
import { chapterAt, clockAt, flightAt, FUEL, HOME, massAt, pieceMass, rideSeconds, startOf, tanks, TOTAL } from './mission'
import { VoyageSound } from './sound'
import { contactLine, partSeconds, partsMix, pilotMix, rideMix } from './soundscape'
import { still, Theatre, type Live } from './theatre'
import { watch, watchAt, type Section } from './walk'
import { calls, crashWords, partWords, rideWords, speakers, type Call } from './words'
import './styles/MoonVoyage.css'

const MODES = ['ride', 'fly', 'apart'] as const
type Fact = [name: string, value: string | number, unit: string, state?: 'bad' | 'good']
/** What the two hands hold: the stick from −1 to 1, and the engine button. */
type Hands = { right: number; ahead: number; burn: boolean; keys: Set<string> }

export function MoonVoyage({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'ride')
    const requested = readRide(incoming)
    const detail = mode === 'ride' && !!windowAt(requested) && readBoolean(incoming, 'go', false) && readBoolean(incoming, 'detail', false)
    const ride = detail ? atFrame(frameAt(requested)) : requested
    const hand = {
      yaw: readNumber(incoming, 'yaw', 0, { min: -180, max: 180 }),
      pitch: readNumber(incoming, 'pitch', 0, { min: -80, max: 80 }),
      zoom: readNumber(incoming, 'zoom', 1, { min: 0.6, max: 2.4 }),
    }
    live.current = { mode, detail, aided: mode === 'fly' && readBoolean(incoming, 'aid', false), tower: mode === 'ride' && (ride > 0 || readBoolean(incoming, 'go', false)) && ride * rideSeconds < 24 && readBoolean(incoming, 'tower', false), slowMotion: readBoolean(incoming, 'slow', false), tracking: readBoolean(incoming, 'track', false), open: mode === 'ride' && !ride && !readBoolean(incoming, 'go', false), ride, strip: readNumber(incoming, 'strip', 0, { min: 0, max: 1 }), hand, playing: mode !== 'fly' && !quiet && !arrived, still: quiet, flight: mode === 'fly' ? readFlight(incoming) : null, flying: false, demo: false }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current }))
  const collector = useCollector(), piloted = useRef(false), assisted = useRef(ui.aided)
  const sound = useRef<VoyageSound | null>(null)
  const change = useCallback((patch: Partial<Live>) => {
    if (patch.playing === false || patch.flying === false || 'ride' in patch || 'strip' in patch || 'mode' in patch || 'flight' in patch) sound.current?.pause()
    if (patch.mode) live.current.detail = false
    if (patch.mode || patch.ride !== undefined && chapterAt(patch.ride).chapter.id !== 'pad') {
      if (live.current.tower && !patch.hand) live.current.hand = still()
      live.current.tower = false
    }
    if ('flight' in patch) { told.current = 1; piloted.current = false; assisted.current = false }
    if (patch.aided || patch.demo) assisted.current = true
    Object.assign(live.current, patch)
    show({ ...live.current })
  }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number, k = 1000) => Math.round(v * k) / k
  const { yaw, pitch, zoom } = ui.hand
  useShareableState({ state: {
    mode: ui.mode, v: 3,
    ...(ui.mode === 'apart' ? { strip: round(ui.strip) } : {
      ...(ui.detail && { detail: true }), ...(ui.tower && { tower: true }), ...(ui.mode === 'ride' && ui.tracking && { track: true }), ...(ui.mode === 'ride' && ui.slowMotion && { slow: true }),
      ...(ui.mode === 'fly' && ui.aided && { aid: true }),
      ...(!ui.open && { at: round(ui.ride * rideSeconds, ui.detail ? 100000 : 1000), go: true }),
      ...(ui.mode === 'fly' && ui.flight && writeFlight(ui.flight)),
    }),
    ...((yaw !== 0 || pitch !== 0 || zoom !== 1) && { yaw: round(yaw), pitch: round(pitch), zoom: round(zoom) }),
  } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null)
  const [broken, setBroken] = useState(false)
  const [buffer, setBuffer] = useState<'ready' | 'loading' | 'slow'>('ready')
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // This world owns its audio channel, but shares the site's saved mute choice.
  useEffect(() => {
    const player = sound.current = new VoyageSound({ launch, landing, ascent, cabin, engine, hardware })
    const site = getSiteBgmController()
    let unlocked = false
    const wake = () => {
      if (document.hidden) return
      unlocked = true
      if (!site.isMuted()) player.start()
    }
    const hide = () => player.mute()
    const sync = () => {
      if (document.hidden || site.isMuted()) hide()
      else if (unlocked) wake()
    }
    let was = site.isMuted()
    const unsubscribe = site.subscribe(() => {
      const muted = site.isMuted()
      // The visitor's finger is on the speaker button.
      if (was && !muted) unlocked = true
      was = muted
      sync()
    })
    window.addEventListener('pointerdown', wake)
    window.addEventListener('pointerup', wake)
    window.addEventListener('keydown', wake)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      unsubscribe()
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('pointerup', wake)
      window.removeEventListener('keydown', wake)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', sync)
      document.removeEventListener('visibilitychange', sync)
      player.dispose()
      sound.current = null
    }
  }, [])

  const hands = useRef<Hands>({ right: 0, ahead: 0, burn: false, keys: new Set() }), told = useRef(0), reply = useRef(-1)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current, s = sound.current
    if (l.playing) {
      if (l.mode === 'ride' && !l.open) {
        const step = l.slowMotion ? delta * 0.25 : s?.spokenStep(delta) ?? delta
        const range = l.detail && windowAt(l.ride)
        const end = range ? atFrame(range.last) : 1
        l.ride = Math.min(end, l.ride + step / rideSeconds)
        if (l.ride >= end) l.playing = false
        if (l.tower && chapterAt(l.ride).chapter.id !== 'pad') {
          l.tower = false
          l.hand = still()
        }
      }
      if (l.mode === 'apart') { l.strip = Math.min(1, l.strip + delta / partSeconds); if (l.strip >= 1) l.playing = false }
    }
    // A guide jump can enter the historical shot before the height map
    // arrives. Compute the true takeover height on the first ready tick.
    if (l.mode === 'fly' && t && !l.flight) {
      l.flight = takeOver(l.ride, t.site.ground)
      told.current = 1
    }
    if (l.mode === 'fly' && t && l.flight) {
      const h = hands.current, k = h.keys, on = (...names: string[]) => names.some(n => k.has(n)) ? 1 : 0, right = h.right + on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), ahead = h.ahead + on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS'), burn = h.burn || !!on('Space', 'ShiftLeft', 'ShiftRight')
      if (l.flight.state === 'flying' && (right || ahead || burn) && (!l.flying || l.demo)) {
        l.flying = true
        l.demo = false
        show({ ...l })
      }
      if (l.demo || l.aided) assisted.current = true
      if (piloted.current && l.flight.state === 'down') {
        piloted.current = false
        if (!assisted.current) void collector.give({ id: 'moon-voyage' })
      }
      t.steer(right, ahead, burn)
      if (l.flight.state !== 'flying' && reply.current < 0) releaseControls()
      if (l.flying) reply.current = l.flight.state === 'flying' ? -1 : reply.current < 0 ? 0 : reply.current + (s?.spokenStep(delta) ?? delta)
      const steer = Math.abs(right) > 0.25 ? Math.sign(right) : Math.abs(ahead) > 0.25 ? Math.sign(ahead) * 0.5 : 0
      const paused = !l.flying
      s?.update(paused ? null : pilotMix(l.flight, l.flying, reply.current, l.demo || l.aided ? t.site.pilot.burn : burn, steer, l.demo))
    } else if (l.open) {
      s?.update({ scene: 'open', time: 0, cabin: 0.17, ascent: 0, engine: 0, rpm: 1 })
    } else if (!l.playing || l.mode === 'fly') {
      s?.update(null)
    } else {
      s?.update(l.mode === 'apart' ? partsMix(l.strip, STOPS) : rideMix(l.ride, l.slowMotion, l.tracking))
    }
    const parked = l.mode === 'fly' && (!l.flying || reply.current > 10)
    if (told.current < 0) {
      if (parked) return
      told.current = 0
    }
    told.current += delta
    if (told.current > (l.detail ? 1 / FPS : .1)) { told.current = parked ? -1 : 0; show(old => l.mode !== 'fly' && old.ride === l.ride && old.strip === l.strip && old.playing === l.playing ? old : { ...l }) }
  }, [collector])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { eagle, site, near, plain }, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onViewChange = () => change({ hand: { ...live.current.hand } })
    t.onBuffer = state => {
      told.current = 1
      setBuffer(state)
      if (state !== 'ready') sound.current?.pause()
    }
    t.onTick = tick; if (import.meta.env.DEV) (window as unknown as { __moon?: Theatre }).__moon = t
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change])
  useEffect(() => {
    if (ui.mode !== 'fly') return
    const held = hands.current.keys, ours = (e: KeyboardEvent) => /^(Arrow(Up|Down|Left|Right)|Key[WASD]|Space|Shift(Left|Right))$/.test(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey
    const down = (e: KeyboardEvent) => {
      if (!ours(e) || e.repeat || live.current.flight?.state !== 'flying' || e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return
      if (e.target instanceof Element && e.target.closest('a,input,textarea,select,dialog,[contenteditable],[role=dialog],[role=menu]')) return
      // Space after selecting the pilot tab should fire the engine. Keep it
      // available for controls like mute and retry when those have focus.
      if (e.code === 'Space' && e.target instanceof HTMLElement) {
        const control = e.target.closest('button, a, input, dialog')
        if (control && !control.matches('.mv-burn')) return
      }
      e.preventDefault()
      if (collector.manual && /^(Space|Shift)/.test(e.code)) piloted.current = true
      held.add(e.code)
    }
    const up = (e: KeyboardEvent) => { held.delete(e.code) }
    const drop = () => {
      releaseControls()
      if (live.current.flying && live.current.flight?.state === 'flying') change({ flying: false })
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', drop)
    document.addEventListener('visibilitychange', drop)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', drop)
      document.removeEventListener('visibilitychange', drop)
      releaseControls()
    }
  }, [ui.mode, change, collector])

  // Arrow keys on the range input already offer fine control. Off the controls,
  // use left/right to inspect one second at a time, or one frame with Shift.
  useEffect(() => {
    if (ui.mode !== 'ride' || ui.open) return
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.target instanceof HTMLElement && e.target.closest('button,a,input,textarea,select,dialog,[contenteditable],[role=dialog]')) return
      const l = live.current
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) playRide()
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault()
        if (l.detail) {
          change({ playing: false, ride: atFrame(frameAt(l.ride, e.code === 'ArrowRight' ? 1 : -1)) })
          return
        }
        const seconds = (e.code === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 / 30 : 1)
        change({ playing: false, ride: Math.min(1, Math.max(0, l.ride + seconds / rideSeconds)) })
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [ui.mode, ui.open, change])

  const resetStick = useRef<(() => void) | null>(null)
  const engineTouch = useRef<{ node: HTMLButtonElement; id: number } | null>(null)
  function releaseControls() {
    const t = theatre.current
    t?.releaseView()
    // A hidden document may not get another animation frame for a while.
    if (t && live.current.mode === 'fly') t.steer(0, 0, false)
    resetStick.current?.()
    const active = engineTouch.current
    engineTouch.current = null
    if (active?.node.hasPointerCapture(active.id)) active.node.releasePointerCapture(active.id)
    hands.current.keys.clear()
    hands.current.burn = false
    hands.current.right = hands.current.ahead = 0
  }

  function releaseEngine(e: PointerEvent<HTMLButtonElement>) {
    if (engineTouch.current?.id !== e.pointerId) return
    engineTouch.current = null
    hands.current.burn = false
  }

  function playRide() {
    const l = live.current
    const range = l.detail && windowAt(l.ride)
    if (range && l.playing) change({ ride: atFrame(frameAt(l.ride)), playing: false })
    else if (range && l.ride >= atFrame(range.last)) change({ ride: atFrame(range.first), playing: true })
    else change(l.ride >= 1 ? { ride: 0, playing: true } : { playing: !l.playing })
  }

  function inspect() {
    const l = live.current
    change({ detail: !l.detail, playing: false, ride: atFrame(frameAt(l.ride)), slowMotion: !l.detail, hand: still() })
    host.current?.focus({ preventScroll: true })
  }

  function enterRide(ride: number, open = false) {
    releaseControls()
    change({ mode: 'ride', ride, open, strip: 0, slowMotion: false, tracking: false, hand: still(), playing: !calm, flight: null, flying: false, demo: false })
  }

  /** Keep the exact historical instant for a return trip, even after a crash. */
  function enterPilot() {
    const l = live.current, fromShot = l.mode !== 'apart' && canTakeOver(l.ride)
    const t = theatre.current
    const pending = fromShot && t && !t.site.ready
    releaseControls()
    reply.current = -1
    sound.current?.pilotSession(false)
    change({
      mode: 'fly', open: false, playing: false, flying: false, demo: false, aided: false,
      flight: pending ? null : fromShot && t ? takeOver(l.ride, t.site.ground) : handover(),
      ...(!fromShot && { ride: 0, tracking: false, slowMotion: false, hand: still() }),
    })
    // Space must fire the engine immediately after tab or keyboard navigation.
    host.current?.focus({ preventScroll: true })
  }

  function refly(last: boolean) {
    releaseControls()
    sound.current?.pilotSession(true)
    const point = theatre.current?.site.retry(last)
    if (!point) { enterPilot(); return }
    reply.current = -1
    change({ flight: point.flight, flying: false, demo: false, aided: point.aided })
    host.current?.focus({ preventScroll: true })
  }

  function toggleAid() {
    const l = live.current
    if (l.flight?.state !== 'flying') return
    change({ aided: !(l.aided || l.demo), flying: true, demo: false })
    host.current?.focus({ preventScroll: true })
  }

  function backToApproach() {
    const l = live.current
    releaseControls()
    change({
      mode: 'ride', open: false, flight: null, flying: false, demo: false,
      ride: canTakeOver(l.ride) ? l.ride : startOf('land') + 16.1 / rideSeconds,
      hand: still(), playing: !calm,
    })
  }

  function enterPart(stop: number) {
    releaseControls()
    change({ mode: 'apart', open: false, strip: stop / STOPS, tracking: false, slowMotion: false, hand: still(), playing: false, flight: null, flying: false, demo: false })
    sound.current?.selectPart(stop)
  }

  const sections = [
    { id: 'launch', label: tx('发射'), icon: RocketLaunch },
    { id: 'moon', label: tx('奔月'), icon: Moon },
    { id: 'pilot', label: tx('亲手落'), icon: Crosshair },
    { id: 'return', label: tx('返航'), icon: Parachute },
    { id: 'parts', label: tx('拆开看'), icon: Stack },
  ] as const
  const watched = (section: Section): Step<Section>[] => watch.filter(p => p.chapter === section).map(p => ({
    id: p.id, chapter: section, title: tx(p.title), enter: () => enterRide(calm ? p.still : p.seek), seconds: p.seconds * (ui.slowMotion ? 4 : 1),
  }))
  const tried = ui.flying || !!ui.flight && (ui.flight.time > 0 || ui.flight.state !== 'flying')
  const steps: Step<Section>[] = [
    { id: 'open', chapter: 'launch', title: tx('去月球，一路扔'), enter: () => enterRide(0, true) },
    ...watched('launch'), ...watched('moon'),
    {
      id: 'pilot', chapter: 'pilot', title: tx('亲手落'), enter: enterPilot, seconds: tried ? 16 : 5,
      show: () => {
        releaseControls()
        change({ demo: true, flying: true })
        // Keep Space on the engine. The Next button would otherwise advance
        // to lunar liftoff as soon as the visitor tries to take over.
        host.current?.focus({ preventScroll: true })
      },
    },
    ...watched('return'),
    { id: 'whole', chapter: 'parts', title: tx(partWords.whole.title), enter: () => enterPart(0) },
    { id: 'cm', chapter: 'parts', title: tx(partWords.cm.title), enter: () => enterPart(STOPS) },
  ]
  const point = watchAt(ui.ride)
  const here = ui.mode === 'fly' ? 'pilot' : ui.mode === 'apart' ? (Math.round(stopAt(ui.strip)) === STOPS ? 'cm' : 'whole') : ui.open ? 'open' : point.id
  const playLabel = tx(ui.playing ? '暂停' : '播放'), count = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const switchCamera = () => change({ tracking: !live.current.tracking, tower: false, hand: still() })
  const towerCamera = () => change({ tracking: false, tower: !live.current.tower, hand: still() })
  const chapter = ui.mode === 'ride' && !ui.open ? chapterAt(ui.ride) : null

  return (
    <WorldStage id="moon-voyage" label={tx('去月球，一路扔')} controls={controls} shade={chapter?.chapter.id === 'pad' ? 'ends' : 'side'}>
      <div ref={host} tabIndex={-1} className="mv-stage" data-mode={ui.mode} data-detail={ui.detail || undefined} data-scene={ui.mode === 'ride' ? (chapter?.chapter.id ?? 'open') : ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {!broken && buffer !== 'ready' && <p className="mv-wait" role="status">
        {tx(buffer === 'slow' ? '还在载入，网络恢复后会自动继续。' : '正在载入三维场景…')}
      </p>}
      {broken && <p className="mv-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.mode === 'ride' && (ui.open ? opening() : rideView())}
      {ui.mode === 'fly' && flyView()}
      {ui.mode === 'apart' && apartView()}
      <StepBar world="moon-voyage" label={tx('选择体验')} chapters={sections} steps={steps} now={here} shown={tried} />
      {ui.mode !== 'fly' && <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>}
      <Tools>
        {ui.mode === 'fly' && <>
          {ui.flight?.state === 'flying' && <Tool
            icon={ui.flying ? Pause : Play}
            label={tx(ui.flying ? '暂停' : tried ? '继续驾驶' : '松手下落')}
            onClick={() => {
              releaseControls()
              change({ flying: !live.current.flying })
              host.current?.focus({ preventScroll: true })
            }}
          />}
          <Tool icon={Eye} label={tx(canTakeOver(ui.ride) ? '回到接管前' : '看他怎么落')} onClick={backToApproach} />
        </>}
        {chapter && (
          <Action onClick={() => change({ slowMotion: !live.current.slowMotion })}>
            <span className="mv-rate" data-slow={ui.slowMotion || undefined}>{ui.slowMotion ? '1×' : '¼×'}</span>
            <span>{tx(ui.slowMotion ? '恢复原速' : '慢放')}</span>
          </Action>
        )}
        {chapter?.chapter.id === 'pad' && <Tool icon={VideoCamera} label={tx(ui.tower ? '切回主镜头' : '塔顶视角')} pressed={ui.tower} onClick={towerCamera} />}
        {ui.mode === 'ride' && !ui.detail && (
          <Action icon={CameraRotate} onClick={switchCamera}>
            {tx(ui.open ? (ui.tracking ? '看全景' : '看发动机') : (ui.tracking ? '自动运镜' : '跟拍视角'))}
          </Action>
        )}
        {ui.mode !== 'fly' && <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still(), tracking: false, tower: false })} />}
      </Tools>
    </WorldStage>
  )

  function opening() {
    return (
      <WorldTitle opening kicker={tx('阿波罗 11 号 · 1969 年 7 月')} title={tx('去月球，一路扔')} text={tx('近三千吨出发。猜猜，最后有多少能回来？')}>
        <Action outline icon={Crosshair} onClick={enterPilot}>{tx('挑战着陆')}</Action>
      </WorldTitle>
    )
  }

  function rideView() {
    const range = ui.detail && windowAt(ui.ride)
    const { chapter, seconds } = chapterAt(ui.ride), get = clockAt(ui.ride), own = rideWords[chapter.id], words = [...own.lines].reverse().find(l => seconds >= l.from)!, said = calls[chapter.id]?.find(c => seconds >= c.from && seconds < c.to), over = ui.ride >= 0.999
    const caption = ui.playing && words.caption
    const inspecting = range || (!ui.playing && Math.abs(ui.ride - point.still) * rideSeconds > 0.05)
    return (
      <>
        <WorldTitle key={here} title={tx(inspecting ? words.title : point.title)} text={range || caption ? undefined : tx(words.text)}>
          <Facts items={rideFacts(chapter.id, get)} />
          {windowAt(ui.ride) && <Action outline icon={VideoCamera} onClick={inspect}>
            {tx(ui.detail ? '回到全程' : chapter.id === 'pad' ? '逐帧看点火' : '逐帧看分离')}
          </Action>}
          {chapter.id === 'land' && canTakeOver(ui.ride)
            ? <Action outline icon={Crosshair} onClick={enterPilot}>{tx('从这里接管')}</Action>
            : over && <Action outline icon={Crosshair} onClick={enterPilot}>{tx('换你来落')}</Action>}
        </WorldTitle>
        {range ? <>
          <Card kicker={tx(chapter.id === 'pad' ? '发射台 · 30 帧/秒' : '级间接缝 · 30 帧/秒')}
            title={chapter.id === 'pad'
              ? tx(get < ignition - 1e-6 ? '等待点火' : get < release - 1e-6 ? '固定臂仍在承重' : '固定臂已松开')
              : tx(get < firstSplit ? '第一级仍相连' : '第一级飞向大西洋')}>
            {chapter.id === 'pad'
              ? <p>{tx('中央点火 −6.40 s，松臂 +0.30 s。拖动比对喷口和塔架。')}</p>
              : <p>{tx('分离减重约')} {count(drop)} t · {tx('间距示意')} {count(deploymentAt(get).first, 2)} m</p>}
            <div className="mv-frames">
              {([-1, 1] as const).map(dir => <Action key={dir} outline onClick={() => change({ playing: false, ride: atFrame(frameAt(live.current.ride, dir)) })}>{tx(dir < 0 ? '上一帧' : '下一帧')}</Action>)}
              <Action outline onClick={switchCamera}>{tx(ui.tracking ? '看特写' : '看全景')}</Action>
            </div>
          </Card>
          <Transport label={tx('逐帧核对')} value={frameAt(ui.ride)} min={range.first} max={range.last} step={1}
            onChange={frame => change({ ride: atFrame(frame), playing: false })} playing={ui.playing} onPlay={playRide} playLabel={playLabel}
            readout={(ui.slowMotion ? '¼×  ' : '') + (get < 0 ? '−' : '+') + count(Math.abs(get), 2) + ' s'} />
        </> : <>
          {caption ? <p className="mv-said mv-line" data-experience-overlay="true">{tx(caption)}</p> : <Said call={said} />}
          <Transport label={tx('走到哪里了')} value={ui.ride * rideSeconds} max={rideSeconds} step={0.05} onChange={time => change({ ride: time / rideSeconds, playing: false })} playing={ui.playing} onPlay={playRide} playLabel={playLabel} readout={(ui.slowMotion ? '¼×  ' : '') + clock(get)} />
        </>}
      </>
    )
  }
  function Said({ call }: { call?: Call }) {
    if (!call) return null
    return <p className="mv-said" data-experience-overlay="true"><span>{speakers[call.who][english ? 1 : 0]}</span>{english ? call.en : call.zh}{!english && <small lang="en">{call.en}</small>}</p>
  }
  function rideFacts(id: string, get: number): Fact[] {
    const f = flightAt(get), moon = aboveMoon(get), above = moon ? f.moon : f.earth, far = above > 1000, name = tx(moon ? '离月面' : '离地'), left = massAt(get)
    const height: Fact = above < 1 ? [name, count(Math.max(0, above * 1000)), tx('米')] : [name, count(far ? Math.round(above / 100) * 100 : above, above < 20 ? 1 : 0), tx('公里')]
    const speed: Fact = f.speed < 0.2 ? [tx('速度'), count(f.speed * 1000, f.speed < 0.01 ? 1 : 0), tx('米/秒')] : [tx('速度'), count(f.speed, f.speed < 10 ? 2 : 1), tx('公里/秒')]
    const mass: Fact = [tx(id === 'land' ? '登月舱还重' : '还剩'), count(left, left < 5 ? 2 : left < 100 ? 1 : 0), tx('吨')]
    return ui.playing ? [height, mass] : [height, speed, mass]
  }
  function clock(get: number) { const s = Math.abs(Math.round(get)), two = (v: number) => String(v).padStart(2, '0'); return `${get < -0.5 ? '−' : '+'}${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` }

  function flyView() {
    const f = ui.flight, end = f && f.state !== 'flying' ? f : null
    const log = theatre.current?.site.flight === f ? theatre.current?.site.log : undefined
    const old = log?.prior
    if (end) {
      const good = end.state === 'down', away = Math.round(Math.hypot(end.x, end.z)), left = Math.round(hoverLeft(end)), words = good ? null : crashWords[end.why ?? 'fast'], said = good ? calls.land!.find(c => reply.current - 0.5 + contactLine >= c.from && reply.current - 0.5 + contactLine < c.to && c.from < 54) : undefined
      const delta = old && comparison(end, old)
      const signed = (v: number, digits = 1) => Math.abs(v) < .5 * 10 ** -digits ? count(0, digits) : (v > 0 ? '+' : '') + count(v, digits)
      const same = delta && delta.down === 0 && delta.side === 0 && delta.fuel === 0 && delta.offset === 0
      const factor = end.why === 'fast' ? tx('下落超过 3 米/秒，要更早加推力。')
        : end.why === 'side' ? tx('横漂超过 1.2 米/秒，试着更早松杆。')
        : words ? tx(words.text) : tx('落在平地上，两项速度都在限值内。')
      return (
        <>
          <WorldTitle className="mv-result" kicker={tx(ui.demo ? '示范着陆' : ui.aided ? '辅助着陆' : '触地记录')} title={tx(good ? '落稳了' : words!.title)} text={factor}>
            <Facts items={[[tx('落地速度'), count(end.hit.down, 2), tx('米/秒'), end.hit.down > limits.down ? 'bad' : 'good'], [tx('横着滑'), count(end.hit.side, 2), tx('米/秒'), end.hit.side > limits.side ? 'bad' : 'good'], [tx('燃料还能飞'), left, tx('秒')], [tx('离他们当年'), count(away), tx('米')]]} />
            {log && <div className="mv-compare" role="status">
              <b>{tx('蓝线 · 本次')}</b>
              {delta && <><em>{tx('橙线 · 上次')}</em>
                {same ? <span>{tx('落点相同，速度与燃料也相同。')}</span> : <>
                <span>{tx('落点相距')} {count(delta.offset, 1)} m · {tx('余量差')} {signed(delta.fuel)} kg</span>
                <span>{tx('下降速度差')} {signed(delta.down, 2)} · {tx('横漂差')} {signed(delta.side, 2)} m/s</span>
                </>}
              </>}
            </div>}
            <div className="mv-retry">
              {log?.checkpoint && <Action outline icon={ArrowCounterClockwise} onClick={() => refly(true)}>{tx('再飞最后一段')} · {count(end.time - log.checkpoint.flight.time, 1)} s</Action>}
              <Action outline onClick={() => refly(false)}>{tx('从接管点重飞')}</Action>
            </div>
          </WorldTitle>
          <Said call={said} />
        </>
      )
    }
    const high = f ? Math.max(0, f.y - (theatre.current?.site.ground(f.x, f.z) ?? 0)) : 165, down = f ? -f.vy : 4.6, side = f ? Math.hypot(f.vx, f.vz) : 20, left = f ? hoverLeft(f) : 179, close = high < 25, bad = theatre.current?.ready ? theatre.current.site.bad : null
    const cue = !ui.aided && f && f.fuel > 0 && thrustCue(down, high, !!theatre.current?.site.input.burn)
    const now = !ui.flying ? old ? '沿橙线换个落点' : tried ? '已暂停' : '轮到你了' : ui.demo ? '自动着陆 · 3×'
      : cue === 'hold' ? '减到 0.5 米/秒就松手' : cue === 'release' ? '松开推力'
      : cue === 'brake' ? '掉得太快，按住推力' : f && f.x > westCrater.x - westCrater.r && f.x < westCrater.x + westCrater.r && Math.abs(f.z - westCrater.z) < westCrater.r ? '前面是个大坑，飞过去' : bad === 'rocks' ? '底下有石头' : bad === 'slope' ? '底下太斜' : high > 45 ? '找块平地' : high > 10 ? '底下是平的，落吧' : '轻轻放下去'
    return (
      <>
        <WorldTitle title={tx(now)} text={ui.demo ? tx('推一下摇杆或按住推力，就能接手。') : !ui.flying ? tx('按推力减速，摇杆换落点。教学辅助会减速避障，松杆会自动消除横漂。') : undefined}>
          <Facts items={[[tx('离月面'), count(high), tx('米')], [tx('往下'), count(down, 1), tx('米/秒'), close && down > limits.down ? 'bad' : undefined], [tx('横着飞'), count(side, 1), tx('米/秒'), close && side > limits.side ? 'bad' : undefined], [tx('燃料还能飞'), Math.round(left), tx('秒'), left < 30 ? 'bad' : undefined]]} />
          <Action outline onClick={toggleAid}>{tx(ui.aided || ui.demo ? '关闭辅助' : '开启稳降辅助')}</Action>
        </WorldTitle>
        <Stick reset={resetStick} label={tx('摇杆：推向哪边，就往哪边飞')} onMove={(right, ahead) => { hands.current.right = right; hands.current.ahead = ahead }} />
        <button type="button" className="mv-burn wk-glass" data-experience-overlay="true" data-on={(f?.thrust ?? 0) > 0.3 || undefined} aria-label={tx('推力')} onContextMenu={e => e.preventDefault()}
          onPointerDown={e => {
            if (engineTouch.current) return
            e.currentTarget.setPointerCapture(e.pointerId)
            engineTouch.current = { id: e.pointerId, node: e.currentTarget }
            if (collector.manual) piloted.current = true
            hands.current.burn = true
          }} onPointerUp={releaseEngine} onPointerCancel={releaseEngine} onLostPointerCapture={releaseEngine}><RocketLaunch aria-hidden="true" weight="fill" /><span>{tx('推力')}</span></button>
        <p className="mv-keys" data-experience-overlay="true"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {tx('挪地方')}<i /><kbd>{tx('空格')}</kbd> {tx('推力')}</p>
      </>
    )
  }

  function apartView() {
    const s = Math.round(stopAt(ui.strip)), id = s ? pieces[s - 1] : null, words = partWords[id ?? 'whole'], own = id ? pieceMass[id] : null
    const facts: Fact[] = !own ? [[tx('起飞前重'), count(TOTAL / 1000), tx('吨')], [tx('其中燃料'), count(FUEL / 1000), tx('吨')], [tx('占了'), Math.round((FUEL / TOTAL) * 100), '%']]
      : id === 'cm' ? [[tx('落海时重'), count(HOME / 1000, 2), tx('吨')], [tx('占起飞前的'), ((HOME / TOTAL) * 100).toFixed(2), '%']]
        : [[tx('这一截'), count(own.all / 1000, own.all < 1e5 ? 1 : 0), tx('吨')], [tx('其中燃料'), count(own.fuel / 1000, own.fuel < 1e5 ? 1 : 0), tx('吨')], [tx('扔掉后剩'), count(own.left / 1000, own.left < 1e5 ? 1 : 0), tx('吨')]]
    return (
      <>
        <WorldTitle key={here} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={facts} />
          <Weights at={id} names={[tx('煤油'), tx('液氧'), tx('液氢'), tx('壳和飞船')]} />
          <Action outline icon={Stack} onClick={() => enterPart((s + 1) % (STOPS + 1))}>{tx(s === STOPS ? '重新组装' : '看下一截')}</Action>
        </WorldTitle>
        <Transport label={tx('拆到哪里了')} value={ui.strip} onChange={strip => change({ strip, playing: false })} playing={ui.playing} onPlay={() => change(live.current.strip >= 0.999 ? { strip: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} start={tx('整枚')} end={tx('回来的')} />
      </>
    )
  }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="mv-facts">{items.map(([name, value, unit, state]) => <div key={name} data-state={state}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

/** The whole rocket as one bar, by weight, in the colours of its tanks. */
const paints = ['#ee9a2c', '#58aee6', '#f4f8fc', '#6c7686'] as const
function Weights({ at, names }: { at: PieceId | null; names: string[] }) {
  const now = at ? pieces.indexOf(at) : -1, part = (p: PieceId) => { const { all } = pieceMass[p], inside = p in tanks ? tanks[p as keyof typeof tanks] : [0, 0, 0]; let from = 0; return `linear-gradient(90deg, ${paints.map((c, i) => { const a = from; from = i === 3 ? 100 : from + ((inside[i] ?? 0) / all) * 100; return `${c} ${a.toFixed(2)}% ${from.toFixed(2)}%` }).join(', ')})` }
  return <figure className="mv-weights" data-at={at ?? 'whole'}><div aria-hidden="true">{pieces.map((p, i) => <i key={p} data-gone={i < now || undefined} style={{ flexGrow: pieceMass[p].all, background: p === 'cm' ? undefined : part(p) }} />)}</div><figcaption>{names.map((name, i) => <span key={name}><b style={{ background: paints[i] }} />{name}</span>)}</figcaption></figure>
}

/** A stick for a thumb or a mouse. */
function Stick({ reset, label, onMove }: { reset: { current: (() => void) | null }; label: string; onMove: (right: number, ahead: number) => void }) {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), held = useRef<number | null>(null)
  const move = (e: PointerEvent) => { if (e.pointerId !== held.current || !base.current) return; const b = base.current.getBoundingClientRect(), r = b.width / 2, x = (e.clientX - b.left - r) / (r * 0.72), y = (e.clientY - b.top - r) / (r * 0.72), l = Math.max(1, Math.hypot(x, y)); knob.current!.style.transform = `translate(${(x / l) * r * 0.6}px, ${(y / l) * r * 0.6}px)`; onMove(x / l, -y / l) }
  function free(e?: PointerEvent) {
    const id = held.current
    if (id === null || e && e.pointerId !== id) return
    held.current = null
    if (base.current?.hasPointerCapture(id)) base.current.releasePointerCapture(id)
    if (knob.current) knob.current.style.transform = ''
    onMove(0, 0)
  }
  useEffect(() => {
    reset.current = free
    return () => { free(); reset.current = null }
  }, [reset]) // The callback only writes through the stable hands ref.
  return <div ref={base} className="mv-stick wk-glass" role="application" aria-label={label} data-experience-overlay="true" onContextMenu={e => e.preventDefault()} onPointerDown={e => { if (held.current !== null) return; held.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }} onPointerMove={move} onPointerUp={free} onPointerCancel={free} onLostPointerCapture={free}><b ref={knob} /></div>
}
