import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { bilingual as b, type TeardownText } from './teardown-types'
import { ASSEMBLIES, benchParts, hasOverview } from './subassemblies'
import { teardownParts } from './teardown-registry'
import type { SystemId } from './parts'
import { VEHICLE_SPEC as S, type Gear } from './vehicle-spec'

export const chapterNames = {
	car: b('整车', 'Car'),
	fire: b('点火', 'Ignition'),
	drive: b('传动', 'Drive'),
	road: b('上路', 'Road'),
	strip: b('拆装', 'Parts'),
}
export type Chapter = keyof typeof chapterNames
export const systemNames = {
	powertrain: b('发动机', 'Engine'),
	drivetrain: b('传动', 'Drivetrain'),
	steering: b('转向', 'Steering'),
	brakes: b('制动', 'Brakes'),
	chassis: b('悬架', 'Suspension'),
	body: b('车身', 'Body'),
	electrical: b('电气', 'Wiring'),
} satisfies Record<SystemId, TeardownText>
export const systems = Object.keys(systemNames) as SystemId[]
export const gears: Gear[] = ['R', 'N', 1, 2, 3, 4, 5]
export const speeds = [1, 2, 5, 10, 20, 40, 50, 80, 100, 200, 400] as const

function shot(chapter: Chapter, system: SystemId | null, title: TeardownText, text: TeardownText, slow: number, after?: TeardownText) {
	return { chapter, system, title, text, slow, after }
}
export const journey = {
	whole: shot(
		'car',
		null,
		b('拆开一辆燃油汽车', 'Inside a gasoline car'),
		b('一粒火花，怎么让后轮转起来？', 'How does a spark turn the rear wheels?'),
		1,
	),
	bay: shot(
		'car',
		'powertrain',
		b('掀开引擎盖', 'Under the hood'),
		b('四个气缸排成一列。给点油，听听点火有多密。', 'Four cylinders in a row. Open the throttle and listen to the firing rate.'),
		1,
		b('曲轴每转一圈，这台四缸机总共点火两次。', 'The four cylinders fire twice in total per crank revolution.'),
	),
	spark: shot(
		'fire',
		'powertrain',
		b('火花先到', 'The spark comes first'),
		b(
			'活塞还在上升，火花塞就点燃了压缩的混合气。火焰传开需要时间。',
			'The plug fires while the piston is still rising. The flame needs time to spread.',
		),
		80,
	),
	piston: shot(
		'fire',
		'powertrain',
		b('一缸，四个冲程', 'One cylinder, four strokes'),
		b(
			'吸气、压缩、做功、排气。曲轴转两圈，只有一次燃烧推动活塞。',
			'Intake, compression, power, exhaust. Two crank turns, one power stroke.',
		),
		40,
	),
	bank: shot(
		'fire',
		'powertrain',
		b('四缸接力', 'Four cylinders take turns'),
		b('一号缸在远离飞轮的一端。曲轴每转半圈，下一缸开始做功。', 'No. 1 is opposite the flywheel. A power stroke begins every half turn.'),
		40,
	),
	gear: shot(
		'drive',
		'drivetrain',
		b('换挡，换一条路', 'Changing gear'),
		b(
			'齿轮一直咬合。保持转速，从一挡换到三挡，看后轮转速。',
			'The gears stay in mesh. At the same rpm, shift from first to third and watch the output.',
		),
		40,
		b(
			'结合套把齿轮锁到轴上。曲轴转速相同时，挡位越高，轮速越高，扭矩放大越少。',
			'A sleeve locks a gear to the shaft. At fixed rpm, higher gears give more wheel speed and less torque gain.',
		),
	),
	shaft: shot(
		'drive',
		'drivetrain',
		b('动力传到车尾', 'Power to the rear'),
		b(
			'沿金色传动轴看过去。后桥的一对锥齿轮把转动方向拐了 90°。',
			'Follow the prop shaft. A pair of bevel gears turns the drive through 90°.',
		),
		20,
	),
	diff: shot(
		'drive',
		'steering',
		b('一个输入，两种转速', 'One input, two speeds'),
		b(
			'换成低速转弯实验。外轮走的弧线更长，两个后轮怎么分配转速？',
			'Now try a low-speed turn. How can the outer wheel cover a longer arc?',
		),
		5,
		b(
			'行星齿轮开始自转。外轮多转多少，内轮就少转多少。',
			'The small pinions spin on their own axes. One wheel gains exactly what the other loses.',
		),
	),
	tyre: shot(
		'road',
		'steering',
		b('轮胎推地，地推车', 'The road pushes back'),
		b(
			'驱动轮向后推地面，地面给轮胎向前的摩擦力。看标记转到接地点。',
			'The driven tyre pushes back on the road. Friction pushes the car forward. Follow the mark to the ground.',
		),
		5,
	),
	turn: shot(
		'road',
		'steering',
		b('内侧前轮转角更大', 'The inner wheel steers more'),
		b(
			'延长四个车轮的轴线。低速、无侧滑时，它们交在同一个转弯中心。',
			'Extend the wheel axes. In a slow turn without tyre slip, all four meet at one centre.',
		),
		5,
	),
	brake: shot(
		'road',
		'brakes',
		b('两面夹紧', 'Squeeze from both sides'),
		b(
			'踩下制动踏板，观察两块刹车片。为了看清，间隙放大了 20 倍。',
			'Press the brake and watch both pads. The small clearance is shown 20× larger.',
		),
		2,
		b(
			'活塞推内片，卡钳滑动拉紧外片。摩擦把动能转成热。',
			'The piston presses the inner pad. The caliper slides to pull the outer one in. Friction turns motion into heat.',
		),
	),
	descent: shot(
		'road',
		'drivetrain',
		b('谁在推活塞？', 'What moves the pistons?'),
		b('拖动时间轴，看看同一次下坡制动里，刹车盘和发动机各分到多少能量。', 'Drag through the descent. How much energy goes to the brakes and how much to the engine?'),
		1,
		b('制动时，后轮能带动活塞泵气。刹车片分担剩下的制动力。', 'Under braking the wheels can drive the pistons. The pads take the rest of the braking load.'),
	),
	spring: shot(
		'road',
		'chassis',
		b('轮子跳，车身缓', 'Taking a bump'),
		b(
			'看前轮先过坎，听后轮随后压过。调一调阻尼，看车身还会跳多高。',
			'Watch the front wheel and listen for the rear. Change the damping and compare body travel.',
		),
		5,
	),
	layers: shot(
		'strip',
		null,
		b('整车分成七个系统', 'Seven systems'),
		b('拖动拆开，点选模型或系统。', 'Separate the layers. Tap the car or pick a system.'),
		40,
	),
	workshop: shot(
		'strip',
		'powertrain',
		b('拆到零件', 'Down to the parts'),
		b('点选零件，看它和谁配合。分离距离只为看清结构。', 'Pick a part to see how it fits. Gaps are enlarged.'),
		40,
	),
	restore: shot(
		'strip',
		null,
		b('重新合上', 'Back together'),
		b(
			'燃气推活塞，连杆带动曲轴。动力穿过变速箱和差速器，传到后轮。',
			'Pistons turn the crank. Gears change speed. The differential drives both rear wheels.',
		),
		1,
	),
}
export type Place = keyof typeof journey
export const sequence = Object.keys(journey) as Place[]
export type Setup = {
	place: Place
	/** Only the parts bench allows an arbitrary system, all other shots own theirs. */
	bench: SystemId
	assembly: string
	alternate: boolean
	rpm: number
	slow: number
	gear: Gear
	wheel: number
	sspd: number
	pedal: number
	bspd: number
	vspd: number
	bump: number
	damp: number
	explode: number
	parts: number
	crank: number
	paused: boolean
	shown: boolean
	part: string
}

export const systemAt = (s: Setup) => (s.place === 'workshop' ? s.bench : journey[s.place].system)
export function setup(place: Place, bench: SystemId = 'powertrain'): Setup {
	const drive = place === 'gear' || place === 'shaft'
	return {
		place,
		bench,
		assembly: '',
		alternate: false,
		rpm: place === 'whole' || place === 'bay' || place === 'restore' || drive ? 800 : 1200,
		slow: journey[place].slow,
		gear: place === 'descent' ? 4 : drive || place === 'layers' || place === 'workshop' ? 1 : 'N',
		wheel: place === 'turn' ? 540 : 0,
		sspd: 15,
		pedal: 0,
		bspd: 40,
		vspd: 30,
		bump: S.suspension.bumpHeight,
		damp: S.suspension.damping,
		explode: place === 'layers' ? 1 : 0,
		parts: place === 'workshop' ? 1 : 0,
		crank: place === 'spark' ? 545 : place === 'piston' ? 400 : 20,
		paused: place === 'descent',
		shown: false,
		part: '',
	}
}

function oldLink(src: Record<string, string>, sys: SystemId | ''): Place {
	if (!sys) return Number(src.explode) > 0 ? 'layers' : 'whole'
	if (Number(src.parts) > 0 || sys === 'body' || sys === 'electrical' || src.view === 'assembly') return 'workshop'
	if (sys === 'powertrain') return src.view === 'bay' ? 'bay' : src.xray === '0' ? 'workshop' : 'piston'
	if (sys === 'drivetrain') return src.view === 'path' ? 'shaft' : 'gear'
	if (sys === 'steering') return src.view === 'differential' ? 'diff' : 'turn'
	return sys === 'brakes' ? 'brake' : 'spring'
}

export function restoreSetup(query: URLSearchParams, incoming: Record<string, string>): Setup {
	const fields = Object.fromEntries(query)
	const src: Record<string, string> = { ...fields, sys: fields.system ?? fields.sys, asm: fields.assembly ?? fields.asm, ...incoming }
	const sys = readOption<SystemId | ''>(src, 'sys', systems, '')
	const place = readOption(src, 'step', sequence, oldLink(src, sys))
	const s = setup(place, place === 'workshop' && sys ? sys : 'powertrain')
	const number = (key: keyof Setup, min: number, max: number) => readNumber(src, key, Number(s[key]), { min, max })
	const selected = systemAt(s)
	const bench = place === 'workshop'
	const allowed = ASSEMBLIES.filter((a) => bench && a.system === selected)
	const chosen = allowed.find((a) => a.id === src.asm)
	const part = bench
		? readOption(
				src,
				'part',
				teardownParts(selected).map((p) => p.id),
				'',
			)
		: ''
	const full =
		bench &&
		hasOverview(selected) &&
		(src.asm === 'all' || (!chosen && !!part && !allowed.some((a) => a.ids.includes(part)))) &&
		(!part || benchParts(selected).some((entry) => entry.id === part))
	const assembly = full ? undefined : (chosen ?? (part ? allowed.find((a) => a.ids.includes(part)) : undefined))
	const gear = readOption(src, 'gear', gears.map(String), String(s.gear))
	const paused = place === 'descent' || readBoolean(src, 'paused', false) || query.get('capture') === '1'
	const slow = number('slow', 1, 400)
	return {
		...s,
		assembly: full ? 'all' : (assembly?.id ?? ''),
		part: assembly && !assembly.ids.includes(part) ? '' : part,
		alternate: readBoolean(src, 'alt', src.view === 'overview' || src.view === 'perspective'),
		rpm: number('rpm', S.engine.idleRpm, S.engine.redlineRpm),
		gear: place === 'descent' ? 4 : gear === 'N' || gear === 'R' ? gear : (Number(gear) as Gear),
		slow: speeds.find((n) => n === slow) ?? s.slow,
		wheel: number('wheel', -540, 540),
		sspd: number('sspd', 0, place === 'turn' || place === 'diff' ? 15 : 60),
		pedal: number('pedal', 0, 400),
		bspd: number('bspd', 0, 120),
		vspd: number('vspd', 10, 80),
		damp: number('damp', 2000, 4500),
		bump: number('bump', 0.02, 0.1),
		explode: place === 'layers' || place === 'whole' ? number('explode', 0, 1) : 0,
		parts: place === 'workshop' ? readNumber(src, 'parts', src.step ? 1 : 0, { min: 0, max: 1 }) : 0,
		crank: number('crank', 0, 720),
		paused,
		shown: readBoolean(src, 'done', false),
	}
}

/** Public links preserve the fractional assembly position too, not a snapped endpoint. */
export function publishSetup(s: Setup): ShareState {
	const state: ShareState = { step: s.place, rpm: s.rpm, slow: s.slow, gear: s.gear }
	const selected = systemAt(s)
	if (selected) state.sys = selected
	if (s.shown) state.done = true
	if (s.alternate) state.alt = true
	if (s.part) state.part = s.part
	if (s.assembly) state.asm = s.assembly
	if (s.place === 'layers') state.explode = s.explode
	if (s.place === 'workshop') state.parts = s.parts
	if (s.paused) {
		state.paused = true
		state.crank = s.crank
	}
	if (selected === 'steering') {
		state.wheel = s.wheel
		state.sspd = s.sspd
	}
	if (selected === 'brakes') {
		state.pedal = s.pedal
		state.bspd = s.bspd
	}
	if (selected === 'chassis') {
		state.vspd = s.vspd
		state.damp = s.damp
		state.bump = s.bump
	}
	return state
}
