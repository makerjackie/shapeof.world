import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { ANATOMY, type AnatomyId } from '../anatomy'

export function AnatomyPins({ active, onSelect }: { active: AnatomyId | null; onSelect(id: AnatomyId): void }) {
  const tx = useExperienceI18n()
  return <div className="cf-anatomy" data-focused={active ?? undefined}>
    <svg aria-hidden="true">{ANATOMY.map(({ id }) => <g key={id}>
      <path data-cf-leader={id} data-active={active === id}/>
      <path data-cf-edge={id} data-active={active === id} d="M-7 -4 L0 0 L-7 4"/>
      <circle data-cf-anchor={id} data-active={active === id} r={active === id ? 5 : 3}/>
    </g>)}</svg>
    {ANATOMY.map(({ id, title }) => <button key={id} type="button" className="cf-pin" data-cf-pin={id}
      aria-label={tx(title)} aria-pressed={active === id} onClick={() => onSelect(id)}>
      <b>{tx(title)}</b><i className="cf-offscreen" aria-hidden="true">↗</i></button>)}
  </div>
}

export function AnatomyCard({ id, onClose, onMove, onSection }: {
  id: AnatomyId; onClose(): void; onMove(id: AnatomyId): void; onSection(): void
}) {
  const tx = useExperienceI18n(), at = ANATOMY.findIndex(a => a.id === id), { title, body } = ANATOMY[at]
  const other = (by: number) => ANATOMY[(at + by + ANATOMY.length) % ANATOMY.length].id
  return <Card title={tx(title)} onClose={onClose} closeLabel={tx('看所有位置')}
    onPrevious={() => onMove(other(-1))} previousLabel={tx('上一个位置')}
    onNext={() => onMove(other(1))} nextLabel={tx('下一个位置')}>
    <p>{tx(body)}</p>
    <button type="button" className="cf-link" onClick={onSection}>{tx('从这里切开看')}</button>
  </Card>
}
