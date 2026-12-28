import { ArrowCounterClockwise, Pause, Play } from '@phosphor-icons/react'
import type { CSSProperties } from 'react'
import { Slider } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { clock, CLOSES, type Change } from './model'
import { partsOf } from './story'

const names = { chair: '候诊', care: '看病', bed: '等床', ward: '住进病房' } as const
export function useSpan() {
  const tx = useExperienceI18n()
  /** 12 小时 31 分 */
  return (minutes: number) => {
    const n = Math.round(minutes), h = Math.floor(n / 60), m = n % 60
    return [h ? tx('{h} 小时').replace('{h}', String(h)) : '', m || !h ? tx(h ? '{m} 分' : '{m} 分钟').replace('{m}', String(m)) : ''].filter(Boolean).join(' ')
  }
}

/** Zhou's whole night on one line. The long part speaks for itself; what has not happened yet stays faint. */
export function NightLine({ minute, change, running, onScrub, onPlay }: {
  minute: number; change: Change; running: boolean; onScrub: (minute: number) => void; onPlay: () => void
}) {
  const tx = useExperienceI18n(), span = useSpan(), at = (m: number) => Math.min(100, Math.max(0, m / CLOSES * 100)), parts = partsOf(change), usual = partsOf('none'), done = minute >= CLOSES
  return (
    <div className="hospital-line wk-glass" data-experience-overlay="true">
      <button type="button" className="wk-round" aria-label={tx(running ? '暂停' : done ? '重播' : '继续播放')} onClick={onPlay}>
        {running ? <Pause weight="fill" aria-hidden="true" /> : done ? <ArrowCounterClockwise weight="bold" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}
      </button>
      <div className="hospital-track" data-compare={change !== 'none' || undefined}>
        {parts.map(p => {
          const seen = Math.min(1, Math.max(0, (minute - p.from) / (p.to - p.from)))
          return <i key={p.id} data-part={p.id} data-seen={seen > 0 || undefined} style={{ left: at(p.from) + '%', width: at(p.to) - at(p.from) + '%', '--seen': seen } as CSSProperties}>
            {p.to - p.from > 300 && p.id === 'bed' && seen >= 1 && <span>{tx(names.bed)} {span(p.to - p.from)}</span>}
          </i>
        })}
        {change !== 'none' && <em style={{ left: at(usual[2].from) + '%', width: at(usual[2].to) - at(usual[2].from) + '%' }}>{(change === 'bed') && <span>{tx('原来等床')} {span(usual[2].to - usual[2].from)}</span>}</em>}
        <b style={{ left: at(minute) + '%' }} />
        <Slider label={tx('拖动这一夜')} min={0} max={CLOSES} step={5} value={Math.round(minute / 5) * 5} readout={clock(minute)} onChange={onScrub} />
      </div>
      <output>{clock(minute)}</output>
    </div>
  )
}
