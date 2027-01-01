import { useCollector } from '~/components/cabinet/collect'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
	ArrowCounterClockwise,
	ArrowDown,
	ArrowUUpLeft,
	CircleNotch,
	LinkSimple,
	Pause,
	PencilSimpleLine,
	Play,
	Scissors,
	SlidersHorizontal,
	Spiral,
	Trash,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { useSiteBgm, useSoundTurnedOn } from '~/lib/site-bgm'
import { Workbench } from './workbench'
import { CHAPTERS, type Chapter } from './shot'
import { CAUGHT_AT, publish, restore, shown } from './moment'
import './styles/sewing.css'

const id = 'sewing-machine'

export function SewingMachine({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const incoming = useIncomingShareState()
	const [initial] = useState(() => restore(incoming, worldPrefersReducedMotion()))
	const [m, setMoment] = useState(initial)
	const collector = useCollector()
	const { muted } = useSiteBgm()
	const prompt = useRef<HTMLSpanElement>(null)
	const canvas = useRef<HTMLCanvasElement>(null),
		scene = useRef<Workbench | null>(null)
	const [failed, setFailed] = useState(false)

	useEffect(() => {
		let active = true, offCentre = false
		// Do not create a second WebGL context during strict mode's test mount.
		Promise.resolve()
			.then(() => {
				if (!active || !canvas.current) return
				// A single turn can leave the centre and come back before release.
				// Follow the dial during input because display updates are throttled.
				const room = new Workbench(canvas.current, initial, next => {
					if (next.step !== 'tension' || next.playing) offCentre = false
					setMoment(next)
				}, () => prompt.current?.getBoundingClientRect(), dial => {
					if (!collector.manual) { offCentre = false; return }
					if (Math.abs(dial.t - .5) > .13) offCentre = true
					if (offCentre && shown(dial)) {
						offCentre = false
						void collector.give({ id: 'sewing-machine' })
					}
				})
				scene.current = room
				room.sound.setMuted(muteOnLoad.current)
				return room.start()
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
	}, [initial, collector])
	const muteOnLoad = useRef(muted)
	useEffect(() => {
		muteOnLoad.current = muted
		scene.current?.sound.setMuted(muted)
	}, [muted])
	useSoundTurnedOn(() => {
		scene.current?.sound.setMuted(false)
		scene.current?.sound.unlock()
	})
	const { step, t, other, playing } = m
	const finished = shown(m)
	const caught = t >= CAUGHT_AT
	const hasLine = m.pattern.lines.length > 0
	const opening = step === 'whole'
	const titles = {
		whole: tx('针又退了回来，线怎么锁住的？'),
		dive: tx('针眼长在针尖上'),
		catch: caught ? tx('钩尖钻了进去') : tx('针一退，线就鼓起来'),
		cast: tx('不是针穿过去，是线圈套过整卷底线'),
		tension: tx('两边一样紧，扣才藏在布里'),
		unpick: tx('有的线一拉到底，有的拉不动'),
		draw: tx('你画到哪儿，针就缝到哪儿'),
	}
	const body = {
		whole: tx('手缝要让整根针穿过去。转一转手轮，看红线怎样留在布上。'),
		dive: t < 0.71 ? tx('把针往下拖，看红线从哪儿钻进布里。') : tx('看针尖下面，圆盘里藏着一卷白线。'),
		catch: caught ? tx('往回拖一点，看看钩尖到的时候，针正往哪儿走。') : tx('慢慢往右拖，盯住针背和红线之间的缝隙。'),
		cast:
			t < 0.22
				? tx('盯住钩子带着的两股红线。中间那卷白线叫底线。')
				: t < 0.736
					? tx('来回拖，看一股从前面走，另一股绕到背后。')
					: t < 0.898
						? tx('钩子松开了。看红圈里还留着什么。')
						: tx('挑线杆收回红线，白线也被带进了布里。'),
		tension:
			t > 0.15 && t < 0.85
				? tx('拧一下，看红线和白线把扣往哪边拽。')
				: t > 0.5
					? tx('红线太紧，把白线拽到了布面上。')
					: tx('红线太松，白线把它拽到了布底。'),
		unpick: finished
			? tx('上面只剩针孔。下面的白线还扣着下一针。')
			: t >= 0.996
				? tx('上面的线拆完了。再拉拉下面这根。')
				: other > 0.81
					? tx('白线还扣着下一针。再拉拉上面的线头。')
					: tx('拉拉右边的两个线头。上面缝的是单线链式，下面是锁式。'),
		draw: m.full
			? tx('这块布缝满了。撤销一笔，或换块布继续。')
			: m.poised || playing
				? tx('从线头接着画，或换个地方起笔，缝自己的花样。')
				: hasLine
					? tx('抬手就停针。换个地方，可以再添一笔。')
					: tx('在布上画条弧线，或写下名字的首字母。'),
	}
	const hints = {
		whole: tx('正反拖动手轮 · 线已加粗'),
		dive: tx('上下拖动 · 放大剖面'),
		catch: tx('左右拖动 · 放大剖面'),
		cast: tx('左右拖动 · 放大剖面'),
		tension: tx('拖动旋钮 · 放大剖面'),
		unpick: tx('从收尾处拉 · 放大示意'),
		draw: tx('用手带布 · 线已加粗'),
	}
	const keys = {
		whole: tx('拖动右边的手轮，或按方向键正反转。回车键开停。'),
		dive: tx('上下拖动针，或用上下键扎针和退针。'),
		catch: tx('左右拖动或按左右键，慢转手轮。'),
		cast: tx('左右拖动或按左右键，回看线圈。回车键开停。'),
		tension: tx('拧动夹线盘或按左右键，调整红线的松紧。'),
		unpick:
			m.row === 'chain'
				? tx('选中上面的链式线迹。按右键拉线，按下键换到下面。')
				: tx('选中下面的锁式线迹。按右键拉线，按上键换到上面。'),
		draw: tx('方向键移动，回车键落针或抬针，退格键撤销上一笔。'),
	}
	const chapters = [
		{ id: 'whole', label: tx('转手轮'), icon: CircleNotch },
		{ id: 'dive', label: tx('扎下去'), icon: ArrowDown },
		{ id: 'catch', label: tx('抓住圈'), icon: LinkSimple },
		{ id: 'cast', label: tx('套过去'), icon: Spiral },
		{ id: 'tension', label: tx('拉紧'), icon: SlidersHorizontal },
		{ id: 'unpick', label: tx('拆线'), icon: Scissors },
		{ id: 'draw', label: tx('缝一条'), icon: PencilSimpleLine },
	] as const
	const steps: Step<Chapter>[] = CHAPTERS.map(chapter => ({
		id: chapter,
		chapter,
		title: titles[chapter],
		enter: () => scene.current?.go(chapter),
		show: chapter === 'whole' ? undefined : () => scene.current?.show(),
		seconds: chapter === 'cast' && playing ? 13 : undefined,
	}))
	const reset = finished || (step === 'unpick' && (other > 0 || t > 0))
	useShareableState({
		state: publish(m),
		question: titles.whole,
		summary: opening ? tx('跟着红线钻进布底下。') : titles[step],
	})
	useShareCapture(useCallback(() => scene.current?.capture() ?? null, []))
	return (
		<WorldStage id={id} label={tx('缝纫机')} controls={controls} shade="none">
			<canvas className="sew-room" data-shot={step} ref={canvas} tabIndex={0} aria-label={keys[step]} />
			<WorldTitle
				key={step}
				opening={opening}
				title={titles[step]}
				text={body[step].match(/[^。]+。?/g)?.map((line, i) => (
					<span key={i}>{line}</span>
				))}
			/>
			<Hint>
				{m.prompt ? (
					<span ref={prompt} className="sew-point" style={{ left: m.prompt[0], top: m.prompt[1] }}>
						{tx('接着缝')}
					</span>
				) : (
					hints[step]
				)}
			</Hint>
			<Tools>
				{step === 'draw' && hasLine && !playing ? (
					<>
						<Tool icon={ArrowUUpLeft} label={tx('撤销上一笔')} onClick={() => scene.current?.undo()} />
						<Tool icon={Trash} label={tx('换一块布')} onClick={() => scene.current?.undo(true)} />
					</>
				) : (
					<Tool
						icon={playing ? Pause : reset && !opening ? ArrowCounterClockwise : Play}
						label={playing ? tx('停下') : opening ? tx('继续缝') : reset ? tx('再看一次') : tx('演示')}
						onClick={() => (playing ? scene.current?.pause() : scene.current?.show(reset))}
					/>
				)}
			</Tools>
			{failed && <p className="sew-unavailable">{tx('暂时无法显示缝纫机，请刷新页面。')}</p>}
			<StepBar
				world={id}
				now={step}
				label={tx('看缝纫机怎样走线')}
				shown={finished && (!playing || opening)}
				steps={steps}
				chapters={chapters}
			/>
		</WorldStage>
	)
}
export { SewingMachine as worldRenderer }
