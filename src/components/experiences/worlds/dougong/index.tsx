import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsClockwise, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { Hands } from './hands'
import { focus } from './model'
import './styles/dougong.css'

type Chapter = 'turn' | 'open'
function Dougong({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const canvas = useRef<HTMLCanvasElement>(null)
	const hands = useRef<Hands | null>(null)
	const [chapter, jump] = useState<Chapter>('turn')
	const [{ looking, opened }, notify] = useState({ looking: focus(0), opened: false })
	const [broken, failed] = useState(false)
	const { muted } = useSiteBgm()
	useEffect(() => {
		try {
			const bench = new Hands(
				canvas.current!,
				(looking, opened) => notify({ looking, opened }),
				() => failed(true),
			)
			hands.current = bench
			return () => {
				hands.current = null
				bench.dispose()
			}
		} catch {
			failed(true)
		}
	}, [])
	useEffect(() => {
		hands.current?.sound.mute(muted)
	}, [muted])
	useShareCapture(useCallback(() => hands.current?.photo() ?? null, []))

	const enter = (where: Chapter) => {
		jump(where)
		hands.current?.enter(where === 'open')
	}
	const chapters = [
		{ id: 'turn', label: tx('转一转'), icon: ArrowsClockwise },
		{ id: 'open', label: tx('拉开它'), icon: Stack },
	] as const
	const [title, text] =
		looking === 'lap'
			? [tx('两个口正相对'), tx('画红线的木头朝上开口，另一根朝下开口。')]
			: looking === 'pins'
				? [tx('木销藏在哪儿'), tx('往下压，看一根木销怎么藏进两块木头。')]
				: [tx('往上拉开'), tx('松手就停，往下压就合上。')]
	const steps: Step<Chapter>[] = [
		{ id: 'turn', chapter: 'turn', title: tx('木头怎么咬住木头'), enter: () => enter('turn') },
		{ id: 'open', chapter: 'open', title, enter: () => enter('open'), show: () => hands.current?.reveal() },
	]
	const first = chapter === 'turn'
	return (
		<WorldStage id="dougong" label={tx('应县木塔的斗拱')} controls={controls} shade="none">
			<canvas
				className="dg-bench"
				ref={canvas}
				data-view={chapter}
				aria-label={first ? tx('拖动旋转斗拱') : tx('上下拖动拆合斗拱')}
			/>
			<WorldTitle
				opening={first}
				title={steps[first ? 0 : 1].title}
				text={first ? tx('这朵斗拱托着应县木塔第五层的屋檐。') : text}
				more={<small>{tx('据测绘复原，部分榫卯为推定')}</small>}
			/>
			{broken ? (
				<p className="dg-error">{tx('模型未能载入，请刷新后重试。')}</p>
			) : (
				<>
					<Hint>
						<span className="dg-mouse">{first ? tx('拖动旋转 · 滚轮放大') : tx('上下拆合 · 左右旋转 · 滚轮放大')}</span>
						<span className="dg-touch">{first ? tx('拖动旋转 · 双指放大') : tx('上下拆合 · 左右旋转 · 双指放大')}</span>
					</Hint>
					<Tools>
						<Tool icon={ArrowCounterClockwise} label={tx('复原')} onClick={() => hands.current?.reset()} />
					</Tools>
					<StepBar
						world="dougong"
						label={tx('应县木塔的斗拱')}
						chapters={chapters}
						steps={steps}
						now={chapter}
						shown={opened}
					/>
				</>
			)}
		</WorldStage>
	)
}
export { Dougong as worldRenderer }
