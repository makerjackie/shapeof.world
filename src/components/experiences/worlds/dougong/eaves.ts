import { Carve, finish, stain, tau, tint, vec, type Dye } from './carve'
import {
	eave,
	lower,
	overhang,
	under,
	shoulder,
	deck,
	top,
	flyDepth,
	flyTop,
	flySeat,
	flyEnd,
	commonTop,
	boardsDepth,
	seatX,
} from './survey'

const { slope, tip, pitch, cap, diameter } = eave
export const wind = 0.426
const cedar = stain(0xb29270, finish.wood),
	slate = stain(0x54565a, finish.tile)
const stone = stain(0x87827a, finish.stone)

/** A short, real section through the roof, in the bracket's coordinates.
 * Paired flying rafters are square. Every half-round tile sits over the
 * adjoining pans and overlaps the next course down the pitch. */
export function roof() {
	const c = new Carve()
	const z0 = -981
	for (const side of [-1, 1])
		for (let i = 0; i < 3; i++) {
			const x = side * seatX[i],
				r = diameter * 0.5
			const end = (z: number) => vec(x, under(z) + r / Math.cos(slope), z)
			const len = end(z0).distanceTo(end(lower))
			c.lathe(
				end(z0),
				end(lower),
				[
					[0, r - 5],
					[7, r],
					[len - 128, r],
					[len - 5, r - 4],
					[len, r - 10],
				],
				tint(cedar, 0.91 + c.random() * 0.13),
				24,
			)
			// The tapered tail of the flyer lies flat on the common rafter.
			const points = [
				[shoulder, flyTop(shoulder)],
				[flySeat, commonTop(flySeat)],
				[flyEnd - 41, flyTop(flyEnd - 41) - flyDepth],
				[flyEnd, flyTop(flyEnd) - flyDepth + 41],
				[flyEnd, flyTop(flyEnd)],
			]
			const edge = (sign: number) => points.map(([z, y]) => vec(x + sign * 64, y, z))
			const a = edge(1),
				b = edge(-1)
			const grain = points.map(([z, y]) => vec(z, y, x))
			c.cap(a, vec(1), cedar, grain)
			c.cap(b, vec(-1), tint(cedar, 0.94), grain)
			for (let j = 0; j < points.length; j++) {
				const k = (j + 1) % points.length
				c.quad(a[j], b[j], b[k], a[k], tint(cedar, j === 2 ? 0.7 : 0.87))
			}
		}
	const fascia = tint(cedar, 0.72)
	c.box(0, deck(overhang) - 90, flyEnd + 76, 1948, 116, 152, fascia, 5)
	c.box(0, deck(overhang) - 15, overhang - 22, 1964, 37, 51, tint(cedar, 0.86), 4)
	// Sheathing and packed bedding. Boards stop just shy of the tile ends.
	for (const [a, b, count] of [
		[z0, shoulder, 13],
		[shoulder, overhang, 8],
	]) {
		for (let i = 0; i < count; i++) {
			const z = a + ((i + 0.5) * (b - a)) / count
			const angle = a === z0 ? slope : tip
			c.beam(
				vec(-944, deck(z) - boardsDepth * 0.5, z),
				vec(944, deck(z) - boardsDepth * 0.5, z),
				(b - a) / count / Math.cos(angle) - 1,
				boardsDepth * Math.cos(angle),
				tint(cedar, 0.83 + c.random() * 0.11),
				3,
				vec(0, Math.cos(angle), Math.sin(angle)),
			)
		}
		c.beam(vec(0, deck(a) + 12, a), vec(0, deck(b) + 12, b), 1892, 30, tint(slate, 0.93), 3)
	}
	const point = (x: number, z: number, t: number, r: number, pan: boolean) => {
		const u = Math.PI * t
		const rise = pan ? 129 : 26
		return vec(x + r * Math.cos(u), deck(z) + rise + (pan ? -1 : 1) * r * Math.sin(u), z)
	}
	function tile(x: number, pan: boolean, a: number, b: number, ink: Dye) {
		const r = pan ? 143 : cap * 0.5
		const steps = pan ? 7 : 12
		const edge = pan ? 0.205 : 0
		const sample = (i: number, z: number, dr: number) => point(x, z, edge + ((1 - 2 * edge) * i) / steps, r + dr, pan)
		for (let i = 0; i < steps; i++) {
			const l = sample(i, a, -4),
				r0 = sample(i + 1, a, -4),
				f = sample(i, b, 3),
				h = sample(i + 1, b, 3)
			c.quad(l, r0, h, f, ink)
			const bevel = tint(ink, 1.19)
			const k = sample(i, b + 3, 0),
				j = sample(i + 1, b + 3, 0)
			c.quad(f, h, j, k, bevel)
			c.quad(k, j, sample(i + 1, b + 3, pan ? 13 : -14), sample(i, b + 3, pan ? 13 : -14), tint(ink, 0.79))
		}
	}
	for (let row = 0; row < 13; row++) {
		const end = overhang + 44
		const a = z0 + ((end - z0) * row) / 13,
			b = a + (end - z0) / 13 + 16
		for (let i = 0; i <= 12; i++) tile((i - 6) * pitch * 0.5, i % 2 !== 0, a, b, tint(slate, 0.91 + 0.17 * c.random()))
	}
	// Circular tile ends with a raised rim, boss and a simple lotus relief.
	for (let i = -3; i <= 3; i++) {
		const x = i * pitch,
			y = deck(overhang) + 31,
			z = overhang + 54
		const a = vec(x, y, z),
			b = vec(x, y, z + 27)
		c.lathe(
			a,
			b,
			[
				[0, 73],
				[7, 82],
				[29, 82],
				[36, 75],
				[38, 64],
				[31, 58],
			],
			slate,
			36,
		)
		c.rod(vec(x, y, z + 29), vec(x, y, z + 44), 16, slate, 14, 12)
		for (let k = 0; k < 8; k++) {
			const l = (k * tau) / 8
			const at = (r: number) => vec(x + r * Math.cos(l), y + r * Math.sin(l), z + 32)
			c.lathe(
				at(16),
				at(58),
				[
					[0, 3],
					[21, 10],
					[37, 4],
				],
				tint(slate, 1.16),
				6,
				false,
			)
		}
	}
	return c.geometry()
}

export const postH = top[3]
export function support() {
	const c = new Carve()
	const y = -postH
	c.lathe(
		vec(0, y, 0),
		vec(0, 0, 0),
		[
			[0, 299],
			[33, 304],
			[437, 306],
			[1946, 285],
			[2580, 270],
			[2684, 266],
			[2690, 258],
		],
		tint(cedar, 0.86),
		48,
	)
	c.box(0, -205, 0, 1454, 409, 267, tint(cedar, 0.88), 8)
	return c.geometry()
}
export function plinth() {
	const c = new Carve(),
		y = -postH
	c.lathe(
		vec(0, y, 0),
		vec(0, y - 330, 0),
		[
			[0, 318],
			[4, 346],
			[18, 356],
			[34, 350],
			[46, 338],
			[64, 372],
			[104, 409],
			[144, 418],
			[153, 408],
			[166, 410],
			[187, 438],
			[199, 436],
			[211, 424],
			[257, 424],
		],
		stone,
		48,
	)
	c.box(0, y - 309, 0, 1100, 135, 1100, tint(stone, 0.8), 22)
	return c.geometry()
}
export const groundY = -postH - 376.5
export function rainGarden() {
	const c = new Carve()
	const mortar = stain(0xc2b9a4, finish.wall)
	const dark = tint(cedar, 0.52)
	const post = tint(cedar, 0.72)
	// Return wall running back from the post. Its timber sill, drip edge
	// and stone plinth all receive the same wind-driven rain.
	c.box(0, -1130, -21040, 415, 2465, 41544, mortar, 12)
	c.box(0, -2724, -21160, 539, 650, 41630, tint(stone, 0.71), 9)
	c.box(0, -2387, -21110, 586, 113, 41607, tint(stone, 0.885), 13)
	c.box(0, -2233, -21040, 499, 192, 41544, dark, 7)
	c.box(0, -123, -21043, 514, 251, 41521, post, 8)
	c.box(0, 31, -21043, 623, 63, 41521, dark, 4)
	for (const z of [-2597, -5710, -8887, -12259, -15114, -18159, -21114, -24307])
		c.box(-79, -1165, z, 490, 2290, 306, post, 9)
	for (const z of [-405, -2451]) c.box(-8, -1196, z, 436, 2074, 112, post, 8)
	// A small high shutter, built up from individual muntins.
	for (const z of [-1520, -4100, -7401, -10457, -13602, -16730, -19672, -22705]) {
		c.box(-217, -803, z, 31, 1140, 1316, stain(0x363a3c, finish.wall), 3)
		for (const side of [-1, 1]) {
			c.box(-259, -793 + side * 572, z, 164, 105, 1564, dark, 6)
			c.box(-259, -793, z + side * 694, 128, 1040, 93, post, 6)
		}
		for (let k = -5; k <= 5; k++) c.box(-255, -803, z + k * 118, 58, 1036, 33, dark, 3)
		for (const k of [-1, 1]) c.box(-285, -803 + k * 287, z, 47, 31, 1272, dark, 4)
	}
	// Timber above the return and the cut-off continuation of the roof.
	c.box(0, 913, -21067, 407, 1664, 41140, dark, 5)
	for (let i = 0; i < 5; i++) {
		c.box(-225, 213 + i * 347, -21238, 80, 331, 41290, tint(cedar, 0.46 + i * 0.018), 7)
	}
	c.box(-14, 805, -623, 533, 1621, 145, post, 9)
	c.box(0, 1753, -21042, 823, 137, 40878, post, 12)
	const start = -983,
		end = -32100
	const roofRun = (z: number) => vec(0, under(z) + 124, z)
	c.beam(roofRun(start), roofRun(end), 1866, 216, dark, 8)
	for (const i of [-1, 1])
		c.beam(roofRun(start).add(vec(919 * i, 127)), roofRun(end).add(vec(919 * i, 127)), 54, 155, slate)
	c.box(0, 1882, -1310, 551, 337, 729, post, 9)
	c.box(0, 2187, -1307, 457, 305, 704, dark, 6)
	c.box(0, 2431, -1170, 369, 142, 459, post, 7)
	// Continue the wall behind the frame to meet the inclined soffit.
	const back = -32100,
		edge = -911
	for (const x of [-191, 191]) {
		c.quad(vec(x, 1720, back), vec(x, 1720, edge), vec(x, under(edge) + 22, edge), vec(x, under(back) + 22, back), dark)
	}
	c.quad(
		vec(-191, 1720, edge),
		vec(191, 1720, edge),
		vec(191, under(edge) + 22, edge),
		vec(-191, under(edge) + 22, edge),
		post,
	)
	c.beam(vec(-227, under(edge) - 96, edge), vec(-227, under(back) - 96, back), 141, 245, post, 5)
	// Return under the soffit on the far side, behind the bracket.
	c.box(708, 1087, -1593, 168, 2169, 2628, tint(cedar, 0.463), 8)
	c.box(708, 2079, -1378, 326, 211, 2124, tint(cedar, 0.71), 7)
	for (const x of [577, 839]) c.box(x, 1585, -667, 114, 974, 110, tint(cedar, 0.58), 4)
	c.box(0, 1914, -821, 432, 170, 371, post, 8)
	c.box(0, 2190, -859, 473, 378, 241, tint(post, 0.75), 6)
	for (const z of [-2870, -6057, -8752]) {
		c.box(-259, 918, z, 176, 1613, 158, tint(cedar, 0.74), 6)
		c.beam(vec(-248, 197, z), vec(-248, 1666, z - 1272), 139, 152, dark)
	}
	return c.geometry()
}
export function paving() {
	const c = new Carve()
	c.box(0, groundY - 62, 0, 142000, 121, 142000, stain(0x767068, finish.ground))
	// A course of stone against the base, with a narrow bevel to collect
	// the reflection of the sky. Large paving continues to the courtyard.
	for (let i = 0; i < 28; i++) {
		const z = -1124 - i * 1038
		c.box(0, groundY + 42, z, 766, 111, 1036, tint(stone, 0.744 + c.random() * 0.09), 13)
	}
	return c.geometry()
}
