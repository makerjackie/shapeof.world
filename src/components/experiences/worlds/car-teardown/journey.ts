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

function shot(chapter: Chapter, system: SystemId | null, title: string, text: string, slow: number, after?: string) {
	return { chapter, system, title, text, slow, after }
}
export const journey = {
	whole: shot(
		'car',
		null,
		'拆开一辆\u200b燃油汽车',
		'一粒火花，怎么让后轮转起来？',
		1,
	),
	layers: shot(
		'car',
		null,
		'一辆车，七个系统',
		'点一个，拿近了看。',
		40,
	),
	bay: shot(
		'car',
		'powertrain',
		'掀开引擎盖',
		'四个气缸排成一列。给点油，听听点火有多密。',
		1,
		'曲轴每转一圈，四个缸一共点火两次。',
	),
	spark: shot(
		'fire',
		'powertrain',
		'火花先到',
		'活塞还没升到顶，火花塞就点火了。火焰传开需要时间。',
		80,
	),
	piston: shot(
		'fire',
		'powertrain',
		'转两圈，推一次',
		'转动曲轴。活塞变红时，燃气正推着它往下走。',
		40,
	),
	bank: shot(
		'fire',
		'powertrain',
		'四个缸轮流推',
		'曲轴每转半圈，就有下一个缸接着推。',
		40,
	),
	gear: shot(
		'drive',
		'drivetrain',
		'换个挡，后轮转多快？',
		'发动机转速不变。换个挡，看红色的传力路线。',
		40,
		'发动机转速不变，挡位越高，车轮越快，推力越小。',
	),
	shaft: shot(
		'drive',
		'drivetrain',
		'顺着红线到后轮',
		'曲轴带着传动轴转，动力传到车尾，再拐向两侧的后轮。',
		20,
	),
	diff: shot(
		'drive',
		'steering',
		'转弯时，谁转得快？',
		'外侧的轮子要走更远。打方向，看中间的小齿轮。',
		5,
		'小齿轮转起来，一边快多少，另一边就慢多少。',
	),
	tyre: shot(
		'drive',
		'steering',
		'轮胎往后推，车往前走',
		'轮胎往后蹬地（白）。地面也用同样大的力往前推轮胎（红）。',
		5,
	),
	turn: shot(
		'road',
		'steering',
		'内侧的轮子，拐得更急',
		'四个轮子绕同一个点转弯，两个前轮要转过不同的角度。',
		5,
	),
	brake: shot(
		'road',
		'brakes',
		'两面夹住刹车盘',
		'踩下踏板，看两块刹车片。间隙放大了 20 倍。',
		2,
		'活塞推内侧，卡钳滑过来拉紧外侧。摩擦把动能变成热。',
	),
	descent: shot(
		'road',
		'drivetrain',
		'谁在推活塞？',
		'下坡，先滑一段，再踩刹车。没有火花，活塞怎么动起来了？',
		1,
		'是后轮在推。顺着蓝线看，车轮带着发动机转。',
	),
	spring: shot(
		'road',
		'chassis',
		'轮子跳，车身稳',
		'换个减振器，看车身过坎后还晃几下。',
		5,
	),
	workshop: shot(
		'strip',
		'powertrain',
		'拆开发动机',
		'点一个零件，看它和谁配合。零件间距已放大。',
		40,
	),
	free: shot(
		'strip',
		null,
		'随便拆',
		'把零件拖到地上。拖回原位，就装上了。',
		1,
	),
	restore: shot(
		'strip',
		null,
		'从火花到后轮',
		'燃气推活塞，活塞转曲轴。动力传到后轮，轮胎蹬地，车就往前走。',
		1,
	),
}
/** What the walk along the drive line says at each of its eight stops. */
export const walkStops: Record<Station, { title: string; text: string }> = {
	piston: { title: '活塞', text: '汽油燃烧，膨胀的燃气把活塞往下推。' },
	rod: { title: '连杆', text: '上头跟着活塞直来直去，下头跟着曲轴转圈。' },
	crank: { title: '曲轴', text: '四个活塞轮流推，推出一根轴的转动。' },
	gearbox: { title: '变速箱', text: '换挡能改变转速，也能改变车轮上的扭矩。' },
	propshaft: { title: '传动轴', text: '一根管子，把转动从车头送到车尾。' },
	final: { title: '差速器', text: '小齿轮带大齿圈，方向拐 90 度，又慢了一截。' },
	halfshaft: { title: '半轴', text: '左右各一根，通到两个后轮。' },
	wheel: { title: '后轮', text: '到了。轮胎推地面，车就往前走。' },
}
export type Place = keyof typeof journey
export const places = Object.keys(journey) as Place[]
const extras: Place[] = ['bay', 'diff', 'descent', 'spring']
export const sequence = places.filter((id) => !extras.includes(id))

/** A deep link adds just that experiment at its original place in the tour. */
export function route(place: Place) {
	return extras.includes(place) ? places.filter((id) => id === place || sequence.includes(id)) : sequence
}

export const offersDemo = (id: Place) => extras.includes(id) && !!journey[id].after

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
		walk: place === 'shaft' ? WALK_END : 0,
	}
}

const oldViews = ['assembly', 'bay', 'path', 'differential', 'overview', 'perspective'] as const

function oldLink(src: Record<string, string>, sys: SystemId | '', view: string): Place {
	if (!sys) return readNumber(src, 'explode', 0, { min: 0, max: 1 }) > 0 ? 'layers' : 'whole'
	if (readNumber(src, 'parts', 0, { min: 0, max: 1 }) > 0 || sys === 'body' || sys === 'electrical' || view === 'assembly') return 'workshop'
	if (sys === 'powertrain') return view === 'bay' ? 'bay' : readBoolean(src, 'xray', true) ? 'piston' : 'workshop'
	if (sys === 'drivetrain') return view === 'path' ? 'shaft' : 'gear'
	if (sys === 'steering') return view === 'differential' ? 'diff' : 'turn'
	return sys === 'brakes' ? 'brake' : 'spring'
}

export function restoreSetup(query: URLSearchParams, incoming: Record<string, string>): Setup {
	const fields = Object.fromEntries(query)
	const src = { ...fields, ...incoming }
	const sys = readOption(incoming, 'sys', systems, readOption(fields, 'system', systems, readOption(fields, 'sys', systems, '')))
	const view = readOption(src, 'view', oldViews, '')
	const named = readOption(src, 'step', places, '')
	const place = named || oldLink(src, sys, view)
	const s = setup(place, place === 'workshop' && sys ? sys : 'powertrain')
	const number = (key: keyof Setup, min: number, max: number, fallback = Number(s[key])) => readNumber(src, key, fallback, { min, max })
	const selected = systemAt(s)
	const bench = place === 'workshop'
	const allowed = ASSEMBLIES.filter((a) => bench && a.system === selected)
	const ids = ['all', ...allowed.map((a) => a.id)]
	const asm = readOption(incoming, 'asm', ids, readOption(fields, 'assembly', ids, readOption(fields, 'asm', ids, '')))
	const chosen = allowed.find((a) => a.id === asm)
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
		(asm === 'all' || (!chosen && !!part && !allowed.some((a) => a.ids.includes(part)))) &&
		(!part || benchParts(selected).some((entry) => entry.id === part))
	const assembly = full ? undefined : (chosen ?? (part ? allowed.find((a) => a.ids.includes(part)) : undefined))
	const gear = readOption(src, 'gear', gears.map(String), String(s.gear))
	const paused = place === 'descent' || readBoolean(src, 'paused', false) || readBoolean(fields, 'capture', false)
	const slow = number('slow', 1, 400)
	return {
		...s,
		assembly: full ? 'all' : (assembly?.id ?? ''),
		part: assembly && !assembly.ids.includes(part) ? '' : part,
		alternate: readBoolean(src, 'alt', view === 'overview' || view === 'perspective'),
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
		parts: place === 'workshop' ? readNumber(src, 'parts', named ? 1 : 0, { min: 0, max: 1 }) : 0,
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
