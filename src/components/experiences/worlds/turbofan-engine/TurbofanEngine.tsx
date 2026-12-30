import { Fan, Path, Flame, Wind, AirplaneTakeoff } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { CORE_SHARE, FLOW } from './airway'
import { SHOTS, type Shot } from './framing'
import { OUTSIDE, parcel } from './process'
import { arrived, publish, type Moment } from './journey'
import { EngineScene, type SceneHandle } from './TurbofanScene'
import './styles/turbofan.css'

export function TurbofanEngine({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n(),
		zh = useI18n().locale === 'zh'
	const incoming = useIncomingShareState()
	const [moment, setMoment] = useState<Moment>(() => arrived(incoming))
	const [epoch, reset] = useState(0)
	const scene = useRef<SceneHandle | null>(null)
	const { shot, value } = moment
	const enter = (shot: Shot) => {
		setMoment({ shot, value: null })
		reset(n => n + 1)
	}
	const shown = value !== null
	const level = value ?? 0
	const quiet = shot === 'throttle' && value === 0
	const names = {
		fan: tx('转起来'),
		split: tx('劈成两路'),
		press: tx('压紧'),
		fire: tx('点着'),
		blade: tx('比熔点还热'),
		wake: tx('谁在推'),
		throttle: tx('吞一口'),
	}
	const chapters = [
		{ id: 'fan', label: names.fan, icon: Fan },
		{ id: 'split', label: names.split, icon: Path },
		{ id: 'fire', label: names.fire, icon: Flame },
		{ id: 'wake', label: names.wake, icon: Wind },
		{ id: 'throttle', label: names.throttle, icon: AirplaneTakeoff },
	] as const
	const steps: Step<Shot>[] = SHOTS.map(id => ({
		id,
		chapter: id === 'press' ? 'split' : id === 'blade' ? 'fire' : id,
		title: names[id],
		enter: () => enter(id),
		show: () => scene.current?.act(),
		seconds: id === 'throttle' ? 11 : 6,
	}))
	const { diameter, temperature } = parcel(level)
	const size = tx('直径 {d} 厘米').replace('{d}', String(Math.round(diameter * 1000) / 10))
	const heat = tx('{c} 摄氏度').replace('{c}', String(Math.round(temperature - 273.15)))
	const thrust = Math.round(100 * OUTSIDE)
	const full = level > 0.5
	const words = {
		fan: {
			title: zh ? (
				<>
					{tx('这么大的风扇，')}
					<br />
					{tx('里面到底在烧什么？')}
				</>
			) : (
				tx('这么大的风扇，里面到底在烧什么？')
			),
			text: shown ? tx('停了机，风也能吹动叶片。') : tx('这圈叶片直径 3.25 米。用手拨一下。'),
			label: tx('拖动风扇叶片，让它转起来'),
		},
		split: {
			title: tx('十份空气，约九份绕过火焰'),
			text: !shown
				? tx('拖动金色细尘，看它走哪条路。')
				: level < CORE_SHARE
					? tx('只剩一份往里钻。怎么越走越挤？')
					: tx('它绕开了火。往轴心拖一点呢？'),
			label: tx('把细尘拖向轴心或外沿'),
		},
		press: {
			title: tx('这一份，能压多小？'),
			text: level > 0.95 ? tx('空气压热了，火从哪来？') : tx('把这团空气往叶片深处推。'),
			label: tx('推着空气穿过压气机'),
		},
		fire: {
			title: tx('烧的是航空煤油'),
			text:
				level > 0.29
					? tx('火更旺了，叶片受得了吗？')
					: shown
						? tx('内圈停了油，外圈还在烧。')
						: tx('点一下内圈喷嘴，让它也喷出油雾。'),
			label: tx('点按切换内圈供油，拖动调节供油量'),
		},
		blade: {
			title: tx('热气比叶片熔点还高'),
			text: full ? tx('边缘先红。后段涡轮带谁转？') : tx('冷气贴着叶面。按住小孔试试。'),
			label: tx('堵住或松开叶片上的冷却孔'),
		},
		wake: {
			title: tx('涡轮带风扇转，谁在推？'),
			text: full
				? tx('风扇吹出的外圈气流，推力约占 {p}%。').replace('{p}', String(thrust))
				: tx('点一下吊布，看哪块被吹得更高。'),
			label: tx('让两股气流吹动吊布'),
		},
		throttle: {
			title: tx('风扇一秒吸多少？'),
			text:
				level >= 0.99
					? tx('约 {m} 吨空气。慢慢收回油门。').replace('{m}', (FLOW / 1000).toFixed(2))
					: tx('推起油门，再收回来。'),
			label: tx('上下拖动油门，收到底停机'),
		},
	}[shot]
	useShareableState({ state: publish(moment), summary: quiet ? undefined : words.text })
	const scalar = shot === 'press' || shot === 'throttle' || shot === 'split' || shot === 'fire'
	return (
		<WorldStage id="turbofan-engine" controls={controls} label={tx('一口气')} shade="none">
			<EngineScene
				moment={moment}
				epoch={epoch}
				controls={scene}
				onInput={setMoment}
				label={words.label}
				scalar={scalar}
				valueText={shot === 'press' ? size + ' · ' + heat : shot === 'split' ? words.text : undefined}
			/>
			<WorldTitle
				key={shot}
				className={'tf-words tf-' + shot + (quiet ? ' is-quiet' : '')}
				opening={shot === 'fan'}
				title={words.title}
				text={shot === 'wake' && full ? <span className="tf-comparison">{words.text}</span> : words.text}
				more={
					shot === 'press' ? (
						<span className="tf-heat">
							<span>{size}</span>
							<i> · </i>
							<span>{heat}</span>
						</span>
					) : undefined
				}
			/>
			{['split', 'press', 'fire', 'blade', 'wake'].includes(shot) && (
				<small data-experience-overlay="true" className={'tf-note tf-note-' + shot}>
					{shot === 'split' || shot === 'wake'
						? tx('气流放慢 120 倍')
						: shot === 'press'
							? tx('气团放大，转速放慢 120 倍')
							: shot === 'blade'
								? tx('叶片放大，气膜与温变示意')
								: tx('燃烧示意，转速放慢 120 倍')}
				</small>
			)}
			<StepBar
				world="turbofan-engine"
				steps={steps}
				chapters={chapters}
				label={tx('跟着空气走')}
				now={shot}
				shown={shown}
			/>
		</WorldStage>
	)
}
