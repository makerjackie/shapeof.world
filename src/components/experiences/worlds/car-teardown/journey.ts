import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { bilingual as b, type TeardownText } from './teardown-types'
import { ASSEMBLIES, benchParts, hasOverview } from './subassemblies'
import { teardownParts } from './teardown-registry'
import type { SystemId } from './parts'
import { VEHICLE_SPEC as S, type Gear } from './vehicle-spec'
import { WALK_END, type Station } from './force'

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
		b('拆开一辆\u200b燃油汽车', 'Inside a gasoline car'),
		b('一粒火花，怎么让后轮转起来？', 'How does one spark end up turning the rear wheels?'),
		1,
	),
	layers: shot(
		'car',
		null,
		b('一辆车，七个系统', 'One car, seven systems'),
		b('点一个，拿近了看。', 'Tap one for a closer look.'),
		40,
	),
	/** Off the tour since the systems took its place. Old links still open it. */
	bay: shot(
		'car',
		'powertrain',
		b('掀开引擎盖', 'Under the hood'),
		b('四个气缸排成一列。给点油，听听点火有多密。', 'Four cylinders in a row. Give it some gas and listen to how fast they fire.'),
		1,
		b('曲轴每转一圈，这台四缸机总共点火两次。', 'Between them, the four cylinders fire twice per crank turn.'),
	),
	spark: shot(
		'fire',
		'powertrain',
		b('火花先到', 'The spark comes first'),
		b(
			'活塞还在往上走，火花塞已经点火。火焰烧开要一点时间，得提前。',
			'The plug fires while the piston is still on its way up. A flame needs time to spread, so it gets a head start.',
		),
		80,
	),
	piston: shot(
		'fire',
		'powertrain',
		b('转两圈，推一次', 'Two turns, one push'),
		b(
			'抓住曲轴，亲手转。活塞变红的时候，才是燃气在推它。',
			'Grab the crank and turn it yourself. When the piston glows red, the gas is doing the pushing.',
		),
		40,
	),
	bank: shot(
		'fire',
		'powertrain',
		b('四个缸轮流推', 'Four cylinders take turns'),
		b('每转半圈，就有下一个缸接着推。', 'Every half turn, the next cylinder takes over.'),
		40,
	),
	gear: shot(
		'drive',
		'drivetrain',
		b('换挡，就是换一对齿轮', 'A gear change swaps one pair of gears'),
		b(
			'齿轮一直咬着转，出力的只有红色这一路。换一挡试试。',
			'Every pair stays meshed and spinning. Only the red path carries the load. Try another gear.',
		),
		40,
		b('发动机转速不变，挡位越高，车轮越快，劲越小。', 'At the same engine speed, a higher gear turns the wheels faster but pushes with less force.'),
	),
	shaft: shot(
		'drive',
		'drivetrain',
		b('一条红线，从火花到车轮', 'One red line, from spark to wheel'),
		b('红色的零件都在传力。拖滑杆，再走一遍。', 'Every red part is passing the push along. Drag the slider to walk it again.'),
		20,
	),
	diff: shot(
		'drive',
		'steering',
		b('转弯时，两个轮子不一样快', 'In a turn, the two wheels run at different speeds'),
		b(
			'外侧的轮子要走更远。打一把方向，看中间的小齿轮。',
			'The outer wheel has farther to go. Turn the steering and watch the small gears in the middle.',
		),
		5,
		b('小齿轮自己转起来：一边快多少，另一边就慢多少。', 'The small gears start to spin. Whatever one wheel gains, the other gives up.'),
	),
	tyre: shot(
		'drive',
		'steering',
		b('轮胎往后推，车往前走', 'The tire pushes back, the car goes forward'),
		b('白箭头：轮胎向后推地面。红箭头：地面把车向前推，力气一样大。', 'White arrow: the tire pushes the road backward. Red arrow: the road pushes the car forward, just as hard.'),
		5,
	),
	turn: shot(
		'road',
		'steering',
		b('内侧的轮子，拐得更急', 'The inside wheel turns sharper'),
		b(
			'四个轮子绕着同一个点转弯，所以两个前轮的角度不一样。',
			'All four wheels circle the same point, so the two front wheels need different angles.',
		),
		5,
	),
	brake: shot(
		'road',
		'brakes',
		b('两面夹住', 'Squeezed from both sides'),
		b(
			'踩下去，看两块刹车片。间隙放大了 20 倍。',
			'Press the pedal and watch the two pads. The gap is drawn 20 times larger.',
		),
		2,
		b(
			'活塞推内侧那块，卡钳滑过来拉紧外侧那块。摩擦把车速变成热。',
			'The piston pushes the inner pad, and the caliper slides over to pull in the outer one. Friction turns speed into heat.',
		),
	),
	descent: shot(
		'road',
		'drivetrain',
		b('谁在推活塞？', 'What moves the pistons?'),
		b('下坡，先滑一段，再踩刹车。一粒火花都没有，活塞却动了起来。拖动时间，看是谁推的。', 'Coast downhill, then brake. There is no spark at all, yet the pistons start to move. Drag through time and see why.'),
		1,
		b('是后轮在推。蓝色这一路倒着走：车轮带着发动机转。', 'The rear wheels do. The blue path runs backward, with the wheels turning the engine.'),
	),
	spring: shot(
		'road',
		'chassis',
		b('轮子跳，车身稳', 'The wheel jumps, the body stays calm'),
		b('过一道坎。换软硬不同的减振器，看车身还晃几下。', 'Over a bump. Swap in a softer or firmer damper and count how often the body still bobs.'),
		5,
	),
	workshop: shot(
		'strip',
		'powertrain',
		b('拆到零件', 'Down to the parts'),
		b('点一个零件，看它和谁配合。零件间距为看清而放大。', 'Pick a part to see what it works with. The gaps are widened so you can see.'),
		40,
	),
	restore: shot(
		'strip',
		null,
		b('重新合上', 'Back together'),
		b('燃气推活塞，活塞转曲轴，齿轮换转速，后轮推着车走。', 'Gas pushes the pistons, the pistons turn the crank, the gears change the speed, and the rear wheels push the car along.'),
		1,
	),
}
/** What the walk along the drive line says at each of its eight stops. */
export const walkStops: Record<Station, { title: TeardownText; text: TeardownText }> = {
	piston: { title: b('活塞', 'Piston'), text: b('汽油烧开，燃气把活塞往下推。力从这里出发。', 'Gasoline burns, and the hot gas shoves the piston down. The push starts here.') },
	rod: { title: b('连杆', 'Connecting rod'), text: b('上头跟着活塞直来直去，下头跟着曲轴转圈。', 'Its top end goes straight up and down with the piston. Its bottom end goes round with the crank.') },
	crank: { title: b('曲轴', 'Crankshaft'), text: b('四个活塞轮流推，推出一根轴的转动。', 'Four pistons push in turn, and together they keep one shaft spinning.') },
	gearbox: { title: b('变速箱', 'Gearbox'), text: b('小齿轮带大齿轮，转得慢了，劲大了。', 'A small gear drives a big one. The output is slower, and stronger.') },
	propshaft: { title: b('传动轴', 'Drive shaft'), text: b('一根管子，把转动从车头送到车尾。', 'One long tube carries the rotation from the front of the car to the back.') },
	final: { title: b('差速器', 'Differential'), text: b('小齿轮带大齿圈，方向拐 90 度，又慢了一截。', 'A small gear drives a big ring. The drive turns 90 degrees and slows down once more.') },
	halfshaft: { title: b('半轴', 'Axle shafts'), text: b('左右各一根，通到两个后轮。', 'One on each side, running out to the two rear wheels.') },
	wheel: { title: b('后轮', 'Rear wheels'), text: b('到了。轮胎推地面，车就往前走。', 'Here it is. The tires push on the road, and the car moves.') },
}
export type Place = keyof typeof journey
const places = Object.keys(journey) as Place[]
export const sequence = places.filter((place) => place !== 'bay')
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
	/** How far the push has been followed: 0 is the piston, WALK_END the whole line. */
	walk: number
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
		walk: 0,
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
	const place = readOption(src, 'step', places, oldLink(src, sys))
	const s = setup(place, place === 'workshop' && sys ? sys : 'powertrain')
	const number = (key: keyof Setup, min: number, max: number, fallback = Number(s[key])) => readNumber(src, key, fallback, { min, max })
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
		// A link from before the walk existed shows the whole line, as it always did.
		walk: place === 'shaft' ? number('walk', 0, WALK_END, WALK_END) : 0,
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
	if (s.place === 'shaft') state.walk = s.walk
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
