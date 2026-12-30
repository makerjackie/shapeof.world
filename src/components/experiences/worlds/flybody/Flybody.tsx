import { ArrowUpRight, Brain, HandPalm } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { assetUrl } from '~/lib/asset-host'
import { useExperienceI18n } from '~/i18n/experience'
import { initialScene, type View } from './model'
import { Stage } from './stage'
import './styles/flybody.css'

export function Flybody({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n(),
		link = useIncomingShareState()
	const [view, setView] = useState(() => initialScene(link))
	const [shown, setShown] = useState(false),
		[ready, setReady] = useState(false)
	const [failed, setFailed] = useState(false),
		[attempt, retry] = useState(0)
	const canvas = useRef<HTMLCanvasElement>(null),
		stage = useRef<Stage | null>(null)
	const current = useRef(view)
	current.current = view
	useShareableState({ state: { macro: view } })
	useShareCapture(useCallback(() => stage.current?.snapshot() ?? null, []))
	useEffect(() => {
		const error = (e: unknown) => {
			console.error('flybody', e)
			setFailed(true)
		}
		try {
			stage.current = new Stage(
				canvas.current!,
				current.current,
				() => setReady(true),
				() => setShown(true),
				error,
			)
		} catch (e) {
			error(e)
		}
		return () => {
			stage.current?.dispose()
			stage.current = null
		}
	}, [attempt])

	function go(id: View) {
		setView(id)
		setShown(false)
		stage.current?.go(id)
	}
	const play = () => stage.current?.demonstrate()
	const chapters = [
		{ id: 'peach', icon: HandPalm, label: tx('拍不着') },
		{ id: 'leap', icon: ArrowUpRight, label: tx('起飞') },
		{ id: 'brain', icon: Brain, label: tx('脑子') },
	] as const
	const steps: Step<View>[] = chapters.map(({ id, label }) => ({
		id,
		chapter: id,
		title: label,
		enter: () => go(id),
		show: id === 'brain' ? undefined : play,
	}))
	return (
		<WorldStage id="flybody" controls={controls} label={tx('一只果蝇的脑子')} shade="none">
			<div className="fly-macro" data-view={view} data-ready={ready}>
				{!ready && (
					<picture className="fly-poster">
						<source media="(max-aspect-ratio: 9/10)" srcSet={assetUrl('/assets/posters/mobile/flybody.webp')} />
						<img src={assetUrl('/assets/posters/desktop/flybody.webp')} alt="" fetchPriority="high" />
					</picture>
				)}
				<canvas ref={canvas} aria-label={view === 'brain' ? tx('拖动，转一转果蝇的脑子。') : tx('桃子上的果蝇')} />
			</div>
			{failed ? (
				<WorldTitle title={tx('画面没能打开')}>
					<Action
						outline
						onClick={() => {
							setFailed(false)
							setReady(false)
							retry((a) => a + 1)
						}}
					>
						{tx('重试')}
					</Action>
				</WorldTitle>
			) : view === 'peach' ? (
				<WorldTitle
					key={view}
					opening
					title={tx('为什么总是拍不着它？')}
					text={tx(shown ? '手还没落下，它就飞走了。' : '试着拍一下桃子上的果蝇。')}
				/>
			) : view === 'leap' ? (
				<WorldTitle
					key={view}
					title={tx('它先挪脚，再起跳')}
					text={tx(shown ? '中间那双腿一蹬，身体就往另一边飞。' : '拖动手影，松开看它往哪边跳。')}
					more={<small className="fly-note">{tx('蹬地放慢 300 倍 · 动作示意')}</small>}
				/>
			) : (
				<WorldTitle
					key={view}
					title={tx('一只果蝇的脑子')}
					text={tx('科学家从一只雌果蝇的脑中，追出了 139,255 个神经元。')}
					more={<small className="fly-note">{tx('图中放大了另一只雄果蝇的 1,200 个神经元。')}</small>}
				/>
			)}
			<StepBar world="flybody" label={tx('选择看哪里')} chapters={chapters} steps={steps} now={view} shown={shown} />
		</WorldStage>
	)
}
