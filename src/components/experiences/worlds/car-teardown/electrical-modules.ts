import { AUXILIARY_TEARDOWN_GEOMETRY as A, CHASSIS_GEOMETRY as G } from './vehicle-spec'
import type { ElectricalKit, Pigment } from './ElectricalMeshes'

const E = A.electrical
const sides = [-1, 1] as const

/** The header opens toward local +Z. Its rim is hollow, with the terminals
 * recessed below the shroud and a separate secondary lock. */
export function header(k: ElectricalKit, width: number, height: number, depth: number, columns: number, rows = 2) {
	const wall = Math.min(2.6, height * 0.13)
	k.box('case', [0, 0, 1], [width + 3, height + 3, 4], 1.5)
	k.box('void', [0, 0, 3], [width - 2, height - 2, 2])
	for (const s of sides) {
		k.box('case', [0, (s * (height - wall)) / 2, depth / 2], [width, wall, depth], 0.6)
		k.box('case', [(s * (width - wall)) / 2, 0, depth / 2], [wall, height - 2 * wall, depth])
	}
	const pitch = (width - 2 * wall - 2) / columns
	for (let j = 0; j < rows; j++) {
		const y = ((j - (rows - 1) / 2) * (height - 2 * wall)) / rows
		for (let i = 0; i < columns; i++) {
			const x = (i - (columns - 1) / 2) * pitch
			k.box('brass', [x, y, depth * 0.54], [Math.min(pitch * 0.37, 2.4), 0.85, depth * 0.62])
		}
	}
	k.box('slate', [0, height / 2 + 1, depth * 0.47], [width * 0.48, 2.4, depth * 0.69], 0.8)
	k.box('orange', [0, height / 2 + 2.5, depth * 0.58], [width * 0.35, 1.5, 3.5], 0.5)
}

export function battery(k: ElectricalKit) {
	const [w, h, d] = G.batterySize.map((n) => n * 1000)
	const top = h / 2
	const lid = E.batteryCapHeight * 1000
	k.box('case', [0, -lid / 2, 0], [w - 8, h - lid - 7, d - 9], 5)
	k.box('rubber', [0, -top + 5, 0], [w, 10, d], 2)
	k.box('slate', [0, -top + 12, 0], [w - 4, 5, d - 3], 1.5)
	k.box('rubber', [0, top - lid - 2, 0], [w - 3, 5, d - 3], 1.5)
	k.box('case', [0, top - lid / 2, 0], [w, lid, d], 4)
	k.box('slate', [0, top - 4, 0], [w + 1, 2.5, d + 1], 1)
	// Moulded ribs, hold-down toes and a marked voltage plate.
	for (const s of sides) {
		for (let j = -3; j <= 3; j++) {
			k.box('slate', [s * (w / 2 - 4), -8, j * 22], [5, h - 39, 3])
		}
		for (const x of [-105, -94, 94, 105]) {
			k.box('slate', [x, -8, s * (d / 2 - 4)], [3, h - 39, 5])
		}
		k.box('rubber', [s * 109, top + 1, -45], [9, 3, 60], 1)
	}
	k.box('rubber', [0, 1, d / 2 - 4], [158, 74, 3], 1)
	k.box('teal', [0, 1, d / 2 - 2], [153, 68, 1.5])
	k.box('ivory', [0, 29, d / 2 - 1], [153, 5, 1])
	// Raised 12 V mark, without a manufacturer badge or a fictitious rating.
	const face = d / 2 - 0.4
	for (const [x, y, a, b] of [
		[-40, -3, 5, 33],
		[-11, 11, 23, 5],
		[-11, -3, 23, 5],
		[-11, -17, 23, 5],
		[-2, 4, 5, 11],
		[-20, -10, 5, 11],
	])
		k.box('ivory', [x, y, face], [a, b, 1])
	for (const s of sides) k.at([35 + s * 6, -3, face], [0, 0, -s * 0.35], () => k.box('ivory', [0, 0, 0], [5, 35, 1]))
	// Six cell plugs with straight service slots.
	k.box('rubber', [0, top + 1, -49], [205, 4, 34], 1.5)
	for (let i = 0; i < 6; i++) {
		const x = (i - 2.5) * 33
		k.cyl('slate', [x, top + 4, -49], 'y', 12.7, 3.3)
		k.cyl('case', [x, top + 6, -49], 'y', 10, 1.7)
		k.box('void', [x, top + 6.95, -49], [15, 0.5, 2.8])
	}
	// Folded handle and pivot ferrules.
	k.box('rubber', [0, top + 1, 8], [170, 3, 32], 1)
	k.box('slate', [0, top + 6, 8], [163, 8, 19], 3.5)
	for (const x of [-78, 78]) {
		k.box('slate', [x, top + 5, -7], [10, 9, 34], 3)
		k.cyl('cast', [x, top + 5, -20], 'x', 5.2, 13, 14)
	}
	for (let i = -5; i <= 5; i++) k.box('case', [i * 9, top + 10, 8], [2, 1, 15])
	for (const s of sides) {
		const x = s * 85,
			z = 54
		const positive = s === 1
		const boot = positive ? 'red' : 'slate'
		k.box(positive ? 'oxide' : 'rubber', [x, top + 1.4, z], [51, 4, 53], 1.8)
		k.cyl('rubber', [x, top + 4, z], 'y', G.batteryTerminal * 1000 + 2, 3)
		k.cyl('alloy', [x, top + 12, z], 'y', positive ? 9.6 : 8.7, 18, 22, positive ? 8.9 : 8)
		k.sleeve('zinc', [x, top + 11, z], 'y', 13, positive ? 9 : 8.1, 10)
		k.box('zinc', [x, top + 11, z + 14], [15, 10, 11], 1.4)
		k.cyl('steel', [x, top + 11, z + 15], 'x', 2.8, 26, 12)
		k.cyl('alloy', [x + s * 10, top + 11, z + 15], 'x', 5.5, 5, 6)
		k.cyl('zinc', [x, top + 11, z + 24], 'z', 6.8, 14, 12)
		if (positive) {
			k.box('red', [x, top + 15, z], [37, 24, 39], 4)
			k.box('red', [x, top + 12, z + 20], [21, 18, 15], 3)
			k.box('ivory', [x, top + 27.4, z], [18, 1.3, 4])
			k.box('ivory', [x, top + 27.4, z], [4, 1.3, 18])
		}
		k.box(boot, [s * 42, top + 2, z], [30, 5, 30], 2)
		k.box('ivory', [s * 42, top + 5, z], [18, 1.4, 4])
		if (positive) k.box('ivory', [s * 42, top + 5, z], [4, 1.4, 18])
	}
}

export function ecu(k: ElectricalKit) {
	const [w, h, d] = G.ecuSize.map((n) => n * 1000)
	const depth = d - 33,
		c = -16.5
	k.box('steel', [0, -h * 0.36, c], [w - 24, 9, depth - 4], 3)
	k.box('alloy', [0, -h * 0.24, c], [w - 19, 5, depth], 2)
	k.box('rubber', [0, -h * 0.14, c], [w - 20, 3, depth - 1], 1)
	k.box('cast', [0, 2, c], [w - 22, 13, depth - 3], 4)
	k.box('alloy', [0, 8.5, c], [w - 33, 4, depth - 12], 1.8)
	for (let i = 0; i < E.ecuFinCount; i++) {
		const x = (i / (E.ecuFinCount - 1) - 0.5) * (w - 59)
		k.box('cast', [x, 14.2, c], [4, 10.2, depth - 26], 1.8)
		k.box('alloy', [x, 19, c], [2.8, 1.3, depth - 31], 0.6)
	}
	for (const s of sides) {
		for (const end of sides) {
			const z = c + end * 42
			k.box('cast', [s * 78.7, -7, z], [9.5, 8, 18], 1.8)
			k.sleeve('alloy', [s * 87.5, -7, z], 'y', 9, 4.2, 8.5)
			k.cyl('alloy', [s * 71, 8.8, z], 'y', 5.8, 4.5, 18)
			k.cyl('steel', [s * 71, 12.2, z], 'y', 4.6, 4.4, 6)
			k.cyl('graphite', [s * 71, 14.5, z], 'y', 2.1, 0.5, 6)
		}
		k.at([s * 38, -1.5, 39], [0, 0, 0], () => {
			k.box('teal', [0, 0, 3], [73, 28, 4], 1.5)
			k.at([0, 0, 4], [0, 0, 0], () => header(k, 68, 25, 32, 12, 3))
			// Keyed side rails and over-centre lever.
			for (const t of sides) {
				k.box('slate', [t * 32, 15, 18], [5, 7, 27], 1)
				k.cyl('alloy', [t * 32, 18, 9], 'y', 2.7, 2, 12)
			}
			k.box('slate', [0, 18, 30], [68, 6, 6], 1.4)
			k.box('orange', [0, 20, 30], [25, 3.7, 7.3], 1)
		})
	}
}

function bladeFuse(k: ElectricalKit, body: Pigment) {
	k.box('void', [0, 0, 0], [16, 3, 9])
	for (const s of sides) {
		k.box('zinc', [s * 4.2, 4, 0], [3, 8, 1.2])
		k.box('alloy', [s * 4.2, 15.8, 0], [2.4, 4.2, 2])
	}
	k.box(body, [0, 10, 0], [13, 11, 5.5])
	k.box(body, [0, 16.1, 0], [14.3, 2.5, 7.4], 0.65)
	// Two exposed test pads above a folded fusible link.
	for (const s of sides) k.box('alloy', [s * 4.2, 10.5, 2.8], [1.6, 7.5, 0.45])
	k.box('zinc', [0, 7, 2.8], [8.7, 1.15, 0.45])
}

export function fuseBox(k: ElectricalKit) {
	const [w, h, d] = G.fuseSize.map((n) => n * 1000)
	k.box('rubber', [0, -12, 0], [w - 5, h - 24, d - 6], 6)
	k.box('case', [0, -10, 0], [w - 2, 47, d - 3], 3)
	k.box('slate', [0, 14, 0], [w, 6, d], 2.3)
	k.box('void', [0, 21, 0], [w - 9, 10, d - 9], 2)
	for (const s of sides) {
		k.box('case', [s * (w / 2 - 3), 25, 0], [6, 20, d - 1], 1.6)
		k.box('case', [0, 25, s * (d / 2 - 3)], [w - 10, 20, 6], 1.6)
		k.box('slate', [s * (w / 2 + 1), 2, 0], [8, 27, 26], 1.6)
		k.box('rubber', [s * (w / 2 + 4), 8, 0], [5, 4, 29])
		for (const x of [-72, -51, -30, 30, 51, 72]) {
			k.box('case', [x, -12, s * (d / 2 - 2)], [3, 51, 4])
		}
	}
	// Plug-in relays have a low base with a witness notch at the lid.
	const colors: Pigment[] = ['slate', 'teal', 'slate', 'ivory', 'case']
	colors.forEach((m, i) => {
		const x = (i - 2) * 32
		k.box('rubber', [x, 28, -35], [30, 6, 31])
		k.box(m, [x, 41, -35], [26, 25, 26], 2.1)
		k.box(m === 'ivory' ? 'slate' : 'pale', [x, 53.7, -44], [13, 0.8, 2])
		k.cyl('rubber', [x + 8, 53.7, -27], 'y', 1.8, 0.6, 10)
	})
	for (const z of [-17, 8, 30]) k.box('slate', [0, 29, z], [164, 8, 2])
	const links: Pigment[] = ['teal', 'orange', 'teal', 'oxide', 'yellow', 'oxide']
	links.forEach((m, i) => {
		const x = -68 + i * 23
		k.box(m, [x, 35, -5], [19, 18, 16], 1.5)
		k.box('rubber', [x, 44, -5], [14, 1, 11])
		k.box('zinc', [x, 44.6, -5], [11, 0.9, 2])
		for (const s of sides) k.box('alloy', [x + s * 5, 44.7, -5], [2.5, 1, 7])
	})
	const fuses: Pigment[] = ['red', 'blue', 'blue', 'yellow', 'green', 'red', 'yellow', 'blue']
	for (let j = 0; j < 2; j++) {
		for (let i = 0; i < 8; i++) {
			k.at([-71 + i * 17.5, 26.6, 19 + j * 23], [0, 0, 0], () => bladeFuse(k, fuses[(i + j * 3) % fuses.length]))
		}
	}
	k.box('oxide', [71, 33, 18], [21, 16, 66], 2)
	k.box('copper', [71, 42, 18], [15, 3, 55], 1)
	for (const z of [-2, 38]) {
		k.cyl('zinc', [71, 44.5, z], 'y', 7, 2.4)
		k.cyl('alloy', [71, 47.5, z], 'y', 5.6, 5, 6)
		k.cyl('steel', [71, 50.2, z], 'y', 2.8, 1.8, 12)
	}
}
