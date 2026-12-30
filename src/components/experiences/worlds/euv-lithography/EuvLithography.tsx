import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { useEffect, useRef, useState } from 'react'
import { Drop, MagnifyingGlassMinus, MagnifyingGlassPlus, Path, Pause, Play, Sun } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { usePausedAudio, Action, ModeBar, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { LightPanel } from './LightPanel'
import { hairWidths } from './model'
import type { Control, PlaceId, Reading } from './places'
import { PrintPanel } from './PrintPanel'
import { SizePanel } from './SizePanel'
import { type Intro, Stage } from './Stage'
import { TinPanel } from './TinPanel'
import { useStage } from './useStage'
import { readVisit } from './visit'
import './styles/euv-lithography.css'

const createControl = (place: PlaceId): Control => ({ place, later: null, tin: null, light: null, print: null, size: null, turn() {}, zoom() {}, tap() {}, draw: () => false, still() {} })

export function EuvLithography({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  // A shared link opens where the sender was.
  const [from] = useState(() => readVisit(incoming))
  const control = useRef<Control>(null!); control.current ??= createControl(from.place || 'light')
  const stage = useRef<HTMLDivElement>(null)
  const [intro, setIntro] = useState<Intro>(from.place ? null : 'start'), opening = intro !== null
  usePausedAudio(intro === 'hold')
  const [place, setPlace] = useState<PlaceId>(from.place || 'light'), [reading, setReading] = useState<Reading | null>(null)
  const pull = () => setIntro(old => old === 'pull' ? 'hold' : old && 'pull')
  useStage(stage, control, opening ? pull : undefined)
  // The stage keeps scanning even in the overview. No field counter is shown there.
  const report = (next: Reading) => setReading(prev => prev?.light?.whole && next.light?.whole && prev.light.filling === next.light.filling ? prev : next)
  const { tin, light, print, size } = reading ?? {}, live = place === reading?.place ? place : null
  const two = (x: number) => Math.round(x * 100) / 100
  useShareableState({ state: opening ? {} : { place, ...(live === 'tin' && tin ? { mode: tin.mode, ...(tin.mode === 'slow' ? { at: two(tin.at) } : {}) } : live === 'light' && light && !light.whole ? { at: two(light.at), ...(light.filling === 'vacuum' ? {} : { filling: light.filling }) } : live === 'print' && print ? { machine: print.machine, pattern: print.pattern, count: print.count } : live === 'size' && size ? { at: two(size.at) } : {}) } })

  // What was in the link is handed over as soon as the place is there.
  const handed = useRef(!from.place)
  useEffect(() => {
    if (handed.current || !reading) return
    handed.current = true; const now = control.current
    if (from.place === 'tin' && now.tin) { now.tin.enterMode(from.mode); if (from.mode === 'slow' && from.at >= 0) now.tin.seek(from.at) }
    if (from.place === 'light' && now.light) { now.light.state.filling = from.filling; if (from.at >= 0) now.light.seek(from.at) }
    if (from.place === 'print') now.print?.change({ machine: from.machine, pattern: from.pattern, count: from.count })
    if (from.place === 'size' && from.at >= 0) now.size?.seek(from.at)
  }, [reading, from])

  const sound = useWorldSounds(recordings)
  const cue = useWorldCue()
  const trigger = live === 'tin' ? control.current.tin : undefined
  const stagePlate = live === 'print' ? control.current.print : undefined
  useEffect(() => {
    if (trigger) trigger.onPress = () => {
      // The second pulse is judged synchronously. Use just one feedback cue.
      if (trigger.state.outcome === 'good') return cue('correct')
      haptic('tick', .51)
      sound.play('lock', .96)
    }
    if (stagePlate) stagePlate.onPlate = () => { haptic('tap', .51); sound.play('plate', .9) }
    return () => {
      if (trigger) trigger.onPress = undefined
      if (stagePlate) stagePlate.onPlate = undefined
    }
  }, [trigger, stagePlate, sound, cue])

  const go = (id: PlaceId) => {
    if (id === 'light' && opening) { setIntro('pull'); return }
    if (id === 'light' && place === 'light') control.current.light?.overview()
    setIntro(null); setPlace(id); control.current.place = id
  }

  return (
    <WorldStage id="euv-lithography" label={tx('芯片上的线，有多细？')} controls={controls} shade={opening ? 'side' : 'ends'}>
      <div ref={stage} className="euv-stage" data-place={live ?? undefined} data-hand={opening ? 'pull' : live === 'tin' && tin?.mode === 'play' ? 'shoot' : live === 'print' && print?.pattern === 'own' ? 'draw' : undefined}><Stage control={control} onRead={report} intro={intro} arrive={() => setIntro(null)} /></div>

      {opening && <WorldTitle opening className={intro === 'start' ? '' : 'euv-away'} title={tx('芯片上的线，有多细？')} text={tx('一根头发，约有 {n} 条金线并排那么粗。').replace('{n}', hairWidths.toLocaleString('en-US'))}>
        <Action primary icon={MagnifyingGlassMinus} onClick={pull}>{tx('拉远看光刻机')}</Action>
        <span className="euv-caption">{tx('金线已加粗')}</span>
      </WorldTitle>}
      {!opening && live === 'tin' && tin && control.current.tin && <TinPanel tx={tx} tin={control.current.tin} report={tin} later={job => { control.current.later = job }} />}
      {!opening && live === 'light' && light && control.current.light && <LightPanel tx={tx} light={control.current.light} report={light} />}
      {!opening && live === 'print' && print && control.current.print && <PrintPanel tx={tx} print={control.current.print} report={print} />}
      {!opening && live === 'size' && size && control.current.size && <SizePanel tx={tx} size={control.current.size} report={size} stage={stage} />}

      <ModeBar label={tx('去哪里看')} value={opening ? ('' as PlaceId) : place} onChange={go} modes={[
        { id: 'tin', label: tx('打锡滴'), icon: Drop },
        { id: 'light', label: tx('跟光走'), icon: Path },
        { id: 'print', label: tx('晒图案'), icon: Sun },
        { id: 'size', label: tx('有多细'), icon: MagnifyingGlassPlus },
      ]} />
      {opening && intro !== 'start' && <button type="button" className="wk-round euv-hold" aria-label={intro === 'hold' ? tx('继续') : tx('定格')} title={intro === 'hold' ? tx('继续') : tx('定格')} data-experience-overlay="true" onClick={pull}>{intro === 'hold' ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}</button>}
    </WorldStage>
  )
}
