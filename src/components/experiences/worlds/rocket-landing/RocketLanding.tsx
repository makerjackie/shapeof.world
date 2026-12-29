import { useContext, useEffect, useRef, useState } from 'react'
import {
	Anchor,
	ArrowDown,
	ArrowLeft,
	ArrowRight,
	ArrowsClockwise,
	CaretDown,
	CaretLeft,
	CaretRight,
	CaretUp,
	Flame,
	Crosshair,
	Wind,
	Timer,
	ArrowCounterClockwise,
} from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { ShareStateContext, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Pin, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { encodeShareState } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'

import { CHAPTERS, type Chapter } from './descent'
import { player } from './player'
import { TRIES } from './practice'
import { publishMoment, restore, type Status } from './selection'
import './styles/rocket-landing.css'

export function RocketLanding({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const english = useI18n().locale === 'en'
	const incoming = useIncomingShareState()
	const share = useContext(ShareStateContext)
	const calm = useWorldReducedMotion()
	// Only new links carry "scene". All legacy combinations of camera, flight
	// clock, panels and recorded controls deliberately start on the falling shot.
	const [initial] = useState(() => restore(incoming))
	const [ui, setUI] = useState<Status>({
		...initial,
		speed: 0,
		heat: 0,
		miss: 0,
		shown: initial.chapter === 'home',
		playing: !calm,
		ended: false,
		accelerated: false,
		value: 0,
		elapsed: 0,
	})
	const [failed, setFailed] = useState(false)
	const { chapter } = ui
	const host = useRef<HTMLDivElement>(null)
	const control = useRef<HTMLDivElement>(null)
	const studio = useRef<ReturnType<typeof player> | null>(null)

	useEffect(() => {
		// A mount discarded in this turn (including React's development
		// probe) should never allocate a context or request nine maps.
		let active = true
		queueMicrotask(() => {
			if (!active) return
			try {
				studio.current = player(host.current!, control.current!, initial, worldPrefersReducedMotion(), setUI)
			} catch (err) {
				console.error(err)
				setFailed(true)
			}
		})
		return () => {
			active = false
			studio.current?.dispose()
			studio.current = null
		}
	}, [initial])
	useEffect(() => studio.current?.motion(calm), [calm])
	useShareCapture(() => studio.current?.capture() ?? null)
	// Visible readouts refresh at 10 Hz. Sample the actual clock just before
	// the shell builds a URL, without making React render every 3D frame.
	useEffect(() => {
		if (!share) return
		const stamp = () => {
			const shot = studio.current?.status()
			if (shot?.playing) share.current = { ...share.current, packed: encodeShareState(publishMoment(shot)) }
		}
		window.addEventListener('click', stamp, true)
		return () => window.removeEventListener('click', stamp, true)
	}, [share])

	const question = tx('这么高的火箭，怎么站着落在船上？')
	const stop = tx('以前这一截每次都扔进海里。')
	const titles = {
		drop: question,
		flip: tx('喷一下，转多久？'),
		entry: tx('再入，就是飞回大气层'),
		steer: tx('不点火，怎么拐弯？'),
		burn: tx('它悬停不了'),
		fire: tx('你来点火'),
		home: stop,
	}
	const steps: Step<Chapter>[] = CHAPTERS.map((id) => ({
		id,
		chapter: id,
		title: titles[id],
		enter: () => studio.current?.enter(id),
		show: id === 'drop' || id === 'home' ? undefined : () => studio.current?.show(),
		seconds: { drop: 20, flip: 5.8, entry: 6.7, steer: 4, burn: 4.8, fire: 8.8, home: 14 }[id],
	}))
	const help = ui.ended ? tx('轻点重播，向左拖动倒回去。') : ui.playing ? tx('按住暂停，向左拖动倒回去。') : tx('左右拖动回看，轻点继续。')
	const time = String(Math.abs(ui.offset) / 1000)
	const moment =
		ui.result === 'climb'
			? tx('早了 {t} 秒').replace('{t}', time)
			: ui.result === 'crash'
				? tx('晚了 {t} 秒').replace('{t}', time)
				: ui.offset === 0
					? tx('刚刚好')
					: tx('落稳了')
	const result =
		ui.result === 'climb'
			? tx('离甲板还有 {m} 米，就往回升了。').replace('{m}', String(+ui.value.toFixed(1)))
			: ui.result === 'crash'
				? tx('每秒 {v} 米，撞上甲板。').replace('{v}', String(+ui.value.toFixed(1)))
				: ui.offset === 0
					? tx('碰到甲板，速度刚好归零。')
					: tx('脚碰到甲板，稳稳停住了。')
	const choose = tx('上下拖火苗，选点火时刻。')
	const flip =
		ui.spin > 1
			? tx('再点 {n} 下左喷口，才能停住。').replace('{n}', String(ui.spin))
			: ui.spin < -1
				? tx('再点 {n} 下右喷口，才能停住。').replace('{n}', String(-ui.spin))
				: ui.spin > 0
					? tx('还在转。用左喷口刹住。')
					: ui.spin < 0
						? tx('还在转。用右喷口刹住。')
						: ui.shown
							? tx('太空里几乎没空气，得反着喷才停。')
							: tx('它还在往上飞。点一下喷口。')
	const fin = tx('左右掰格栅舵，把光圈移到船上。')
	const onDeck = Math.abs(ui.miss) <= 14
	const ready = chapter === 'fire' && !ui.result && !ui.playing
	const firing = ui.ignition !== null
	const outcome =
		ui.result === 'climb'
			? tx('点早了，又升起来了。')
			: ui.result === 'crash'
				? firing
					? tx('点晚了，没能刹住。')
					: tx('没点火，撞上了甲板。')
				: tx('脚一碰甲板，发动机就关了。')
	const instruction = ui.result
		? outcome
		: ui.ignition !== null && ui.elapsed >= ui.ignition
			? tx('点着了，看看能不能落稳。')
			: ui.demonstrator
				? tx('看喷管什么时候对上亮光。')
				: tx('喷管对上两道亮光时，点火。')
	const retry = ui.trial === TRIES && !ui.demonstrator ? tx('再试 4 次') : tx('再来一次')
	const fireAction = ui.result ? retry : !ready ? tx('点火') : ui.elapsed > 0 ? tx('继续') : tx('开始下落')
	const label = { drop: help, flip, entry: tx('比较开关发动机时箭底受热的强弱'), steer: fin, burn: result, fire: instruction, home: stop }
	const active = chapter === 'burn' || chapter === 'steer'
	const shared =
		chapter === 'burn'
			? moment
			: chapter === 'steer' && onDeck
				? tx('对准了')
				: chapter === 'fire' && ui.result
					? outcome
					: chapter === 'entry'
						? tx('受热示意 {q}%').replace('{q}', String(Math.round(ui.heat * 100)))
						: undefined
	useShareableState({ state: publishMoment(ui), summary: shared, question: titles[chapter] })

	return (
		<WorldStage id="rocket-landing" label={question} controls={controls} shade="none">
			<div
				className="rl-theatre"
				data-scene={chapter}
				data-coda={chapter === 'home' ? (ui.ended ? 'still' : ui.shown ? 'words' : 'sea') : undefined}
				ref={host}
				role={chapter === 'drop' ? 'button' : 'img'}
				tabIndex={chapter === 'drop' ? 0 : undefined}
				aria-label={label[chapter]}
				onKeyDown={(event) => {
					if (chapter === 'drop' && (event.key === 'Enter' || event.key === ' ')) {
						event.preventDefault()
						studio.current?.toggle()
					}
				}}
			/>
			<div className={chapter === 'steer' ? 'rl-pin rl-fin' : 'rl-pin'} ref={control} data-experience-overlay="true" hidden={!active}>
				{chapter === 'steer' ? <CaretLeft weight="bold" /> : <CaretUp weight="bold" />}
				<Pin label={chapter === 'steer' ? fin : choose} onClick={() => studio.current?.cycle()} />
				{chapter === 'steer' ? (
					<CaretRight weight="bold" />
				) : (
					<>
						<Flame className="rl-fire" weight="fill" />
						<CaretDown weight="bold" />
					</>
				)}
			</div>
			{chapter === 'drop' ? (
				<WorldTitle
					key="drop"
					className="rl-copy"
					opening
					title={
						english ? (
							question
						) : (
							<>
								<span>{tx('这么高的火箭，')}</span>
								<span>{tx('怎么站着落在船上？')}</span>
							</>
						)
					}
					text={help}
					more={<small>{ui.accelerated ? tx('着陆模拟 · 加速中') : tx('着陆模拟')}</small>}
				/>
			) : chapter === 'flip' ? (
				<WorldTitle key="flip" className="rl-copy rl-decision" title={titles.flip} text={flip}>
					<Action outline icon={ArrowLeft} onClick={() => studio.current?.nozzle(-1)}>
						{tx('左喷口')}
					</Action>
					<Action outline icon={ArrowRight} onClick={() => studio.current?.nozzle(1)}>
						{tx('右喷口')}
					</Action>
				</WorldTitle>
			) : chapter === 'entry' ? (
				<WorldTitle
					key="entry"
					className="rl-copy rl-decision"
					title={titles.entry}
					text={
						ui.braking
							? ui.ended
								? tx('同一高度，不点火算 100%。')
								: tx('3 台发动机一起减速，箭底就没那么热。')
							: tx('没减速，箭底更热了。')
					}
					more={
						<div className="rl-entry" aria-live={ui.ended ? 'polite' : 'off'}>
							<strong>{tx('每秒 {v} 米').replace('{v}', String(Math.round(ui.speed)))}</strong>
							<span>{tx('受热示意 {q}%').replace('{q}', String(Math.round(ui.heat * 100)))}</span>
						</div>
					}
				>
					<Action outline icon={ArrowCounterClockwise} onClick={() => studio.current?.compare()}>
						{ui.braking ? tx('关掉再放') : tx('点火再放')}
					</Action>
				</WorldTitle>
			) : chapter === 'steer' ? (
				<WorldTitle
					key="steer"
					className="rl-copy rl-decision"
					title={titles.steer}
					text={onDeck ? tx('空气推着舵，落点移到了船上。') : fin}
					more={
						<>
							<div className="rl-entry" aria-live="polite">
								<strong>{onDeck ? tx('对准了') : tx('还差 {m} 米').replace('{m}', String(Math.abs(Math.round(ui.miss))))}</strong>
							</div>
							<small>{tx('船和倾斜角度放大示意')}</small>
						</>
					}
				/>
			) : chapter === 'burn' ? (
				<WorldTitle
					key="burn"
					className="rl-copy rl-decision"
					title={titles.burn}
					text={
						<>
							{tx('油门开到最小，推力也比重力大。')}
							<br />
							{choose}
						</>
					}
					more={
						<>
							<div className="rl-result" aria-live="polite">
								<strong>{moment}</strong>
								<span>{result}</span>
							</div>
							<small>{tx('油门固定，点火区放大，烟迹错开示意')}</small>
						</>
					}
				/>
			) : chapter === 'fire' ? (
				<WorldTitle
					key="fire"
					className="rl-copy rl-decision"
					title={titles.fire}
					text={<span aria-live="polite">{instruction}</span>}
					more={
						<small>
							{ui.demonstrator ? tx('点火示范') : tx('第 {n} 次，共 4 次').replace('{n}', String(ui.trial))}　{tx('自动调油门')}
						</small>
					}
				>
					{(ui.result || ready || !firing) && (
						<div
							className="rl-trigger"
							onPointerDown={(event) => {
								if (!ui.result && !ready && !firing && event.isPrimary && event.button === 0) {
									event.preventDefault()
									studio.current?.ignite(event.timeStamp)
								}
							}}
						>
							<Action outline icon={ui.result ? ArrowCounterClockwise : Flame} onClick={() => studio.current?.ignite()}>
								{fireAction}
							</Action>
						</div>
					)}
				</WorldTitle>
			) : (
				<WorldTitle
					key="home"
					className="rl-copy"
					opening
					title={
						english ? (
							stop
						) : (
							<>
								<span>{tx('以前这一截')}</span>
								<span>{tx('每次都扔进海里。')}</span>
							</>
						)
					}
				/>
			)}
			{failed && (
				<div className="rl-error" role="alert">
					{tx('三维画面未能启动，请重新载入或开启浏览器硬件加速。')}
				</div>
			)}
			<StepBar
				world="rocket-landing"
				label={tx('站着回来')}
				now={chapter}
				shown={chapter !== 'home' && ui.shown}
				steps={steps}
				chapters={[
					{ id: 'drop', label: tx('下落'), icon: ArrowDown },
					{ id: 'flip', label: tx('翻身'), icon: ArrowsClockwise },
					{ id: 'entry', label: tx('再入'), icon: Wind },
					{ id: 'steer', label: tx('转向'), icon: Crosshair },
					{ id: 'burn', label: tx('时机'), icon: Timer },
					{ id: 'fire', label: tx('点火'), icon: Flame },
					{ id: 'home', label: tx('站住'), icon: Anchor },
				]}
			/>
		</WorldStage>
	)
}
