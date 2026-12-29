import { ArrowSquareOut, Broadcast, Compass, Eye, Images, Info, Rocket, VideoCamera, X } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { BODIES, type BodyId } from '../bodies'
import { Render } from '../Render'
import { AU_KM } from '../scale-model'
import { SIGNAL_TIME } from '../signal'
import { useSoundTool, type useSolarAudio } from '../sound'
import { guided, headline, voyageId, type Trip } from '../tour'
import { bodyPosition, craftPosition, fromEarth, validateEphemeris, YEAR, type Ephemeris } from './ephemeris'
import { makeJourney, sampleJourney, type Chapter } from './journey'
import { PASSAGES } from './passages'
import { PHOTOS, type VoyagerPhoto } from './photos'
import { isLocal, type OrbitPose } from './framing'
import { DETAILS } from './probe'
import { VoyagerScene, type CameraMode, type Markers } from './VoyagerScene'

const DATA_URLS = { 1: '/assets/solar-system/voyager/voyager-1.json', 2: '/assets/solar-system/voyager/voyager-2.json' } as const
type Props = {
  trip: Trip; still: boolean; automatic: boolean; sound: ReturnType<typeof useSolarAudio>
  onExplore: () => void
  onSegment: (segment: number) => void; onMission: (mission: 1 | 2) => void; onInteract: () => void
}
const CAMERAS: readonly { id: CameraMode; icon: typeof Eye; label: string }[] = [
  { id: 'cinema', icon: VideoCamera, label: '跟着飞' }, { id: 'observer', icon: Eye, label: '从飞船看出去' }, { id: 'ship', icon: Rocket, label: '看看飞船' },
]
const clock = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')

function Photo({ photo, chapter, onClose }: { photo: VoyagerPhoto | null; chapter: Chapter; onClose: () => void }) {
  const tx = useExperienceI18n(), ref = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false), [retry, setRetry] = useState(0)
  // A development remount queues a stale close event. Ignore it if the dialog is already open again.
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() }, [])
  const lang = useI18n().locale === 'en' ? 'en' : 'zh'
  const title = tx(photo?.title ?? chapter.title)
  return (
    <dialog ref={ref} className="vg-photo" onCancel={onClose} onClose={e => { if (!e.currentTarget.open) onClose() }} onKeyDown={e => e.stopPropagation()} aria-label={title}>
      <button type="button" autoFocus className="wk-round" aria-label={tx('关闭')} onClick={onClose}><X aria-hidden="true" /></button>
      {photo && (failed
        ? <Action outline onClick={() => { setFailed(false); setRetry(n => n + 1) }}>{tx('重试')}</Action>
        : <img key={retry} src={'/assets/solar-system/voyager/' + photo.file} alt={title} onError={() => setFailed(true)} />)}
      <div><h2>{title}</h2>
        {photo && <><time>{photo.date}</time><p>{lang === 'en' ? photo.captionEn : photo.caption}</p>
          <a href={photo.source} target="_blank" rel="noreferrer">{tx('查看原始资料')} <ArrowSquareOut aria-hidden="true" /></a><small>{photo.credit}</small></>}
        <p>{PASSAGES[chapter.note][lang].detail}</p>
      </div>
    </dialog>
  )
}

function Timeline({ trip, data, still, automatic, sound, onExplore, onSegment, onMission, onInteract }: Props & { data: Ephemeris }) {
  const tx = useExperienceI18n(), speaker = useSoundTool(), journey = useMemo(() => makeJourney(data, trip.date), [data, trip.date])
  const elapsed = useRef(trip.position), [position, setPosition] = useState(trip.position)
  const [playing, setPlaying] = useState(trip.play), [camera, setCamera] = useState<CameraMode>(trip.camera)
  const [detail, setDetail] = useState(trip.detail ?? 0), [pose, setPose] = useState(trip.pose)
  const markers = useRef<Markers>({ sun: null, ship: null })
  const inspect = camera === 'ship', instrument = DETAILS[detail]
  const [open, setOpen] = useState(false), resume = useRef(false)
  const sample = sampleJourney(journey, position), { chapter } = sample, photo = chapter.photo ? PHOTOS[chapter.photo] : null
  const lang = useI18n().locale === 'en' ? 'en' : 'zh'
  const mission = data.mission, other = mission === 1 ? 2 : 1, here = voyageId(mission, sample.index)
  const bound = useRef(trip.stopAt)
  const ending = here === 'v1-present' && position === sample.start + chapter.duration && !!trip.date
  const title = inspect ? tx(instrument.title) : guided(here) && (here !== 'v1-present' || ending) ? headline(here, tx) : tx(chapter.title)
  const closest = sample.start + chapter.duration * .5
  useShareableState({
    summary: tx(mission === 1 ? '旅行者 1 号' : '旅行者 2 号') + ' · ' + title,
    state: { mode: 'voyager', craft: mission, position, camera, ...(trip.date ? { date: trip.date } : {}), ...(inspect ? { detail } : {}), ...(inspect || camera === 'free' ? pose : undefined) },
  })

  useLayoutEffect(() => {
    bound.current = trip.stopAt
    elapsed.current = trip.position
    setPosition(trip.position); setCamera(trip.camera); setDetail(trip.detail ?? 0); setPose(trip.pose); setPlaying(trip.play); setOpen(false)
  }, [trip])
  useEffect(() => {
    if (!inspect || !automatic || still || detail === DETAILS.length - 1 || document.hidden) return
    let timer = 0
    const change = () => {
      window.clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(() => setDetail(n => Math.min(n + 1, DETAILS.length - 1)), 3700)
    }
    change(); document.addEventListener('visibilitychange', change)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', change) }
  }, [detail, automatic, inspect, still])
  useEffect(() => { if (still) setPlaying(false) }, [still])
  useEffect(() => { onSegment(sample.index) }, [sample.index, onSegment])
  useEffect(() => {
    let frame = 0, previous = performance.now(), shown = 0
    const tick = (now: number) => {
      const active = playing && !open && !document.hidden && !isWorldPaused()
      const end = bound.current ?? journey.duration
      if (active) elapsed.current = Math.min(end, elapsed.current + Math.min((now - previous) / 1000, .075) * (automatic ? 2.7 : 1))
      previous = now
      const s = sampleJourney(journey, elapsed.current)
      sound.current?.update({ scene: null, progress: s.progress, speed: 0, moving: active, nearest: null })
      if (sound.current) {
        const { score, context } = sound.current
        score.update(elapsed.current, s.index, active && context.state === 'running' && !isWorldAudioMuted(), !!s.chapter.future)
      }
      if (now - shown > 92) { setPosition(elapsed.current); shown = now }
      if (elapsed.current >= end && playing) { setPlaying(false); setPosition(end) }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); sound.current?.score.stop() }
  }, [journey, playing, automatic, open, sound])

  const seek = (value: number) => {
    onInteract(); bound.current = undefined; sound.current?.score.stop()
    if (inspect) turn('cinema')
    elapsed.current = Math.max(0, Math.min(journey.duration, value)); setPosition(elapsed.current)
  }
  const craft = craftPosition(data, sample.time), sun = Math.hypot(...craft) / AU_KM
  const { km, hours: delay } = fromEarth(data, chapter.future ? data.end : sample.time)
  const distanceHome = (lang === 'zh' ? (km / 1e8).toFixed(1) : (km / 1e9).toFixed(2))
  const message = tx('光到月球只要 {seconds} 秒。到旅行者 1 号，要 {hours} 小时。')
    .replace('{seconds}', SIGNAL_TIME.toFixed(2)).replace('{hours}', delay.toFixed(1))
  const when = chapter.future ? '+' + Math.round((sample.time - data.end) / YEAR).toLocaleString('en-US') + ' ' + tx('年') : new Date(sample.time * 1000).toISOString().slice(0, 10)
  const distance = tx('日距') + ' ' + sun.toLocaleString('en-US', { maximumFractionDigits: sun < 100 ? 2 : 0 }) + ' AU'
  const signalTime = delay < 1 / 3600 ? Math.round(delay * 3600000) + ' ' + tx('毫秒')
    : delay < 1 / 60 ? Math.round(delay * 3600) + ' ' + tx('秒')
    : delay < 1 ? Math.round(delay * 60) + ' ' + tx('分钟') : delay.toFixed(1) + ' ' + tx('小时')
  const status = chapter.future ? tx('匀速外推') : tx('信号延迟') + ' ' + signalTime
  const focus = isLocal(chapter) ? chapter.target as BodyId : 'sun'
  const target = bodyPosition(data, focus, Math.min(sample.time, data.end))
  const span = Math.hypot(...craft.map((n, i) => n - target[i]))
  const angle = Math.asin(Math.min(1, BODIES[focus].km / span)) * 360 / Math.PI
  const apparent = tx(BODIES[focus].name) + ' · ' + tx('视直径') + ' ' +
    (angle >= .1 ? angle.toFixed(2) + '°' : (angle * 3600).toPrecision(3) + '″')
  const turn = (next: CameraMode) => {
    onInteract(); setCamera(next); setDetail(0); setPose(undefined)
    if (next === 'ship' || next === 'free') setPlaying(false)
    if (next === 'observer' && chapter.at && isLocal(chapter)) {
      elapsed.current = closest; setPosition(closest); setPlaying(false)
    }
  }
  const advanceDetail = () => { onInteract(); setPose(undefined); setDetail(n => (n + 1) % DETAILS.length) }
  const inspectFirst = chapter.id === 'launch' && !inspect
  const showPhoto = () => { onInteract(); resume.current = playing; setPlaying(false); setOpen(true) }
  return (
    <>
      <div className="vg-canvas" data-voyager={mission} data-camera={camera} data-segment={sample.index}>
        <Render voyager>
          <VoyagerScene data={data} journey={journey} elapsed={elapsed} cameraMode={camera} reducedMotion={still}
            detail={detail} pose={pose} markers={markers} onFree={() => inspect ? onInteract() : turn('free')} onPose={(value: OrbitPose) => setPose(value)} />
        </Render>
      </div>
      <div className="ss-names" aria-hidden="true">
        <div className="vg-marker" data-sun ref={el => { markers.current.sun = el }}><span>{tx('太阳')}</span></div>
        <div className="vg-marker" ref={el => { markers.current.ship = el }}><span>{tx(mission === 1 ? '旅行者 1 号' : '旅行者 2 号')}</span></div>
      </div>
      <WorldTitle key={inspect ? 'probe' + detail : chapter.id} kicker={tx(mission === 1 ? '旅行者 1 号' : '旅行者 2 号') + ' · ' + (inspect ? tx('结构示意') + ' ' + (detail + 1) + '/' + DETAILS.length : when)}
        title={title} text={inspect ? tx(instrument.text) : ending ? message : here === 'v1-jupiter'
          ? tx('它传回木星的照片，光是信号在路上就要 {time}。').replace('{time}', signalTime)
          : PASSAGES[chapter.note][lang].text}
        more={!inspect && <p className="vg-reading">{ending ? tx('估计距地球 {km} 亿公里').replace('{km}', distanceHome)
          : here === 'v1-launch' && camera === 'cinema' ? status
          : camera === 'observer' ? apparent : distance + ' · ' + status}</p>}>
        {ending && !inspect && <Action outline icon={Compass} onClick={onExplore}>{tx('自己逛')}</Action>}
        <Action outline={!ending || inspect} icon={inspect || inspectFirst ? Rocket : photo ? Images : Info}
          onClick={inspect ? advanceDetail : inspectFirst ? () => turn('ship') : showPhoto}>
          {tx(inspect ? instrument.action : inspectFirst ? '看看飞船' : photo ? '看当年的照片' : '航程说明')}
        </Action>
      </WorldTitle>
      <Transport label={tx('航程时间')} value={position} max={journey.duration} step={.05} playing={playing} playLabel={tx(playing ? '暂停' : '播放')}
        readout={clock(position) + ' / ' + clock(journey.duration)} onPlay={() => { onInteract(); bound.current = undefined; if (inspect) turn('cinema'); if (position >= journey.duration) seek(0); setPlaying(p => !p) }} onChange={seek} />
      <Hint>{tx(inspect ? '拖动旋转 · 滚轮或双指缩放' : '光点和名字是标记，不代表大小')}</Hint>
      <Tools>
        <Tool icon={Broadcast} label={tx(other === 1 ? '旅行者 1 号' : '旅行者 2 号')} onClick={() => { onInteract(); onMission(other) }} />
        {CAMERAS.map(({ id, icon, label }) => <Tool key={id} icon={icon} label={tx(id === 'observer' && chapter.at && isLocal(chapter) ? '从飞船看飞掠最近点' : label)} pressed={camera === id} onClick={() => turn(id)} />)}
        <Tool {...speaker} />
      </Tools>
      {open && <Photo photo={photo} chapter={chapter} onClose={() => { setOpen(false); setPlaying(resume.current && !still) }} />}
    </>
  )
}

export default function VoyagerJourney(props: Props) {
  const tx = useExperienceI18n(), { mission } = props.trip
  const [data, setData] = useState<Ephemeris | null>(null), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const stop = new AbortController()
    const timeout = window.setTimeout(() => { stop.abort(); setFailed(true) }, 20000)
    setFailed(false)
    fetch(DATA_URLS[mission], { signal: stop.signal }).then(r => { if (!r.ok) throw new Error('Ephemeris unavailable'); return r.json() })
      .then(d => { if (!stop.signal.aborted) setData(validateEphemeris(d, mission)) })
      .catch(() => { if (!stop.signal.aborted) setFailed(true) }).finally(() => window.clearTimeout(timeout))
    return () => { window.clearTimeout(timeout); stop.abort() }
  }, [mission, attempt])
  if (data) return <Timeline {...props} data={data} />
  return <WorldTitle title={tx(failed ? '航程数据暂时无法载入' : '正在准备航程')}>
    {failed && <Action outline icon={Compass} onClick={() => setAttempt(n => n + 1)}>{tx('重试')}</Action>}
  </WorldTitle>
}
