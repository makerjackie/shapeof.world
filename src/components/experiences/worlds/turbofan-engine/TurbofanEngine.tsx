import { Fan, Path, Wind } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { CORE_SHARE } from './airway'
import { SHOTS, type Shot } from './framing'
import { DESIGN } from './model'
import { EngineScene, type SceneHandle } from './TurbofanScene'
import './styles/turbofan.css'

export function TurbofanEngine({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n(),
		zh = useI18n().locale === 'zh'
	const incoming = useIncomingShareState()
	const [shot, setShot] = useState<Shot>(() => readOption(incoming, 'breath', SHOTS, 'fan'))
	const [spun, setSpun] = useState(false)
	const [source, trace] = useState<number | null>(() =>
		shot === 'split' && incoming.dust ? readNumber(incoming, 'dust', 0.046, { min: 0.012, max: 0.978 }) : null,
	)
	const scene = useRef<SceneHandle | null>(null)
	useShareableState({ state: { breath: shot, ...(shot === 'split' && source !== null ? { dust: source } : {}) } })
	const enter = (here: Shot) => {
		setShot(here)
		setSpun(false)
		trace(null)
	}
	const chapters = [
		{ id: 'fan', label: tx('转起来'), icon: Fan },
		{ id: 'split', label: tx('劈成两路'), icon: Path },
		{ id: 'wake', label: tx('谁在推'), icon: Wind },
	] as const
	const steps: Step<Shot>[] = chapters.map(({ id, label }) => ({
		id,
		chapter: id,
		title: label,
		enter: () => enter(id),
		show: id === 'fan' ? () => scene.current?.flick() : id === 'split' ? () => trace(0.047) : undefined,
	}))
	const shown = shot === 'fan' ? spun : shot === 'split' ? source !== null : true
	const title =
		shot === 'fan' ? (
			zh ? (
				<>
					{tx('这么大的风扇，')}
					<br />
					{tx('里面到底在烧什么？')}
				</>
			) : (
				tx('这么大的风扇，里面到底在烧什么？')
			)
		) : shot === 'split' ? (
			tx('十份空气，约九份绕过火焰')
		) : (
			tx('谁在推飞机？')
		)
	const text =
		shot === 'fan'
			? spun
				? tx('停了机，风也能吹动叶片。')
				: tx('这圈叶片直径 3.25 米。用手拨一下。')
			: shot === 'split'
				? source === null
					? tx('拖动入口的金色细尘，看它走哪条路。')
					: source < CORE_SHARE
						? tx('它钻进燃烧室，让喷进来的油烧起来。')
						: tx('它走外圈，没碰到火就喷了出去。')
				: tx('涡轮带动风扇。左边的外圈气流提供约 {share}% 的推力。').replace(
						'{share}',
						String(Math.round((100 * DESIGN.fanThrust) / DESIGN.thrust)),
					)
	return (
		<WorldStage id="turbofan-engine" controls={controls} label={tx('一口气')} shade="none">
			<EngineScene
				controls={scene}
				shot={shot}
				source={source}
				onTrace={trace}
				onSpin={() => setSpun(true)}
				label={
					shot === 'fan'
						? tx('拖动风扇叶片，让它转起来')
						: shot === 'split'
							? tx('把细尘拖向轴心或外沿')
							: tx('两股风吹过积水和防尘布')
				}
			/>
			<WorldTitle
				key={shot}
				className="tf-words"
				opening={shot === 'fan'}
				title={title}
				text={text}
				more={
					shot === 'split' ? (
						<small>{tx('气流示意，放慢 120 倍')}</small>
					) : shot === 'wake' ? (
						<small>{tx('模型估算，两股风分开示意')}</small>
					) : undefined
				}
			/>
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
