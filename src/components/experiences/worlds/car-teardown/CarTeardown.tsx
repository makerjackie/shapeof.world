import { Component, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { ArrowCounterClockwise, CarProfile, GearSix, Lightning, Stack, SteeringWheel, Crosshair } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture, useShareableState, type ShareableStateInput } from '~/components/experiences/useShareableState'
import { Action, Hint, MoreSteps, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { FreeControls } from './free/Controls'
import { useFreeSession } from './free/session'
import { publish } from './free/codec'
import { initialAssets, trackAssets } from './asset-config'
import { CarScene, type AnchorMap } from './Scene'
import type { PartHit } from './part-hit'
import { assemblyFor, benchParts } from './subassemblies'
import { chapterNames, journey, route, offersDemo, systemAt, systemNames, setup, publishSetup, walkStops, type Chapter } from './journey'
import { posterFraming } from './poster-framing'
import { stationAt } from './force'
import { usePartText } from './localized-parts'
import { extraPose } from './share-pose'
import { useChapterPan } from './use-chapter-pan'
import { useDrive, type Drive } from './use-drive'
import { DriveDeck, Instruments, useDial } from './DriveDeck'
import { DescentPanel } from './DescentPanel'
import { PartInspector, SystemPicker, type PartAnchors } from './EnginePartsUI'
import '~/components/experiences/automotive/paper.css'
import './styles/car-teardown.css'

const icons = { car: CarProfile, fire: Lightning, drive: GearSix, road: SteeringWheel, strip: Stack }

function ShareSnapshot({ drive, ...standard }: ShareableStateInput & { drive: Drive }) {
	const tx = useExperienceI18n()
	const { descent, descentView, s } = drive
	const translate = usePartText()
	useDial(!!descent && !s.paused)
	const f = descent?.frame
	const heat = translate({ zh: '制动盘', en: 'Brake heat' })
	useShareableState(descent && f ? {
		state: descent.share(s.shown, s.slow, descentView),
		summary: f.metres.toFixed(1) + ' m · ' + heat + ' ' + f.ice.frictionWh.toFixed(1) + ' Wh',
		question: tx(journey.descent.title),
	} : standard)
	return null
}

class SceneBoundary extends Component<{ children: ReactNode; error: ReactNode }, { failed: boolean }> {
	state = { failed: false }
	static getDerivedStateFromError() {
		return { failed: true }
	}
	render() {
		return this.state.failed ? this.props.error : this.props.children
	}
}

function Arrival({ ready }: { ready: boolean }) {
	const cover = useRef<HTMLDivElement>(null)
	useLayoutEffect(() => {
		const el = cover.current
		if (!el || ready) return
		const fit = () => {
			const { clientWidth: w, clientHeight: h } = el
			if (!w || !h) return
			const frame = posterFraming(w, h)
			el.toggleAttribute('data-tall', frame.tall)
			el.style.backgroundSize = frame.width + 'px auto'
			el.style.backgroundPosition = frame.left + 'px ' + frame.top + 'px'
		}
		fit()
		const observer = new ResizeObserver(fit)
		observer.observe(el)
		return () => observer.disconnect()
	}, [ready])
	return <div ref={cover} className="ct-poster" aria-hidden="true" />
}

export function CarTeardown({ controls }: { controls: ExperienceControls }) {
	const tx = useExperienceI18n()
	const drive = useDrive()
	const session = useFreeSession(drive.source)
	const { s, enter, update, capture, reduced } = drive
	const panChapters = useChapterPan(reduced)
	const translate = usePartText(),
		t = (zh: string, en: string) => translate({ zh, en })
	const [ready, setReady] = useState(false),
		[first, setFirst] = useState(false)
	const [assets, setLoad] = useReducer(trackAssets, initialAssets)
	const failed = assets.body === 'failed' || assets.mechanisms === 'failed'
	const loading = !failed && (assets.body === 'loading' || assets.mechanisms === 'loading')
	const [lost, setLost] = useState(false)
	const [pointer, setPointer] = useState<{ id: string | null; hit?: PartHit }>({ id: null })
	const [pick, setPick] = useState<PartHit>()
	const hovered = s.part ? null : pointer.id
	const hit = s.part ? pick : pointer.hit
	const onHoverPart = useCallback(
		(id: string | null, hit?: PartHit) => {
			if (!s.part) setPointer((old) => (old.id === id && old.hit?.object === hit?.object ? old : { id, hit }))
		},
		[s.part],
	)
	const [grabbed, setGrabbed] = useState(false)
	const [focus, setFocus] = useState(0)
	const selected = systemAt(s),
		place = s.place,
		shot = journey[place]
	const loadMessage = assets.body === 'loading' ? t('载入汽车…', 'Loading car…') : t('载入发动机…', 'Loading engine…')
	const opening = place === 'whole' || place === 'restore'
	const free = place === 'free'
	const bench = place === 'workshop'
	const assembly = bench ? assemblyFor(selected, s.assembly) : undefined
	const partAnchorsRef = useRef<PartAnchors>({}),
		anchorsRef = useRef<AnchorMap>({})
	const captureRef = useRef<(() => string | null) | null>(null)
	const descentPins = useRef<HTMLDivElement>(null)
	const distanceRef = useRef(7)
	const captureFrame = useCallback(() => captureRef.current?.() ?? null, [])
	const loaded = useCallback(() => setReady(true), [])
	const handoff = useCallback(() => setFirst(true), [])
	const { cancel } = drive
	const turnCrank = useCallback((crank: number) => update({ crank }), [update])
	const onInteract = useCallback(() => {
		setGrabbed(true)
		// Whoever takes the camera has also taken over the walk.
		if (place === 'shaft') cancel()
	}, [place, cancel])
	const recenter = () => {
		drive.interactionRef.current = false
		setGrabbed(false)
		setFocus((i) => i + 1)
	}
	const onSelectPart = useCallback(
		(part: string, target?: PartHit) => {
			if (bench) {
				setGrabbed(false)
				setPointer({ id: null })
				setPick(target)
				setFocus((i) => i + 1)
				update({ part })
			}
		},
		[bench, update],
	)
	useEffect(() => {
		setGrabbed(false)
		setPointer({ id: null })
		setPick(undefined)
		partAnchorsRef.current = {}
	}, [drive.cut])
	const more = [
		{ id: 'bay', title: tx(journey.bay.title), enter: () => enter('bay') },
		{ id: 'diff', title: tx(walkStops.final.title), enter: () => enter('diff') },
		{ id: 'descent', title: tx(journey.descent.title), enter: () => enter('descent') },
		{ id: 'energy', title: tx('能量去向'), enter: () => enter('descent', 'powertrain', '', false, 'energy') },
		{ id: 'spring', title: tx('过坎时的悬架'), enter: () => enter('spring') },
	]
	const steps: Step<Chapter>[] = route(place).map((id) => ({
		id,
		chapter: journey[id].chapter,
		title: tx(journey[id].title),
		enter: () => enter(id),
		show: offersDemo(id) ? drive.show : undefined,
		seconds: id === 'descent' && drive.descent && s.shown ? drive.descent.end + 2 : id === 'spark' || id === 'workshop' ? 9 : 6,
	}))
	const chapters = (Object.keys(chapterNames) as Chapter[]).map((id) => ({ id, label: translate(chapterNames[id]), icon: icons[id] }))
	const stop = place === 'shaft' ? stationAt(s.walk) : undefined
	const title = bench && s.bench !== 'powertrain' ? translate(assembly?.name ?? systemNames[s.bench]) : tx(stop ? walkStops[stop].title : shot.title)
	let text = tx(stop ? walkStops[stop].text : s.shown && shot.after ? shot.after : shot.text)
	if (place === 'diff' && s.shown && !s.wheel)
		text = t(
			'回正后，行星齿轮随壳体公转，自转停止。',
			'Straight ahead, the pinions orbit with the carrier and stop spinning on their own axes.',
		)
	if (place === 'turn' && !s.wheel)
		text = t(
			'方向盘回正，四轮沿平行线滚动。这时转弯半径趋于无穷大。',
			'Straight ahead, the wheels follow parallel lines. The turning radius tends to infinity.',
		)
	if (place === 'brake' && s.shown && !s.pedal)
		text = t(
			'松开后可匀速滑行。停稳后点「再来一次」重试。这里忽略风阻和滚阻。',
			'Release to coast. Once stopped, tap Replay. This test ignores drag and rolling resistance.',
		)
	if (place === 'gear' && s.alternate)
		text = t('试着换挡。拨叉推着结合套滑动，内花键始终与同步器齿毂啮合。', 'Shift gears. The fork slides the sleeve along the hub splines.')
	if (place === 'gear' && s.gear === 4)
		text = t('四挡把输入、输出轴直接锁在一起，传动比为 1。', 'In fourth, input and output lock together for a direct 1∶1 drive.')
	if (place === 'gear' && s.gear === 'N')
		text = t(
			'空挡切断动力。实验台让输出轴静止，实车仍能滑行。',
			'Neutral disconnects drive. This rig holds the output still. A car can coast.',
		)
	if (place === 'gear' && s.gear === 'R') text = t('倒挡多了一只惰轮，让输出轴反向转动。', 'An extra idler reverses the output shaft.')
	if (place === 'shaft' && !stop && s.gear === 'N')
		text = t('空挡时，实验台让输出轴静止。实车可以滑行。', 'In neutral the rig holds the output still. A car can coast.')
	if (place === 'shaft' && !stop && s.gear === 'R')
		text = t('倒挡使传动轴反转。负号表示倒车。', 'Reverse turns the prop shaft the other way. Negative values indicate reversing.')
	const fresh = setup(place, s.bench)
	const changed = (['rpm', 'gear', 'wheel', 'sspd', 'pedal', 'damp', 'bump', 'alternate'] as const).some((key) => place !== 'descent' && s[key] !== fresh[key])
	const kicker = opening
		? t('2.5 L  ·  直列四缸  ·  后驱', '2.5 L  ·  INLINE FOUR  ·  REAR DRIVE')
		: undefined
	const pose = extraPose(s, {
		drive: drive.transmissionRef.current,
		steer: drive.m.steeringRef.current,
		brake: drive.m.brakeRef.current,
		spring: drive.m.suspensionRef.current,
	})
	// The shell's image card has space for two short lines next to the QR.
	const shareSummary = () => {
		const sep = ' · '
		const rpm = Math.round(s.rpm) + ' rpm'
		switch (place) {
			case 'free':
				return session.layout.arranged ? tx('一地零件') : title
			case 'whole':
				return t('2.5 L 直列四缸 · 后轮驱动', '2.5 L inline four · Rear-wheel drive')
			case 'restore':
				return t('活塞经连杆转动曲轴，动力传到后轮。', 'Pistons turn the crank. The rear wheels follow.')
			case 'bank':
				return t('点火顺序', 'Firing order') + sep + '1–3–4–2' + sep + rpm
			case 'spark':
			case 'piston':
				return title + sep + (s.paused ? Math.round(s.crank) + '°' + sep : '') + rpm
			case 'bay':
				return title + sep + rpm
			case 'gear':
			case 'shaft':
				return title + sep + t(s.gear + ' 挡', 'Gear ' + s.gear) + sep + rpm
			case 'diff':
			case 'turn':
				return title + sep + t('方向盘 ', 'Steering wheel ') + Math.round(s.wheel) + '°'
			case 'tyre':
				return title + sep + Number(s.sspd.toFixed(1)) + ' km/h'
			case 'brake':
				return title + sep + s.bspd + ' km/h' + sep + s.pedal + ' N'
			case 'spring':
				return title + sep + Math.round(s.bump * 1000) + ' mm' + sep + s.damp + ' N·s/m'
			case 'layers':
				return title + sep + Math.round(s.explode * 100) + '%'
			case 'workshop': {
				const part = s.part && benchParts(s.bench, assembly).find((item) => item.id === s.part)
				return part ? translate(part.name) : title + sep + Math.round(s.parts * 100) + '%'
			}
		}
	}
	useShareCapture(captureFrame)
	const error = (
		<div role="alert" className="ct-error">
			<p>{t('无法显示三维画面，请检查网络和浏览器硬件加速。', 'Check your connection and browser hardware acceleration.')}</p>
			<Action outline onClick={() => location.reload()}>
				{t('重新载入', 'Reload')}
			</Action>
		</div>
	)

	return (
		<WorldStage id="car-teardown" controls={controls} label={tx(journey.whole.title)} shade="none">
			<ShareSnapshot drive={drive} state={free ? publish(session.layout) : { ...publishSetup(s), ...pose }} summary={shareSummary()} question={free ? tx(journey.whole.title) : tx(journey.whole.text)} />
			<div
				className="ct-world"
				data-car-paper=""
				{...panChapters}
				data-ready={ready}
				data-frame={first}
				data-step={place}
				data-loose={free ? Object.keys(session.layout.floor).length : undefined}
				data-laid={free ? session.layout.arranged : undefined}
				data-capture={capture}
				data-selected={selected ?? 'car'}
				data-assembly={assembly?.id ?? s.assembly}
				data-selected-part={s.part}
				data-explode={s.explode.toFixed(3)}
				data-parts-explode={s.parts.toFixed(3)}
				data-paused={s.paused}
				data-alternate={s.alternate}
				data-shown={s.shown}
				data-stop={stop ?? (place === 'shaft' ? 'all' : undefined)}
				data-beat={place === 'shaft' ? Math.round(s.walk) % 2 : undefined}
				data-busy={loading}
			>
				<SceneBoundary error={error}>
					<CarScene
						place={place}
						session={free ? session : undefined}
						descent={drive.descent}
						descentView={drive.descentView}
						descentPins={descentPins}
						onDescentEnd={drive.finishDescent}
						previous={drive.previous}
						departure={drive.departure}
						cue={drive.cut + focus}
						shot={drive.cut}
						requestedShot={drive.requestedShot}
						alternate={s.alternate}
						captureMode={capture}
						reducedMotion={reduced}
						angleRef={drive.angleRef}
						unwrappedAngleRef={drive.unwrappedAngleRef}
						distanceRef={distanceRef}
						pausedRef={drive.pausedRef}
						interactionRef={drive.interactionRef}
						captureRef={captureRef}
						rpm={s.rpm}
						slowdown={s.slow}
						mechanisms={drive.m}
						walk={s.walk}
						walkRef={drive.walkRef}
						onTurnCrank={turnCrank}
						explode={s.explode}
						partsExplode={s.parts}
						gear={s.gear}
						assembly={assembly}
						transmissionView={place === 'shaft' || place === 'descent' ? 'path' : 'gearbox'}
						transmissionRef={drive.transmissionRef}
						engineView={place === 'bay' ? 'bay' : bench ? 'assembly' : 'section'}
						cutaway={place === 'bank' || place === 'shaft' || place === 'descent' ? 'bank' : 'single'}
						partAnchorsRef={partAnchorsRef}
						selectedPart={s.part || null}
						hoveredPart={hovered}
						onSelectPart={onSelectPart}
						partHit={hit}
						onHoverPart={onHoverPart}
						onOpenSystem={(id, group) => enter('workshop', id, group)}
						selected={selected}
						anchorsRef={anchorsRef}
						onInteract={onInteract}
						onReady={loaded}
						onFirstFrame={handoff}
						onLoad={setLoad}
						onLost={setLost}
					/>
				</SceneBoundary>
				{!capture && !failed && !lost && <Arrival ready={first} />}
				{!capture && loading && !lost && !opening && (
					<div className="ct-wait" role="status">{loadMessage}</div>
				)}
				{(failed || lost) && error}
				{!capture && (
					<>
						{drive.descent && <DescentPanel drive={drive} title={title} text={text} pins={descentPins} />}
						{free && <FreeControls session={session} arriving={s.explode > .36} moved={grabbed} reset={() => setGrabbed(false)} />}
						{!s.part && !drive.descent && !free && (
							<WorldTitle
								key={place}
								opening={opening}
								title={title}
								text={text}
								kicker={kicker}
								more={!opening && !bench && place !== 'layers' ? <Instruments drive={drive} /> : undefined}
							>
								{place === 'whole' ? (
									<Action icon={Stack} outline onClick={() => enter('layers')}>
										{t('直接拆车', 'Take it apart')}
									</Action>
								) : place === 'restore' ? (
									<Action icon={ArrowCounterClockwise} outline onClick={() => enter('whole')}>
										{t('重新开始', 'Start again')}
									</Action>
								) : undefined}
								{opening && <MoreSteps title={tx('还想看')} steps={more} />}
							</WorldTitle>
						)}
						{opening && loading && !lost && !first ? (
							<Hint><span role="status">{loadMessage}</span></Hint>
						) : place === 'whole' && (
							<Hint>{t('拖动旋转  ·  滚轮或双指缩放', 'Drag to orbit  ·  Scroll or pinch to zoom')}</Hint>
						)}
						{!opening && !free && <DriveDeck drive={drive} onWalk={() => grabbed && recenter()} />}
						{(place === 'layers' || bench) && <SystemPicker drive={drive} anchorsRef={anchorsRef} />}
						{bench && (
							<PartInspector
								drive={drive}
								assembly={assembly}
								anchorsRef={partAnchorsRef}
								hovered={hovered}
								onSelect={onSelectPart}
								picked={Boolean(hit)}
								onHover={onHoverPart}
							/>
						)}
						{(grabbed || changed) && !opening && !free && (
							<Tools>
								{changed && <Tool icon={ArrowCounterClockwise} label={t('重置这一步', 'Reset this step')} onClick={() => enter(place, s.bench, s.assembly, true)} />}
								{grabbed && <Tool icon={Crosshair} label={t('镜头归位', 'Recenter the view')} onClick={recenter} />}
							</Tools>
						)}
						{opening && grabbed && (
							<Tools>
								<Tool icon={Crosshair} label={t('镜头归位', 'Recenter the view')} onClick={recenter} />
							</Tools>
						)}
						<StepBar world="car-teardown" label={t('拆车路线', 'Car tour')} chapters={chapters} steps={steps} now={place} shown={s.shown} />
					</>
				)}
			</div>
		</WorldStage>
	)
}
