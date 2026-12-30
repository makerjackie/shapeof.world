import {
	ArrowCounterClockwise,
	ArrowUpRight,
	Brain,
	Eye,
	HandPalm,
	HandTap,
	Info,
	Path,
	Timer,
	Wind,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import {
	Action,
	StepBar,
	Tabs,
	Transport,
	Tool,
	Tools,
	WorldStage,
	WorldTitle,
	type Step,
} from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { assetUrl } from '~/lib/asset-host'
import { useExperienceI18n } from '~/i18n/experience'
import { FAST_ESCAPE_MS, freshTrial, slowdown, type Trial, type View } from './model'
import { restore, share, type Sight } from './settings'
import { Stage, type SignalPhase } from './stage'
import './styles/flybody.css'

function Comparison({ scores, shared }: { scores: number[]; shared: boolean }) {
	const tx = useExperienceI18n()
	const best = Math.min(...scores)
	const length = Math.max(best, FAST_ESCAPE_MS)
	return (
		<div className="fly-times" aria-live="polite" data-shared={shared}>
			<div className="fly-quick">
				<span>{tx('果蝇起飞')}</span>
				<strong>{tx('约 30 毫秒')}</strong>
			</div>
			<div className="fly-track" aria-hidden="true">
				<i style={{ width: (100 * FAST_ESCAPE_MS) / length + '%' }} />
				<i style={{ width: (100 * best) / length + '%' }} />
			</div>
			<div className="fly-best">
				<span>{tx(shared ? '对方最快的一次' : '你最快的一次')}</span>
				<strong>
					{best} {tx('毫秒')}
				</strong>
			</div>
		</div>
	)
}

function ReactionTitle({ state, press, shared }: { state: Trial; press: () => void; shared: boolean }) {
	const tx = useExperienceI18n()
	const { phase, scores } = state
	if (phase === 'done')
		return (
			<WorldTitle title={tx('它又回来了')} more={<Comparison scores={scores} shared={shared} />}>
				<Action icon={ArrowCounterClockwise} onClick={press}>
					{tx(shared ? '我也试试' : '再试三次')}
				</Action>
			</WorldTitle>
		)
	const message =
		phase === 'cue'
			? tx('现在点')
			: phase === 'early'
				? tx('早了，再等影子')
				: phase === 'hit'
					? tx('躲开了')
					: phase === 'wait'
						? tx('等影子落下来')
						: tx('这回换你躲')
	return (
		<WorldTitle
			title={<span aria-live="polite">{message}</span>}
			text={
				phase === 'start' ? (
					tx('看见手影就点。三次取最快。')
				) : phase === 'hit' ? (
					<>
						{scores.at(-1)} {tx('毫秒')}
					</>
				) : (
					tx('点画面或按空格。')
				)
			}
			more={
				phase !== 'start' && (
					<div className="fly-trials">
						{[0, 1, 2].map((i) => (
							<i key={i} data-hit={i < scores.length} />
						))}
					</div>
				)
			}
		>
			{phase === 'start' && (
				<Action outline onClick={press}>
					{tx('我准备好了')}
				</Action>
			)}
		</WorldTitle>
	)
}

function Notes({ onClose, view }: { onClose: () => void; view: View }) {
	const tx = useExperienceI18n()
	return (
		<Explain title={tx(view === 'eyes' ? '果蝇怎样看见手影？' : '从哪一刻开始算？')} closeLabel={tx('关闭')} onClose={onClose}>
			{view === 'eyes' ? (
				<>
					<p>{tx('每只复眼有约八百个小眼，各朝一个方向。这里用一格代表一个方向，手影扫过，格子就跟着变暗、变亮。')}</p>
					<p>{tx('灯闪得足够快，看起来就一直亮着。刚好分不出闪烁时的频率，叫闪光融合频率。亮度和温度都会影响它。')}</p>
					<p>
						{tx('两边是同一次拍打。果蝇眼放慢七倍，方便你看清明暗变化。果蝇觉得这一拍有多慢，我们并不知道。')}
					</p>
				</>
			) : (
				<>
					<p>{tx('从圆盘开始逼近到果蝇离地，平均过了 215 毫秒。它什么时候察觉到圆盘，实验没有测到。')}</p>
					<p>{tx('另一项研究从影子大到足以触发起跳时算起，估计果蝇快跳离地约需 30 毫秒。信号也能走别的路，绕过巨纤维。')}</p>
					{view === 'signal' ? (
						<>
							<p>
								{tx('你点的位置会连到附近一条真实的神经通路。为了看清走向，图中让左右两根巨纤维一起亮。')}
							</p>
							<p>
								{tx(
									'神经元和连接来自雄果蝇数据集 MaleCNS。视觉信号每走一站要多久，还没有逐站读数。头部固定的实验里，从巨纤维放电算起，平均 0.9 毫秒后伸腿，2.0 毫秒后开始飞行。',
								)}
							</p>
							<p>
								{tx('骨架取样与着色')} · FlyEM Project Team, HHMI Janelia Research Campus · University of Cambridge Department
								of Zoology · MRC Laboratory of Molecular Biology · Google Research · CC BY 4.0
							</p>
						</>
					) : (
						<p>
							{tx('你的成绩从手影出现算到点击，包含屏幕和输入延迟。果蝇从影子大到触发起跳算到离地。两边起点不同，只比较时长。')}
						</p>
					)}
				</>
			)}
		</Explain>
	)
}

export function Flybody({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const incoming = useIncomingShareState()
	const [settings, setSettings] = useState(() => restore(incoming))
	const { view, sight, speed, missing } = settings
	const [shown, setShown] = useState(settings.swatted || !!settings.result || (view === 'eyes' && sight === 'fly')),
		[ready, setReady] = useState(false)
	const [failed, setFailed] = useState(false),
		[attempt, retry] = useState(0)
	const [info, setInfo] = useState(false),
		[playing, setPlaying] = useState(false)
	const [trial, setTrial] = useState(freshTrial)
	const [phase, setPhase] = useState<SignalPhase>('ready')
	const canvas = useRef<HTMLCanvasElement>(null),
		stage = useRef<Stage | null>(null)
	const current = useRef(settings)
	current.current = settings
	useShareableState({ state: share(settings, trial) })
	useShareCapture(useCallback(() => stage.current?.snapshot() ?? null, []))
	useEffect(() => {
		const fail = (e: unknown) => {
			console.error('flybody', e)
			setFailed(true)
		}
		try {
			stage.current = new Stage(canvas.current!, current.current, {
				fail,
				ready: () => setReady(true),
				shown: setShown,
				settings: setSettings,
				beat: setPlaying,
				trial: setTrial,
				signal: setPhase,
			})
		} catch (e) {
			fail(e)
		}
		return () => {
			stage.current?.dispose()
			stage.current = null
		}
	}, [attempt])
	function go(id: View) {
		setInfo(false)
		stage.current?.go(id)
	}
	const play = () => stage.current?.demonstrate()
	const chapters = [
		{ id: 'peach', icon: HandPalm, label: tx('拍不着') },
		{ id: 'eyes', icon: Eye, label: tx('它的眼睛') },
		{ id: 'leap', icon: ArrowUpRight, label: tx('起飞') },
		{ id: 'wings', icon: Wind, label: tx('翅膀') },
		{ id: 'brain', icon: Brain, label: tx('脑子') },
		{ id: 'signal', icon: Path, label: tx('一根线') },
		{ id: 'dodge', icon: Timer, label: tx('换你躲') },
	] as const
	const steps: Step<View>[] = chapters.map(({ id, label }) => ({
		id,
		chapter: id,
		title: label,
		enter: () => go(id),
		show: id === 'brain' ? undefined : play,
	}))
	const factor = slowdown(speed)
	const label = {
		peach: tx('点一下桃子上的果蝇。'),
		eyes: tx('切换视野，再看一次拍打。'),
		leap: tx('拖动手影，松开看它往哪儿跳。'),
		wings: tx('左右拖动，改变翅膀的速度。'),
		brain: tx('拖动脑图，换个角度看。'),
		signal: tx('点一只复眼，跟着亮点走。'),
		dodge: tx('看见手影就点。三次取最快。'),
	}[view]
	return (
		<WorldStage id="flybody" controls={controls} label={tx('一只果蝇的脑子')} shade="none">
			<div className="fly-macro" data-view={view} data-ready={ready} data-phase={phase} data-trial={trial.phase}>
				{!ready && (
					<picture className="fly-poster">
						<source media="(aspect-ratio < 9/10)" srcSet={assetUrl('/assets/posters/mobile/flybody.webp')} />
						<img src={assetUrl('/assets/posters/flybody.webp')} alt="" fetchPriority="high" />
					</picture>
				)}
				<canvas ref={canvas} aria-label={label} tabIndex={0} />
				{view === 'peach' && ready && !shown && (
					<span className="fly-tap" hidden={settings.zoom !== 1} aria-hidden="true" data-experience-overlay="true">
						<HandTap weight="regular" />
					</span>
				)}
				{view === 'wings' && !missing && <span className="fly-club" aria-hidden="true" data-experience-overlay="true" />}
				{view === 'signal' && (phase === 'leg' || phase === 'lift') && (
					<div className="fly-delays" data-experience-overlay="true">
						<span className="fly-leg">
							{tx('伸腿')} <b>{tx('0.9 毫秒')}</b>
						</span>
						{phase === 'lift' && (
							<span className="fly-lift">
								{tx('开始飞行')} <b>{tx('2.0 毫秒')}</b>
							</span>
						)}
					</div>
				)}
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
					text={tx(shown ? '手还没落下，它就飞走了。' : '点一下果蝇，看看谁更快。')}
				/>
			) : view === 'eyes' ? (
				<>
					<WorldTitle
						key={view}
						title={tx('同一只手，拍下来')}
						text={tx(sight === 'fly' ? '细节很模糊，它却能分清快速的闪动。' : '换到果蝇眼，再看这一拍。')}
						more={
							<small className="fly-note">{sight === 'fly' ? tx('复眼示意 · 放慢 7 倍') : tx('人眼示意 · 原速')}</small>
						}
					/>
					<Tabs<Sight>
						label={tx('切换视野')}
						tabs={[
							{ id: 'human', label: tx('人眼') },
							{ id: 'fly', label: tx('果蝇眼') },
						]}
						value={sight}
						onChange={(s) => stage.current?.look(s)}
					/>
				</>
			) : view === 'leap' ? (
				<WorldTitle
					key={view}
					title={tx('它先挪脚，再起跳')}
					text={tx(shown ? '中间两条腿一蹬，它就往反方向跳。' : '拖动手影，松开看它往哪儿跳。')}
					more={<small className="fly-note">{tx('蹬地示意 · 放慢 300 倍')}</small>}
				/>
			) : view === 'wings' ? (
				<>
					<WorldTitle
						key={view}
						title={tx(missing ? '少了一根，打起转来' : '翅膀来回翻面')}
						text={tx(missing ? '平衡棒能感觉到身体转动，帮它飞稳。' : '每秒约 218 下。调慢看气流，调快听嗡声。')}
						more={<small className="fly-note">{tx(missing ? '失衡示意' : '气流示意')}</small>}
					>
						<Action outline onClick={() => stage.current?.detach()}>
							{tx(missing ? '装回平衡棒' : '拿掉一根平衡棒')}
						</Action>
					</WorldTitle>
					<Transport
						label={tx('翅膀播放速度')}
						min={0}
						max={100}
						step={1}
						value={speed}
						onChange={(v) => stage.current?.tempo(v)}
						onPlay={() => stage.current?.play()}
						playing={playing}
						playLabel={tx(playing ? '暂停' : '播放')}
						readout={factor === 1 ? tx('原速') : tx('放慢 {n} 倍').replace('{n}', String(factor))}
					/>
				</>
			) : view === 'brain' ? (
				<WorldTitle
					key={view}
					title={tx('一只果蝇的脑子')}
					text={tx('一只雌果蝇脑里有 139,255 个神经元。')}
					more={<small className="fly-note">{tx('图中放大了雄果蝇的 1,200 个神经元。')}</small>}
				/>
			) : view === 'signal' ? (
				<WorldTitle
					key={view}
					title={tx(phase === 'ready' ? '从一只眼睛出发' : phase === 'path' ? '信号穿过脑子' : '两根巨纤维亮了')}
					text={tx(
						phase === 'ready'
							? '点一只复眼，跟着亮点走。'
							: phase === 'path'
								? '影子变大，信号传向巨纤维。'
								: '两个时间都从亮起那一刻算。',
					)}
					more={
						<small className="fly-note">
							{tx(phase === 'ready' || phase === 'path' ? '真实神经元 · 信号示意' : '动作示意 · 放慢 900 倍')}
						</small>
					}
				>
					{phase === 'lift' && (
						<Action icon={ArrowCounterClockwise} onClick={() => stage.current?.resetSignal()}>
							{tx('换个地方点')}
						</Action>
					)}
				</WorldTitle>
			) : (
				<ReactionTitle state={trial} shared={settings.result !== null} press={() => stage.current?.press()} />
			)}
			{(view === 'signal' || view === 'eyes' || (view === 'dodge' && ['start', 'done'].includes(trial.phase))) && (
				<Tools>
					<Tool icon={Info} label={tx('实验说明')} onClick={() => setInfo(true)} />
				</Tools>
			)}
			<StepBar world="flybody" label={tx('选择看哪里')} chapters={chapters} steps={steps} now={view} shown={shown} />
			{info && <Notes view={view} onClose={() => setInfo(false)} />}
		</WorldStage>
	)
}
