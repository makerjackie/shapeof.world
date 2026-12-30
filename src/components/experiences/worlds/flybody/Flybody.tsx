import { ArrowCounterClockwise, ArrowUpRight, Brain, Eye, HandPalm, Info, Path, Timer, Wind } from '@phosphor-icons/react'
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
		<div className="fly-times" aria-live="polite">
			<div>
				<span>{tx(shared ? '分享的最快一次' : '你最快的一次')}</span>
				<strong>
					{best} {tx('毫秒')}
				</strong>
			</div>
			<div className="fly-track">
				<i style={{ width: (100 * best) / length + '%' }} />
				<i style={{ width: (100 * FAST_ESCAPE_MS) / length + '%' }} />
			</div>
			<div>
				<span>{tx('果蝇过阈值后起飞')}</span>
				<strong>{tx('约 30 毫秒')}</strong>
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
					tx('看见手影就点。试三次，取最快的。')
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
					<p>{tx('每只复眼有约八百个小眼，各朝一个方向。这里把许多方向采到的光拼成一幅模糊的图。')}</p>
					<p>{tx('光线快速明灭，快到看起来连成一片时的频率，叫闪光融合频率。亮度和温度都会影响它。')}</p>
					<p>
						{tx('同一次拍打在人眼一侧按原速播放，果蝇一侧分格放慢七倍，方便看清变化。我们无法直接知道它觉得这一拍有多慢。')}
					</p>
				</>
			) : (
				<>
					<p>{tx('从圆盘开始逼近算起，果蝇平均过了 215 毫秒才离地。它在哪一刻察觉到圆盘，实验没有测到。')}</p>
					<p>{tx('另一个实验从影像大到跨过触发阈值算起，估计快跳约需 30 毫秒。果蝇还有别的逃生通路，绕过巨纤维也能起飞。')}</p>
					{view === 'signal' ? (
						<>
							<p>
								{tx('点一处复眼，沿附近一条有连接记录的视觉通路看。两侧巨纤维一起亮是演示，单个小眼不能代表整个逼近的影子。')}
							</p>
							<p>
								{tx(
									'神经元和连接来自雄果蝇的 MaleCNS。视觉段没有逐站实测时间。固定头部的实验里，从巨纤维放电算起，平均 0.9 毫秒后中足伸展，2.0 毫秒后开始飞行。',
								)}
							</p>
							<p>
								{tx('骨架取样与着色')} · FlyEM Project Team, HHMI Janelia Research Campus · University of Cambridge Department
								of Zoology · MRC Laboratory of Molecular Biology · Google Research · CC BY 4.0
							</p>
						</>
					) : (
						<p>
							{tx('你的成绩从手影出现算到点击，含屏幕和输入延迟。图中果蝇用的是过阈值到离地的估计时间。两种任务只比较时长。')}
						</p>
					)}
				</>
			)}
		</Explain>
	)
}

export function Flybody({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n(),
		link = useIncomingShareState()
	const [settings, setSettings] = useState(() => restore(link))
	const { view, sight, speed, missing } = settings
	const [shown, setShown] = useState(settings.swatted || !!settings.result),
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
		peach: tx('桃子上的果蝇'),
		eyes: tx('切换视野，再看一次拍打。'),
		leap: tx('拖动手影，松开看它往哪边跳。'),
		wings: tx('左右拖动，改变翅膀的速度。'),
		brain: tx('拖动，转一转果蝇的脑子。'),
		signal: tx('点一只复眼，跟着亮点走。'),
		dodge: tx('看见手影就点。试三次，取最快的。'),
	}[view]
	return (
		<WorldStage id="flybody" controls={controls} label={tx('一只果蝇的脑子')} shade="none">
			<div className="fly-macro" data-view={view} data-ready={ready} data-phase={phase} data-trial={trial.phase}>
				{!ready && (
					<picture className="fly-poster">
						<source media="(max-aspect-ratio: 9/10)" srcSet={assetUrl('/assets/posters/mobile/flybody.webp')} />
						<img src={assetUrl('/assets/posters/desktop/flybody.webp')} alt="" fetchPriority="high" />
					</picture>
				)}
				<canvas ref={canvas} aria-label={label} tabIndex={0} />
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
					text={tx(shown ? '手还没落下，它就飞走了。' : '试着拍一下桃子上的果蝇。')}
				/>
			) : view === 'eyes' ? (
				<>
					<WorldTitle
						key={view}
						title={tx('同一只手，拍下来')}
						text={tx(sight === 'fly' ? '画面很糊，它却能分清快速的明暗变化。' : '换到果蝇眼，再看同一次拍打。')}
						more={
							<small className="fly-note">{sight === 'fly' ? tx('分格示意 · 放慢 7 倍') : tx('人眼视野示意 · 原速')}</small>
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
					text={tx(shown ? '中间那双腿一蹬，身体就往另一边飞。' : '拖动手影，松开看它往哪边跳。')}
					more={<small className="fly-note">{tx('蹬地放慢 300 倍 · 动作示意')}</small>}
				/>
			) : view === 'wings' ? (
				<>
					<WorldTitle
						key={view}
						title={tx(missing ? '少了一根，就难稳住' : '翅膀来回翻面')}
						text={tx(missing ? '平衡棒能感觉到身体在转。' : '一秒约 218 下。拖快听振翅，拖慢看气流。')}
						more={<small className="fly-note">{tx(missing ? '单侧失衡示意' : '气流示意')}</small>}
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
					text={tx('科学家从一只雌果蝇的脑中，追出了 139,255 个神经元。')}
					more={<small className="fly-note">{tx('图中放大了另一只雄果蝇的 1,200 个神经元。')}</small>}
				/>
			) : view === 'signal' ? (
				<WorldTitle
					key={view}
					title={tx(phase === 'ready' ? '从一只眼睛出发' : phase === 'path' ? '信号穿过脑子' : '两根巨纤维亮了')}
					text={tx(
						phase === 'ready'
							? '点一只复眼，跟着亮点走。'
							: phase === 'path'
								? '影子越来越大，信号传向巨纤维。'
								: '从巨纤维放电开始计时。',
					)}
					more={
						<small className="fly-note">
							{tx(phase === 'ready' || phase === 'path' ? '真实神经元 · 传递过程示意' : '头部固定 · 放慢 900 倍示意')}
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
