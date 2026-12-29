import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Ear as Pinna, Microphone, MusicNote, Spiral, Stop, Waveform } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, WorldStage, WorldTitle, StepBar, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { assetUrl } from '~/lib/asset-host'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { clamp, ease, frequency, HIGH, LOW, mix, place } from './model'
import { Expedition, VIEWS, type View } from './scene'
import { Sound } from './sound'
import { CHORD, slow } from './wave'
import './styles/ear.css'

type Chapter = 'entry' | 'drum' | 'wave'
const stops = [...VIEWS, 'chord', 'phrase'] as const
type StopId = (typeof stops)[number]
const path = (step: StopId): View => (step === 'chord' || step === 'phrase' ? 'wave' : step)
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
  const [tried, setTried] = useState(false),
    [mic, setMic] = useState<Mic>('off')
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(step === 'phrase')
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<Expedition | null>(null)
  const sound = useRef<Sound | null>(null),
    timer = useRef(0),
    drag = useRef(-1)
  const scrub = useRef({ id: -1, x: 0, mm: 0 })
  const sweeping = useRef(false)
  const view = path(step)
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  useShareableState({ state: { step, ...(step === 'wave' || step === 'canal' || step === 'drum' ? { hz } : {}) } })
  const stop = useCallback(() => {
    cancelAnimationFrame(timer.current)
    sweeping.current = false
    sound.current?.stopMic()
    sound.current?.hush()
    scene.current?.level(1)
    setMic('off')
    setPlaying(false)
  }, [])
  useEffect(() => {
    const audio = (sound.current = new Sound())
    audio.silence(getSiteBgmController().isMuted())
    try {
      scene.current = new Expedition(
        canvas.current!,
        { view, hz, calm },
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
    const leave = subscribeWorldPlayback({ onPause: stop })
    return () => {
      leave()
      document.removeEventListener('visibilitychange', inactive)
      cancelAnimationFrame(timer.current)
      audio.dispose()
      scene.current?.dispose()
      scene.current = null
      sound.current = null
    }
  }, [stop])
  useEffect(() => sound.current?.silence(muted), [muted])
  useEffect(() => {
    if (!sweeping.current) scene.current?.set({ view, hz, calm })
  }, [view, hz, calm])
  useEffect(() => {
    if (!ready) return
    if (step === 'chord') scene.current?.notes(CHORD, true)
    if (step === 'phrase') phrase()
    return () => cancelAnimationFrame(timer.current)
  }, [ready, step])

  const enter = (next: StopId) => {
    stop()
    setStep(next)
    setTried(false)
    drag.current = -1
    // Carry the last pitch, including a hum, across the eardrum. Never replay microphone samples.
    const sameTone = next === 'coil' || (next === 'drum' && step === 'canal')
    const f = sameTone ? hz : next === 'wave' ? WAVE_HZ : next === 'drum' && hz >= 750 ? 1000 : 500
    setHz(f)
    if (next === 'chord') {
      sound.current?.play(CHORD, 2.6)
      scene.current?.notes(CHORD, true)
    } else if (next === 'canal' || next === 'drum' || next === 'wave') {
      sound.current?.play([f], next === 'wave' ? 3.45 : 1.7)
    } else if (next === 'phrase') {
      if (step === next) phrase()
      else setPlaying(true)
    }
  }
  function phrase() {
    setPlaying(true)
    const start = performance.now()
    let cursor = 0
    const tick = (t: number) => {
      const seconds = (t - start) / 1000
      if (cursor < notes.length && seconds >= notes[cursor][0]) {
        const [at, ...tones] = notes[cursor++]
        const duration = (notes[cursor]?.[0] ?? 7.6) - at
        sound.current?.play(tones, duration * 0.74)
        scene.current?.notes(tones, true)
      }
      if (seconds < 7.8) timer.current = requestAnimationFrame(tick)
      else {
        scene.current?.notes([], false)
        setPlaying(false)
      }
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
    scene.current?.glide(note)
    setHz(note)
    sound.current?.play([note], 0.32, true)
    setTried(true)
  }
  const compare = () => {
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

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (step !== 'wave' || drag.current !== e.pointerId) return
    const box = e.currentTarget.getBoundingClientRect()
    const note = scene.current?.pitch(e.clientX - box.left, e.clientY - box.top)
    if (note !== undefined) pick(note)
  }
  function press(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || e.button !== 0) return
    if (step === 'wave') {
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
    { id: 'coil', chapter: 'wave', title: tx('耳蜗里藏着一条长带'), enter: () => enter('coil') },
    { id: 'wave', chapter: 'wave', title: tx('浪停在哪儿？'), enter: () => enter('wave'), show: compare },
    { id: 'chord', chapter: 'wave', title: tx('三个音，三处浪'), enter: () => enter('chord') },
    { id: 'phrase', chapter: 'wave', title: tx('旋律走过耳蜗'), enter: () => enter('phrase'), seconds: 9 },
  ]
  const text = {
    ear: tx('点一下耳朵，跟着声音走进去。'),
    canal:
      mic === 'fallback'
        ? tx('没听到哼声，先用内置的声音试试。')
        : mic === 'listening'
          ? tx('轻轻哼一声，看看空气怎么动。')
          : tx('空气只在原处来回动，挤压却一路传向鼓膜。'),
    drum: tx('刚能听见时，鼓膜的位移约为 1 皮米，比一个氢原子还小。'),
    coil: tx('振动穿过中耳，传进耳蜗的液体。里面这条基底膜，展开约有 35 毫米。'),
    wave: tried ? tx('高音在入口附近最强，低音要走得更深。') : tx('拖动浪尖，哪个音能走得更远？'),
    chord: tx('和弦里的每个音，都有一处振动最强的地方。'),
    phrase: tx('音符一变，亮起来的地方也跟着变。'),
  }[step]
  const note = {
    ear: tx('戴耳机请先调低音量'),
    canal: tx('金点示意疏密 · 波长缩至 1/100 · 慢放 400 倍'),
    drum: tx('透光示意 · 位移放大 5 亿倍 · 慢放 500 倍'),
    coil: tx('剖开示意 · 金色是基底膜'),
    wave: tx('金色示振幅 · 膜宽放大 8 倍 · 峰值缩放至 2 毫米 · 慢放 {n} 倍').replace('{n}', String(slow(hz))),
    chord: tx('每个音的峰值调到 2 毫米 · 膜宽放大 8 倍 · 慢放 800 倍'),
    phrase: tx('峰值调到 2 毫米 · 膜宽放大 8 倍 · 振动慢放 800 倍'),
  }[step]
  const pieces = note.split(' · ')
  const split = pieces.length === 4 ? 2 : 1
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
      <div className="ear-stage" data-view={view} data-ready={ready}>
        {!ready && (
          <picture>
            <source media="(max-aspect-ratio: 9/10)" srcSet={assetUrl('/assets/posters/mobile/ear.webp')} />
            <img alt="" src={assetUrl('/assets/posters/ear.webp')} />
          </picture>
        )}
        <canvas
          ref={canvas}
          onPointerDown={press}
          onPointerMove={move}
          onLostPointerCapture={() => {
            drag.current = -1
          }}
        />
      </div>
      <WorldTitle
        key={step}
        title={title}
        opening={step === 'ear'}
        text={failed ? tx('无法显示三维画面。') : text}
        more={
          step === 'wave' || step === 'canal' || step === 'drum' ? (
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
      <p className="ear-note" data-experience-overlay="true">
        {pieces.length < 3 ? (
          note
        ) : (
          <>
            <span>{pieces.slice(0, split).join(' · ')}</span>
            <span>{pieces.slice(split).join(' · ')}</span>
          </>
        )}
      </p>
      <StepBar
        world="ear"
        label={tx('声音经过的地方')}
        now={step}
        shown={tried}
        steps={steps}
        chapters={[
          { id: 'entry', label: tx('进洞口'), icon: Pinna },
          { id: 'drum', label: tx('打鼓'), icon: Waveform },
          { id: 'wave', label: tx('浪停在哪'), icon: Spiral },
        ]}
      />
    </WorldStage>
  )
}
