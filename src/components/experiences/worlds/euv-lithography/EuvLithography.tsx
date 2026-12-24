import { useEffect, useRef, useState } from 'react'
import { Crosshair, Drop, MagnifyingGlassPlus, Path, Pause, Play, Sun } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, ModeBar, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { LightPanel } from './LightPanel'
import { pairs } from './litho'
import { places, type Control, type PlaceId, type Reading } from './places'
import { PrintPanel } from './PrintPanel'
import { SizePanel } from './SizePanel'
import { Stage } from './Stage'
import { TinPanel } from './TinPanel'
import { useStage } from './useStage'
import './styles/euv-lithography.css'

const modes = ['slow', 'play', 'fast'] as const, fillings = ['vacuum', 'air', 'glass'] as const, machines = ['duv', 'low', 'high'] as const, patterns = ['lines', 'circuit', 'own'] as const
const createControl = (place: PlaceId): Control => ({ place, opening: true, paused: false, later: null, tin: null, light: null, print: null, size: null, turn() {}, zoom() {}, tap() {}, draw: () => false, still() {} })

export function EuvLithography({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  // A shared link opens where the sender was.
  const [from] = useState(() => ({
    place: readOption(incoming, 'place', ['', ...places] as const, ''), mode: readOption(incoming, 'mode', modes, 'slow'), at: readNumber(incoming, 'at', -1, { min: -1, max: 20 }), filling: readOption(incoming, 'filling', fillings, 'vacuum'),
    machine: readOption(incoming, 'machine', machines, 'low'), pattern: readOption(incoming, 'pattern', patterns, 'lines'), count: readNumber(incoming, 'count', 12, { min: pairs.least, max: pairs.most }),
  }))
  const control = useRef<Control>(null!); control.current ??= createControl(from.place || 'tin')
  const stage = useRef<HTMLDivElement>(null)
  const [opening, setOpening] = useState(!from.place), [place, setPlace] = useState<PlaceId>(from.place || 'tin'), [reading, setReading] = useState<Reading | null>(null), [paused, setPaused] = useState(false)
  useStage(stage, control)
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

  const go = (id: PlaceId) => {
    if (id === 'light' && place === 'light' && !opening) control.current.light?.overview()
    setOpening(false); setPlace(id); control.current.place = id
  }
  const shoot = () => { setOpening(false); control.current.later = () => control.current.tin?.enterMode('play') }
  const hold = () => { control.current.paused = !paused; setPaused(!paused) }

  return (
    <WorldStage id="euv-lithography" label={tx('比病毒还细的线，怎么画？')} controls={controls} shade={opening ? 'side' : 'ends'}>
      <div ref={stage} className="euv-stage" data-hand={live === 'tin' && tin?.mode === 'play' ? 'shoot' : live === 'print' && print?.pattern === 'own' ? 'draw' : undefined}><Stage control={control} onRead={setReading} /></div>

      {opening && <WorldTitle opening title={tx('比病毒还细的线，怎么画？')} text={tx('用光晒上去。要得到这种光，得用激光在半空打中一滴熔化的锡，还要打两次。')}><Action primary icon={Crosshair} onClick={shoot}>{tx('我来打')}</Action></WorldTitle>}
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
      {opening && <button type="button" className="wk-round euv-hold" aria-label={paused ? tx('继续') : tx('定格')} title={paused ? tx('继续') : tx('定格')} data-experience-overlay="true" onClick={hold}>{paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}</button>}
    </WorldStage>
  )
}
