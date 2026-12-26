import * as T from 'three'
import { CYLINDERS, ENGINE_CENTER_X, cylinderX } from './engine-geometry'
import { mergeOwned } from './repeated-geometry'
import { GAS_ROOF } from './combustion-model'
import type { Fittings } from './CombustionFittings'

const centres = CYLINDERS.map((n) => cylinderX(n) - ENGINE_CENTER_X)

export function plugMetal() {
	const thread = Array.from({ length: 10 }, (_, i) =>
		new T.TorusGeometry(0.00485, 0.00041, 5, 28).rotateX(Math.PI / 2).translate(0, 0.002 + 0.00114 * i, 0),
	)
	const ground = new T.TubeGeometry(
		new T.CatmullRomCurve3([
			new T.Vector3(-0.0039, 0.001, 0),
			new T.Vector3(-0.0039, -0.0037, 0),
			new T.Vector3(-0.0032, -0.0046, 0),
			new T.Vector3(0.0007, -0.0046, 0),
		]),
		16,
		0.00055,
		8,
		false,
	)
	return mergeOwned([
		new T.CylinderGeometry(0.00465, 0.00465, 0.014, 32).translate(0, 0.007, 0),
		new T.CylinderGeometry(0.007, 0.007, 0.007, 6).translate(0, 0.019, 0),
		new T.CylinderGeometry(0.00067, 0.00067, 0.0029, 16).translate(0, -0.00145, 0),
		new T.CylinderGeometry(0.0032, 0.0032, 0.007, 20).translate(0, 0.046, 0),
		ground,
		...thread,
	])
}

export function plugCeramic() {
	const profile = [
		[0, -0.0017],
		[0.0015, -0.0017],
		[0.0031, 0.0002],
		[0.0031, 0.0221],
		[0.0045, 0.0221],
	]
	for (let i = 0; i < 6; i++) {
		const y = 0.024 + i * 0.0025
		profile.push([0.0045, y], [0.0054, y + 0.0008], [0.0054, y + 0.0016], [0.0045, y + 0.0024])
	}
	profile.push([0.0045, 0.042], [0.0038, 0.043], [0, 0.043])
	return new T.LatheGeometry(
		profile.map(([r, y]) => new T.Vector2(r, y)),
		24,
	)
}

function turnedPart(profile: [number, number][], x: number) {
	return new T.LatheGeometry(
		profile.map(([r, y]) => new T.Vector2(r, y)),
		24,
	).translate(x, 0, 0)
}

// Keep the plug and boot in the same unit from extreme close-up all the way
// to the exploded stand. Every shank withdraws through its own well.
export function plugAssemblies(p: Fittings) {
	for (const x of centres) {
		p.add('alloy', plugMetal().translate(x, GAS_ROOF, 0))
		p.add('porcelain', plugCeramic().translate(x, GAS_ROOF, 0))
		p.cap('bronze', [x, GAS_ROOF + 0.01475, 0], 'y', 0.0074, 0.0015, 28)
		p.add(
			'boot',
			turnedPart(
				[
					[0, 0.309],
					[0.0068, 0.309],
					[0.0078, 0.311],
					[0.0078, 0.326],
					[0.0068, 0.329],
					[0.0068, 0.372],
					[0.0082, 0.377],
					[0.0082, 0.388],
					[0, 0.388],
				],
				x,
			),
		)
		p.ring('bronze', [x, 0.312, 0], 'y', 0.0076, 0.0009)
		for (const y of [0.316, 0.32, 0.324, 0.379, 0.383]) p.ring('rubber', [x, y, 0], 'y', 0.0079, 0.00085, 18)
		p.cap('rubber', [x, 0.409, 0], 'y', 0.0091, 0.011)
		p.cap('steel', [x, 0.415, 0], 'y', 0.0126, 0.002)
	}
}

export function headWells(p: Fittings) {
	for (const x of centres) {
		p.add(
			'steel',
			turnedPart(
				[
					[0.0111, 0.2616],
					[0.0111, 0.3577],
					[0.0096, 0.3577],
					[0.0096, 0.281],
					[0.0079, 0.2794],
					[0.0054, 0.2794],
					[0.0054, 0.2616],
					[0.0111, 0.2616],
				],
				x,
			),
		)
		p.ring('bronze', [x, 0.3573, 0], 'y', 0.0108, 0.0008)
	}
	// Port bosses are part of the head, the flanges leave with the runners.
	for (const x of centres)
		for (const side of [-1, 1]) {
			p.ring('steel', [x, 0.296, side * 0.1154], 'z', 0.0219, 0.0019)
			p.ring('alloy', [x, 0.296, side * 0.1158], 'z', 0.0196, 0.00075)
		}
	for (const side of [-1, 1]) {
		p.box('steel', [0, 0.343, side * 0.116], [0.435, 0.006, 0.004], 0.0018)
		p.box('steel', [0, 0.265, side * 0.116], [0.435, 0.004, 0.004], 0.0015)
		for (const x of [-0.2, -0.096, 0, 0.096, 0.2]) {
			p.box('cast', [x, 0.302, side * 0.115], [0.011, 0.077, 0.008], 0.003)
			for (const y of [0.291, 0.33]) {
				p.cap('steel', [x, y, side * 0.118], 'z', 0.006, 0.004)
				p.cap('alloy', [x, y, side * 0.121], 'z', 0.004, 0.003, 6)
			}
		}
	}
}

export function coverWells(p: Fittings) {
	for (const x of centres) {
		p.add(
			'cover',
			turnedPart(
				[
					[0.0111, 0.3584],
					[0.0111, 0.4161],
					[0.0096, 0.4161],
					[0.0096, 0.3584],
					[0.0111, 0.3584],
				],
				x,
			),
		)
		p.ring('rubber', [x, 0.416, 0], 'y', 0.0118, 0.0014)
	}
	for (const side of [-1, 1]) {
		p.box('rubber', [0, 0.36, side * 0.116], [0.44, 0.004, 0.004], 0.0015)
		p.box('cover', [0, 0.368, side * 0.116], [0.44, 0.008, 0.005], 0.002)
		for (const x of [-0.21, -0.105, 0, 0.105, 0.21]) {
			p.cap('cover', [x, 0.382, side * 0.109], 'y', 0.01, 0.034)
			p.cap('alloy', [x, 0.417, side * 0.108], 'y', 0.004, 0.002, 6)
		}
	}
	p.ring('steel', [-0.168, 0.417, 0.055], 'y', 0.021, 0.0023)
	p.ring('amber', [-0.168, 0.441, 0.055], 'y', 0.016, 0.001)
	p.box('amber', [-0.168, 0.442, 0.055], [0.018, 0.0018, 0.004], 0.0008)
}

// Fluted spin-on filter, rolled seam and a contrasting elastomer seal.
export function filterHardware(p: Fittings) {
	const x = -0.155,
		y = 0.095
	p.ring('rubber', [x, y, 0.146], 'z', 0.03, 0.0033, 32)
	p.ring('alloy', [x, y, 0.154], 'z', 0.036, 0.0014, 32)
	p.ring('bronze', [x, y, 0.161], 'z', 0.036, 0.0012, 32)
	p.ring('steel', [x, y, 0.231], 'z', 0.037, 0.0015, 32)
	p.cap('cover', [x, y, 0.237], 'z', 0.031, 0.004, 32)
	p.cap('steel', [x, y, 0.241], 'z', 0.014, 0.006, 6)
	for (let i = 0; i < 16; i++) {
		const a = (i * Math.PI) / 8
		p.cap('cover', [x + 0.0355 * Math.cos(a), y + 0.0355 * Math.sin(a), 0.214], 'z', 0.0024, 0.03, 8)
	}
}
