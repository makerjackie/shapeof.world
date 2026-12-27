import {
  ArrowCounterClockwise, Cube, CubeTransparent, Hospital as HospitalIcon, Info, MapPin,
  EyeSlash, Scan, SlidersHorizontal, SpeakerHigh, SpeakerSlash, TestTube, Truck,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tabs, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Ruler, Slice, Waiting, type Update } from './Controls'
import { CaseTimeline } from './CaseTimeline'
import type { PickedWait } from './case-clock'
import { Scene } from './Scene'
import { useHospitalSound } from './sound'
import {
  advance, automatic, chapters, durations, exhibits, home, inCarrier, inspectWait, isExperiment, publish, restore, sequence,
  smooth, wide, workload, type Chapter, type Exhibit, type Stop, type Story,
} from './model'
import { captions, notes } from './content'
import { visibleLightCount, lightCount } from './operating'
import './styles/hospital.css'

type Demo = { at: number; start: Story; duration: number }
const key = 'hospital'
const stageNames: Record<Stop, string> = {
  hospital: '', identity: '01 · 采血台', fork: '02 · 分头走', lab: '03 · 检验科', report: '04 · 诊室',
  timeline: 'A17 · 回看',
  ct: '05 · 影像科', projections: '06 · 从投影到断层', stack: '07 · 三维重建',
  pharmacy: '08 · 药房', supply: '09 · 物资配送', ward: '10 · 病房', theatre: '11 · 手术室',
  load: '12 · 来院人数', capacity: '13 · 设备占用', network: '14 · 全院',
}
const onArrival: Partial<Record<Stop, Exhibit[]>> = {
  identity: ['tube', 'order'], lab: ['read', 'test', 'release'],
  report: ['data'], ct: ['source', 'receiver', 'bed'], projections: ['beam'], stack: ['anatomy'],
  pharmacy: ['dispenser', 'check'], supply: ['robot', 'lift'], ward: ['vitals', 'pump'],
  theatre: ['light', 'air'], load: ['limits'], capacity: ['limits'],
}

function availableParts(s: Story): Exhibit[] {
  if (s.step === 'fork') return [inCarrier(s.p) ? 'carrier' : 'tube', 'order']
  return onArrival[s.step] ?? []
}

function Hospital({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const reduced = useWorldReducedMotion()
  const [initial] = useState(() => {
    const model = restore(incoming)
    if (reduced) model.running = false
    if (model.exhibit && !availableParts(model).includes(model.exhibit)) model.exhibit = ''
    return model
  })
  const { sound, toggle, audio } = useHospitalSound()
  const story = useRef(initial)
  const [state, setState] = useState(initial)
  const [markers, setMarkers] = useState(!wide(initial.step))
  const elapsed = useRef(0)
  const demo = useRef<Demo | null>(null)
  const wasPlaying = useRef(false)
  const beforeInspection = useRef({ ...home })
  const { step, exhibit } = state
  const current = captions[step]
  const showResult = state.demonstrated && (step !== 'theatre' || visibleLightCount(state.p) < lightCount)
  const told = tx(showResult && current.after ? current.after : current.text)
  const storyText = () => {
    if (!isExperiment(step) || !state.demonstrated) return told
    const figures = workload(state.arrivals, state.booked)
    return told.replace(/\{(samples|throughput|scans|minutes|available)\}/g,
      (_, key: keyof typeof figures) => String(Math.round(figures[key])))
  }
  const stations = availableParts(state)
  const selected = stations.indexOf(exhibit as Exhibit)
  const busy = isExperiment(step)
  const timeline = step === 'timeline'
  const opening = step === 'hospital'
  const publishNow = (s: Story) => { story.current = s; setState(s); elapsed.current = 0 }
  const update: Update = patch => {
    if ('p' in patch || 'arrivals' in patch || 'booked' in patch) demo.current = null
    if (patch.running === false) audio.interrupt()
    publishNow({ ...story.current, ...patch })
  }
  const go = (next: Stop) => {
    const s = advance(story.current, next, !!demo.current)
    demo.current = null
    wasPlaying.current = false
    beforeInspection.current = { ...home }
    if (reduced) s.running = false
    publishNow(s)
    setMarkers(!wide(next))
    audio.interrupt()
    audio.cue('click')
  }
  const reset = () => go(story.current.step)
  const inspect = (pick: PickedWait, arrivals?: number) => {
    demo.current = null
    audio.interrupt()
    const s = inspectWait(story.current, pick, arrivals)
    publishNow(s)
    audio.cue(arrivals !== undefined ? 'switch' : pick === 'line' ? 'barcode' : 'click')
  }
  const show = () => {
    const start = story.current
    if (start.step === 'timeline') {
      inspect('demo', start.arrivals === 48 ? 96 : start.arrivals)
      return
    }
    demo.current = { start, at: 0, duration: automatic[start.step] ?? 1 }
    update({ demonstrated: true, exhibit: '' })
    audio.cue('switch')
  }
  const choose = (item: Stop | Exhibit) => {
    if (sequence.includes(item as Stop)) { go(item as Stop); return }
    if (!exhibits.includes(item as Exhibit)) return
    const s = story.current
    if (!s.exhibit) {
      wasPlaying.current = s.running
      beforeInspection.current = s.camera
    }
    update({ exhibit: item as Exhibit, running: false, camera: { ...home } })
    audio.cue('click')
  }
  const close = () => {
    update({ exhibit: '', running: wasPlaying.current && story.current.p < 1, camera: beforeInspection.current })
    wasPlaying.current = false
  }
  useEffect(() => {
    if (!exhibit && !state.pick) return
    const keydown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Let the shell close its own menus, dialog or picture-only mode first.
      if (document.querySelector('dialog[open], .experience-page[data-panel-open="true"], .experience-page[data-overlays-hidden="true"]')) return
      e.preventDefault()
      if (timeline) inspect('')
      else close()
    }
    document.addEventListener('keydown', keydown)
    return () => document.removeEventListener('keydown', keydown)
  }, [exhibit, state.pick])
  useEffect(() => {
    if (reduced) update({ running: false })
  }, [reduced])

  function tick(dt: number, still: boolean) {
    let s = story.current
    const play = demo.current
    if (s.exhibit || dt <= 0) return s
    const seconds = durations[s.step]
    if (play) {
      play.at += dt
      const fraction = still ? 1 : Math.min(play.at / play.duration, 1)
      const v = smooth(0, 1, fraction)
      const a = play.start
      if (s.step === 'load') {
        s = { ...s, arrivals: Math.round((a.arrivals + (96 - a.arrivals) * v) / 6) * 6 }
      } else if (s.step === 'capacity') {
        s = { ...s, booked: Math.round((a.booked + ((a.booked >= 45 ? 0 : 55) - a.booked) * v) / 5) * 5 }
      } else if (s.step === 'theatre') {
        s = { ...s, p: a.p + (.68 - a.p) * v }
      } else {
        s = { ...s, p: a.p + (1 - a.p) * (s.step === 'projections' ? v ** 2 : v) }
      }
      if (fraction === 1) demo.current = null
    } else if (seconds && s.running) {
      const p = Math.min(1, s.p + dt / seconds)
      s = { ...s, p, running: p < 1 }
    } else return s
    story.current = s
    elapsed.current += dt
    if (elapsed.current >= .052 || (!demo.current && !s.running)) publishNow(s)
    return s
  }
  useShareableState({ state: publish(state), summary: [
    tx(current.title), state.step === 'identity' ? 'A17' : timeline ? state.arrivals + ' ' + tx('人/时') : '',
  ].filter(Boolean).join(' · ') })
  const steps: Step<Chapter>[] = sequence.map(id => ({
    id, title: tx(captions[id].title), chapter: chapters[id], enter: () => go(id),
    show: automatic[id] || id === 'timeline' ? show : undefined, seconds: id === 'timeline' ? 7 : (durations[id] ?? 6) + 2,
  }))
  const help = tx('拖动旋转 · 双指或滚轮缩放')
  const toggleCut = () => {
    audio.cue('door')
    update({ cut: state.cut > .5 ? 0 : 1 })
  }
  const cutIcon = state.cut > .5 ? Cube : CubeTransparent
  const cutLabel = tx(state.cut > .5 ? '合上外墙' : '剖开医院')
  return (
    <WorldStage id={key} label={tx('把一座医院变透明')} controls={controls} shade="side">
      <div className="hospital-stage" data-stop={step} data-busy={busy || undefined} data-story={!!durations[step] || undefined}>
        <Scene tick={tick} audio={audio} onView={camera => update({ camera })} onPick={choose}
          onReset={reset} onStage={markers} label={tx(current.title)} />
        <WorldTitle key={step} className="hospital-title" opening={opening}
          kicker={!opening ? tx(stageNames[step]) : undefined}
          title={tx(current.title)} text={storyText()} more={busy ? <Waiting state={state} /> : undefined}>
          {opening || step === 'report' || step === 'load' ? (
            <Action outline icon={TestTube} onClick={() => go('timeline')}>{tx('回看 A17')}</Action>
          ) : wide(step) ? (
            <Action outline icon={cutIcon} onClick={toggleCut}>{cutLabel}</Action>
          ) : busy ? (
            <Action outline icon={Info} onClick={() => choose('limits')}>{tx('模型说明')}</Action>
          ) : step === 'fork' ? (
            <Tabs label={tx('跟随对象')} value={state.focus} tabs={[
              { id: 'both', label: tx('两条路') }, { id: 'person', label: tx('跟患者') }, { id: 'pod', label: tx('跟样本') },
            ]} onChange={focus => { update({ focus, camera: { ...home } }); audio.cue('switch') }} />
          ) : step === 'lab' || step === 'ct' || step === 'ward' || step === 'theatre' || step === 'identity' || step === 'pharmacy' || step === 'supply' ? (
            <Action outline icon={Info} onClick={() => choose(stations[0])}>{tx(step === 'identity' ? '看编号' : '查看设备')}</Action>
          ) : null}
        </WorldTitle>

        {timeline && <CaseTimeline state={state} inspect={inspect} update={update} />}
        {!exhibit && !timeline && <Ruler state={state} update={update} />}
        {!exhibit && step === 'stack' && <Slice state={state} update={update} />}
        {exhibit && (
          <Card kicker={tx(stageNames[step])} title={tx(notes[exhibit].title)} closeLabel={tx('关闭')}
            onClose={close} previousLabel={tx('上一个部件')} nextLabel={tx('下一个部件')}
            onPrevious={stations.length > 1 ? () => choose(stations[(selected + stations.length - 1) % stations.length]) : undefined}
            onNext={stations.length > 1 ? () => choose(stations[(selected + 1) % stations.length]) : undefined}>
            <p>{tx(notes[exhibit].text)}</p>
          </Card>
        )}
        {!exhibit && (
          <Tools>
            {opening && <Tool icon={cutIcon} label={cutLabel} onClick={toggleCut} />}
            {busy && <Tool icon={Info} label={tx('模型说明')} onClick={() => choose('limits')} />}
            {!busy && !timeline && <Tool icon={markers ? MapPin : EyeSlash} pressed={markers}
              label={tx(markers ? '隐藏探索点' : '显示探索点')} onClick={() => setMarkers(!markers)} />}
            <Tool icon={sound ? SpeakerHigh : SpeakerSlash} pressed={sound} label={tx(sound ? '关闭音效' : '打开音效')} onClick={toggle} />
            <Tool icon={ArrowCounterClockwise} label={tx(timeline ? '同条件再试' : '复原这一步')} onClick={reset} />
          </Tools>
        )}
        {(opening || step === 'ct') && <Hint>{help}</Hint>}
        <StepBar world={key} label={tx('探索医院')} now={step} shown={state.demonstrated} steps={steps}
          chapters={[
            { id: 'enter', label: tx('全院'), icon: HospitalIcon },
            { id: 'sample', label: tx('追样本'), icon: TestTube },
            { id: 'imaging', label: tx('进 CT'), icon: Scan },
            { id: 'supply', label: tx('去病房'), icon: Truck },
            { id: 'manage', label: tx('调客流'), icon: SlidersHorizontal },
          ]} />
      </div>
    </WorldStage>
  )
}
export { Hospital as worldRenderer }
