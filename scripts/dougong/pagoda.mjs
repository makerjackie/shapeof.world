/** Exterior of the Sakyamuni Pagoda, north column W2 as registration
 * point. Generate one 45-degree sector. The page instances the other
 * seven about the tower axis. No scanned geometry or images are read. */
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { Carve, vec, stain, tint, tau } from '../../src/components/experiences/worlds/dougong/carve.ts'
import { section as w2 } from '../../src/components/experiences/worlds/dougong/model.ts'
import {
	stages,
	ironTip,
	postNorth,
	apothem,
	galleries,
	platform,
	deck,
	eave,
	overhang,
	under,
	drip,
	lower,
	flySeat,
	flyEnd,
	flyDepth,
	flyTop,
	seatX,
} from '../../src/components/experiences/worlds/dougong/survey.ts'

const tan = Math.tan(Math.PI / 8),
	sides = [-1, 1]
const warm = stain(0x976949, 1),
	rail = stain(0x8b4732, 1),
	paint = stain(0x9b432d, 1)
const shelf = stain(0x815237, 1),
	heart = stain(0x55382d, 1),
	cut = stain(0x644734, 1)
const screen = stain(0x73402b, 8),
	door = stain(0x381f17, 8)
const slate = stain(0x56565b, 2),
	tiled = stain(0x656568, 10),
	blue = stain(0x4b5056, 2),
	end = stain(0x767275, 2)
const metal = stain(0x554338, 3),
	gold = stain(0xac8550, 3),
	iron = stain(0x493e38, 3),
	brass = stain(0x856749, 3)
const base = stain(0x9f9889, 4),
	ash = stain(0x938d80, 4),
	stucco = stain(0xab5239, 5)
const dark = stain(0x2c2220, 5),
	pale = stain(0xbbac88, 5)
const floorStone = stain(0x817e7c, 6)
const random = (c, v = 0.12) => 1 + (c.random() - 0.5) * v
const lerp = (a, b, t) => a + t * (b - a)
const lift = [1400, 2200, 2140, 1600, 1090, w2.out]
const radii = stages.map((a) => apothem(a[0]))
const eaves = stages.map(
	([, , , , , , , r, f], i) => radii[i] + (i === 5 ? overhang : lift[i] + r * Math.cos(0.425) + f * Math.cos(eave.tip)),
)
const roofBack = [radii[1] - 51, radii[2] - 208, radii[3] - 265, radii[4] - 312, radii[5] - 126, 1162]
const wings = [620, 672, 738, 629, 554, 496]
const section = (c, x, y, z, a, b, d, r, offset = 0) => {
	const add = (u, v, w) => vec(x + u, y + v, z + w)
	const cap = (a, b, h) => [add(-a, h, -b), add(a, h, -b), add(a, h, b), add(-a, h, b)]
	const lo = cap(a * 0.335, b * 0.34, 0),
		hi = cap(a * 0.5, b * 0.5, d * 0.55)
	for (let j = 0; j < 4; j++) c.quad(lo[j], lo[(j + 1) % 4], hi[(j + 1) % 4], hi[j], r)
	c.quad(...lo, tint(r, 0.76))
	c.box(x, y + d * 0.775, z, a, d * 0.45, b, tint(r, 1.04))
}
// An outer arm has the two broken slopes at the tip, not a rectangular
// stack. At the further rows the two tiny ears share the upper block.
function arm(c, x, y, z, width, h, d, ink, detail) {
	const a = width * 0.5,
		b = d * 0.5
	const r = Math.min(a * 0.41, h * 0.97)
	const edge = detail
		? [
				[-a + r, 0],
				[a - r, 0],
				[a - r * 0.55, h * 0.124],
				[a - r * 0.16, h * 0.381],
				[a, h * 0.68],
				[a, h],
				[-a, h],
				[-a, h * 0.68],
				[-a + r * 0.16, h * 0.381],
				[-a + r * 0.55, h * 0.124],
			]
		: [
				[-a + r, 0],
				[a - r, 0],
				[a, h * 0.59],
				[a, h],
				[-a, h],
				[-a, h * 0.59],
			]
	const points = (s) => edge.map(([u, v]) => vec(x + u, y + v, z + s * b))
	const pos = points(1),
		neg = points(-1)
	c.cap(pos, vec(0, 0, 1), ink)
	c.cap(neg, vec(0, 0, -1), ink)
	for (let j = 0; j < pos.length; j++) {
		const k = (j + 1) % pos.length
		c.quad(pos[j], pos[k], neg[k], neg[j], tint(ink, j ? 1.035 : 0.89))
	}
}

function bracket(c, i, x, y, z, isSeat, infill = false, corner = false) {
	const near = i === 5 && !isSeat
	const jumps = isSeat ? (i === 5 ? 2 : 3) : stages[i][6]
	const reach = isSeat ? (i === 5 ? 1310 : 1770) : lift[i]
	const h = isSeat ? stages[i][2] - y - 377 : stages[i][4] - y + 351
	const m = tint(warm, random(c, 0.33))
	const Y = (v) => y + v * h
	const blocks = near ? [0.2, 0.37, 0.542, 0.778] : [0.206, 0.385, 0.58, 0.808]
	if (infill) {
		arm(c, x, y, z, 908, h * 0.09, 346, tint(m, 0.69), false)
		section(c, x, Y(0.09), z, 418, 411, 0.174 * h, tint(m, 0.94))
	} else section(c, x, y, z, near ? 553 : 616, near ? 553 : 614, 0.221 * h, m)
	arm(c, x, Y(blocks[0]), z, near ? 1445 : 1568, h * 0.136, 212, m, near)
	for (const s of sides) {
		const dx = s * 559
		c.box(x + dx, Y(0.368), z, 310, 0.097 * h, 312, tint(m, 0.93))
	}
	arm(c, x, Y(0.401), z, 1790, 0.129 * h, 206, tint(m, 0.92), near)
	c.box(x, Y(0.627), z, 1963, 0.114 * h, 299, tint(m, 0.83))
	const n = near && infill ? 2 : jumps
	for (let k = 1; k <= n; k++) {
		const depth = (reach * k) / n,
			back = (reach * (k - 1)) / n
		const ay = 0.191 + (0.33 * (k - 1)) / n
		const by = k === n ? 0.585 : ay + 0.33 / n + 0.035
		const y0 = Y(ay),
			y1 = Y(by)
		const out = z + depth
		const overhang = (isSeat ? 112 : 161) + (corner ? 46 : 0)
		const steep = !isSeat && (i === 1 || i === 2) && k >= 3
		const u = vec(x, y0 + 102, z + back - 358),
			v = vec(x, y0 + (steep ? -98 : 111), out + overhang)
		c.beam(u, v, near ? 184 : 211, near ? 245 : 227, tint(m, 1.02))
		if (!steep) c.box(x, y0 + 187, out + 105, 191, 131, 294, tint(m, 0.94))
		if (k === n || isSeat || k === 1) {
			const level = Math.max(y0 + 176, y1 - 162)
			section(c, x, level - 59, out, 319, 295, 213, tint(m, 0.962))
			const w = k === n ? (i === 5 ? 1054 : 1241) : 934
			arm(c, x, level + 93, out, w, 201, 175, tint(m, 0.965), near)
			for (const s of sides) c.box(x + s * (w * 0.5 - 111), level + 344, out, 252, 161, 243, m)
			if (k < n) c.box(x, level + 479, out, w + 328, 158, 154, tint(m, 0.84))
			else {
				c.box(x, level + 466, out, w + 235, 125, 185, tint(m, 0.88))
				c.beam(vec(x, level + 167, z - 50), vec(x, level + 131, out + 355), 203, 247, tint(m, 0.94), near ? 12 : 0)
				c.beam(vec(x, level + 123, out + 292), vec(x, level + 43, out + 579), 194, 134, tint(m, 0.978))
			}
		}
	}
	if (corner) {
		const half = tan * reach + 236
		for (const s of [-1, 0, 1]) {
			const a = vec(x, Y(0.25), z)
			const b = vec(x + half * (0.99 + s), Y(0.68), z + reach + 163)
			c.beam(a, b, 202, 233, tint(m, 0.945))
		}
	}
}
// At the outer ring of each eave there is one corner per octant, two
// intermediate columns, and an intercolumn set over the central bay.
function assembly(c, i, x, y, z, seat = false, twins) {
	const span = (seat ? galleries[i - 2][0] : stages[i][0]) * 0.5
	const h = seat ? stages[i][2] - y - 377 : stages[i][4] - y + 351
	const armDepth = seat ? (i === 5 ? 1310 : 1770) : lift[i]
	const top = y + h
	for (const xi of [0, -span, -x, x]) {
		if (i === 5 && !seat && xi === -x) continue // the disassembled W2 fits here
		bracket(c, i, xi, y, z, seat, xi === 0, xi === -span)
	}
	const course = (up, depth, height, thick, colour) =>
		c.box(0, up, depth, tan * depth * 2 + thick * 0.21, height, thick, colour)
	if (twins) {
		// Leave the photographed column and the four frame ends free at
		// the north face. Restore their continuations in the other seven.
		function extension(y0, d, width, height, thick, ink) {
			const edge = tan * d + thick * 0.09
			const l = -x - width * 0.5,
				r = -x + width * 0.5
			c.box((-edge + l) * 0.5, y + y0, d, edge + l, height, thick, ink)
			c.box((edge + r) * 0.5, y + y0, d, edge - r, height, thick, ink)
			twins.box(-x, y + y0, d, width, height, thick, ink)
		}
		extension(-205, z, 1454, 409, 267, rail)
		extension(85, z, 1424, 170, 360, shelf)
		extension(1402, z, 2310, 257, 160, cut)
		extension(1826, z, 2220, 370, 160, shelf)
		extension(1549, z + armDepth, 1546, 310, 160, tint(shelf, 1.1))
	} else {
		course(y - 139, z, 395, 358, rail)
		course(y + 59, z, 156, 376, shelf)
		course(y + h * 0.73, z, 236, 211, cut)
		course(top - 186, z + armDepth, 279, 212, tint(shelf, 1.14))
	}
	if (armDepth > 1130) course(top - 220, z + armDepth * 0.49, 315, 238, heart)
	if (!seat) return
	const outer = z + armDepth + 85
	course(top - 24, outer, 217, 302, shelf)
	course(top + 170, outer, 202, 236, rail)
	course(top + 303, outer, 76, 330, paint)
	c.quad(
		vec(-z * tan, top + 238, z),
		vec(z * tan, top + 238, z),
		vec(outer * tan, top + 238, outer),
		vec(-outer * tan, top + 238, outer),
		heart,
	)
	const L = outer * tan
	const count = 10
	for (let k = 0; k < count; k++) {
		const x = lerp(-L, L, k / count)
		c.box(x, top + 813, outer, 144, 995, 151, paint)
		c.box(x, top + 1284, outer, 158, 93, 161, tint(rail, 1.2))
		if (k % 2 === 1) c.box(x, top + 1402, outer, 117, 159, 115, shelf)
	}
	for (const [h, r, d] of [
		[513, 173, 90],
		[751, 81, 87],
		[1065, 101, 131],
		[1143, 51, 92],
	])
		course(top + h, outer, r, d, rail)
	for (let k = 0; k < 20; k++) c.box((k - 9.5) * L * 0.1, top + 624, outer, 52, 309, 70, paint)
}
function elevation(c, i, twins) {
	const [side, bay, level, clear, ,] = stages[i],
		half = side / 2,
		x = bay * 0.5,
		r = radii[i],
		y = level + clear
	const joints = [-half, -x, x, half]
	const depth = i === 0 ? 655 : i === 1 ? 524 : 292
	const col = i === 0 ? 385 : i === 1 ? 367 : i === 5 ? 274 : 310
	for (let j = 0; j < 3; j++) {
		const centre = (joints[j] + joints[j + 1]) / 2,
			w = joints[j + 1] - joints[j]
		const xi = joints[j]
		if (i !== 5 || xi !== -x) {
			c.rod(vec(xi, level + 45, r + 40), vec(xi, y, r), col, tint(i ? rail : warm, random(c, 0.28)), 12, col * 0.923)
		}
		c.box(xi, level + 88, r, col * 2.1, 178, col * 2.04, tint(base, 0.79))
		if (i === 0) {
			if (j !== 1) c.box(centre, level + 2100, r - 185, w - 122, 4135, 290, stucco)
			else {
				c.box(0, level + 1860, r - 249, w - 182, 3567, 243, door)
				for (const s of sides) {
					c.box(s * 1850, level + 1730, r - 94, 178, 3450, 269, rail)
					c.box(s * 900, level + 1750, r - 79, 1720, 3282, 115, paint)
					c.box(s * 891, level + 1750, r - 21, 1472, 2983, 17, screen)
				}
				c.box(0, level + 3590, r - 74, w, 203, 260, paint)
			}
		} else {
			const high = i === 1 ? 11810 : level,
				ht = y - high - 270
			const z = r - depth
			c.box(centre, high + ht * 0.5, z - 39, w, ht, 354, paint)
			if (i >= 2) {
				const n = j === 1 ? 6 : 3
				const step = (w - 545) / n
				for (let k = 0; k < n; k++) {
					const x = centre + step * (k - (n - 1) / 2)
					const open = j === 1 && (k === 2 || k === 3)
					c.box(x, high + ht * 0.51, z + 147, step - 56, ht * 0.855, 72, open ? dark : screen)
					c.box(x - step * 0.5, high + ht * 0.5, z + 184, 77, ht * 0.976, 109, tint(paint, 1.12))
					if (!open) c.box(x, high + 467, z + 197, step - 61, 630, 62, rail)
				}
				for (const [dy, h] of [
					[108, 134],
					[ht - 153, 144],
					[ht - 46, 62],
				])
					c.box(centre, high + dy, z + 197, w - 395, h, 147, rail)
			}
		}
	}
	if (i !== 0) c.box(0, y + 632, r - 525, side - 308, 1615, 240, heart)
	assembly(c, i, x, y, r, false, i === 5 ? twins : null)
	if (i > 1) {
		const under = stages[i - 1][5]
		c.box(0, (level + under) * 0.5, r - 380, side - 182, level - under, 311, cut)
		const [seatSide, seatBay] = galleries[i - 2]
		assembly(c, i, seatBay * 0.5, under, apothem(seatSide), true)
	}
}
// A ruled octant of curved tiling. Keep roof-coordinate UVs in
// independent units: number of ridges across, rows down the rake.
function roof(c, i, fine) {
	const lip = eaves[i],
		back = roofBack[i]
	const height = stages[i][4],
		ridge = stages[i][5],
		wing = wings[i]
	const rows = Math.ceil((lip - back) / 301)
	const flutes = Math.round((2 * lip * tan) / 300)
	// The upper roof follows the same fifth-storey eave section as the
	// hand-held fragment. Continue the tangent up to the octagonal seat.
	const upper = (z) => {
		const q = z - radii[5]
		if (q >= 0) return height + deck(q) - drip
		const y0 = height + deck(0) - drip
		const run = radii[5] - back
		const slope = Math.tan(eave.slope)
		return y0 - q * slope + (ridge - y0 - run * slope) * (q / run) ** 2
	}
	const point = (u, t) => {
		const bend = Math.pow(Math.max(0, (Math.abs(u) - 0.31) / 0.69), 2.28) * Math.pow(1 - t, 1.65)
		const z = lerp(lip, back, t) + 285 * bend
		const rise = t * 0.557 + t * t * 0.443
		const y = (i === 5 ? upper(lerp(lip, back, t)) : height + rise * (ridge - height)) + wing * bend
		return vec(z * u * tan, y, z)
	}
	const corner = (u, t) => point(u, t)
	const normal = (u, t) =>
		point(u + 0.001, t)
			.sub(point(u - 0.001, t))
			.cross(point(u, Math.min(1, t + 0.001)).sub(point(u, Math.max(0, t - 0.001))))
			.normalize()
	const n = fine ? 34 : 14,
		m = i === 5 ? 21 : 7
	for (let j = 0; j <= m; j++)
		for (let k = 0; k <= n; k++) {
			const u = (2 * k) / n - 1,
				t = j / m
			const p = c.vertex(point(u, t), normal(u, t), tiled, vec((k / n) * flutes, t * rows, 0))
			if (j && k) c.join(p - 2 - n, p - 1 - n, p, p - 1)
		}
	for (let k = 0; k < n; k++) {
		const a = (k * 2) / n - 1,
			b = a + 2 / n
		const under = (u, t, h) => point(u, t).add(vec(0, -h))
		// A single chord here would poke through the concave tile bed.
		const strips = i === 5 ? 6 : 3
		for (let row = 0; row < strips; row++) {
			const start = row / strips,
				finish = (row + 1) / strips
			c.quad(under(a, start, 108), under(b, start, 108), under(b, finish, 108), under(a, finish, 108), cut)
		}
		c.quad(under(a, 0, 0), under(b, 0, 0), under(b, 0, 131), under(a, 0, 131), blue)
		c.quad(under(a, 0, 131), under(b, 0, 131), under(b, 0, 224), under(a, 0, 224), rail)
	}
	for (let k = 0; k < flutes; k++) {
		const u = -1 + ((k + 0.5) * 2) / flutes,
			v = -1 + (2 * k) / flutes
		const end = point(u, 0)
		const straight = i === 5 && Math.abs(end.x) < 2840
		if (straight) {
			// Keep a clear lane over the sloping end of the upper beam.
			// Six adjacent round rafters bear on the same purlin that
			// received the roof on the workbench.
			const centre = Math.sign(end.x) * Math.abs(postNorth.x)
			const dx = end.x - centre
			const x = Math.abs(dx) < 840 ? centre + Math.sign(dx) * seatX[Math.floor(Math.abs(dx) / 300)] : end.x
			const r = eave.diameter * 0.5
			const p = (z) => vec(x, postNorth.y + under(z) + r / Math.cos(eave.slope), postNorth.z + z)
			const a = p(-821),
				b = p(lower)
			c.lathe(
				a,
				b,
				[
					[0, r],
					[a.distanceTo(b), r],
				],
				tint(warm, random(c)),
				fine ? 12 : 6,
				true,
				Math.PI * 0.5,
			)
			const fly = (z) => vec(x, postNorth.y + flyTop(z) - flyDepth / 2, postNorth.z + z)
			c.beam(fly(flySeat), fly(flyEnd), 128, flyDepth * Math.cos(eave.tip), warm)
		} else {
			const leg = (lip - radii[i]) / (lip - back)
			const origin = point(u, Math.min(leg + 0.06, 0.84))
			c.beam(end.clone().add(vec(0, -210, -162)), origin.add(vec(0, -215, 0)), 139, 151, tint(warm, random(c)))
		}
		const start = point(v, 0).add(vec(0, 11, -21))
		if (i === 5) {
			const cap = stain(0x56575d, 11)
			const count = fine ? 20 : 10
			// Circular eave tile. Store its radial coordinates for the relief.
			const edge = Array.from({ length: count }, (_, j) =>
				vec(81 * Math.cos((tau * j) / count), 81 * Math.sin((tau * j) / count), 0),
			)
			const ink = tint(cap, random(c, 0.19))
			const rim = edge.map((p) =>
				p
					.clone()
					.add(start)
					.add(vec(0, -13, 87)),
			)
			c.cap(rim, vec(0, 0, 1), ink, edge)
			for (let j = 0; j < count; j++) {
				const k = (j + 1) % count
				c.quad(rim[j], rim[k], edge[k].clone().add(start), edge[j].clone().add(start), slate)
			}
		} else if (fine) c.rod(start, start.clone().add(vec(0, -14, 89)), 81, tint(slate, random(c, 0.21)), 7, 87)
		else {
			const r = 72
			c.quad(
				start.clone().add(vec(-r, -r, 14)),
				start.clone().add(vec(r, -r, 14)),
				start.clone().add(vec(r, r, 14)),
				start.clone().add(vec(-r, r, 14)),
				slate,
			)
		}
		if (!straight && (i === 5 || fine)) {
			const pa = point(u, 0.045),
				pb = point(u, 0.268)
			c.rod(pa.add(vec(0, -280, -51)), pb.add(vec(0, -275, 0)), 76, warm, fine ? 12 : 6)
		}
	}
	for (let k = 0; k < m; k++) {
		const a = corner(1, k / m),
			b = corner(1, (k + 1) / m)
		const r = 252
		const v = (p, d) => p.clone().add(vec(0, d))
		c.beam(v(a, 46), v(b, 46), r, 227, blue)
		c.beam(v(a, 169), v(b, 169), r * 0.68, 102, end)
		if (k < 3) c.beam(v(a, -306), v(b, -306), 240, 190, shelf)
	}
	const at = corner(1, 0)
	c.beam(at.clone().add(vec(34, 70, 101)), at.clone().add(vec(74, 276, 201)), 208, 162, slate)
	const fin = corner(1, 0.095)
	c.rod(fin, fin.clone().add(vec(34, 416, -70)), 159, blue, 7, 108)
	c.beam(fin.clone().add(vec(-66, 351, -126)), fin.clone().add(vec(51, 426, 122)), 152, 154, slate)
	const drop = at.clone().add(vec(56, -233, 34)),
		bt = drop.clone().add(vec(0, -559))
	c.rod(drop, bt, 18, iron, 5)
	c.lathe(
		bt,
		bt.clone().add(vec(0, -1)),
		[
			[0, 66],
			[55, 107],
			[231, 138],
			[251, 181],
			[280, 178],
		],
		metal,
		9,
	)
	c.rod(bt, bt.clone().add(vec(0, -390)), 23, brass, 5)
	c.beam(bt.clone().add(vec(0, -380)), bt.clone().add(vec(25, -552, -14)), 42, 148, iron)
	// Iron ties running from the finial to the eight hips. Model
	// sag explicitly; a straight line loses the silhouette against the sky.
	if (i === 5) {
		const cord = (t) =>
			at
				.clone()
				.add(vec(0, 297, 0))
				.lerp(vec(421, 60980, 1017), t)
				.add(vec(0, -6989 * t * (1 - t)))
		for (let j = 0; j < 22; j++) c.rod(cord(j / 22), cord((j + 1) / 22), 21, iron, 5)
	}
}

function finial(c, fine) {
	const lathe = (profile, dye = iron, n = fine ? 46 : 25) => c.lathe(vec(), vec(0, 1), profile, dye, n)
	const pedestal = stain(0x715a47, 4)
	lathe(
		[
			[53840, 1620],
			[54100, 1700],
			[54210, 1630],
			[54800, 1580],
			[54900, 1717],
			[55020, 1753],
			[55120, 1717],
			[55200, 1430],
			[55720, 1387],
			[55900, 1660],
		],
		pedestal,
		8,
	)
	// Twin octagonal courses of lotus petals.
	for (let j = 0; j < 2; j++) {
		const y = 55900 + 530 * j
		lathe(
			[
				[y, 1390],
				[y + 368, 1941],
				[y + 411, 1960],
				[y + 503, 1546],
				[y + 530, 1346],
			],
			pedestal,
			16,
		)
		for (let k = 0; k < 16; k++) {
			const a = ((k + j * 0.5) * tau) / 16
			const b = (r, h) => vec(r * Math.sin(a), y + h, r * Math.cos(a))
			c.lathe(
				b(1446, 14),
				b(2127, 499),
				[
					[0, 136],
					[400, 258],
					[705, 132],
					[838, 29],
				],
				tint(pedestal, random(c)),
				8,
				false,
			)
		}
	}
	// The iron lotus has eighteen leaves, distinct from the sixteen
	// ribs running up the inverted bowl and the brickwork below it.
	for (let k = 0; k < 18; k++) {
		const a = ((k + 0.5) * tau) / 18
		const b = (r, h) => vec(r * Math.sin(a), h, r * Math.cos(a))
		c.lathe(
			b(1171, 56920),
			b(1510, 57431),
			[
				[0, 119],
				[337, 212],
				[603, 65],
			],
			tint(iron, random(c)),
			fine ? 9 : 5,
			false,
		)
	}
	lathe(
		[
			[56823, 1238],
			[57005, 1370],
			[57213, 1220],
			[57511, 1327],
			[58000, 1562],
			[58720, 1606],
			[59200, 1502],
			[59720, 1282],
			[59840, 1195],
			[59908, 1072],
		],
		metal,
	)
	for (let j = 0; j < 16; j++) {
		const a = (j * tau) / 16,
			r = (h, d) => vec(d * Math.cos(a), h, d * Math.sin(a))
		const rings = [
			[57317, 1240],
			[58020, 1570],
			[58717, 1621],
			[59211, 1518],
			[59899, 1127],
		]
		for (let i = 1; i < rings.length; i++) c.rod(r(...rings[i - 1]), r(...rings[i]), 49, iron, 6)
	}
	for (const y of [57725, 58824, 59409]) {
		const r = y < 58000 ? 1435 : y < 59000 ? 1616 : 1468
		lathe([
			[y - 62, r],
			[y - 48, r + 59],
			[y + 48, r + 59],
			[y + 68, r],
		])
	}
	lathe(
		[
			[59545, 974],
			[60300, 973],
			[61990, 636],
		],
		heart,
	)
	for (let i = 0; i < 5; i++) {
		const y = 59800 + i * 401,
			r = 1330 - i * 69
		lathe([
			[y, r - 188],
			[y + 59, r],
			[y + 251, r],
			[y + 304, r - 143],
		])
	}
	lathe(
		[
			[61705, 696],
			[61818, 1157],
			[61908, 1097],
			[62095, 243],
			[62205, 301],
		],
		metal,
	)
	// Open ironwork: wheel, crescent, four jewels and the staff.
	lathe([
		[62038, 137],
		[62800, 118],
		[65870, 69],
		[ironTip, 33],
	])
	for (let j = 0; j < (fine ? 15 : 7); j++) {
		const a = (j * tau) / (fine ? 15 : 7)
		const circle = (t) =>
			vec(Math.cos(a) * 861 * Math.sin(t), 62990 - 856 * Math.cos(t), Math.sin(a) * 861 * Math.sin(t))
		for (let k = 0; k < 12; k++) c.rod(circle((k * Math.PI) / 12), circle(((k + 1) * Math.PI) / 12), 33, iron, 5)
	}
	for (const y of [62575, 62990, 63420]) {
		const r = y === 62990 ? 845 : 751
		lathe(
			[
				[y - 37, r],
				[y + 37, r],
			],
			metal,
			22,
		)
	}
	lathe(
		[
			[63733, 112],
			[63980, 245],
			[64178, 497],
			[64272, 469],
			[64292, 371],
			[64163, 117],
		],
		metal,
	)
	for (let i = 0; i < 4; i++) {
		const y = 64198 + i * 560,
			r = 287 - i * 25
		lathe(
			[
				[y, 68],
				[y + 142, r * 0.829],
				[y + 269, r],
				[y + 370, r * 0.89],
				[y + 512, 66],
			],
			i === 3 ? brass : metal,
			16,
		)
	}
	lathe(
		[
			[64801, 64],
			[64882, 466],
			[64947, 453],
			[65043, 141],
		],
		iron,
		25,
	)
}

function terraces(c) {
	const d = platform.octagon * 0.5
	const wall = (r, y0, y1, dye) => {
		const a = r * tan
		c.quad(vec(-a, y0, r), vec(a, y0, r), vec(a, y1, r), vec(-a, y1, r), dye)
		c.quad(vec(-a, y1, r), vec(a, y1, r), vec(a * 0.82, y1, r * 0.82), vec(-a * 0.82, y1, r * 0.82), dye)
	}
	wall(d - 78, 1620, 4180, ash)
	wall(d, 1663, 1929, base)
	wall(d + 26, 4031, 4189, ash)
	wall(d + 99, 4190, 4400, base)
}
function court(c) {
	const edge = platform.square
	c.box(0, 813, 0, edge, 1626, edge, ash)
	c.box(0, 1652, 0, edge + 262, 212, edge + 262, base)
	c.box(0, 202, 0, edge + 278, 381, edge + 278, ash)
	for (const dir of sides) {
		c.box(0, 2450, dir * 19632, 9380, 3574, 4630, ash)
		c.box(0, 4279, dir * 19632, 9550, 242, 4820, base)
		c.box(dir * 20380, 2165, 0, 6297, 4267, 5250, ash)
		c.box(dir * 20380, 4284, 0, 6510, 232, 5496, base)
		const size = 7320
		for (let k = 0; k < 24; k++) {
			const z = 29026 - k * 306,
				y = (k * 4400) / 24
			c.box(0, y * 0.5 + 91, dir * z, size, 182 + y, 305, tint(base, random(c, 0.21)))
		}
		for (const s of sides) {
			c.beam(vec(s * 3935, 32, dir * 29260), vec(s * 3935, 4357, dir * 21855), 478, 294, tint(base, 0.87))
			c.box(s * 4240, 4195, dir * 21588, 1254, 492, 1531, ash)
			c.box(s * 4329, 4442, dir * 21588, 1358, 130, 1547, base)
			c.box(s * 4329, 4696, dir * 21588, 481, 611, 521, tint(base, 0.76))
			c.box(s * 4329, 5121, dir * 21588, 623, 259, 687, base)
		}
	}
	c.box(0, -230, 0, 471500, 440, 471500, floorStone)
}
// Low outbuildings break the line of the yard before the hills.
// The setting is illustrative. The platform above uses the survey.
function cloisters(c) {
	const dark = stain(0x392b24, 1),
		roof = stain(0x454346, 2),
		paint = stain(0x854532, 5)
	for (const [x, z, w, a] of [
		[-38200, -13600, 56000, 1],
		[44300, -20700, 41000, -1],
		[-1500, -46400, 92000, 0],
		[82500, 32000, 89000, -1],
		[-89600, 58200, 83000, 1],
	]) {
		const p = (u, y, v = 0) => (a === 0 ? vec(x + u, y, z + v) : vec(x + v * a, y, z - u * a))
		const l = w / 2
		c.beam(p(-l - 732, 4850), p(l + 732, 4850), 252, 228, slate)
		const panel = (b, e, y0, y1, d0, d1, ink) => c.quad(p(b, y0, d0), p(e, y0, d0), p(e, y1, d1), p(b, y1, d1), ink)
		for (const s of sides) {
			panel(-l, l, 0, 3140, 3034 * s, 3034 * s, paint)
			panel(-l - 580, l + 580, 3105, 3305, 4230 * s, 4230 * s, dark)
			panel(-l - 580, l + 580, 3305, 4810, s * 4230, 0, roof)
			c.beam(p(l * s, 3310, -4180), p(l * s, 3310, 4180), 251, 226, shelf)
			c.triangle(
				c.vertex(p(l * s, 3300, 4230), vec(0, 0, s), dark),
				c.vertex(p(l * s, 3300, -4230), vec(0, 0, s), dark),
				c.vertex(p(l * s, 4810), vec(0, 0, s), dark),
			)
		}
		for (let k = -l + 392; k < l - 1780; k += 3630) {
			c.beam(p(k, 0, 3470), p(k, 3340, 3470), 264, 246, rail)
			panel(k + 291, k + 3156, 290, 2980, 3100, 3100, dark)
			panel(k + 371, k + 3086, 840, 2909, 3120, 3120, screen)
		}
	}
}

function visitor(c) {
	const p = (x, y, z) => vec(x - 5230, y, z + 30840)
	const dress = stain(0x43372d),
		dark = stain(0x2e2625),
		face = stain(0xa4704c)
	// Small figure looking up, weight on the right foot.
	for (const s of sides) {
		const a = p(93 * s, 48, 41 * s)
		c.rod(a, p(61 * s, 842, 0), 55, dark, 8, 93)
		c.rod(a, a.clone().add(vec(-19, -9, -129)), 66, dark, 7)
	}
	c.lathe(
		p(0, 503, 0),
		p(0, 1391, -37),
		[
			[0, 246],
			[584, 183],
			[776, 204],
			[867, 155],
			[904, 94],
		],
		dress,
		12,
	)
	for (const s of sides) c.rod(p(s * 137, 1322, -32), p(s * 219, 889, -137), 94, dress, 8, 62)
	c.rod(p(0, 1351, -29), p(0, 1511, -41), 76, face)
	c.lathe(
		p(0, 1450, -46),
		p(0, 1650, -3),
		[
			[0, 78],
			[58, 109],
			[166, 122],
			[236, 83],
			[266, 28],
		],
		face,
		13,
	)
	c.lathe(
		p(0, 1515, -27),
		p(0, 1640, -5),
		[
			[0, 116],
			[114, 128],
			[176, 99],
			[212, 49],
		],
		dark,
		13,
	)
}

// Quantisation in full-size units, preserving the measured W2 anchor.
// Repeated sides and members are stored only once.
function pack(name, c, repeats, group) {
	const g = c.geometry()
	const { position, normal, dye, stock } = g.attributes
	const n = position.count
	const indices = new Uint32Array(g.index.array)
	const row = { name, repeats, group, n, indices, position, normal, dye, stock }
	console.log(name, n, 'vertices,', indices.length / 3, 'triangles ×', repeats)
	return row
}
function tower(fine) {
	const side = new Carve(),
		roofing = new Carve(),
		crown = new Carve(),
		rest = new Carve(),
		twins = new Carve()
	for (let i = 0; i < 6; i++) {
		elevation(side, i, twins)
		roof(roofing, i, fine)
	}
	terraces(side)
	finial(crown, fine)
	bracket(twins, 5, postNorth.x, postNorth.y, postNorth.z, false)
	twins.rod(vec(postNorth.x, 44140, postNorth.z), vec(postNorth.x, postNorth.y, postNorth.z), 304, rail, 14, 267)
	court(rest)
	cloisters(rest)
	visitor(rest)
	return [
		pack('storeys', side, 8, 'body'),
		pack('roofing', roofing, 8, 'body'),
		pack('finial', crown, 1, 'tip'),
		pack('court', rest, 1, 'grounds'),
		pack('brackets', twins, 8, 'twins'),
	]
}
const main = tower(true)
const mobile = tower(false)
for (const set of [main, mobile]) {
	console.log(
		'total triangles',
		set.reduce((sum, o) => sum + (o.indices.length / 3) * o.repeats, 0),
	)
}

function shade(model, dir) {
	const count = model.reduce((sum, o) => sum + (o.indices.length / 3) * o.repeats, 0)
	const n = model.reduce((sum, o) => sum + o.n, 0)
	const pos = new Float32Array(count * 9)
	const query = new Float32Array(n * 6)
	const p = vec()
	let j = 0,
		k = 0
	for (const obj of model) {
		for (let i = 0; i < obj.repeats; i++) {
			const sin = Math.sin((i * tau) / 8),
				cos = Math.cos((i * tau) / 8)
			for (const index of obj.indices) {
				p.fromBufferAttribute(obj.position, index)
				pos[j++] = p.x * cos + p.z * sin
				pos[j++] = p.y
				pos[j++] = p.z * cos - p.x * sin
			}
		}
		for (let i = 0; i < obj.n; i++) {
			p.fromBufferAttribute(obj.position, i).toArray(query, k)
			p.fromBufferAttribute(obj.normal, i).toArray(query, k + 3)
			k += 6
		}
	}
	const buf = (a) => Buffer.from(a.buffer)
	writeFileSync(dir + '/court.bin', Buffer.concat([buf(new Int32Array([count, n])), buf(pos), buf(query)]))
	execFileSync(dir + '/sky', [], { cwd: dir, stdio: 'inherit' })
	const ao = readFileSync(dir + '/shade.bin')
	let offset = 0
	for (const o of model) {
		o.ao = ao.subarray(offset, offset + o.n)
		offset += o.n
	}
}
async function encode(model, path) {
	const data = [],
		metadata = []
	for (const { name, n, indices, position, normal, stock, dye, ao, repeats } of model) {
		const bytes = Buffer.alloc(n * 20)
		const fit = (x) => Math.max(-32767, Math.min(32767, Math.round(x)))
		for (let i = 0; i < n; i++) {
			const k = i * 20
			const kind = dye.getW(i)
			const coords =
				kind === 10 ? [stock.getX(i) * 512, stock.getY(i) * 512] : [stock.getX(i) * 0.5, stock.getY(i) * 0.5]
			for (let d = 0; d < 3; d++) {
				const axis = position.array[3 * i + d]
				bytes.writeInt16LE(fit(d === 1 ? (axis - 32000) / 2 : axis / (name === 'court' ? 10 : 1)), k + d * 2)
				bytes.writeInt8(Math.round(normal.array[3 * i + d] * 127), k + 6 + d)
				bytes[k + 10 + d] = Math.min(255, Math.round(dye.array[i * 4 + d] * 255))
			}
			bytes[k + 9] = ao?.[i] ?? 235
			bytes[k + 13] = kind
			bytes.writeInt16LE(fit(coords[0]), k + 14)
			bytes.writeInt16LE(fit(coords[1]), k + 16)
			bytes.writeInt16LE(fit(stock.getZ(i) * 0.5), k + 18)
		}
		const vertex = MeshoptEncoder.encodeVertexBufferLevel(bytes, n, 20, 3, 1)
		const index = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(indices.buffer), indices.length, 4)
		metadata.push({ name, n, repeats, count: indices.length, v: vertex.length, i: index.length })
		data.push(vertex, index)
	}
	const json = Buffer.from(JSON.stringify(metadata))
	const file = Buffer.concat([Buffer.from(new Uint32Array([json.length]).buffer), json, ...data])
	writeFileSync('src/components/experiences/worlds/dougong/art/' + path + '.bin', file)
	console.log(path, file.length, 'bytes')
}
await MeshoptEncoder.ready
const work = resolve('out/tmp')
mkdirSync(work, { recursive: true })
const dir = mkdtempSync(work + '/tower-')
try {
	if (!process.argv.includes('--quick')) {
		execFileSync('clang++', ['-O3', '-std=c++17', 'scripts/dougong/sky.cpp', '-o', dir + '/sky'])
		shade(main, dir)
		shade(mobile, dir)
	}
	await encode(main, 'tower')
	await encode(mobile, 'tower-small')
} finally {
	rmSync(dir, { recursive: true, force: true })
}
