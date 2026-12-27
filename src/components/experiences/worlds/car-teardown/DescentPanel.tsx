import { ArrowUpRight, CaretRight } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { Card, Pin, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { driveLink, HILL } from '~/lib/drive-compare'
import { useDial } from './DriveDeck'
import type { DescentView } from './descent'
import type { Drive } from './use-drive'

const wh = (value: number) => value.toFixed(1) + ' Wh'
const metres = (value: number) => value.toFixed(1) + ' m'
const kw = (force: number, kmh: number) => (force * kmh / 3600).toFixed(1) + ' kW'

/** Contact points, the two cumulative meters and the time slider all refer
 * to the same frame. The EV reading stands apart from the gasoline ledger. */
export function DescentPanel({ drive, title, text, pins }: {
	drive: Drive
	title: string
	text: string
	pins: RefObject<HTMLDivElement | null>
}) {
	const { locale } = useI18n()
	const t = (zh: string, en: string) => locale === 'zh' ? zh : en
	const { s, descentView: view, inspectDescent: inspect } = drive
	const root = useRef<HTMLDivElement>(null)
	const restore = useRef<DescentView | undefined>(undefined)
	useDial(!s.paused)
	const replay = drive.descent!
	const f = replay.frame
	const { ice } = f
	const { drive: train, steering, brake } = replay.pose
	const { speedKmh } = brake
	const initial = replay.run.frames[0].kineticWh
	const road = f.rollingWh + f.dragWh
	const available = initial + f.gravityWh
	const status = {
		early: t('提前停下', 'Short of the bay'),
		parked: t('区内停稳', 'In the bay'),
		late: t('停过了', 'Past the bay'),
		past: t('驶过停车区', 'Still moving'),
		timeout: t('计时结束，仍在行驶', 'Time up, still moving'),
		rolling: speedKmh.toFixed(1) + ' km/h',
	}[f.result]
	const labels = {
		engine: t('发动机制动', 'Engine braking'),
		disc: t('制动盘发热', 'Brake heat'),
		axle: t('差速器', 'Differential'),
		energy: t('能量去向', 'Energy balance'),
	}
	const source = t('同坡重放', 'Matched replay')
	const conditions = HILL.massKg + ' kg · ' + HILL.speedKmh + ' km/h · ' + HILL.grade + '%'
	const speed = metres(brake.distanceM) + ' · ' + status
	const evStart = Math.round(HILL.soc * 100) + '%'
	const pedal = t('制动请求 ', 'Request ') + Math.round(f.pedal * 100) + '%'
	const noBrake = !replay.run.peak.brakeN
	const explanation = noBrake
		? t('全程松开制动，发动机分离，刹车片也没有夹紧。到终点还剩多少动能？', 'No braking was requested. The clutch stays open and the pads stay clear. How much motion is left?')
		: ice.engaged
		? t('后轮经蓝色传动轴带动曲轴，活塞泵气。刹车片分担剩下的制动力。', 'The rear wheels drive the crank through the blue shaft. The engine pumps air and the pads share the load.')
		: s.shown && !replay.ended && !f.pedal
		? t('离合器分离。传动轴随车轮转，曲轴停着。拖动时间轴，找找传动轴变蓝的那一刻。', 'The clutch is open. The shaft turns with the wheels while the crank is still. Scrub to find when it turns blue.')
		: s.shown && !replay.ended && ice.frictionN > 0
		? t('转速降到接合门槛以下。离合器分离，刹车片承担全部制动请求。', 'The shaft has dropped below the clutch threshold. The pads now supply all the braking force.')
		: text
	const open = (part: DescentView) => {
		restore.current = part
		// A tap before play should reveal the part at work. Respect a visitor's
		// own time once they have moved the slider or started the replay.
		const initialView = !s.shown && replay.time === 0
		const target = part === 'energy'
			? replay.end
			: replay.run.frames.find((x) => part === 'disc' ? x.ice.frictionN > 0 : x.ice.engaged)?.time
		drive.seekDescent(initialView ? target ?? replay.end : replay.time)
		inspect(part)
	}
	useLayoutEffect(() => {
		if (!view) {
			if (restore.current) root.current?.querySelector<HTMLButtonElement>('[data-look="' + restore.current + '"]')?.focus({ preventScroll: true })
			restore.current = undefined
			return
		}
		// A newly opened card owns Escape before the shell's window-level
		// shortcuts. Leave the shell in charge if its own dialog has focus.
		if (restore.current) root.current?.querySelector<HTMLButtonElement>('.wk-card-head button')?.focus({ preventScroll: true })
		restore.current = view
		const close = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return
			const world = root.current?.closest('.ct-world')
			if (world?.closest('[inert], [data-panel-open="true"]') || document.querySelector('dialog[open]')) return
			if (event.target !== document.body && event.target instanceof Node && !world?.contains(event.target)) return
			event.preventDefault()
			event.stopPropagation()
			inspect(undefined)
		}
		document.addEventListener('keydown', close)
		return () => document.removeEventListener('keydown', close)
	}, [view, inspect])

	const meter = (part: 'engine' | 'disc', value: number, force: number) => (
		<button type="button" data-look={part} onClick={() => open(part)}>
			<span>{labels[part]} <small>{kw(force, speedKmh)}</small></span><strong>{wh(value)}</strong><CaretRight aria-hidden="true" />
			<i aria-hidden="true" style={{ width: 100 * value / available + '%' }} />
		</button>
	)
	const readings = (rows: [string, string][]) =>
		<dl>{rows.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
	const link = (
		<a className="ct-matched-ev" href={driveLink('electric-car', locale, replay.input)}>
			{replay.ended ? t('电车 ', 'EV ') + evStart + t(' 回收 ', ' · ') + wh(f.recoveredWh) : t('换电车重放', 'Replay in EV')}
			<ArrowUpRight aria-hidden="true" />
		</a>
	)
	return (
		<div ref={root} className="ct-descent" data-metres={f.metres} data-disc-wh={ice.frictionWh} data-engine-wh={ice.engineWh}
			onKeyDown={(event) => {
				if (!view || event.key !== 'Escape' || event.defaultPrevented) return
				if (event.currentTarget.closest('[inert], [data-panel-open="true"]') || document.querySelector('dialog[open]')) return
				event.preventDefault()
				event.stopPropagation()
				inspect(undefined)
			}}>
			{view ? (
				<Card title={labels[view]} kicker={speed} onClose={() => inspect(undefined)} closeLabel={t('返回传动全景', 'See the whole drivetrain')}>
					{view === 'engine' ? <>
						<p>{t('四挡直连。制动时，后轮倒拖断油的发动机，泵气和摩擦消耗能量。低于 800 rpm 或松开制动时，模型断开离合，发动机停转。', 'In direct fourth the wheels turn the unfuelled engine against pumping and friction. Below 800 rpm or on release this model opens the clutch and stops the engine.')}</p>
						{readings([
							[t('离合器', 'Clutch'), ice.engaged ? t('接合', 'Engaged') : t('分离', 'Open')],
							[t('后轮', 'Rear wheels'), Math.round(train.wheelRpm) + ' rpm'],
							[t('曲轴', 'Crank'), Math.round(ice.engaged ? train.inputRpm : 0) + ' rpm'],
							[t('传动轴', 'Prop shaft'), Math.round(train.outputRpm) + ' rpm'],
							[t('吸收功率', 'Absorbed power'), kw(ice.engineN, speedKmh)],
							[t('累计消耗', 'Work absorbed'), wh(ice.engineWh)],
						])}
					</> : view === 'axle' ? <>
						<p>{t('直行时，两根半轴同速。铜色行星齿轮随壳体公转，不绕自身轴线转。制动接合时，41 齿的大齿圈带动 11 齿的小齿轮。', 'Both rear axles turn together. The copper pinions orbit with the carrier without spinning on their own axes. Under engine braking the 41-tooth ring drives the 11-tooth pinion.')}</p>
						{readings([
							[t('左、右后轮', 'Rear wheels L / R'), Math.round(steering.wheelRpm.rearLeft) + ' / ' + Math.round(steering.wheelRpm.rearRight) + ' rpm'],
							[t('差速器壳', 'Carrier'), Math.round(steering.carrierRpm) + ' rpm'],
							[t('行星齿轮自转', 'Pinion spin'), Math.round(steering.planetSpinRpm) + ' rpm'],
							[t('传动轴', 'Prop shaft'), Math.round(train.outputRpm) + ' rpm'],
						])}
					</> : view === 'disc' ? <>
						<p>{t('两块刹车片夹住盘面。橙色示意四盘平均温度，从 23 到 60 °C，盘片并未烧红。间隙放大 20 倍。', 'Two pads squeeze the disc. The orange scale shows a mean of 23–60 °C across four discs. The metal is not glowing. Clearance is enlarged 20×.')}</p>
						{readings([
							[t('四盘平均温度', 'Mean disc temperature'), (brake.discC ?? ice.brakeC).toFixed(1) + ' °C'],
							[t('油压', 'Pressure'), brake.pressureBar.toFixed(1) + ' bar'],
							[t('四轮摩擦功率', 'All four brakes'), kw(ice.frictionN, speedKmh)],
							[t('累计摩擦生热', 'Frictional heat'), wh(ice.frictionWh)],
						])}
					</> : <>
						<p>{t('两车采用相同总质量、惯量、路阻和制动请求。燃油车没有牵引电池，回收为零。', 'Both cars share mass, inertia, road load and braking demand. This car has no traction battery and recovers 0 Wh.')}</p>
						<small>{conditions} · {t('目标', 'Bay')} {HILL.from}–{HILL.to} m</small>
						{readings([
							[t('初始动能', 'Initial kinetic'), wh(initial)],
							[t('下降释放', 'From gravity'), wh(f.gravityWh)],
							[t('余下动能', 'Kinetic left'), wh(f.kineticWh)],
							[labels.engine, wh(ice.engineWh)],
							[labels.disc, wh(ice.frictionWh)],
							[t('风阻和滚阻', 'Drag and rolling'), wh(road)],
						])}
						<small>{t('对照电车起始 ', 'EV start ')}{evStart} · {HILL.packC} °C<br />
							{t('同一时刻电车回收 ', 'EV recovery at this time ')}{wh(f.recoveredWh)}
						</small>
						{link}
					</>}
				</Card>
			) : <>
				<WorldTitle kicker={source + ' · ' + conditions} title={title} text={explanation} more={
					<div className="ct-destinations">
						<div className="ct-speed">
							<span role={replay.ended ? 'status' : undefined}>{speed}</span>
							<button type="button" data-look="axle" onClick={() => open('axle')}>{labels.axle}<CaretRight aria-hidden="true" /></button>
						</div>
						{meter('engine', ice.engineWh, ice.engineN)}
						{meter('disc', ice.frictionWh, ice.frictionN)}
						<div className="ct-destinations-foot">
							<button type="button" data-look="energy" onClick={() => open('energy')}>{labels.energy}</button>
							{link}
						</div>
						<small className="ct-request">{pedal} · {t('目标', 'Bay')} {HILL.from}–{HILL.to} m</small>
					</div>
				} />
				<div className="ct-descent-pins" ref={pins} data-experience-overlay="true">
					<Pin label={labels.engine} onClick={() => open('engine')} />
					<Pin label={labels.disc} onClick={() => open('disc')} />
					<Pin label={labels.axle} onClick={() => open('axle')} />
				</div>
			</>}
		</div>
	)
}
