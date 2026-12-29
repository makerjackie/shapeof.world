import { ArrowRight } from '@phosphor-icons/react'
import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import type { Stop } from '../journey'

const PLACES: { id: Stop; title: string }[] = [
  { id: 'section', title: '把火切开，看哪里最热' },
  { id: 'pins', title: '火里的八个位置' },
  { id: 'spectrum', title: '两颗火星，颜色差在哪' },
  { id: 'meters', title: '这团火有多大' },
  { id: 'whole', title: '换成一支蜡烛' },
  { id: 'micro', title: '没有重力的烛火' },
]

/** Everything beside the main line, one tap from the fire. */
export function LookCloser({ go, notes, close }: { go(stop: Stop): void; notes(): void; close(): void }) {
  const tx = useExperienceI18n()
  return <Card title={tx('再凑近一点')} onClose={close} closeLabel={tx('关闭')}>
    <ul className="cf-closer">
      {PLACES.map(({ id, title }) => <li key={id}>
        <button type="button" onClick={() => go(id)}>{tx(title)}<ArrowRight aria-hidden="true"/></button>
      </li>)}
    </ul>
    <button type="button" className="cf-link" onClick={notes}>{tx('哪些是算出来的，哪些是示意')}</button>
  </Card>
}
