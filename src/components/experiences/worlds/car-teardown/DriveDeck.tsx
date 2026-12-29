import { useEffect, useReducer, type ReactNode } from 'react'
import { ArrowsIn, ArrowsOut, CaretDown, Pause, Play, SkipBack } from '@phosphor-icons/react'
import { Slider, Tool } from '~/components/experiences/world-kit'
import { SpringTrace } from './SpringTrace'
import { useExperienceI18n } from '~/i18n/experience'
import { usePartText } from './localized-parts'
import { gears, speeds, walkStops } from './journey'
import { stationAt, stations, WALK_END, type Station } from './force'
import { gearRatio, strokeAt, ignitionAdvance } from './model'
import { torqueFactor } from './driveline'
import { VEHICLE_SPEC as S, type Stroke } from './vehicle-spec'
import type { Drive } from './use-drive'

/** In crank order, so that the four words sit under the stretch of the slider they name. */
const strokes: [Stroke, string, string][] = [
	['power', '做功', 'Power'],
	['exhaust', '排气', 'Exhaust'],
	['intake', '吸气', 'Intake'],
	['compression', '压缩', 'Compress'],
]
const degrees = (value: number) => ((Math.abs(value) * 180) / Math.PI).toFixed(1) + '°'
export function useDial(active: boolean) {
	const [, tick] = useReducer((n) => n + 1, 0)
	useEffect(() => {
		if (!active) return
		const id = window.setInterval(() => {
			if (!document.hidden) tick()
		}, 65)
		return () => clearInterval(id)
	}, [active])
}
const useT = () => {
	const txt = usePartText()
	return (zh: string, en: string) => txt({ zh, en })
}

/** Only the small readouts sample simulation refs. The page and 3D component
 * tree need no per-frame React state to move a needle. Never more than three. */
export function Instruments({ drive }: { drive: Drive }) {
	const t = useT(),
		{ m, s } = drive
	useDial(true)
	const crank = drive.angleRef.current,
		tx = drive.transmissionRef.current
	const axle = m.steeringRef.current,
		brake = m.brakeRef.current,
		spring = m.suspensionRef.current
	const row = (label: string, val: ReactNode, tone?: 'left' | 'right') => (
		<span className="ct-meter" data-tone={tone}>
			<span>{label}</span>
			<strong>{val}</strong>
		</span>
	)
	const shifting = tx.shiftPhase !== 'steady'
	const gain = tx.gear === 'N' ? undefined : torqueFactor(tx.gear)
	const rpm = (value: number) => Math.abs(value).toFixed(value && Math.abs(value) < 100 ? 1 : 0) + ' rpm'
	let content: ReactNode
	switch (s.place) {
		case 'bay':
			content = row(t('每秒点火', 'Sparks per second'), (s.rpm / 30).toFixed(1))
			break
		case 'spark':
			content = row(t('提前多少点火', 'Head start'), ignitionAdvance(s.rpm).toFixed(0) + '°')
			break
		case 'bank':
			content = row(
				t('谁在推', 'Pushing now'),
				<span className="ct-firing">
					{S.engine.firingOrder.map((c, i) => (
						<b key={c} data-hot={i === Math.floor((crank % 720) / 180)}>
							{c}
						</b>
					))}
				</span>,
			)
			break
		case 'gear':
			content = (
				<>
					{row(t('后轮转速', 'Rear wheels'), rpm(tx.wheelRpm))}
					{row(t('扭矩（不计损耗）', 'Torque (ideal)'), shifting ? t('换挡中', 'Shifting') : gain === undefined ? t('断开', 'None') : '×' + Math.abs(gain).toFixed(1))}
				</>
			)
			break
		case 'shaft': {
			const stop = stationAt(s.walk),
				ratio = Math.abs(gearRatio(tx.gear) ?? 0)
			const at: Record<Station, [number, number] | undefined> = {
				piston: undefined,
				rod: undefined,
				crank: [s.rpm, 1],
				gearbox: [tx.outputRpm, ratio],
				propshaft: [tx.outputRpm, ratio],
				final: [tx.wheelRpm, Math.abs(gain ?? 0)],
				halfshaft: [tx.wheelRpm, Math.abs(gain ?? 0) / 2],
				wheel: [tx.wheelRpm, Math.abs(gain ?? 0) / 2],
			}
			const now = stop && at[stop]
			if (!stop)
				content = (
					<>
						{row(t('曲轴', 'Crankshaft'), rpm(s.rpm))}
						{row(t('后轮', 'Rear wheels'), rpm(tx.wheelRpm))}
					</>
				)
			else if (now)
				content = (
					<>
						{row(t('转速', 'Speed'), rpm(now[0]))}
						{row(
							stop === 'halfshaft' || stop === 'wheel' ? t('每侧扭矩', 'Torque, each side') : t('扭矩（不计损耗）', 'Torque (ideal)'),
							now[1] ? '×' + now[1].toFixed(1) : t('断开', 'None'),
						)}
					</>
				)
			break
		}
		case 'diff':
			content = (
				<>
					{row(t('左后轮', 'Left rear'), axle.wheelRpm.rearLeft.toFixed(1) + ' rpm', 'left')}
					{row(t('右后轮', 'Right rear'), axle.wheelRpm.rearRight.toFixed(1) + ' rpm', 'right')}
				</>
			)
			break
		case 'tyre':
			content = row(t('车轮转速', 'Wheel speed'), axle.wheelRpm.rearRight.toFixed(0) + ' rpm')
			break
		case 'turn':
			content = (
				<>
					{row(t('左前轮', 'Front left'), degrees(axle.leftAngle), 'left')}
					{row(t('右前轮', 'Front right'), degrees(axle.rightAngle), 'right')}
				</>
			)
			break
		case 'brake':
			content = (
				<>
					{row(t('车速', 'Speed'), brake.speedKmh.toFixed(1) + ' km/h')}
					{row(t('油压', 'Fluid pressure'), brake.pressureBar.toFixed(0) + ' bar')}
				</>
			)
			break
		case 'spring':
			content = (
				<>
					{row(t('车轮最多跳', 'Wheel, at most'), Math.round(spring.peakWheel * 1000) + ' mm', 'left')}
					{row(t('车身最多跳', 'Body, at most'), Math.round(spring.peakBody * 1000) + ' mm', 'right')}
					<SpringTrace state={spring} />
				</>
			)
			break
	}
	return <div className="ct-meters">{content}</div>
}

function Range({
	name,
	value,
	unit = '',
	max,
	min = 0,
	step = 1,
	change,
	readout,
	note,
	children,
}: {
	name: string
	note?: ReactNode
	value: number
	unit?: string
	max: number
	min?: number
	step?: number
	change: (n: number) => void
	readout?: string
	children?: ReactNode
}) {
	const shown = readout ?? value.toFixed(0) + unit
	return (
		<div className="ct-range" data-marked={!!children}>
			<span className="ct-range-name">
				<span>{name}</span>
				{note && <small>{note}</small>}
			</span>
			<div className="ct-track">
				<Slider label={name} readout={shown} value={value} min={min} max={max} step={step} onChange={change} />
				{children}
			</div>
			<output>{shown}</output>
		</div>
	)
}
function Crank({ drive }: { drive: Drive }) {
	const t = useT()
	useDial(!drive.s.paused)
	const angle = drive.angleRef.current
	return (
		<Range name={t('曲轴', 'Crank')} value={angle} max={720} unit="°" change={(crank) => drive.update({ crank })}>
			<div className="ct-marks" aria-hidden="true">
				{strokes.map(([stroke, zh, en]) => (
					<span key={stroke} data-now={strokeAt(angle) === stroke}>
						{t(zh, en)}
					</span>
				))}
			</div>
		</Range>
	)
}

/** The whole line on one slider. Eight stops, and the last tick stands back to see all of it. */
function Walk({ drive, onWalk }: { drive: Drive; onWalk?: () => void }) {
	const t = useT(),
		txt = useExperienceI18n()
	const { walk } = drive.s
	const stop = stationAt(walk)
	const go = (walk: number) => {
		onWalk?.()
		drive.update({ walk })
	}
	return (
		<Range
			name={t('力走到', 'Push is at')}
			note={t('慢 ' + drive.s.slow + ' 倍', drive.s.slow + '× slower')}
			value={walk}
			max={WALK_END}
			step={0.05}
			readout={stop ? txt(walkStops[stop].title) : t('全程', 'All the way')}
			change={go}
		>
			<div className="ct-stops" aria-hidden="true">
				{[...stations, 'all'].map((id, i) => (
					<i key={id} data-passed={walk >= i - 0.5} style={{ left: (100 * i) / WALK_END + '%' }} />
				))}
			</div>
		</Range>
	)
}

function Timeline({ drive }: { drive: Drive }) {
	const t = useT()
	useDial(!drive.s.paused)
	const run = drive.descent!
	const end = Math.ceil(run.end * 100) / 100
	return (
		<Range
			name={t('时间', 'Time')}
			note={<bdi role={run.ended ? 'status' : undefined}>{run.pose.brake.speedKmh.toFixed(1)} km/h</bdi>}
			value={run.ended ? end : run.time}
			max={end}
			step={0.01}
			readout={run.time.toFixed(1) + t(' 秒', ' s')}
			change={drive.seekDescent}
		/>
	)
}

export function DriveDeck({ drive, onWalk }: { drive: Drive; onWalk?: () => void }) {
	const t = useT(),
		{ s, update } = drive
	const bench = s.place === 'workshop'
	const steering = (
		<Range
			name={t('方向盘', 'Steer')}
			value={-s.wheel}
			min={-540}
			max={540}
			step={5}
			readout={(s.wheel === 0 ? '' : s.wheel > 0 ? t('左 ', 'L ') : t('右 ', 'R ')) + Math.abs(s.wheel).toFixed(0) + '°'}
			change={(wheel) => update({ wheel: -wheel }, true)}
		/>
	)
	const pills = (label: string, options: [string | number, string][], value: string | number, pick: (value: string) => void) => (
		<div className="ct-gears" role="group" aria-label={label}>
			{options.map(([id, name]) => (
				<button type="button" key={id} aria-pressed={String(value) === String(id)} onClick={() => pick(String(id))}>
					{name}
				</button>
			))}
		</div>
	)
	let control: ReactNode, more: ReactNode
	switch (s.place) {
		case 'bay':
		case 'bank':
			control = (
				<Range
					name={t('给油', 'Rev')}
					value={s.rpm}
					min={S.engine.idleRpm}
					max={S.engine.redlineRpm}
					step={50}
					unit=" rpm"
					change={(rpm) => update({ rpm }, true)}
				/>
			)
			break
		case 'spark':
		case 'piston':
			control = <Crank drive={drive} />
			break
		case 'gear':
			control = pills(
				t('挡位', 'Gear'),
				gears.map((g) => [g, String(g)]),
				s.gear,
				(code) => update({ gear: gears.find((g) => String(g) === code) }, true),
			)
			break
		case 'shaft':
			control = <Walk drive={drive} onWalk={onWalk} />
			break
		case 'diff':
		case 'turn':
			control = steering
			break
		case 'tyre':
			control = <Range name={t('车速', 'Speed')} value={s.sspd} max={60} unit=" km/h" change={(sspd) => update({ sspd })} />
			break
		case 'brake':
			control = (
				<Range name={t('踏板力', 'Pedal')} value={s.pedal} max={400} step={5} unit=" N" change={(pedal) => update({ pedal }, true)} />
			)
			break
		case 'descent':
			control = <Timeline drive={drive} />
			break
		case 'spring':
			control = pills(
				t('减振器', 'Damper'),
				[
					[2000, t('软', 'Soft')],
					[3000, t('标准', 'Normal')],
					[4500, t('硬', 'Firm')],
				],
				s.damp,
				(n) => update({ damp: Number(n) }),
			)
			more = (
				<Range
					name={t('坎高', 'Bump')}
					value={s.bump * 1000}
					min={20}
					max={100}
					step={5}
					unit=" mm"
					change={(n) => update({ bump: n / 1000 })}
				/>
			)
			break
		case 'layers':
		case 'workshop': {
			const key = bench ? 'parts' : 'explode',
				percent = s[key] * 100
			control = <Range name={t('拆开', 'Pull apart')} value={percent} max={100} unit="%" change={(n) => update({ [key]: n / 100 })} />
			more = (
				<Tool
					icon={percent > 50 ? ArrowsIn : ArrowsOut}
					label={percent > 50 ? t('合上', 'Put together') : t('全部拆开', 'Pull apart')}
					onClick={drive.separate}
				/>
			)
		}
	}
	const replay = s.place === 'spark' || s.place === 'brake' || s.place === 'spring' || s.place === 'shaft'
	const views: Partial<Record<typeof s.place, [string, string]>> = {
		gear: [t('看结合套', 'See the sleeve'), t('看全貌', 'See it all')],
		turn: [t('看连杆', 'Linkage'), t('看俯视图', 'From above')],
		brake: [t('看油路', 'Fluid lines'), t('看卡钳', 'Caliper')],
	}
	const view = views[s.place]?.[Number(s.alternate)]
	const replayLabel = s.place === 'shaft' ? t('从头走', 'From the start') : s.place === 'spring' ? t('再过一次', 'Again') : t('再来一次', 'Again')
	const still = s.place === 'layers' || (bench && s.slow > 1 && s.bench === 'body')
	return (
		<div className="ct-deck wk-glass" data-experience-overlay="true">
			{!still && (
				<Tool
					icon={s.paused ? Play : Pause}
					label={drive.descent?.ended ? t('重放下坡', 'Replay the descent') : s.paused ? t('继续播放', 'Resume') : t('暂停', 'Pause')}
					onClick={drive.play}
				/>
			)}
			{control}
			{more}
			{replay && (
				<button type="button" className="ct-caption ct-again" aria-label={replayLabel} onClick={drive.replay}>
					<SkipBack />
					<span>{replayLabel}</span>
				</button>
			)}
			{view && (
				<button type="button" className="ct-caption" onClick={() => update({ alternate: !s.alternate })} aria-pressed={s.alternate}>
					{view}
				</button>
			)}
			{!still && !bench && s.place !== 'shaft' && (
				<label className="ct-select" title={t('慢放倍数', 'Playback speed')}>
					<select aria-label={t('慢放倍数', 'Playback speed')} value={s.slow} onChange={(e) => update({ slow: Number(e.target.value) })}>
						{speeds.map((n) => (
							<option key={n} value={n}>
								{n === 1 ? t('原速', 'Real time') : t('慢 ' + n + ' 倍', n + '× slower')}
							</option>
						))}
					</select>
					<CaretDown />
				</label>
			)}
		</div>
	)
}
