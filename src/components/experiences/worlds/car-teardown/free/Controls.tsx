import { ArrowsIn, Crosshair, SkipForward, SquaresFour } from '@phosphor-icons/react'
import { Action, Hint, Tool, Tools, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { journey } from '../journey'
import { arranged, initial, kind, type Piece } from './layout'
import type { Session } from './session'

const names: Record<string, string> = {
	nuts: '车轮螺母', wheel: '车轮', door: '车门', front: '前保险杠', rear: '后保险杠',
	seat: '侧座', driver: '驾驶座', back: '后座', hood: '引擎盖', hatch: '后备厢盖',
	glass: '车窗玻璃', screen: '前挡风玻璃', backlight: '后挡风玻璃', mirror: '后视镜',
	lamp: '车灯', wiper: '雨刷', liner: '轮拱内衬', caliper: '刹车卡钳', rotor: '刹车盘', strut: '悬架',
	handwheel: '方向盘', dash: '仪表台', gas: '油门踏板', pedal: '刹车踏板', steering: '转向柱',
	battery: '蓄电池', airbox: '空气滤清器', cooler: '散热器', loom: '线束',
	roof: '车顶', flank: '车身侧板', tub: '座舱底板', shaft: '传动轴', diff: '差速器', gearbox: '变速箱', engine: '发动机',
}
function label(id: Piece) {
	return names[id] ?? names[kind(id)]
}
export function FreeControls({ session, arriving, moved, reset }: { session: Session; arriving: boolean; moved: boolean; reset(): void }) {
	const tx = useExperienceI18n()
	const { layout, actions, tip, closing } = session
	const photo = layout.arranged
	const words = () => {
		if (!tip) return ''
		const { id, install, keyboard } = tip
		const name = tx(label(id))
		if (keyboard) return name
		if (install) return tx('先装回{part}').replace('{part}', name.toLowerCase())
		if (kind(id) === 'nuts') return tx('先拖轮心，拧下五颗螺母')
		if (kind(id) === 'door') return tx('先拿掉这扇门')
		if (id === 'seatL' || id === 'seatR') return tx('先移开旁边的座椅')
		if (id === 'dash') return tx('先把仪表台拿开')
		return tx('先拿掉{part}').replace('{part}', name.toLowerCase())
	}
	return <>
		<WorldTitle className={photo || closing ? 'ct-album' : arriving ? 'ct-roll-in' : undefined} key={photo ? 'photo' : 'free'} title={photo ? tx('一地零件') : closing ? tx('装回去') : tx(journey.free.title)}
			text={photo ? tx('拖回原位，或一次装好。') : closing ? undefined : tx(journey.free.text)}>
			{closing ? <Action outline icon={SkipForward} onClick={() => actions.current?.skip()}>{tx('跳过')}</Action>
				: photo
					? <Action outline icon={ArrowsIn} onClick={() => { actions.current ? actions.current.restore() : session.save(initial()); reset() }}>{tx('装回去')}</Action>
					: <Action outline icon={SquaresFour} onClick={() => {
						actions.current ? actions.current.arrange() : session.save(arranged(window.innerWidth / window.innerHeight < .93))
						reset()
					}}>{tx('全部摆开')}</Action>}
		</WorldTitle>
		{tip && <div data-experience-overlay="true" role="status" className="ct-free-tip" style={{ left: tip.x, top: tip.y }}>{words()}</div>}
		<Hint>{tip?.keyboard ? tx('方向键选零件 · 回车拆装') : photo || closing ? tx('拆装示意') : tx('拖空地转车 · 滚轮或双指缩放')}</Hint>
		{moved && !closing && <Tools><Tool icon={Crosshair} label={tx('镜头归位')} onClick={() => { actions.current?.recenter(); reset() }} /></Tools>}
	</>
}
