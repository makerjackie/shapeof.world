import { ArrowRight, ArrowSquareOut, Compass, Eye, Images, Rocket, SpeakerHigh, SpeakerSlash, VideoCamera, X } from '@phosphor-icons/react'
import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as T from 'three'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useRegisterExperienceCapabilities } from '~/components/experiences/ExperienceCapabilities'
import { Action, Card, Hint, Tabs, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { AU_KM } from '../scale-model'
import { bodyPosition, craftPosition, validateEphemeris, YEAR, type Ephemeris } from './ephemeris'
import { chapterStart, makeJourney, sampleJourney } from './journey'
import { PHOTOS, type VoyagerPhoto } from './photos'
import { VoyagerScore } from './score'
import { VoyagerScene, type CameraMode } from './VoyagerScene'

const DATA_URLS = { 1: '/assets/solar-system/voyager/voyager-1.json', 2: '/assets/solar-system/voyager/voyager-2.json' } as const
type Mission = 1 | 2
type Props = { mission: Mission; controls: ExperienceControls; onMission: (mission: Mission) => void }
const CAMERAS: readonly { id: CameraMode; icon: typeof Eye; label: string }[] = [
  { id: 'cinema', icon: VideoCamera, label: '跟着飞' }, { id: 'observer', icon: Eye, label: '从飞船看出去' }, { id: 'ship', icon: Rocket, label: '看看飞船' },
]

function Photo({ photo, onClose }: { photo: VoyagerPhoto; onClose: () => void }) {
  const tx = useExperienceI18n(), ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() }, [])
  return (
    <dialog ref={ref} className="vg-photo" onCancel={onClose} onClose={onClose} aria-label={tx(photo.title)}>
      <button type="button" autoFocus className="wk-round" aria-label={tx('关闭照片')} onClick={onClose}><X aria-hidden="true" /></button>
      <img src={`/assets/solar-system/voyager/${photo.file}`} alt={tx(photo.title)} />
      <div><h2>{tx(photo.title)}</h2><time>{photo.date}</time><p>{tx(photo.caption)}</p>
        <a href={photo.source} target="_blank" rel="noreferrer">{tx('查看原始资料')} <ArrowSquareOut aria-hidden="true" /></a><small>{photo.credit}</small></div>
    </dialog>
  )
}

const tabs = (tx: (s: string) => string) => [{ id: '1' as const, label: tx('旅行者 1 号') }, { id: '2' as const, label: tx('旅行者 2 号') }]

function Flight({ data, controls, onMission }: { data: Ephemeris; controls: ExperienceControls; onMission: Props['onMission'] }) {
  const tx = useExperienceI18n(), journey = useMemo(() => makeJourney(data), [data]), elapsed = useRef(0)
  const [position, setPosition] = useState(0), [playing, setPlaying] = useState(true), [cameraMode, setCameraMode] = useState<CameraMode>('cinema')
  const [music, setMusic] = useState(false), [open, setOpen] = useState(false)
  const [still, setStill] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches), score = useRef<VoyagerScore | null>(null)
  const sample = sampleJourney(journey, position), { chapter } = sample, photo = chapter.photo ? PHOTOS[chapter.photo] : null, last = sample.index === journey.chapters.length - 1
  useRegisterExperienceCapabilities('solar-system-voyager', { hasWorldAudio: true, hasFreeControls: true, supportsImmersive: true })
  useEffect(() => { score.current = new VoyagerScore(); return () => score.current?.dispose() }, [])
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)'), change = () => { setStill(query.matches); if (query.matches) setPlaying(false) }
    change(); query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    let frame = 0, previous = performance.now(), shown = 0
    const tick = (now: number) => {
      const active = playing && !document.hidden && !isWorldPaused()
      if (active) elapsed.current = Math.min(journey.duration, elapsed.current + Math.min((now - previous) / 1000, .06))
      previous = now
      const s = sampleJourney(journey, elapsed.current)
      score.current?.update(elapsed.current, s.index, active && music && !isWorldAudioMuted(), !!s.chapter.future)
      if (now - shown > 80) { setPosition(elapsed.current); shown = now }
      if (elapsed.current >= journey.duration && playing) setPlaying(false)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); score.current?.stop() }
  }, [journey, playing, music])
  const seek = useCallback((p: number) => { elapsed.current = Math.max(0, Math.min(journey.duration, p)); setPosition(elapsed.current); score.current?.stop(); controls.registerInteraction() }, [journey, controls])
  const craft = craftPosition(data, sample.time), sun = Math.hypot(...craft) / AU_KM, earth = bodyPosition(data, 'earth', Math.min(data.end, sample.time))
  const delay = Math.hypot(...craft.map((n, i) => n - earth[i])) / 299792.458 / 3600
  const when = chapter.future ? `${tx('再过')} ${Math.round((sample.time - data.end) / YEAR).toLocaleString('en-US')} ${tx('年')}` : new Date(sample.time * 1000).toISOString().slice(0, 10)
  const sound = async () => {
    controls.registerInteraction()
    if (music) { setMusic(false); score.current?.stop(); return }
    try { await score.current?.enable(); setMusic(true) } catch { setMusic(false) }
  }
  const next = () => { if (last) onMission(data.mission === 1 ? 2 : 1); else { seek(chapterStart(journey, sample.index + 1) + .001); setCameraMode('cinema'); setPlaying(!still) } }
  return (
    <>
      <div className="vg-canvas" data-voyager={data.mission}>
        <Canvas camera={{ position: [0, .003, .004], fov: 46, near: 1e-10, far: 10000 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => { gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1 }}>
          <VoyagerScene data={data} journey={journey} elapsed={elapsed} cameraMode={cameraMode} reducedMotion={still} onFree={() => { setCameraMode('free'); controls.registerInteraction() }} />
        </Canvas>
      </div>
      <Tabs label={tx('选择看法')} value={data.mission === 1 ? '1' : '2'} onChange={id => onMission(id === '1' ? 1 : 2)} tabs={tabs(tx)} />
      <WorldTitle kicker={`${sample.index + 1} / ${journey.chapters.length} · ${when}`} title={tx(chapter.title)} text={tx(chapter.text)}>
        <Action primary icon={ArrowRight} onClick={next}>{tx(last ? data.mission === 1 ? '再看 2 号' : '再看 1 号' : '下一段')}</Action>
        {photo && <Action icon={Images} onClick={() => { setPlaying(false); setOpen(true); controls.registerInteraction() }}>{tx('看当年的照片')}</Action>}
      </WorldTitle>
      <Card kicker={tx(chapter.future ? '未来外推，非精确预报' : 'NASA 存档轨道')} title={`${tx('离太阳')} ${sun.toLocaleString('en-US', { maximumFractionDigits: sun < 100 ? 1 : 0 })} ${tx('倍地日距离')}`}>
        {!chapter.future && <p>{delay < .1 ? tx('信号几分钟之内就能到地球。') : `${tx('信号传回地球要')} ${delay.toFixed(1)} ${tx('小时')}${tx('。')}`}</p>}
        <p>{tx(chapter.detail)}</p>
      </Card>
      <Transport label={tx('时间')} value={position} max={journey.duration} step={.05} playing={playing} playLabel={tx(playing ? '暂停' : '播放')} readout={`${clock(position)} / ${clock(journey.duration)}`}
        onPlay={() => { if (position >= journey.duration) seek(0); setPlaying(p => !p); controls.registerInteraction() }} onChange={seek} />
      <Hint>{tx('光点和名字是标记，不代表大小')}</Hint>
      <Tools>
        {CAMERAS.map(({ id, icon, label }) => <Tool key={id} icon={icon} label={tx(label)} pressed={cameraMode === id} onClick={() => { setCameraMode(id); controls.registerInteraction() }} />)}
        <Tool icon={music ? SpeakerHigh : SpeakerSlash} label={tx('配乐')} pressed={music} onClick={() => void sound()} />
      </Tools>
      {open && photo && <Photo photo={photo} onClose={() => setOpen(false)} />}
    </>
  )
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function VoyagerJourney({ mission, controls, onMission }: Props) {
  const tx = useExperienceI18n(), [data, setData] = useState<Ephemeris | null>(null), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const stop = new AbortController()
    setData(null); setFailed(false)
    fetch(DATA_URLS[mission], { signal: stop.signal }).then(r => { if (!r.ok) throw new Error('Ephemeris unavailable'); return r.json() })
      .then(d => { if (!stop.signal.aborted) setData(validateEphemeris(d, mission)) }).catch(() => { if (!stop.signal.aborted) setFailed(true) })
    return () => stop.abort()
  }, [mission, attempt])
  if (data) return <Flight key={mission} data={data} controls={controls} onMission={onMission} />
  return (
    <>
      <Tabs label={tx('选择看法')} value={mission === 1 ? '1' : '2'} onChange={id => onMission(id === '1' ? 1 : 2)} tabs={tabs(tx)} />
      <WorldTitle title={tx(failed ? '航程数据暂时无法载入' : '正在准备航程')}>
        {failed && <Action primary icon={Compass} onClick={() => setAttempt(n => n + 1)}>{tx('重试')}</Action>}
      </WorldTitle>
    </>
  )
}
