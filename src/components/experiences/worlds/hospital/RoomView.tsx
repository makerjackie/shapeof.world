import { ArrowCounterClockwise, ArrowLeft, Info, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { Action, Card, Tool, Tools, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Ruler, Slice, type Update } from './Controls'
import { captions, notes } from './content'
import { automatic, durations, home, parts, smooth, type Exhibit, type Story } from './model'
import { lightCount, visibleLightCount } from './operating'
import { Scene } from './Scene'
import type { HospitalSound } from './sound'
import type { RoomStop } from './stops'

const names: Record<RoomStop, string> = { lab: '检验科', ct: 'CT 室', projections: 'CT 室 · 从投影到断层', stack: 'CT 室 · 三维重建', pharmacy: '药房', ward: '病房', theatre: '手术室' }
type Props = {
  story: Story
  setStory: (s: Story) => void
  audio: HospitalSound
  sound: boolean
  toggle: () => void
  /** Hands the "show me" button of this room to the bar below. */
  bindShow: (show: () => void) => void
  back: () => void
  reset: () => void
}

/** Behind a door: one machine, close up, with its own control. */
export default function RoomView({ story: state, setStory, audio, sound, toggle, bindShow, back, reset }: Props) {
  const tx = useExperienceI18n(), reduced = useWorldReducedMotion(), { step, exhibit } = state
  const live = useRef(state), elapsed = useRef(0), demo = useRef<{ at: number; from: number; seconds: number } | null>(null)
  const resume = useRef(false), before = useRef({ ...home }), stamp = useRef(state.revision)
  if (stamp.current !== state.revision) { stamp.current = state.revision; live.current = state; demo.current = null; resume.current = false; before.current = { ...home } }
  const publish = (s: Story) => { live.current = s; elapsed.current = 0; setStory(s) }
  const update: Update = patch => {
    if ('p' in patch) demo.current = null
    if (patch.running === false) audio.interrupt()
    publish({ ...live.current, ...patch })
  }
  bindShow(() => {
    demo.current = { at: 0, from: live.current.p, seconds: automatic[step] ?? 1 }
    publish({ ...live.current, demonstrated: true, exhibit: '' }); audio.cue('switch')
  })
  function choose(item: Exhibit) {
    const s = live.current
    if (!s.exhibit) { resume.current = s.running; before.current = s.camera }
    update({ exhibit: item, running: false, camera: { ...home } }); audio.cue('click')
  }
  function close() {
    update({ exhibit: '', running: resume.current && live.current.p < 1, camera: before.current }); resume.current = false
  }
  useEffect(() => { if (reduced) update({ running: false }) }, [reduced])
  useEffect(() => {
    if (!exhibit) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .experience-page[data-panel-open="true"], .experience-page[data-overlays-hidden="true"]')) return
      e.preventDefault(); close()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [exhibit])
  function tick(dt: number, still: boolean) {
    let s = live.current
    const play = demo.current, seconds = durations[s.step]
    if (s.exhibit || dt <= 0) return s
    if (play) {
      play.at += dt
      const k = still ? 1 : Math.min(1, play.at / play.seconds), v = smooth(0, 1, k), to = s.step === 'theatre' ? .68 : 1
      s = { ...s, p: play.from + (to - play.from) * (s.step === 'projections' ? v * v : v) }
      if (k === 1) demo.current = null
    } else if (seconds && s.running) {
      const p = Math.min(1, s.p + dt / seconds); s = { ...s, p, running: p < 1 }
    } else return s
    live.current = s; elapsed.current += dt
    if (elapsed.current >= .052 || (!demo.current && !s.running)) publish(s)
    return s
  }
  const words = captions[step], list = parts[step], at = list.indexOf(exhibit as Exhibit)
  const told = state.demonstrated && words.after && (step !== 'theatre' || visibleLightCount(state.p) < lightCount) ? words.after : words.text
  return (
    <>
      <Scene tick={tick} audio={audio} onView={camera => update({ camera })} onPick={choose} onReset={reset} onStage label={tx(words.title)} />
      <WorldTitle key={step} className="hospital-title" kicker={tx(names[step])} title={tx(words.title)} text={tx(told)}>
        <Action outline icon={ArrowLeft} onClick={back}>{tx('回到医院')}</Action>
      </WorldTitle>
      {!exhibit && <Ruler state={state} update={update} />}
      {!exhibit && step === 'stack' && <Slice state={state} update={update} />}
      {exhibit && (
        <Card kicker={tx(names[step])} title={tx(notes[exhibit].title)} closeLabel={tx('关闭')} onClose={close}
          previousLabel={tx('上一个部件')} nextLabel={tx('下一个部件')}
          onPrevious={list.length > 1 ? () => choose(list[(at + list.length - 1) % list.length]) : undefined}
          onNext={list.length > 1 ? () => choose(list[(at + 1) % list.length]) : undefined}>
          <p>{tx(notes[exhibit].text)}</p>
        </Card>
      )}
      {!exhibit && (
        <Tools>
          <Tool icon={Info} label={tx('查看设备')} onClick={() => choose(list[0])} />
          <Tool icon={ArrowCounterClockwise} label={tx('复原这一步')} onClick={reset} />
          <Tool icon={sound ? SpeakerHigh : SpeakerSlash} pressed={sound} label={tx(sound ? '关闭音效' : '打开音效')} onClick={toggle} />
        </Tools>
      )}
    </>
  )
}
