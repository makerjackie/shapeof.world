import { ArrowsIn, Crosshair, SquaresFour } from '@phosphor-icons/react'
import { Action, Hint, Tool, Tools, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { journey } from '../journey'
import { arranged, initial, kind } from './layout'
import type { Session } from './session'

export function FreeControls({ session, moved, reset }: { session: Session; moved: boolean; reset(): void }) {
	const tx = useExperienceI18n()
	const { layout, actions, tip } = session
	const photo = layout.arranged
	const nuts = Object.keys(layout.floor).some(id => id.startsWith('nuts'))
	const words = () => {
		if (!tip) return ''
		const { id, install } = tip
		if (install) return kind(id) === 'wheel' ? tx('先装回车轮') : tx('先装回座椅')
		if (kind(id) === 'nuts') return tx('先拖轮心，拧下五颗螺母')
		if (kind(id) === 'door') return tx('先拿掉这扇门')
		return tx('先移开旁边的座椅')
	}
	return <>
		<WorldTitle key={photo ? 'photo' : 'free'} title={photo ? tx('一地零件') : tx(journey.free.title)}
			text={photo ? tx('拖回原位，或一次装好。') : tx(journey.free.text)}>
			{photo
				? <Action outline icon={ArrowsIn} onClick={() => { actions.current ? actions.current.restore() : session.save(initial()); reset() }}>{tx('装回去')}</Action>
				: <Action outline icon={SquaresFour} onClick={() => { actions.current ? actions.current.arrange() : session.save(arranged()); reset() }}>{tx('摆好它')}</Action>}
		</WorldTitle>
		{tip && <div data-experience-overlay="true" role="status" className="ct-free-tip" style={{ left: tip.x, top: tip.y }}>{words()}</div>}
		<Hint>{nuts ? tx('拆装示意 · 螺母落地放大 3 倍') : tx('拖空地转车 · 滚轮或双指缩放')}</Hint>
		{moved && <Tools><Tool icon={Crosshair} label={tx('镜头归位')} onClick={() => { actions.current?.recenter(); reset() }} /></Tools>}
	</>
}
