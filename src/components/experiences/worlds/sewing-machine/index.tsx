import { useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, CircleNotch, MagnifyingGlassPlus, Pause, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { Workbench, type Detail } from './workbench'
import './styles/sewing.css'

type View = 'whole' | 'catch'
const id = 'sewing-machine'

export function SewingMachine({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const canvas = useRef<HTMLCanvasElement>(null),
		scene = useRef<Workbench | null>(null)
	const [view, setView] = useState<View>('whole')
	const [detail, setDetail] = useState<Detail>('pierced')
	const [playing, setPlaying] = useState(() => !worldPrefersReducedMotion())
	const [failed, setFailed] = useState(false)

	useEffect(() => {
		// Strict Mode mounts and cleans up once before the real mount. Wait
		// until the commit settles before creating the GL context and fetching.
		let active = true
		Promise.resolve()
			.then(() => {
				if (!active || !canvas.current) return
				scene.current = new Workbench(canvas.current, setDetail, setPlaying)
				return scene.current.start()
			})
			.catch(error => {
				if (active) {
					console.error(error)
					setFailed(true)
				}
			})
		return () => {
			active = false
			scene.current?.dispose()
			scene.current = null
		}
	}, [])

	function go(next: View) {
		if (view === next) return
		setView(next)
		setDetail('pierced')
		scene.current?.go(next === 'catch')
	}

	const title = tx('针没整个穿过去，线怎么锁住的？')
	const whole = view === 'whole'
	const close = {
		pierced: [tx('针眼到了布底下'), tx('往右拖，慢慢转动手轮。看针眼旁的红线。')],
		loop: [tx('针一退，线就鼓起来'), tx('布还夹着红线。接着转，看钩尖。')],
		caught: [tx('钩子钻进了线圈'), tx('针回升到 1.8 毫米时，钩尖正好贴着针背穿过去。')],
	}[detail]
	const steps: Step<View>[] = [
		{ id: 'whole', chapter: 'whole', title, enter: () => go('whole') },
		{ id: 'catch', chapter: 'catch', title: close[0], enter: () => go('catch'), show: () => scene.current?.show() },
	]
	return (
		<WorldStage id={id} label={tx('缝纫机')} controls={controls} shade="none">
			<canvas
				className="sew-room"
				ref={canvas}
				aria-label={whole ? tx('拖动右侧手轮，正反都能转') : tx('左右拖动，慢转手轮')}
			/>
			{whole ? (
				<WorldTitle key="whole" opening title={title} text={tx('针从原路退回来，红线却留在了布上。')} />
			) : (
				<WorldTitle key="catch" title={close[0]} text={close[1]} />
			)}
			<Hint>{whole ? tx('正反拖动手轮 · 线已加粗') : tx('布下剖面，放大示意')}</Hint>
			<Tools>
				{whole ? (
					<Tool
						icon={playing ? Pause : Play}
						label={playing ? tx('停下') : tx('继续缝')}
						onClick={() => scene.current?.toggle()}
					/>
				) : (
					<Tool icon={ArrowCounterClockwise} label={tx('再看一次')} onClick={() => scene.current?.show()} />
				)}
			</Tools>
			{failed && <p className="sew-unavailable">{tx('暂时无法显示缝纫机，请刷新页面。')}</p>}
			<StepBar
				world={id}
				now={view}
				label={tx('看缝纫机怎样走线')}
				shown={detail === 'caught'}
				steps={steps}
				chapters={[
					{ id: 'whole', label: tx('转手轮'), icon: CircleNotch },
					{ id: 'catch', label: tx('看布底'), icon: MagnifyingGlassPlus },
				]}
			/>
		</WorldStage>
	)
}
export { SewingMachine as worldRenderer }
