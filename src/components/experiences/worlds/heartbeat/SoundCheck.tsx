import { ArrowCounterClockwise, Gauge } from '@phosphor-icons/react'
import { useRef, useState, type MutableRefObject } from 'react'
import { Action, Card, Tool, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { BEAT, PINS } from './content'
import type { View } from './Heart'
import { leftHeartAt } from './model'
import { closureAt, CYCLE, INTERVAL, LAST_MS, onsetAt, onTick, SLOW_MO, SOUND, SOUNDS, type SoundId, type SoundMarks } from './sounds'
import { Trace } from './Strip'

export type SoundGesture = 'press' | 'release' | 'cancel' | 'tap'
type Check = (id: SoundId, gesture: SoundGesture) => void

/** A short tap, holding to the end, keyboard activation and a screen reader
 * click all reach exactly the same frame. Losing a touch never counts. */
function SoundPoint({ id, marked, active, onset, check }: {
  id: SoundId; marked: boolean; active: boolean; onset: boolean; check: Check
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
    <span className="hb-sound" data-sound={id} data-marked={marked} data-active={active} data-onset={onset}
      style={{ left: (100 * sound.at / CYCLE.beat) + '%' }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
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
        if (e.repeat) return
        key.current = e.key
        check(id, 'press')
      }}
      onKeyUp={e => finish(e.key)}
      onBlur={() => { if (typeof key.current === 'string') finish(key.current, true) }}
      onClickCapture={e => { if (e.detail > 0) e.stopPropagation() }}
      onContextMenu={e => e.preventDefault()}>
      <Action outline onClick={() => check(id, 'tap')}>
        <strong>{tx(sound.call)}</strong>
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
  const tx = useExperienceI18n(), [readings, setReadings] = useState(false)
  const { stage, flow, volume, inlet, outlet } = leftHeartAt(part, CYCLE)
  const pressure = tx(stage === 'fill' && flow === 'still' ? '左房压 ≈ 左室压' : PRESSURE[stage])
  const note = pressure + ' · ' + tx(FLOW[flow])
  const blood = tx('左室') + ' ' + Math.round(volume) + ' ' + tx('毫升')
  const interval = tx('两声相隔约') + ' ' + (INTERVAL / 1000).toFixed(2) + ' ' + tx('秒')
  const paired = marked === 'both' || marked === 'demo'
  const readout = Math.round(part) + ' ms'
  const picked = focus && SOUND[focus]
  const open = (focus === 's1' ? inlet : outlet) > 0
  const closure = focus && closureAt(part) === focus
  const status = !picked ? '' : pending ? tx(reduced ? '松手定格' : '慢放中') : closure ? tx(picked.title)
    : tx(PINS[picked.pin].name) + ' · ' + tx(open ? '开' : '关')
  const speed = '1/' + (pending && !reduced ? SLOW_MO : BEAT.sounds.slow) + ' ' + tx('倍速')
  const onset = onsetAt(part)
  const headline = paired ? tx('入口先关，出口后关。拖动心电图，看左心室在两声之间送出约 60 毫升血。')
    : reduced ? tx('点「咚」或「哒」定格，再看另一声，两次关门隔多久？') : tx(BEAT.sounds.text)
  const short = paired ? tx('拖动心电图，看左室在两声间送出约 60 毫升血。')
    : reduced ? tx('点「咚」或「哒」定格。两声隔多久？') : tx('按住一声慢放，松手定格，再试另一声。')
  const scrub = (ms: number) => onChange(onTick(ms))
  return (
    <>
      <WorldTitle className="hb-sound-title" title={paired ? interval : tx(BEAT.sounds.title)}
        text={<><span className="hb-full">{headline}</span><span className="hb-brief">{short}</span></>}>
        {marked !== 'none' && <Action outline icon={ArrowCounterClockwise} onClick={onRetry}>{tx('重新核对两声')}</Action>}
      </WorldTitle>
      {picked && <Card title={status} closeLabel={tx('关闭')} onClose={onClose}
        kicker={paired && !pending ? interval : tx('左心室') + ' · ' + (pending && !reduced ? speed : readout)}>
        <p>
          <span className="hb-full">{tx(pending ? picked.lead : closure ? picked.text : PINS[picked.pin].text)}</span>
          <span className="hb-brief">{tx(closure ? picked.result : picked.prompt)}</span>
        </p>
      </Card>}
      <Trace view={view} part={part} max={LAST_MS} paired={paired} held={!running} onChange={scrub} label={tx('心电图')}
        readout={readout + ' · ' + note} info={readings ? blood + ' · ' + pressure + ' · ' + readout : paired ? blood + ' · ' + speed : speed}
        playing={running} onPlay={onPlay} playLabel={running ? tx('暂停') : tx('慢放一拍')}>
        <div className="hb-under">
          <Tool icon={Gauge} pressed={readings} label={tx('看读数')} onClick={() => setReadings(!readings)} />
          <div className="hb-sounds" data-marks={marked} data-phase={stage} data-pending={pending ?? ''}>
            {SOUNDS.map(id => <SoundPoint key={id} id={id} check={check} marked={marked === 'both' || marked === id}
              active={focus === id} onset={onset === id} />)}
          </div>
        </div>
        <span className="wk-step-status" aria-live="polite" aria-atomic="true">
          {status} {paired && !pending && interval}
        </span>
      </Trace>
    </>
  )
}
