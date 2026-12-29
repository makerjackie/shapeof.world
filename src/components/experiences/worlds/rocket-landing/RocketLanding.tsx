import { useEffect, useRef, useState } from 'react'
import { Anchor, ArrowDown, CaretDown, CaretUp, Flame } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Pin, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'

import { CHAPTERS, EXAMPLE_MS, MAX_MS, type Chapter } from './descent'
import { player, type Status } from './player'
import './styles/rocket-landing.css'

export function RocketLanding({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const english = useI18n().locale === 'en'
	const incoming = useIncomingShareState()
	const calm = useWorldReducedMotion()
	// Only new links carry "scene". All legacy combinations of camera, flight
	// clock, panels and recorded controls deliberately start on the falling shot.
	const [initial] = useState(() => ({
		chapter: readOption(incoming, 'scene', CHAPTERS, 'drop'),
		offset: readNumber(incoming, 'ms', -EXAMPLE_MS, { min: -MAX_MS, max: MAX_MS }),
		elapsed: incoming.scene === 'drop' ? readNumber(incoming, 'elapsed', -1, { min: -1, max: 40 }) : -1,
	}))
	const [ui, setUI] = useState<Status>({
		chapter: initial.chapter,
		offset: initial.offset,
		shown: false,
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
		try {
			studio.current = player(host.current!, control.current!, initial, worldPrefersReducedMotion(), setUI)
		} catch (err) {
			console.error(err)
			setFailed(true)
		}
		return () => {
			studio.current?.dispose()
			studio.current = null
		}
	}, [initial])
	useEffect(() => studio.current?.motion(calm), [calm])
	useShareableState({
		state:
			chapter === 'burn'
				? { scene: chapter, ms: ui.offset }
				: chapter === 'drop' && !ui.playing
					? { scene: chapter, elapsed: +ui.elapsed.toFixed(3) }
					: { scene: chapter },
	})
	useShareCapture(() => studio.current?.capture() ?? null)

	const question = tx('这么高的火箭，怎么站着落在船上？')
	const stop = tx('以前这一截每次都扔进海里。')
	const steps: Step<Chapter>[] = [
		{ id: 'drop', chapter: 'drop', title: question, enter: () => studio.current?.enter('drop'), seconds: 18 },
		{
			id: 'burn',
			chapter: 'burn',
			title: tx('它悬停不了'),
			enter: () => studio.current?.enter('burn'),
			show: () => studio.current?.show(),
		},
		{ id: 'home', chapter: 'home', title: stop, enter: () => studio.current?.enter('home') },
	]
	const help = ui.ended
		? tx('轻点重播，向左拖动倒回去。')
		: ui.playing
			? tx('按住暂停，向左拖动倒回去。')
			: tx('左右拖动回看，轻点继续。')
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
			? tx('离甲板 {m} 米就停了，又往上飞。').replace('{m}', String(+ui.value.toFixed(1)))
			: ui.result === 'crash'
				? tx('每秒 {v} 米，撞上甲板。').replace('{v}', String(+ui.value.toFixed(1)))
				: ui.offset === 0
					? tx('碰到甲板，速度刚好归零。')
					: tx('落在允许的误差内。')
	const choose = tx('上下拖火苗，选点火时刻。')

	return (
		<WorldStage id="rocket-landing" label={question} controls={controls} shade="none">
			<div
				className="rl-theatre"
				data-scene={chapter}
				ref={host}
				role={chapter === 'drop' ? 'button' : 'img'}
				tabIndex={chapter === 'drop' ? 0 : undefined}
				aria-label={chapter === 'drop' ? help : chapter === 'burn' ? result : stop}
				onKeyDown={(event) => {
					if (chapter === 'drop' && (event.key === 'Enter' || event.key === ' ')) {
						event.preventDefault()
						studio.current?.toggle()
					}
				}}
			/>
			<div className="rl-pin" ref={control} data-experience-overlay="true" hidden={chapter !== 'burn'}>
				<CaretUp weight="bold" />
				<Pin label={choose} onClick={() => studio.current?.cycle()} />
				<Flame className="rl-fire" weight="fill" />
				<CaretDown weight="bold" />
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
			) : chapter === 'burn' ? (
				<WorldTitle
					key="burn"
					className="rl-copy rl-decision"
					title={tx('它悬停不了')}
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
							<small>{tx('固定油门，点火区放大，烟迹错开示意')}</small>
						</>
					}
				/>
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
					text={tx('火箭固定好，船员才登船。')}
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
				shown={ui.shown}
				steps={steps}
				chapters={[
					{ id: 'drop', label: tx('掉下来'), icon: ArrowDown },
					{ id: 'burn', label: tx('只有一次'), icon: Flame },
					{ id: 'home', label: tx('站住'), icon: Anchor },
				]}
			/>
		</WorldStage>
	)
}
