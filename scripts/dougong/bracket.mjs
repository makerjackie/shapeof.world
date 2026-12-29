/** Yingxian, fifth storey, north elevation, SY5-W2. +Z is out under the eaves.
 * See SOURCES.md. The cropped through members are visible at their cut ends. */
import { Blank } from './carpentry.mjs'
import { arm, spacer, fit, fen, section } from '../../src/components/experiences/worlds/dougong/model.ts'

const { post, block, out, inside, cross, short, brace, rail, seat } = section
const sides = [-1, 1]
const parts = []
function stock(id, level, grain, radius = 5) {
	const blank = new Blank()
	parts.push({ id, level, grain, radius, blank })
	return blank
}
const channel = (w) => w + 2 * fit
const base = 170
const cap = base + fit + post.slope + post.waist + post.ear
const low = cap - post.ear + fit
const spring = cap + 2 * fit
const first = spring + arm
const second = first + spacer + 2 * fit
const crown = second + arm
const third = crown + spacer + 2 * fit
const fourth = third + arm + spacer + 2 * fit

// Fig. 4. Intersect the four successive straight cuts, preserving each facet.
function cuts(length, height) {
	const runs = [46.9, 66.1, 49.4, 47.7],
		rises = [43.8, 30.1, 40, 37.5]
	const planes = runs.map((_, i) => {
		const h = (rises.slice(i).reduce((a, b) => a + b) * height) / 151.4
		return [h, -h / ((runs.slice(0, i + 1).reduce((a, b) => a + b) * length) / 210.1)]
	})
	const curve = [[0, height]]
	for (let i = 1; i < 4; i++) {
		const [u, s] = planes[i - 1],
			[v, t] = planes[i]
		const x = (u - v) / (t - s)
		curve.push([x, u + s * x])
	}
	return [...curve, [length, 0]]
}
function bow(a, b, y, h, run = 210.1, rise = 151.4) {
	const curve = cuts(run, rise)
	return {
		left: curve.map(([u, v]) => [a + u, y + v]),
		right: curve.map(([u, v]) => [b - u, y + v]).reverse(),
		a,
		b,
		y,
		h,
		top: y + h,
	}
}
function profile({ left, right, a, b, top }, under = [], over = []) {
	return [...left, ...under, ...right, [b, top], ...over, [a, top]]
}
const upper = (x, w, h, cut) => [
	[x + w / 2, h],
	[x + w / 2, cut],
	[x - w / 2, cut],
	[x - w / 2, h],
]
const lower = (x, w, h, cut) => upper(x, w, h, cut).reverse()

// Tapered bowl, narrow flat band and separate ears on one continuous blank.
function dou(id, level, x, y, z, type, slot, across = 0) {
	const big = type === 'lu',
		flat = type === 'pan'
	const [w, d, b, t, h, rise, notch] = big
		? [post.top, post.top, post.foot, post.foot, post.slope, post.slope + post.waist, post.ear]
		: [block.top, block.depth, block.foot, block.shoe, block.slope, spacer, block.height - spacer]
	const piece = stock(id, level, 'x', big ? 7.5 : 5.1)
	const dish = big ? 8.2 : 3.6
	piece.loft(x, z, [
		[y, b, t],
		...[0.32, 0.68].map((f) => {
			const shave = dish * 4 * f * (1 - f)
			return [y + h * f, b + (w - b) * f - shave, t + (d - t) * f - shave]
		}),
		[y + h, w, d],
		[y + rise, w, d],
	])
	if (!flat) {
		for (const i of across ? sides : [0])
			for (const j of sides) {
				const W = across ? (w - channel(across)) / 2 : w,
					D = (d - channel(slot)) / 2
				const start = piece.patches.length
				piece.loft(x + (i * (w - W)) / 2, z + (j * (d - D)) / 2, [
					[y + rise, W, D],
					[y + rise + notch, W, D],
				])
				// Ear foot cuts a matching opening in the flat band.
				piece.patches[start].n.negate()
			}
	}
	return piece
}

/** One independent peg, two blind sockets. Wedges taper
 * only above the shoulder so that extraction is possible along +Y. */
function peg(id, level, bottom, top, x, z, joint, foot, head, depth, down, up) {
	const p = stock(id, level, 'y', Math.min(2.8, depth * 0.052))
	const levels = [[joint - down, foot, depth]]
	if (foot !== head) levels.push([joint, foot, depth])
	levels.push([joint + fit + up, head, depth])
	p.loft(x, z, levels)
	bottom.pocket(x, joint, z, channel(foot), channel(depth), -down - fit)
	top.pocket(x, joint + fit, z, channel(foot), channel(depth), up + fit, channel(head))
	return p
}

const plate = stock('pupai', 0, 'x', 6)
plate.timber('x', 0, 360, [
	[-712, 0],
	[712, 0],
	[712, base],
	[-712, base],
])
const lu = dou('ludou', 2, 0, base + fit, 0, 'lu', seat, seat)
peg('B', 1, plate, lu, 0, 0, base, 81.69, 81.69, 81.69, 151.13 - 89.67 - fit, 89.67)

// The two short arms in the great block. The upper cheeks are flush with
// the ears. The radial member is inserted second.
const stool = stock('short-x', 3, 'x', 4.2)
const saddle = stock('short-z', 4, 'z', 4.2)
const lap = low + post.ear / 2
stool.timber(
	'x',
	0,
	seat,
	profile(bow(-short / 2, short / 2, low, post.ear, 148, 85), [], upper(0, channel(seat), cap + fit, lap)),
)
saddle.timber('z', 0, seat, profile(bow(-470, 470, low, post.ear, 148, 85), lower(0, channel(seat), low, lap + fit)))

// The main crossing has opposite-facing openings and a tongue relieved one
// fen on either cheek. Its shoulders restrain sliding along the arm.
const mud = stock('nidao', 6, 'x', 6.3)
const hua = stock('hua', 7, 'z', 6.3)
const neck = brace - 2 * fen,
	half = channel(rail) / 2,
	shoulder = spring + 5 * fen
mud.timber(
	'x',
	0,
	rail,
	profile(bow(-cross / 2, cross / 2, spring, arm), [], upper(0, channel(neck), first, shoulder - fit)),
)
const outer = out + block.shoe / 2,
	inner = inside + block.shoe / 2
const cheek1 = out - block.depth / 2 - fit,
	cheek2 = inside - block.depth / 2 - fit
const head = first + spacer + fit
hua.timber(
	'z',
	0,
	brace,
	profile(
		bow(-inner, outer, spring, arm),
		[
			[-half, spring],
			[half, spring],
		],
		[
			[cheek1, first],
			[cheek1, head],
			[half, head],
			[-half, head],
			[-cheek2, head],
			[-cheek2, first],
		],
	),
	[half, shoulder, head, neck],
)
const sideDist = (cross - block.foot) / 2
for (const sign of sides) {
	const x = sign * (short / 2 - 174.46 - 92.44 / 2),
		z = sign * (470 - 174.46 - 107.82 / 2)
	// A runs along Z. Turn the peg and both its sockets into the grain.
	const bottom = saddle.patches.length,
		top = hua.patches.length
	const a = peg('A' + sign, 5, saddle, hua, 0, z, cap + fit, 107.82, 91.65, 2 * fen, 75.48, 75.48 - fit)
	for (const f of [...a.patches, ...saddle.patches.slice(bottom), ...hua.patches.slice(top)]) {
		f.n.set(-f.n.z, f.n.y, f.n.x)
	}
	for (const p of new Set(
		[...a.patches, ...saddle.patches.slice(bottom), ...hua.patches.slice(top)].flatMap((f) => f.points),
	))
		p.set(z - p.z, p.y, p.x + z)
	peg('F' + sign, 5, stool, mud, x, 0, cap + fit, 92.44, 92.44, 2 * fen, 150.96 - 86.64 - fit, 86.64)
	const dark = stock('anqi' + sign, 9, 'x', 3.6)
	const edge = sideDist - block.foot / 2 - fit,
		a0 = brace / 2 + fit,
		step = sideDist - block.top / 2 - fit
	const shoulder = edge - ((block.top - block.foot) * 26) / (2 * block.slope)
	const y = first + fit
	dark.timber(
		'x',
		0,
		rail,
		[
			[a0, y],
			[edge, y],
			[shoulder, y + 26],
			[step, y + 26],
			[step, y + spacer],
			[a0, y + spacer],
		].map(([x, h]) => [sign * x, h]),
	)
	peg('E' + sign, 8, mud, dark, sign * 331, 0, first, 5 * fen, 5 * fen, 2 * fen, 76, 152.38 - 76 - fit)
	const blockX = sign * sideDist
	const san = dou('foot-dou' + sign, 9, blockX, first + fit, 0, 'san', rail)
	peg('D' + sign, 8, mud, san, blockX, 0, first, 36.58, 36.58, 36.58, 36.58, 27.46 - fit)
}
dou('jiaohu', 9, 0, first + fit, out, 'cross', rail, brace)
dou('pingpan', 9, 0, first + fit, -inside, 'pan', rail)

// A single exposed bay cut through the three parallel runs. The through
// beam has a sloping nose. The purlin plates are trimmer lengths, not bays.
const rows = [
	{ id: 'guazi', z: -inside, length: 1039.8, top: 'man-inner', span: 1680, h: arm, run: 183 },
	{ id: 'man', z: 0, length: 2081.3, top: 'zhutou', span: 2310, h: arm, run: 231 },
	{ id: 'ling', z: out, length: 1047.1, top: 'timu', span: 1310, h: 120, run: 183 },
]
const beamW = 290,
	depth = second + 156,
	topW = 170
const back = -1290
const coreTop = second + 470
const neckStart = out - block.top / 2 - fit
const slopeStart = out + block.depth / 2 + 12
const rufu = stock('rufu', 11, 'z', 6)
rufu.timber('z', 0, beamW, [
	[back, second],
	...lower(-inside, channel(rail), second, depth),
	...lower(0, channel(rail), second, depth),
	[neckStart, second],
	[neckStart, coreTop],
	...upper(0, channel(160), coreTop, third + 48 - fit),
	...upper(-inside, channel(160), coreTop, third + 48 - fit),
	[back, coreTop],
])
// Cut back the end of the beam to pass between the ears of the
// crossing block. Merge the contact outline into a single shoulder.
const beforeNose = rufu.patches.length
rufu.timber('z', 0, brace, [
	[neckStart, second],
	...lower(out, channel(rail), second, depth),
	[1210, second],
	[1210, second + 48],
	[slopeStart, crown],
	[neckStart, crown],
])
rufu.patches
	.slice(beforeNose)
	.find((f) => f.points.every((p) => p.z === neckStart))
	.n.negate()
for (const { id, z, length, top, span, h, run } of rows) {
	const limb = stock(id, 10, 'x', 6.2)
	limb.timber(
		'x',
		z,
		rail,
		profile(
			bow(-length / 2, length / 2, second, arm, run),
			[],
			upper(0, channel(z === out ? brace : beamW), crown, depth - fit),
		),
	)
	for (const s of sides) dou(id + '-dou' + s, 12, (s * (length - block.foot)) / 2, crown + fit, z, 'san', 160)
	const header = stock(top, 13, 'x', 6.6)
	const notch = z === out ? [] : lower(0, channel(beamW), third, third + 48)
	const seatProfile =
		z === -inside
			? profile(bow(-span / 2, span / 2, third, h), notch)
			: [[-span / 2, third], ...notch, [span / 2, third], [span / 2, third + h], [-span / 2, third + h]]
	header.timber('x', z, 160, seatProfile)
}
dou('qixin', 12, 0, crown + fit, out, 'san', 160)

// The plate over the outer ling arm is separate from the taller eaves
// purlin above it. Both can be seen in section in the north survey.
const eaves = stock('liaoyan', 14, 'x', 6)
const ledge = third + 120 + fit
eaves.timber('x', out, 160, [
	[-773, ledge],
	[773, ledge],
	[773, ledge + 310],
	[-773, ledge + 310],
])

// Two more runs on the interior side. Use the height of the central
// purlin from the north survey. The connecting lap depths are inferred.
const ridge = fourth + 105
for (const [name, z, end, run, h] of [
	['luohan', -inside, 676, 936, arm],
	['chengchuan', 0, 842, 1110, 370],
]) {
	for (const sign of sides) dou(name + '-dou' + sign, 14, sign * end, third + arm + fit, z, 'san', 160)
	const rail = stock(name, 15, 'x', 6)
	rail.timber('x', z, 160, [
		[-run, fourth],
		[run, fourth],
		[run, fourth + h],
		...upper(0, channel(topW), fourth + h, ridge),
		[-run, fourth + h],
	])
}

// The fifth storey has a clear gap between the two radial beams.
// The sloping front of the upper beam follows the exterior view in fig. 24.
const upperBeam = stock('cao', 16, 'z', 5.5)
const bed = coreTop + 2 * spacer
upperBeam.timber('z', 0, topW, [
	[back + 22, bed],
	...lower(-inside, channel(160), bed, ridge + fit),
	...lower(0, channel(160), bed, ridge + fit),
	[542, bed],
	[542, bed + 44],
	[153, bed + 450],
	[back + 22, bed + 450],
])

export const bracket = parts.map(({ blank, radius, ...item }) => {
	try {
		return { ...item, triangles: blank.finish(radius) }
	} catch (cause) {
		throw new Error('Machining ' + item.id, { cause })
	}
})
