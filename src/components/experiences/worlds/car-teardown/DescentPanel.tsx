import { ArrowUpRight, CaretRight } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { Action, Card, Pin, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { driveLink, HILL } from '~/lib/drive-compare'
import { useDial } from './DriveDeck'
import { compareBrakes, views, type DescentView } from './descent'
import type { Drive } from './use-drive'

const wh = (value: number) => value.toFixed(1) + ' Wh'
const metres = (value: number) => value.toFixed(1) + ' m'
const temperature = (value: number) => value.toFixed(1) + ' °C'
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
	const cutoff = replay.cutoff
	const beforeCut = f === cutoff?.before
	const clutch = ice.engaged
		? t('离合器接合，后轮带动曲轴。', 'Clutch engaged. The wheels drive the crank.')
		: !speedKmh
		? t('已停稳，离合器分离。', 'Stopped. The clutch is open.')
		: ice.frictionN > 0
		? t('车还在走。离合器分离，刹车片接管制动。', 'Clutch open. The car is still moving. The pads take over.')
		: t('松开制动，离合器分离，曲轴停转。', 'Brakes released. The clutch is open and the crank is still.')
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
	const adjacent = (step: number) => views[(views.indexOf(view ?? 'engine') + step + views.length) % views.length]
	const source = t('同坡重放', 'Matched replay')
	const conditions = HILL.massKg + ' kg · ' + HILL.speedKmh + ' km/h · ' + HILL.grade + '%'
	const speed = metres(brake.distanceM) + ' · ' + status
	const evStart = Math.round((replay.near ? HILL.near : HILL.soc) * 100) + '%'
	const pedal = t('制动请求 ', 'Request ') + Math.round(f.pedal * 100) + '%'
	const noBrake = !replay.run.peak.brakeN
	const { heatGapWh, electricWorkWh } = compareBrakes(f)
	const gap = wh(Math.abs(heatGapWh))
	const shortGap = t('相比电车 ', 'vs EV ') + evStart + ' ' + (heatGapWh === 0 ? gap : Math.abs(heatGapWh) < .05 ? '< 0.1 Wh' : (heatGapWh > 0 ? '+' : '−') + gap)
	const comparison = heatGapWh === 0
		? t('两车的四个制动盘产生了同样多的热。', 'Both cars produced the same amount of brake heat.')
		: Math.abs(heatGapWh) < .05
		? t('两车的制动盘生热相差不到 0.1 Wh。', 'The difference in brake heat is below 0.1 Wh.')
		: t(
			'同样制动，燃油车的四个刹车盘比 ' + evStart + ' 起步的电车' + (heatGapWh > 0 ? '多' : '少') + '产生 ' + gap + ' 的热量。',
			'With the same braking input, the gasoline car’s discs produced ' + gap + (heatGapWh > 0 ? ' more' : ' less') + ' heat than the EV starting at ' + evStart + '.',
		)
	const explanation = noBrake
		? t('全程松开制动，发动机分离，刹车片也没有夹紧。到终点还剩多少动能？', 'No braking was requested. The clutch stays open and the pads stay clear. How much motion is left?')
		: replay.ended
		? comparison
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
		const contents = root.current?.querySelector<HTMLElement>('.wk-card-body')
		if (contents) contents.scrollTop = 0
		if (restore.current && !root.current?.contains(document.activeElement)) {
			root.current?.querySelector<HTMLButtonElement>('.wk-card-head button')?.focus({ preventScroll: true })
		}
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
		<a className="ct-matched-ev" href={driveLink('electric-car', locale, replay.input, { near: replay.near, at: f.time })}>
			{replay.ended ? t('电车 ', 'EV ') + evStart + t(' 回收 ', ' · ') + wh(f.recoveredWh) : t('换电车重放', 'Replay in EV')}
			<ArrowUpRight aria-hidden="true" />
		</a>
	)
	return (
		<div ref={root} className="ct-descent" data-metres={f.metres} data-disc-wh={ice.frictionWh} data-engine-wh={ice.engineWh}
			data-ev-start={evStart} data-ev-disc-wh={f.frictionWh} data-heat-gap-wh={heatGapWh}
			onKeyDown={(event) => {
				if (!view || event.key !== 'Escape' || event.defaultPrevented) return
				if (event.currentTarget.closest('[inert], [data-panel-open="true"]') || document.querySelector('dialog[open]')) return
				event.preventDefault()
				event.stopPropagation()
				inspect(undefined)
			}}>
			{view ? (
				<Card
					title={labels[view]} kicker={speed}
					onClose={() => inspect(undefined)} closeLabel={t('返回传动全景', 'See the whole drivetrain')}
					onPrevious={() => open(adjacent(-1))} previousLabel={t('同一时刻看', 'Same time · ') + labels[adjacent(-1)]}
					onNext={() => open(adjacent(1))} nextLabel={t('同一时刻看', 'Same time · ') + labels[adjacent(1)]}
				>
					{view === 'engine' ? <>
						<p className="ct-clutch" role="status" data-engaged={ice.engaged}>{clutch}</p>
						<dl className="ct-shaft">
							<div><dt>{t('传动轴', 'Prop shaft')}</dt><dd>{train.outputRpm.toFixed(1)} rpm</dd></div>
							<div><dt>{t('曲轴', 'Crank')}</dt><dd>{(ice.engaged ? train.inputRpm : 0).toFixed(1)} rpm</dd></div>
							<div><dt>{t('油压', 'Pressure')}</dt><dd>{brake.pressureBar.toFixed(1)} bar</dd></div>
						</dl>
						{cutoff && <div className="ct-cutoff">
							<small>{beforeCut || f === cutoff.after
								? t('制动请求 ', 'Demand ') + Math.round(f.pedal * 100) + '%'
								: '800 rpm'}</small>
							<Action outline onClick={() => drive.seekDescent((beforeCut ? cutoff.after : cutoff.before).time)}>
								{beforeCut ? t('看离合分离后', 'After clutch opens') : t('看离合分离前', 'Before clutch opens')}
							</Action>
						</div>}
						<p>{t('四挡直连。制动时断油，泵气和摩擦吸收能量。传动轴低于 800 rpm 或松开制动时，模型断开离合，发动机停转。', 'In direct fourth the unfuelled engine absorbs work through pumping and friction. Below 800 rpm or on release this model opens the clutch and stops the engine.')}</p>
						{readings([
							[t('后轮', 'Rear wheels'), Math.round(train.wheelRpm) + ' rpm'],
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
						<table className="ct-heat" aria-label={t('同一时刻的四个制动盘', 'All four discs at the same instant')}>
							<thead><tr>
								<th scope="col">{t('四盘', 'Four discs')}</th>
								<th scope="col">{t('累计生热', 'Heat')}</th>
								<th scope="col">{t('平均温度', 'Mean temp.')}</th>
							</tr></thead>
							<tbody>
								<tr><th scope="row">{t('燃油车', 'Gasoline')}</th>
									<td>{wh(ice.frictionWh)}</td><td>{temperature(ice.brakeC)}</td></tr>
								<tr><th scope="row">{t('电车 ', 'EV ')}{evStart}</th>
									<td>{wh(f.frictionWh)}</td><td>{temperature(f.brakeC)}</td></tr>
							</tbody>
						</table>
						{readings([
							[t('燃油车油压', 'Hydraulic pressure'), brake.pressureBar.toFixed(1) + ' bar'],
							[t('燃油车四轮摩擦功率', 'Friction power'), kw(ice.frictionN, speedKmh)],
						])}
						<p>{t('两块刹车片夹住盘面。间隙放大 20 倍。橙色表示四盘平均温度，色标范围 23–60 °C。', 'Two pads grip the disc. The gap is enlarged 20×. Orange maps mean disc temperature on a 23–60 °C scale.')}</p>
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
							{!replay.ended && t('同一时刻电车回收 ', 'EV recovery at this time ') + wh(f.recoveredWh)}
						</small>
						{link}
						{electricWorkWh > .05 && <p>{t(
							'同样的制动功里，电车回收系统从车轮分走 ' + wh(electricWorkWh) + '，燃油车发动机分走 ' + wh(ice.engineWh) + '。相减就是盘热差。电驱损耗和车载用电还会影响回收量。',
							'The EV’s regeneration system took ' + wh(electricWorkWh) + ' at the wheels. The engine absorbed ' + wh(ice.engineWh) + '. Their difference accounts for the gap in brake heat. Conversion losses and auxiliary loads also affect storage.',
						)}</p>}
					</>}
				</Card>
			) : <>
				<WorldTitle kicker={source + ' · ' + conditions} title={replay.ended ? t('四盘累计生热', 'Brake heat') : title} text={explanation} more={
					<div className="ct-destinations">
						{replay.ended && <small className="ct-short-gap">{shortGap}</small>}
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
