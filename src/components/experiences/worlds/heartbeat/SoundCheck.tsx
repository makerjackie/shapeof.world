import { ArrowCounterClockwise } from '@phosphor-icons/react'
import { useRef, type MutableRefObject } from 'react'
import { Action, Card, Tool, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { BEAT, PINS } from './content'
import type { View } from './Heart'
import { leftHeartAt } from './model'
import { closureAt, CYCLE, INTERVAL, LAST_MS, onTick, SLOW_MO, SOUND, SOUNDS, type SoundId, type SoundMarks } from './sounds'
import { Trace } from './Strip'

export type SoundGesture = 'press' | 'release' | 'cancel' | 'tap'
type Check = (id: SoundId, gesture: SoundGesture) => void

/** A short tap, holding to the end, keyboard activation and a screen reader
 * click all reach exactly the same frame. Losing a touch never counts. */
function SoundPoint({ id, marked, active, check }: {
  id: SoundId; marked: boolean; active: boolean; check: Check
}) {
  const tx = useExperienceI18n()
  const key = useRef<number | string | null>(null)
  const finish = (token: string | number, cancelled = false) => {
    if (key.current !== token) return
    key.current = null
    check(id, cancelled ? 'cancel' : 'release')
  }
  const sound = SOUND[id]
  return (
    <span className="hb-sound" data-sound={id} data-marked={marked} data-active={active}
      style={{ left: (100 * sound.at / CYCLE.beat) + '%' }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0 || key.current !== null) return
        e.currentTarget.setPointerCapture(e.pointerId)
        key.current = e.pointerId
        check(id, 'press')
      }}
      onPointerUp={e => finish(e.pointerId)}
      onPointerCancel={e => finish(e.pointerId, true)}
      onLostPointerCapture={e => finish(e.pointerId, true)}
      onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        if (e.repeat || key.current !== null) return
        key.current = e.key
        check(id, 'press')
      }}
      onKeyUp={e => finish(e.key)}
      onBlur={() => { if (typeof key.current === 'string') finish(key.current, true) }}
      onClickCapture={e => { if (e.detail > 0) e.stopPropagation() }}
      onContextMenu={e => e.preventDefault()}>
      <Action outline onClick={() => check(id, 'tap')}>
        <strong>{tx(sound.call)}</strong> <small>{Math.round(sound.at)} ms</small>
      </Action>
    </span>
  )
}

const PRESSURE = {
  compress: '左室压 > 左房压',
  eject: '左室压 > 主动脉压',
  relax: '主动脉压 > 左室压',
  fill: '左房压 > 左室压',
}
const FLOW = { in: '左房 → 左室', out: '左室 → 主动脉', still: '暂不进出' }

export function SoundCheck({ view, part, running, marked, focus, pending, reduced, check, onPlay, onChange, onClose, onRetry }: {
  view: MutableRefObject<View>; part: number; running: boolean; marked: SoundMarks
  focus: SoundId | null; pending: SoundId | null; reduced: boolean; check: Check
  onPlay: () => void; onChange: (value: number) => void; onClose: () => void; onRetry: () => void
}) {
  const tx = useExperienceI18n()
  const { stage, flow, volume, inlet, outlet } = leftHeartAt(part, CYCLE)
  const pressure = tx(stage === 'fill' && flow === 'still' ? '左房压 ≈ 左室压' : PRESSURE[stage])
  const note = pressure + ' · ' + tx(FLOW[flow])
  const interval = tx('两声相隔约') + ' ' + INTERVAL + ' ms'
  const paired = marked === 'both' || marked === 'demo'
  const readout = Math.round(part) + ' ms'
  const picked = focus && SOUND[focus]
  const open = (focus === 's1' ? inlet : outlet) > 0
  const closure = focus && closureAt(part) === focus
  const status = !picked ? '' : pending ? tx('慢放中') : closure ? tx(picked.title)
    : tx(PINS[picked.pin].name) + ' · ' + tx(open ? '开' : '关')
  const slow = pending ? SLOW_MO : BEAT.sounds.slow
  const scrub = (ms: number) => onChange(onTick(ms))
  return (
    <>
      <WorldTitle className="hb-sound-title" title={paired ? interval : tx(BEAT.sounds.title)}
        text={paired ? tx('先关入口，血从心室流出，再关出口。拖动心电图，看看中间发生了什么。')
          : reduced ? tx('点「咚」或「哒」定格，再看另一声，两次关门隔多久？') : tx(BEAT.sounds.text)} />
      {picked && <Card title={status} closeLabel={tx('关闭')} onClose={onClose}
        kicker={paired && !pending ? interval : tx('左心室') + ' · ' + readout}>
        <p>{tx(pending ? picked.lead : closure ? picked.text : PINS[picked.pin].text)}</p>
      </Card>}
      <Trace view={view} part={part} onChange={scrub} label={tx('心电图')} note={note} readout={readout + ' · ' + note}>
        <div className="hb-sounds" data-marks={marked} data-phase={stage} data-pending={pending ?? ''}>
          {SOUNDS.map(id => <SoundPoint key={id} id={id} check={check} marked={marked === 'both' || marked === id}
            active={focus === id || (!focus && part >= SOUND[id].at && part < SOUND[id].at + 55)} />)}
          <Tool icon={ArrowCounterClockwise} label={tx('重新核对两声')} onClick={onRetry} />
        </div>
        <span className="wk-step-status" aria-live="polite" aria-atomic="true">
          {status} {paired && !pending && interval}
        </span>
      </Trace>
      <Transport label={tx('这一跳的进度')} value={Math.round(part)} max={LAST_MS} step={1} onChange={scrub}
        playing={running} onPlay={onPlay} playLabel={running ? tx('暂停') : tx('慢放一拍')} readout={readout}
        note={tx('左室') + ' ' + Math.round(volume) + ' ' + tx('毫升') + ' · ' + tx('放慢') + ' ' + slow + ' ' + tx('倍')} />
    </>
  )
}
