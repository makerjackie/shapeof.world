import { useEffect, useReducer, type ReactNode } from 'react'
import { ArrowCounterClockwise, ArrowsIn, ArrowsOut, CaretDown, Pause, Play } from '@phosphor-icons/react'
import { Slider, Tool } from '~/components/experiences/world-kit'
import { SpringTrace } from './SpringTrace'
import { usePartText } from './localized-parts'
import { gears, speeds } from './journey'
import { strokeAt, ignitionAdvance } from './model'
import { torqueFactor } from './driveline'
import { VEHICLE_SPEC as S, type Stroke } from './vehicle-spec'
import type { Drive } from './use-drive'

const strokes: [Stroke, number, string, string][] = [
	['intake', 450, '吸气', 'Intake'],
	['compression', 630, '压缩', 'Compress'],
	['power', 65, '做功', 'Power'],
	['exhaust', 270, '排气', 'Exhaust'],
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
 * tree need no per-frame React state to move a needle. */
export function Instruments({ drive }: { drive: Drive }) {
	const t = useT(),
		{ m, s } = drive
	useDial(true)
	const crank = drive.angleRef.current,
		tx = drive.transmissionRef.current
	const axle = m.steeringRef.current,
		brake = m.brakeRef.current,
		spring = m.suspensionRef.current
	const row = (label: string, val: ReactNode) => (
		<span className="ct-meter">
			<span>{label}</span>
			<strong>{val}</strong>
		</span>
	)
	const order = S.engine.firingOrder
	let content: ReactNode
	switch (s.place) {
		case 'bay':
			content = (
				<>
					{row(t('点火频率', 'Firing rate'), (s.rpm / 30).toFixed(1) + ' Hz')}
					{s.slow > 1 && row(t('慢放节奏', 'In slow motion'), (s.rpm / (30 * s.slow)).toFixed(2) + ' Hz')}
				</>
			)
			break
		case 'spark':
		case 'piston':
			content = (
				<>
					<div className="ct-segments" role="group" aria-label={t('跳到冲程', 'Jump to stroke')}>
						{strokes.map(([stroke, angle, zh, en]) => (
							<button key={stroke} type="button" aria-pressed={strokeAt(crank) === stroke} onClick={() => drive.update({ crank: angle })}>
								{t(zh, en)}
							</button>
						))}
					</div>
					{s.place === 'spark' && row(t('点火提前角', 'Spark advance'), ignitionAdvance(s.rpm).toFixed(1) + '°')}
				</>
			)
			break
		case 'bank':
			content = (
				<>
					{row(
						t('做功顺序', 'Power strokes'),
						<span className="ct-firing">
							{order.map((c, i) => (
								<b key={c} data-hot={i === Math.floor((crank % 720) / 180)}>
									{c}
								</b>
							))}
						</span>,
					)}
				</>
			)
			break
		case 'gear':
			content = (
				<>
					{row(t('曲轴转速', 'Crankshaft'), s.rpm.toFixed(0) + ' rpm')}
					{row(t('后轮转速', 'Rear wheels'), tx.wheelRpm.toFixed(1) + ' rpm')}
					{row(
						t('理想总扭矩倍数', 'Ideal torque gain'),
						tx.shiftPhase !== 'steady' ? t('换挡中', 'Shifting') : tx.gear === 'N' ? '—' : torqueFactor(tx.gear).toFixed(2) + '×',
					)}
				</>
			)
			break
		case 'shaft':
			content = (
				<>
					{row(t('传动轴', 'Prop shaft'), tx.outputRpm.toFixed(0) + ' rpm')}
					{row(t('对应车速', 'Road speed'), tx.speedKmh.toFixed(1) + ' km/h')}
				</>
			)
			break
		case 'diff':
			content = (
				<>
					{row(t('实验车速', 'Test speed'), Number(axle.speedKmh.toFixed(1)) + ' km/h')}
					{row(t('左后轮', 'Left rear'), axle.wheelRpm.rearLeft.toFixed(1) + ' rpm')}
					{row(t('右后轮', 'Right rear'), axle.wheelRpm.rearRight.toFixed(1) + ' rpm')}
				</>
			)
			break
		case 'tyre':
			content = row(t('车轮转速', 'Wheel speed'), axle.wheelRpm.rearRight.toFixed(1) + ' rpm')
			break
		case 'turn':
			content = (
				<>
					{row(t('左前轮', 'Front left'), degrees(axle.leftAngle))}
					{row(t('右前轮', 'Front right'), degrees(axle.rightAngle))}
					{row(t('后轴中点半径', 'Rear centre radius'), Number.isFinite(axle.radius) ? axle.radius.toFixed(2) + ' m' : '∞')}
				</>
			)
			break
		case 'brake':
			content = (
				<>
					{row(brake.absActive ? t('车速 · 1 g 上限', 'Speed · 1 g cap') : t('车速', 'Speed'), brake.speedKmh.toFixed(1) + ' km/h')}
					{row(t('油压', 'Pressure'), brake.pressureBar.toFixed(1) + ' bar')}
					{row(t('首踩后行程', 'Since first press'), brake.distanceM.toFixed(2) + ' m')}
				</>
			)
			break
		case 'spring': {
			const { peakWheel, peakBody } = spring
			content = (
				<>
					{row(t('车轮位移', 'Wheel travel'), Math.round(spring.front.wheel * 1000).toString() + ' mm')}
					{row(t('车身位移', 'Body travel'), Math.round(spring.front.body * 1000).toString() + ' mm')}
					{row(t('峰值 · 轮 / 车身', 'Peak · wheel / body'), Math.round(peakWheel * 1000) + ' / ' + Math.round(peakBody * 1000) + ' mm')}
					<SpringTrace state={spring} />
				</>
			)
			break
		}
		default:
			return null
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
}: {
	name: string
	value: number
	unit?: string
	max: number
	min?: number
	step?: number
	change: (n: number) => void
	readout?: string
}) {
	const shown = readout ?? value.toFixed(0) + unit
	return (
		<div className="ct-range">
			<span>{name}</span>
			<Slider label={name} readout={shown} value={value} min={min} max={max} step={step} onChange={change} />
			<output>{shown}</output>
		</div>
	)
}
function Crank({ drive }: { drive: Drive }) {
	const t = useT()
	useDial(!drive.s.paused)
	return <Range name={t('曲轴', 'Crank')} value={drive.angleRef.current} max={720} unit="°" change={(crank) => drive.update({ crank })} />
}

function Timeline({ drive }: { drive: Drive }) {
	const t = useT()
	useDial(!drive.s.paused)
	const run = drive.descent!
	const end = Math.ceil(run.end * 100) / 100
	return (
		<Range
			name={t('时间', 'Time')}
			value={run.ended ? end : run.time}
			max={end}
			step={0.01}
			readout={run.time.toFixed(2) + ' s'}
			change={drive.seekDescent}
		/>
	)
}

export function DriveDeck({ drive }: { drive: Drive }) {
	const t = useT(),
		{ s, update, enter } = drive
	const bench = s.place === 'workshop'
	const rpm = (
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
	const choice = (label: string, value: string | number, onChange: (v: string) => void, children: ReactNode) => (
		<label className="ct-select">
			<select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
				{children}
			</select>
			<CaretDown />
		</label>
	)
	const gear = choice(
		t('挡位', 'Gear'),
		s.gear,
		(code) => update({ gear: gears.find((g) => String(g) === code) }, true),
		gears.map((g) => (
			<option key={g} value={g}>
				{t(g + ' 挡', 'Gear ' + g)}
			</option>
		)),
	)
	let control: ReactNode, more: ReactNode
	switch (s.place) {
		case 'bay':
		case 'bank':
			control = rpm
			break
		case 'spark':
		case 'piston':
			control = <Crank drive={drive} />
			break
		case 'gear':
			control = (
				<div className="ct-gears" role="group" aria-label={t('挡位', 'Gear')}>
					{gears.map((g) => (
						<button type="button" key={g} aria-pressed={s.gear === g} onClick={() => update({ gear: g }, true)}>
							{g}
						</button>
					))}
				</div>
			)
			break
		case 'shaft':
			control = rpm
			more = gear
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
			more = choice(
				t('初始速度', 'Initial speed'),
				s.bspd,
				(n) => update({ bspd: Number(n) }),
				Array.from(new Set([20, 40, 60, 80, 100, 120, s.bspd])).map((n) => (
					<option key={n} value={n}>
						{n} km/h
					</option>
				)),
			)
			break
		case 'descent':
			control = <Timeline drive={drive} />
			break
		case 'spring':
			control = (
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
			more = choice(
				t('减振器阻尼', 'Damper setting'),
				s.damp,
				(n) => update({ damp: Number(n) }),
				<>
					<option value={2000}>{t('软', 'Soft')}</option>
					<option value={3000}>{t('标准', 'Normal')}</option>
					<option value={4500}>{t('硬', 'Firm')}</option>
				</>,
			)
			break
		case 'layers':
		case 'workshop': {
			const key = bench ? 'parts' : 'explode',
				percent = s[key] * 100
			control = <Range name={t('拆开', 'Separate')} value={percent} max={100} unit="%" change={(n) => update({ [key]: n / 100 })} />
			more = (
				<Tool
					icon={percent > 50 ? ArrowsIn : ArrowsOut}
					label={percent > 50 ? t('合上', 'Assemble') : t('全部拆开', 'Explode')}
					onClick={drive.separate}
				/>
			)
		}
	}
	const replay = s.place === 'spark' || s.place === 'brake' || s.place === 'spring'
	const alt = s.place === 'gear' || s.place === 'turn' || s.place === 'brake'
	const altLabel =
		s.place === 'gear'
			? s.alternate
				? t('看整个变速箱', 'See gearbox')
				: t('看结合套', 'Inspect the sleeve')
			: s.place === 'turn'
				? s.alternate
					? t('转向几何', 'Plan view')
					: t('看转向机构', 'Steering linkage')
				: s.alternate
					? t('看卡钳', 'Caliper')
					: t('看液压回路', 'Hydraulic circuit')
	const alternate =
		s.place === 'gear'
			? s.alternate
				? t('全貌', 'Gearbox')
				: t('结合套', 'Sleeve')
			: s.place === 'turn'
				? s.alternate
					? t('俯视', 'Plan view')
					: t('连杆', 'Linkage')
				: s.alternate
					? t('卡钳', 'Caliper')
					: t('油路', 'Circuit')
	const replayLabel = s.place === 'spark' ? t('重放点火', 'Replay ignition') : t('再来一次', 'Replay')
	return (
		<div className="ct-deck wk-glass" data-experience-overlay="true">
			<Tool
				icon={s.paused ? Play : Pause}
				label={drive.descent?.ended ? t('重放下坡', 'Replay descent') : s.paused ? t('继续播放', 'Resume') : t('暂停', 'Pause')}
				onClick={drive.play}
			/>
			{control}
			{more}
			{replay && (
				<button type="button" className="wk-round ct-caption" title={replayLabel} aria-label={replayLabel} onClick={drive.replay}>
					{t(s.place === 'spark' ? '重放' : '再来一次', 'Replay')}
				</button>
			)}
			{alt && (
				<button
					type="button"
					className="wk-round ct-caption"
					title={altLabel}
					aria-label={altLabel}
					onClick={() => update({ alternate: !s.alternate })}
					aria-pressed={s.alternate}
				>
					{alternate}
				</button>
			)}
			{choice(
				t('慢放倍数', 'Playback speed'),
				s.slow,
				(n) => update({ slow: Number(n) }),
				speeds.map((n) => (
					<option key={n} value={n}>
						{n === 1 ? '1×' : '1/' + n + '×'}
					</option>
				)),
			)}
			<Tool icon={ArrowCounterClockwise} label={t('重置本步', 'Reset step')} onClick={() => enter(s.place, s.bench, s.assembly, true)} />
		</div>
	)
}
