import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
	ArrowCounterClockwise,
	ArrowsClockwise,
	ArrowsOutLineHorizontal,
	CloudRain,
	HandGrabbing,
	HouseLine,
	Stack,
	SunHorizon,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { assetUrl } from '~/lib/asset-host'
import { encodeShareState } from '~/lib/share-state'
import {
	ShareStateContext,
	useIncomingShareState,
	useShareableState,
	useShareCapture,
} from '~/components/experiences/useShareableState'
import { Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { Hands } from './hands'
import { detailAt, done, kit, restore, sequence, share, type Chapter } from './story'
import './styles/dougong.css'

function Dougong({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const canvas = useRef<HTMLCanvasElement>(null)
	const hands = useRef<Hands | null>(null)
	const incoming = useIncomingShareState()
	const links = useContext(ShareStateContext)
	const [initial] = useState(() => restore(incoming))
	const [{ state, shown }, notify] = useState({ state: initial, shown: done(initial) })
	const [broken, failed] = useState(false)
	const { muted } = useSiteBgm()
	useEffect(() => {
		try {
			const bench = new Hands(
				canvas.current!,
				{ ...initial },
				(state, shown) => notify({ state, shown }),
				// The shell reads this ref when it opens the card. Keep it in
				// step with the lens without redrawing React on every frame.
				(p) => {
					if (links) links.current.packed = encodeShareState(share(p))
				},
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
	}, [initial, links])
	useEffect(() => {
		hands.current?.sound.mute(muted)
	}, [muted])
	useShareCapture(useCallback(() => hands.current?.photo() ?? null, []))
	const chapter = state.chapter
	useLayoutEffect(() => hands.current?.watchTitle(), [chapter])
	const chapters = [
		{ id: 'turn', label: tx('转一转'), icon: ArrowsClockwise },
		{ id: 'open', label: tx('揭开'), icon: Stack },
		{ id: 'fit', label: tx('你来搭'), icon: HandGrabbing },
		{ id: 'press', label: tx('压上去'), icon: HouseLine },
		{ id: 'reach', label: tx('伸出去'), icon: CloudRain },
		{ id: 'shake', label: tx('摇一摇'), icon: ArrowsOutLineHorizontal },
		{ id: 'tower', label: tx('整座塔'), icon: SunHorizon },
	] as const
	const face = detailAt(state.pull)
	// The two short arms share the cut equally. The longer pair does not.
	const pair = face === 'short' || face === 'start' || face === 'wide'
	const titles = {
		turn: tx('木头怎么咬住木头'),
		open: pair ? tx('每一根，都给别人让出一半') : tx('木头是怎么咬住的？'),
		fit: tx('哪一根先放？'),
		press: tx('屋檐的分量落在哪儿？'),
		reach: tx('檐伸得多远，柱脚就有多干'),
		shake: tx('木头会让一让'),
		tower: tx('这样的斗拱，塔上有几百朵'),
	}
	const fitted = state.built === kit.length
	const reveal = {
		start: tx('往上拖，找找各挖掉一半的那两根短木。'),
		long: tx('慢慢压回去，看朝上的口怎么接住朝下的口。'),
		short: tx('往下压。看一上一下两个口怎样合得齐平。'),
		pin: tx('慢慢压，看这根小木销藏进哪两个孔。'),
		wide: tx('往下压，看两根短木怎么叠成一层。'),
	}
	const body = {
		turn: tx('转一转，看应县木塔第五层檐下的这一朵。'),
		open: reveal[face],
		fit: fitted ? tx('转到侧面，找找两根木头合上的那条缝。') : tx('把木头拖上去。搭歪了，点一下转个向。'),
		press: tx('往下压。看这份重量怎么一层层收到柱子上。'),
		reach: tx('把屋檐拖出去，盯住柱脚的水痕。'),
		shake: state.action > 0.995 ? tx('再摇一摇。松手，看墨线还能不能对齐。') : tx('左右摇柱脚，盯住木头上的墨线。'),
		tower: tx('横着拖，绕塔转半圈。看看每层檐下那一排。'),
	}
	const foot = {
		turn: tx('据测绘复原，部分榫卯为推定'),
		open: '',
		fit: '',
		press: tx('缝放大到80倍，亮的是木头相接的地方'),
		reach: tx('雨斜着下，角度不变'),
		shake: tx('把试验中一次推拉的幅度放大到12倍'),
		tower: tx('全塔480朵，分54种。1056年始建，模型按测绘简化'),
	}
	const hints = {
		turn: (
			<>
				<span className="dg-mouse">{tx('拖动旋转 · 滚轮放大')}</span>
				<span className="dg-touch">{tx('拖动旋转 · 双指放大')}</span>
			</>
		),
		open: tx('上拖揭开 · 下压合拢'),
		fit: fitted ? tx('拖动旋转') : tx('拖到槽口 · 轻点转向'),
		press: tx('上下拖动屋檐'),
		reach: tx('左右拖动屋檐'),
		shake: state.action > 0.995 ? tx('左右拖动') : tx('抓住柱脚左右摇'),
		tower: tx('上推靠近 · 下拉退远'),
	}
	const keys =
		chapter === 'fit' && !fitted
			? tx('数字键选木件，回车放下或转向')
			: tx('上下键操作，A 和 D 左右移动，加减键缩放，Home 复原')
	const steps: Step<Chapter>[] = sequence.map((id) => ({
		id,
		chapter: id,
		title: titles[id],
		enter: () => hands.current?.enter(id),
		show: id === 'turn' || id === 'tower' ? undefined : () => hands.current?.show(),
		seconds: id === 'fit' || id === 'open' ? 7 : 5,
	}))
	const title = chapter === 'fit' && fitted ? tx('咬住了') : titles[chapter]
	useShareableState({ state: share(state), summary: title })
	return (
		<WorldStage id="dougong" label={tx('应县木塔的斗拱')} controls={controls} shade="none">
			<canvas
				className="dg-bench"
				ref={canvas}
				data-view={chapter}
				tabIndex={0}
				aria-label={title}
				aria-description={keys}
			/>
			{/* Keep the shell's LCP picture until the joint meshes have actually drawn. */}
			{!broken && (
				<picture className="dg-opening">
					<source
						media="(max-width: 720px)"
						srcSet={assetUrl('/assets/posters/mobile/dougong.webp')}
						type="image/webp"
					/>
					<img src={assetUrl('/assets/posters/dougong.webp')} alt="" decoding="async" />
				</picture>
			)}
			<WorldTitle
				key={chapter}
				opening={chapter === 'turn'}
				title={title}
				text={body[chapter]}
				more={foot[chapter] && <small>{foot[chapter]}</small>}
			/>
			{broken ? (
				<p className="dg-error">{tx('模型未能载入，请刷新后重试。')}</p>
			) : (
				<>
					<Hint>
						<span className="dg-controls">{hints[chapter]}</span>
						<span className="dg-keys">{keys}</span>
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
						shown={shown}
					/>
				</>
			)}
		</WorldStage>
	)
}
export { Dougong as worldRenderer }
