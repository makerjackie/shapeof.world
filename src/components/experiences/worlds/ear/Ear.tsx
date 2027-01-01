import { useCollector } from '~/components/cabinet/collect'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import {
  Ear as Pinna,
  Microphone,
  MusicNote,
  Spiral,
  Stop,
  Waveform,
  Bone,
  Drop,
  HandGrabbing,
  ArrowsIn,
  ArrowsOut,
  HandSwipeLeft,
  SpeakerHigh,
  Fingerprint,
  Leaf,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, WorldStage, WorldTitle, Slider, StepBar, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { assetUrl } from '~/lib/asset-host'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { clamp, ease, frequency, HIGH, LOW, mix, place } from './model'
import { Expedition, VIEWS, type View } from './scene'
import { Sound } from './sound'
import { HALF, PITCH } from './bundles'
import { brushPitch, peakLevel, LOUDEST, QUIET, severity } from './hearing'
import { AREA_RATIO } from './middle-model'
import { CHORD, slow } from './wave'
import './styles/ear.css'

type Chapter = 'entry' | 'drum' | 'bones' | 'couple' | 'wave' | 'brush' | 'noise'
const stops = [...VIEWS, 'bare', 'joined', 'advice', 'chord', 'phrase'] as const
type StopId = (typeof stops)[number]
const path = (step: StopId): View =>
  step === 'advice'
    ? 'listen'
    : step === 'bare' || step === 'joined'
      ? 'couple'
      : step === 'chord' || step === 'phrase'
        ? 'wave'
        : step
type Mic = 'off' | 'requesting' | 'listening' | 'fallback' | 'heard'
// An original, locally synthesized phrase. Each event drives the same set of oscillators
// and membrane frequencies, even when the site is muted.
const notes = [
  [0, 146.83, 587.33],
  [0.55, 880],
  [0.85, 1318.51],
  [1.15, 196, 1760],
  [1.8, 659.26],
  [2.12, 1174.66],
  [2.5, 110, 440, 2637.02],
  [3.3, 329.63],
  [3.61, 493.88],
  [3.88, 783.99],
  [4.44, 146.83, 587.33, 1760],
  [5.35, 293.66, 880],
  [6.2, 146.83, 1174.66],
]
// A second original phrase alternates soft lower notes with a high, bell-like voice.
// Both passes read this exact event list. Only the two peaking filters change.
const comparison = [
  [0, 246.94, 3951.07],
  [0.53, 3520],
  [0.88, 369.99],
  [1.18, 220, 4434.92],
  [1.74, 329.63],
  [2.02, 5274.04],
  [2.39, 440, 3520],
  [2.94, 246.94],
  [3.26, 3951.07],
  [3.69, 587.33, 4698.64],
  [4.26, 164.81, 329.63, 3951.07],
]
const WAVE_HZ = 1000

export function Ear({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    calm = useWorldReducedMotion(),
    incoming = useIncomingShareState()
  const { muted } = useSiteBgm()
  const [step, setStep] = useState<StopId>(() => readOption(incoming, 'step', stops, 'ear'))
  const [hz, setHz] = useState(() => {
    const bounds = step === 'canal' || step === 'drum' ? { min: 80, max: 1000 } : { min: LOW, max: HIGH }
    return Math.round(readNumber(incoming, 'hz', step === 'wave' ? WAVE_HZ : 500, bounds))
  })
  const [handle, setHandle] = useState(() => readNumber(incoming, 'handle', 0, { min: -1, max: 1 }))
  const pull = useRef({ x: 0, y: 0, offset: 0 })
  const [db, setDb] = useState(() =>
    Math.round(
      readNumber(incoming, 'db', step === 'listen' || step === 'advice' ? 106 : QUIET, { min: QUIET, max: LOUDEST }),
    ),
  )
  const [peak, setPeak] = useState(() => {
    const peak = Math.round(readNumber(incoming, 'peak', db, { min: db, max: LOUDEST }))
    // A link straight to the comparison needs an example when no exposure was supplied.
    return (step === 'listen' || step === 'advice') && peak < 92 ? 106 : peak
  })
  const loss = severity(peak)
  const [second, setSecond] = useState(false)
  const [rested, setRested] = useState(false)
  const dimTimer = useRef(0)
  useEffect(() => {
    if (!rested) return
    const reveal = () => setRested(false)
    // A tap can dispatch its click to the newly visible 'next world' button
    // if the controls come back between touchstart and click.
    function hover(e: globalThis.PointerEvent) {
      if (e.pointerType === 'mouse' && !e.buttons) reveal()
    }
    function wake(e: globalThis.KeyboardEvent) {
      if (
        [' ', 'Enter', 'ArrowRight', 'ArrowLeft'].includes(e.key) &&
        !document.querySelector('.experience-page :focus-visible')
      ) {
        e.preventDefault()
        e.stopPropagation()
      }
      reveal()
    }
    window.addEventListener('click', reveal, true)
    window.addEventListener('pointermove', hover, true)
    window.addEventListener('keydown', wake, true)
    window.addEventListener('focusin', reveal, true)
    return () => {
      window.removeEventListener('click', reveal, true)
      window.removeEventListener('pointermove', hover, true)
      window.removeEventListener('keydown', wake, true)
      window.removeEventListener('focusin', reveal, true)
    }
  }, [rested])
  const [warn, setWarn] = useState(step !== 'ear')
  const filter = second || step === 'advice' ? loss : 0
  const [tried, setTried] = useState(step === 'noise' && peak >= 92),
    [mic, setMic] = useState<Mic>('off')
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const song = useRef(false)
  const column = useRef(0)
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<Expedition | null>(null)
  const sound = useRef<Sound | null>(null),
    timer = useRef(0),
    drag = useRef(-1)
  const scrub = useRef({ id: -1, x: 0, mm: 0 })
  const sweeping = useRef(false)
  const view = path(step)
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  useShareableState({
    state: {
      step,
      ...(step === 'bones' ? { handle } : {}),
      ...(['noise', 'listen', 'advice'].includes(step) ? { db, peak } : {}),
      ...(step === 'wave' || step === 'canal' || step === 'drum' || step === 'brush' || step === 'tips' ? { hz } : {}),
    },
  })
  const stop = useCallback(() => {
    window.clearTimeout(dimTimer.current)
    setRested(false)
    cancelAnimationFrame(timer.current)
    sweeping.current = false
    if (song.current) scene.current?.notes([], false)
    song.current = false
    drag.current = -1
    sound.current?.stopMic()
    sound.current?.hush()
    scene.current?.level(1)
    scene.current?.release()
    setMic('off')
    setPlaying(false)
  }, [])
  useEffect(() => {
    const audio = (sound.current = new Sound())
    audio.silence(getSiteBgmController().isMuted())
    const gesture = () => {
      setWarn(false)
      audio.arm()
      window.removeEventListener('pointerdown', gesture, true)
      window.removeEventListener('keydown', gesture, true)
    }
    window.addEventListener('pointerdown', gesture, true)
    window.addEventListener('keydown', gesture, true)
    try {
      scene.current = new Expedition(
        canvas.current!,
        { view, hz, calm, handle, bare: step === 'bare', loss, filter, rate: sound.current?.sampleRate },
        () => setReady(true),
        () => setFailed(true),
      )
    } catch (e) {
      console.error(e)
      setFailed(true)
    }
    const inactive = () => {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', inactive)
    window.addEventListener('blur', blur)
    function blur() {
      if (drag.current !== -1 || document.activeElement === canvas.current) stop()
    }
    const leave = subscribeWorldPlayback({ onPause: stop })
    return () => {
      leave()
      window.removeEventListener('pointerdown', gesture, true)
      window.removeEventListener('keydown', gesture, true)
      document.removeEventListener('visibilitychange', inactive)
      window.removeEventListener('blur', blur)
      cancelAnimationFrame(timer.current)
      window.clearTimeout(dimTimer.current)
      audio.dispose()
      scene.current?.dispose()
      scene.current = null
      sound.current = null
    }
  }, [stop])
  useEffect(() => sound.current?.silence(muted), [muted])
  useEffect(() => {
    if (!sweeping.current)
      scene.current?.set({
        view,
        hz,
        calm,
        handle,
        bare: step === 'bare',
        loss,
        filter,
        rate: sound.current?.sampleRate,
      })
  }, [view, hz, calm, handle, step, loss, filter])
  useEffect(() => {
    if (!ready) return
    if (step === 'chord') scene.current?.notes(CHORD, true)
    if (step === 'phrase') phrase()
    if (step === 'listen') phrase(true)
    if (step === 'advice') scene.current?.notes([], false)
    if (step === 'leaf') rustle()
    return () => cancelAnimationFrame(timer.current)
  }, [ready, step])

  const collector = useCollector()
  const lowTone = useRef(false)
  const enter = (next: StopId) => {
    lowTone.current = false
    stop()
    setStep(next)
    setHandle(0)
    column.current = 0
    setSecond(false)
    if (next === 'ear') {
      setDb(QUIET)
      setPeak(QUIET)
    }
    setTried(false)
    drag.current = -1
    // Carry the last pitch, including a hum, across the eardrum. Never replay microphone samples.
    const sameTone = next === 'tips' || next === 'coil' || (next === 'drum' && step === 'canal')
    const landing = step === 'wave' || step === 'tips' ? hz : step === 'chord' ? CHORD[1] : 1175
    const f =
      next === 'brush' ? landing : sameTone ? hz : next === 'wave' ? WAVE_HZ : next === 'drum' && hz >= 750 ? 1000 : 500
    setHz(f)
    if ((next === 'listen' || next === 'advice') && peak < 92) setPeak(106)
    if (next === 'brush' && view === 'wave') {
      // Bring the crest back if the melody has already ended, then follow that place.
      scene.current?.notes([landing], true)
    } else if (next === 'chord') {
      sound.current?.play(CHORD, 2.6)
      scene.current?.notes(CHORD, true)
    } else if (next === 'canal' || next === 'drum' || next === 'wave') {
      sound.current?.play([f], next === 'wave' ? 3.45 : 1.7)
    } else if (next === 'leaf') {
      if (step === next) rustle()
    } else if (next === 'phrase' || next === 'listen') {
      if (step === next) phrase(next === 'listen')
      else setPlaying(true)
    }
  }
  function rustle(wait = true) {
    const start = performance.now()
    function frame(t: number) {
      if (wait && !calm && t < start + 1020) timer.current = requestAnimationFrame(frame)
      else {
        sound.current?.leaf()
        scene.current?.rustle()
        if (!calm) dimTimer.current = window.setTimeout(() => setRested(true), 2730)
      }
    }
    timer.current = requestAnimationFrame(frame)
  }
  function phrase(compare = false) {
    song.current = true
    setPlaying(!warn)
    setSecond(false)
    const events = compare ? comparison : notes
    const duration = compare ? 5.15 : 7.6
    const delay = compare && !calm ? 1.25 : 0
    const start = performance.now()
    const gap = 0.64
    const clock = warn
      ? undefined
      : sound.current?.sequence(events, duration, delay, compare ? { gap, loss } : undefined)
    let cursor = 0,
      pass = 0,
      rest = false
    if (compare) scene.current?.notes([], true)
    const tick = (t: number) => {
      const elapsed = clock?.() ?? (t - start) * 0.001 - delay
      const seconds = elapsed - pass * (duration + gap)
      if (cursor < events.length && seconds >= events[cursor][0]) {
        while (cursor + 1 < events.length && seconds >= events[cursor + 1][0]) cursor++
        const [at, ...tones] = events[cursor++]
        const hold = (events[cursor]?.[0] ?? duration) - at
        // If playback began with the site muted, a later unmute can
        // still join the next note. Visual playback never needs a device.
        if (!clock && !warn) sound.current?.play(tones, hold * 0.74, false, pass === 1 ? loss : 0)
        scene.current?.notes(tones, true)
      }
      if (seconds >= duration && !rest) {
        scene.current?.notes([], false)
        rest = true
      }
      if (compare && pass === 0 && elapsed >= duration + gap - 0.25) {
        cursor = 0
        pass = 1
        rest = false
        setSecond(true)
      } else if (seconds > duration + 0.2 && (!compare || pass === 1)) {
        song.current = false
        setPlaying(false)
        return
      }
      timer.current = requestAnimationFrame(tick)
    }
    tick(start)
  }
  const hum = () => {
    if (mic === 'requesting' || mic === 'listening') {
      stop()
      return
    }
    stop()
    setMic('requesting')
    void sound.current?.hum(
      () => {
        setMic('listening')
        setStep('canal')
        scene.current?.level(0.1)
      },
      (pitch, volume) => {
        setHz(pitch)
        scene.current?.level(volume)
      },
      (got) => {
        scene.current?.level(1)
        if (!got) enter('canal')
        setMic(got ? 'heard' : 'fallback')
      },
    )
  }
  const changeNote = () => {
    stop()
    const next = step === 'drum' ? (hz >= 750 ? 500 : 1000) : hz === 500 ? 1000 : hz === 1000 ? 250 : 500
    setHz(next)
    sound.current?.play([next])
    setTried(true)
  }
  const pick = (f: number) => {
    cancelAnimationFrame(timer.current)
    sweeping.current = false
    const note = clamp(Math.round(f), LOW, HIGH)
    if (step === 'wave' && collector.manual) {
      if (note < 350 && note < hz) lowTone.current = true
      if (lowTone.current && note >= 3500) {
        lowTone.current = false
        void collector.give({ id: 'ear' })
      }
    }
    scene.current?.glide(note)
    setHz(note)
    sound.current?.play([note], 0.32, true)
    setTried(true)
  }
  const compare = () => {
    lowTone.current = false
    setTried(true)
    if (calm) {
      pick(4000)
      return
    }
    const start = performance.now()
    let shownAt = -Infinity
    sweeping.current = true
    const sweep = (t: number) => {
      const s = (t - start) / 1000
      const mm =
        s < 0.56 ? mix(place(hz), place(4600), ease(s / 0.56)) : mix(place(4600), place(155), ease((s - 1) / 1.35))
      const f = Math.round(frequency(mm))
      // Keep sound and geometry at display rate without relaying every frame
      // through React and the live-region text in the step bar.
      scene.current?.glide(f)
      sound.current?.play([f], 0.46, true)
      if (t - shownAt >= 50 || s >= 2.36) {
        setHz(f)
        shownAt = t
      }
      if (s < 2.36) timer.current = requestAnimationFrame(sweep)
      else sweeping.current = false
    }
    sweep(start)
  }

  function push() {
    stop()
    setTried(true)
    if (calm) {
      setHandle(handle > 0.48 ? -0.86 : 0.86)
      return
    }
    const start = performance.now()
    function stepAt(t: number) {
      const f = clamp((t - start) / 1700)
      setHandle(Math.sin(f * Math.PI * 2) * ease(f / 0.12) * ease((1 - f) / 0.13))
      if (f < 1) timer.current = requestAnimationFrame(stepAt)
    }
    timer.current = requestAnimationFrame(stepAt)
  }
  function level(db: number) {
    setDb(db)
    setPeak((p) => peakLevel(p, db))
    if (db > 91) setTried(true)
  }
  const brushing = step === 'brush' || step === 'tips'
  function comb(x: number) {
    scene.current?.contact(x)
    sound.current?.play([brushPitch(x / PITCH, hz)], Infinity, true)
    setTried(true)
  }
  function sweep() {
    stop()
    setTried(true)
    const start = performance.now()
    if (calm) comb(0)
    function stroke(t: number) {
      const u = clamp((t - start) / 1520)
      if (!calm) comb((ease(u) - 0.5) * (step === 'tips' ? 0.91 : 6.91))
      if (u < 1) timer.current = requestAnimationFrame(stroke)
      else {
        scene.current?.release()
        sound.current?.hush()
      }
    }
    stroke(start)
  }
  function loud() {
    const start = performance.now()
    function increase(t: number) {
      const u = calm ? 1 : clamp((t - start) / 1660)
      level(Math.round(mix(db, 106, ease(u))))
      if (u < 1) timer.current = requestAnimationFrame(increase)
    }
    increase(start)
  }
  function releaseBrush() {
    if (!brushing) return
    scene.current?.release()
    sound.current?.hush()
  }
  function aim(e: KeyboardEvent<HTMLCanvasElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || (!brushing && step !== 'bones')) return
    const delta = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 } as Record<string, number>)[e.key]
    const end = e.key === 'Home' ? -1 : e.key === 'End' ? 1 : 0
    const centre = e.key === ' ' || e.key === 'Enter'
    if (!delta && !end && !centre) return
    e.preventDefault()
    if (centre && e.repeat) return
    if (!e.repeat) stop()
    if (brushing) {
      const limit = step === 'tips' ? 0.44 : HALF
      column.current = end
        ? end * limit
        : clamp(column.current + (delta || 0) * (step === 'tips' ? 0.11 : 1), -limit, limit)
      comb(column.current * PITCH)
    } else if (centre) push()
    else {
      setHandle((current) => end || clamp(current - 0.18 * delta, -1, 1))
      setTried(true)
    }
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (drag.current !== e.pointerId) return
    if (brushing) {
      const box = e.currentTarget.getBoundingClientRect()
      const x = scene.current?.comb(e.clientX - box.left, e.clientY - box.top)
      if (x !== undefined) comb(x)
      return
    }
    if (step === 'bones') {
      const { x, y, offset } = pull.current
      setHandle(clamp(offset + (scene.current?.stroke(e.clientX - x, e.clientY - y) ?? 0), -1, 1))
      return
    }
    if (step !== 'wave') return
    const box = e.currentTarget.getBoundingClientRect()
    const note = scene.current?.pitch(e.clientX - box.left, e.clientY - box.top)
    if (note !== undefined) pick(note)
  }
  function press(e: PointerEvent<HTMLCanvasElement>) {
    if (rested || !e.isPrimary || e.button !== 0) return
    if (brushing) {
      const box = e.currentTarget.getBoundingClientRect()
      const x = scene.current?.comb(e.clientX - box.left, e.clientY - box.top, true)
      if (x === undefined) return
      stop()
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = e.pointerId
      comb(x)
      return
    }
    if (step === 'noise' || step === 'advice') return
    if (step === 'bones') {
      const box = e.currentTarget.getBoundingClientRect()
      if (!scene.current?.handle(e.clientX - box.left, e.clientY - box.top)) return
      stop()
      setTried(true)
      pull.current = { x: e.clientX, y: e.clientY, offset: handle }
      drag.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
    } else if (step === 'couple' || step === 'joined') enter('bare')
    else if (step === 'bare') enter('joined')
    else if (step === 'wave') {
      const box = e.currentTarget.getBoundingClientRect()
      const note = scene.current?.pitch(e.clientX - box.left, e.clientY - box.top, true)
      if (note === undefined) return
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = e.pointerId
      pick(note)
    } else if (step === 'ear') enter('canal')
    else if (step === 'canal' || step === 'drum') changeNote()
    else if (step === 'coil') enter('wave')
    else enter(step)
  }
  function keyboard(e: KeyboardEvent<HTMLDivElement>) {
    if (step !== 'wave') return
    const f = (
      {
        ArrowLeft: hz * 2 ** (1 / 12),
        ArrowRight: hz / 2 ** (1 / 12),
        ArrowUp: hz * 2 ** (1 / 12),
        ArrowDown: hz / 2 ** (1 / 12),
        Home: HIGH,
        End: LOW,
      } as Record<string, number>
    )[e.key]
    if (f) {
      e.preventDefault()
      pick(f)
    }
  }
  const steps: Step<Chapter>[] = [
    { id: 'ear', chapter: 'entry', title: tx('声音进了耳朵，去了哪儿？'), enter: () => enter('ear') },
    { id: 'canal', chapter: 'entry', title: tx('空气一疏一密'), enter: () => enter('canal') },
    { id: 'drum', chapter: 'drum', title: tx('鼓膜跟着声音颤动'), enter: () => enter('drum'), show: changeNote },
    { id: 'bones', chapter: 'bones', title: tx('三块骨头接力'), enter: () => enter('bones'), show: push },
    { id: 'couple', chapter: 'couple', title: tx('声音怎么钻进水里？'), enter: () => enter('couple') },
    { id: 'bare', chapter: 'couple', title: tx('几乎全弹了回来'), enter: () => enter('bare') },
    { id: 'joined', chapter: 'couple', title: tx('把力收到小窗上'), enter: () => enter('joined') },
    { id: 'coil', chapter: 'wave', title: tx('耳蜗里藏着一条长带'), enter: () => enter('coil') },
    { id: 'wave', chapter: 'wave', title: tx('浪停在哪儿？'), enter: () => enter('wave'), show: compare },
    { id: 'chord', chapter: 'wave', title: tx('三个音，三处浪'), enter: () => enter('chord') },
    { id: 'phrase', chapter: 'wave', title: tx('旋律走过耳蜗'), enter: () => enter('phrase'), seconds: 9 },
    { id: 'brush', chapter: 'brush', title: tx('一排排小刷子'), enter: () => enter('brush'), show: sweep },
    { id: 'tips', chapter: 'brush', title: tx('细丝拉开小门'), enter: () => enter('tips'), show: sweep },
    { id: 'noise', chapter: 'noise', title: tx('有些损伤回不去'), enter: () => enter('noise'), show: loud },
    { id: 'listen', chapter: 'noise', title: tx('再听一遍，少了什么？'), enter: () => enter('listen'), seconds: 13 },
    { id: 'advice', chapter: 'noise', title: tx('能听多久？'), enter: () => enter('advice') },
    { id: 'leaf', chapter: 'noise', title: tx('听，一片叶子'), enter: () => enter('leaf') },
  ]
  const text = {
    brush: tx('内毛细胞一排，外毛细胞三排。横着拂过去，看亮点沿神经跑出去。'),
    tips: tx('毛束向高的一侧弯，细丝绷紧，离子就从打开的小门涌进来。'),
    noise:
      peak >= 92
        ? tx('入口附近的高音区常先受损。调低音量，死去的毛细胞也不会再生。')
        : tx('把场景音量推高。长期噪声可能让一些毛细胞永久受损。'),
    listen: second
      ? tx('同一段旋律。三到六千赫附近，暗下去的地方不再亮了。')
      : tx('先听原来的旋律，留意靠近入口的高音。'),
    advice: tx('世卫组织建议，成人以平均 80 分贝聆听，每周不超过 40 小时。'),
    leaf: tx('风吹过，叶子轻轻响了一下。'),
    ear: tx('点一下耳朵，跟着声音走进去。'),
    canal:
      mic === 'fallback'
        ? tx('没听到哼声，先用内置的声音试试。')
        : mic === 'listening'
          ? tx('轻轻哼一声，看看空气怎么动。')
          : tx('空气只在原处来回动，挤压却一路传向鼓膜。'),
    drum: tx('刚能听见时，鼓膜的位移约为 1 皮米，比一个氢原子还小。'),
    bones: tx('拖右边的锤骨柄，看砧骨怎么推镫骨。镫骨比米粒还小。'),
    couple: tx('镫骨踩着一扇小窗，窗后就是液体。试着拿掉三块骨头。'),
    bare: tx('空气直接碰上水，传进去的声音很少。'),
    joined: tx('鼓膜的有效面积约是小窗的 {n} 倍。力集中到这里，水就动了。').replace(
      '{n}',
      String(Math.round(AREA_RATIO)),
    ),
    coil: tx('耳蜗只有一粒豌豆那么大。里面的基底膜摊开却有约 35 毫米。'),
    wave: tried ? tx('高音在入口附近最强，低音要走得更深。') : tx('拖动浪尖，哪个音能走得更远？'),
    chord: tx('和弦里的每个音，都有一处振动最强的地方。'),
    phrase: tx('音符一变，亮起来的地方也跟着变。'),
  }[step]
  const scale = tx('膜宽放大 8 倍，峰高调到 2 毫米，慢放 {n} 倍').replace(
    '{n}',
    String(step === 'wave' ? slow(hz) : 800),
  )
  const caution = tx('戴耳机请先调低音量')
  const note = {
    brush: tx('放大示意，金点代表神经信号'),
    tips: tx('细丝和离子放大示意'),
    noise: tx('长期暴露示意，播放音量不变'),
    listen: scale,
    advice: tx('膜宽放大 8 倍，暗处示意听损'),
    leaf: '',
    ear: caution,
    canal: tx('波长缩至 1/100，慢放 400 倍'),
    drum: tx('位移放大 5 亿倍，慢放 500 倍'),
    bones: tx('动作放大，米粒和小骨同比例'),
    couple: tx('传力过程慢放示意'),
    bare: tx('空气直接碰水的示意'),
    joined: tx('传力过程慢放示意'),
    coil: tx('剖面示意，豌豆和耳蜗同比例'),
    wave: scale,
    chord: scale,
    phrase: scale,
  }[step]
  const reading = tx('{hz} 赫兹').replace('{hz}', String(hz))
  const title = steps.find((s) => s.id === step)!.title
  const control =
    step === 'wave'
      ? {
          role: 'slider',
          tabIndex: 0,
          'aria-label': tx('音高'),
          'aria-valuetext': reading,
          'aria-valuemin': LOW,
          'aria-valuemax': HIGH,
          'aria-valuenow': hz,
          onKeyDown: keyboard,
          onPointerDown(e: PointerEvent<HTMLDivElement>) {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            scrub.current = { id: e.pointerId, x: e.clientX, mm: place(hz) }
          },
          onPointerMove(e: PointerEvent<HTMLDivElement>) {
            const { id, x, mm } = scrub.current
            if (id === e.pointerId) pick(frequency(mm + (e.clientX - x) * 0.085))
          },
          onLostPointerCapture: () => {
            scrub.current.id = -1
          },
        }
      : {}
  return (
    <WorldStage id="ear" label={tx('耳朵里的浪')} controls={controls} shade="none">
      <div className="ear-stage" data-view={view} data-ready={ready} data-rested={rested && !calm}>
        {!ready && (
          <picture>
            <source media="(max-aspect-ratio: 9/10)" srcSet={assetUrl('/assets/posters/mobile/ear.webp')} />
            <img alt="" src={assetUrl('/assets/posters/ear.webp')} />
          </picture>
        )}
        <canvas
          ref={canvas}
          tabIndex={brushing || step === 'bones' ? 0 : undefined}
          role={brushing || step === 'bones' ? 'group' : undefined}
          aria-label={
            brushing
              ? tx('用方向键拂过毛束，松开让它回弹')
              : step === 'bones'
                ? tx('用左右方向键推拉锤骨柄')
                : undefined
          }
          onKeyDown={aim}
          onKeyUp={(e) => {
            if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Enter', ' ', 'Home', 'End'].includes(e.key))
              releaseBrush()
          }}
          onBlur={releaseBrush}
          onPointerDown={press}
          onPointerMove={move}
          onLostPointerCapture={() => {
            drag.current = -1
            releaseBrush()
          }}
        />
      </div>
      <WorldTitle
        key={step}
        title={title}
        opening={step === 'ear'}
        text={
          failed ? (
            tx('无法显示三维画面。')
          ) : (
            <>
              {text}
              {warn && <span className="ear-caution">{caution}</span>}
            </>
          )
        }
        more={
          step === 'noise' ? (
            <div className="ear-volume">
              <span>{tx('场景 {n} 分贝').replace('{n}', String(db))}</span>
              <Slider
                label={tx('场景音量')}
                min={QUIET}
                max={LOUDEST}
                step={1}
                value={db}
                readout={tx('{n} 分贝').replace('{n}', String(db))}
                onChange={(v) => {
                  cancelAnimationFrame(timer.current)
                  level(v)
                }}
              />
            </div>
          ) : step === 'wave' || step === 'canal' || step === 'drum' ? (
            <div className="ear-read" {...control}>
              {reading}
              {step === 'wave' && <span>{tx('距入口 {mm} 毫米').replace('{mm}', place(hz).toFixed(1))}</span>}
            </div>
          ) : null
        }
      >
        {step === 'ear' && (
          <Action icon={mic === 'requesting' ? Stop : Microphone} outline onClick={hum}>
            {mic === 'requesting' ? tx('取消') : tx('自己哼一声')}
          </Action>
        )}
        {step === 'canal' &&
          (mic === 'listening' ? (
            <Action icon={Stop} outline onClick={stop}>
              {tx('停止收音')}
            </Action>
          ) : (
            <Action icon={Waveform} outline onClick={changeNote}>
              {tx('换个音')}
            </Action>
          ))}
        {step === 'drum' && (
          <Action icon={Waveform} outline onClick={changeNote}>
            {hz >= 750 ? tx('换成低音') : tx('换成高音')}
          </Action>
        )}
        {step === 'listen' && (
          <Action
            icon={playing && !warn ? Stop : MusicNote}
            outline
            onClick={() => {
              if (playing && !warn) stop()
              else enter('listen')
            }}
          >
            {playing && !warn ? tx('停止') : tx('再比一次')}
          </Action>
        )}
        {step === 'advice' && (
          <Action icon={MusicNote} outline onClick={() => enter('listen')}>
            {tx('再比一次')}
          </Action>
        )}
        {step === 'leaf' && (
          <Action
            icon={Leaf}
            outline
            onClick={() => {
              stop()
              rustle(false)
            }}
          >
            {tx('再听一遍')}
          </Action>
        )}
        {brushing && (
          <Action icon={HandSwipeLeft} outline onClick={sweep}>
            {tx('拂一下')}
          </Action>
        )}
        {step === 'bones' && (
          <Action icon={HandGrabbing} outline onClick={push}>
            {tx('推一下')}
          </Action>
        )}
        {view === 'couple' && (
          <Action
            icon={step === 'bare' ? ArrowsIn : ArrowsOut}
            outline
            onClick={() => enter(step === 'bare' ? 'joined' : 'bare')}
          >
            {step === 'bare' ? tx('装回小骨') : tx('拿掉小骨')}
          </Action>
        )}
        {step === 'coil' && (
          <Action icon={Spiral} outline onClick={() => enter('wave')}>
            {tx('摊开耳蜗')}
          </Action>
        )}
        {step === 'chord' && (
          <Action icon={MusicNote} outline onClick={() => enter('chord')}>
            {tx('再来一次')}
          </Action>
        )}
        {step === 'phrase' && (
          <Action icon={Spiral} outline onClick={() => enter('coil')}>
            {tx('卷回去')}
          </Action>
        )}
        {step === 'phrase' && !playing && (
          <Action icon={MusicNote} onClick={() => enter('phrase')}>
            {tx('再听一遍')}
          </Action>
        )}
      </WorldTitle>
      {note && (
        <p className="ear-note" data-experience-overlay="true">
          {note}
        </p>
      )}
      <StepBar
        world="ear"
        label={tx('声音经过的地方')}
        now={step}
        shown={tried}
        steps={steps}
        chapters={[
          { id: 'entry', label: tx('进洞口'), icon: Pinna },
          { id: 'drum', label: tx('打鼓'), icon: Waveform },
          { id: 'bones', label: tx('三块骨'), icon: Bone },
          { id: 'couple', label: tx('进水里'), icon: Drop },
          { id: 'wave', label: tx('浪停哪'), icon: Spiral },
          { id: 'brush', label: tx('毛细胞'), icon: Fingerprint },
          { id: 'noise', label: tx('别太响'), icon: SpeakerHigh },
        ]}
      />
    </WorldStage>
  )
}
