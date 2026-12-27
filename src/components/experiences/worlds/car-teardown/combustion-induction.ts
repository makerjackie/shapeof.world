import * as T from 'three'
import { CYLINDERS, ENGINE_CENTER_X, cylinderX } from './engine-geometry'
import type { Fittings } from './CombustionFittings'

const xs = CYLINDERS.map((n) => cylinderX(n) - ENGINE_CENTER_X)
const plate = (shape: T.Shape, depth: number) =>
	new T.ExtrudeGeometry(shape, {
		depth,
		steps: 1,
		curveSegments: 6,
		bevelSize: 0.00052,
		bevelThickness: 0.00042,
		bevelSegments: 2,
	})

// Both manifolds have a closed front end. Their connections are at x=-244 mm,
// not at the end nearest the observer. Coordinates here follow the CAD runners.
export function intakeHardware(p: Fittings) {
	p.cap('cover', [0.192, 0.35, -0.233], 'x', 0.032, 0.006, 36)
	p.ring('steel', [0.196, 0.35, -0.233], 'x', 0.029, 0.0016, 36)
	p.cap('boot', [0.195, 0.35, -0.233], 'x', 0.023, 0.003, 36)
	p.cap('cast', [-0.219, 0.35, -0.233], 'x', 0.034, 0.029, 32)
	for (const x of [-0.239, -0.199]) p.ring('alloy', [x, 0.35, -0.233], 'x', 0.033, 0.002, 32)
	p.box('boot', [-0.218, 0.353, -0.269], [0.041, 0.046, 0.03], 0.006)
	p.box('steel', [-0.218, 0.353, -0.285], [0.032, 0.037, 0.003], 0.001)
	for (const x of [-0.23, -0.206]) p.cap('alloy', [x, 0.353, -0.287], 'z', 0.003, 0.004, 6)

	// A common rail feeds one port injector per runner.
	p.cap('alloy', [0, 0.37, -0.141], 'x', 0.008, 0.377, 20)
	p.cap('bronze', [-0.183, 0.37, -0.141], 'x', 0.009, 0.017, 6)
	p.cap('steel', [0.183, 0.37, -0.141], 'x', 0.009, 0.014, 6)
	p.cap('rubber', [0, 0.391, -0.174], 'x', 0.0045, 0.328, 10)
	for (const x of xs) {
		p.cap('steel', [x, 0.369, -0.141], 'x', 0.01, 0.018)
		p.span('bronze', [x, 0.361, -0.141], [x, 0.31, -0.145], 0.0074)
		p.span('boot', [x, 0.354, -0.142], [x, 0.34, -0.144], 0.0095)
		p.box('boot', [x, 0.354, -0.154], [0.016, 0.014, 0.018], 0.002)
		p.box('amber', [x, 0.361, -0.157], [0.009, 0.002, 0.006])
		p.hose(
			'rubber',
			[
				[x, 0.354, -0.162],
				[x, 0.365, -0.174],
				[x, 0.385, -0.174],
				[x + 0.012, 0.391, -0.174],
			],
			0.0032,
			0,
			10,
		)
		p.ring('steel', [x, 0.296, -0.127], 'z', 0.021, 0.0019)
		p.ring('alloy', [x, 0.296, -0.134], 'z', 0.02, 0.0011)
		p.ring('boot', [x, 0.35, -0.233], 'x', 0.0364, 0.0023)
	}
	for (const x of [-0.092, 0.092]) {
		p.box('steel', [x, 0.353, -0.141], [0.014, 0.022, 0.016], 0.002)
		p.span('steel', [x, 0.342, -0.142], [x, 0.318, -0.114], 0.0055)
		p.ring('steel', [x, 0.37, -0.141], 'x', 0.0089, 0.002)
		p.hose(
			'boot',
			[
				[x, 0.391, -0.174],
				[x, 0.384, -0.185],
				[x, 0.378, -0.216],
			],
			0.004,
			0,
			6,
		)
	}
}

function heatShield() {
	const shape = new T.Shape()
	shape.moveTo(-0.164, 0.183)
	shape.lineTo(0.164, 0.183)
	shape.quadraticCurveTo(0.183, 0.187, 0.182, 0.199)
	shape.lineTo(0.176, 0.231)
	shape.quadraticCurveTo(0.173, 0.244, 0.158, 0.245)
	for (const x of xs) {
		shape.lineTo(x + 0.014, 0.245)
		shape.quadraticCurveTo(x, 0.254, x - 0.014, 0.245)
	}
	shape.lineTo(-0.161, 0.245)
	shape.quadraticCurveTo(-0.173, 0.244, -0.176, 0.231)
	shape.lineTo(-0.182, 0.199)
	shape.quadraticCurveTo(-0.183, 0.187, -0.164, 0.183)
	shape.closePath()
	for (const x of xs)
		for (const dx of [-0.014, 0, 0.014]) {
			const hole = new T.Path()
			const u = x + dx
			hole.absarc(u + 0.003, 0.224, 0.0036, 0, Math.PI, false)
			hole.absarc(u - 0.003, 0.205, 0.0036, Math.PI, Math.PI * 2, false)
			hole.closePath()
			shape.holes.push(hole)
		}
	return plate(shape, 0.0022).translate(0, 0, 0.27)
}

export function exhaustHardware(p: Fittings) {
	p.add('heat', heatShield())
	for (const z of [0.132, 0.14]) for (const x of xs) p.ring(z === 0.132 ? 'steel' : 'heat', [x, 0.296, z], 'z', 0.02025, 0.00185)
	for (const x of [-0.096, 0, 0.096]) {
		p.cap('steel', [x, 0.215, 0.264], 'z', 0.009, 0.018)
		p.ring('heat', [x, 0.215, 0.273], 'z', 0.007, 0.0013)
		p.cap('alloy', [x, 0.215, 0.275], 'z', 0.0055, 0.006, 6)
	}
	for (const y of [0.19, 0.238]) p.cap('heat', [0, y, 0.272], 'x', 0.0014, 0.318, 8)
	p.cap('steel', [0.193, 0.215, 0.233], 'x', 0.026, 0.0036, 32)
	p.ring('heat', [0.195, 0.215, 0.233], 'x', 0.022, 0.0019)
	p.cap('heat', [0.195, 0.215, 0.233], 'x', 0.019, 0.003, 32)
	p.cap('heat', [-0.236, 0.215, 0.233], 'x', 0.031, 0.01, 32)
	p.cap('steel', [-0.239, 0.215, 0.233], 'x', 0.029, 0.012, 32)
	p.cap('alloy', [-0.203, 0.244, 0.233], 'y', 0.01, 0.016, 6)
	p.cap('porcelain', [-0.203, 0.258, 0.233], 'y', 0.006, 0.017)
	p.cap('boot', [-0.203, 0.269, 0.233], 'y', 0.0045, 0.008)
}

// A removable guard sits between the moving chain and the auxiliary belt.
// The timing stand in the workshop deliberately shows the uncovered sprockets.
export function timingGuard(p: Fittings) {
	const shape = new T.Shape()
	shape.moveTo(-0.026, -0.01)
	shape.quadraticCurveTo(0, -0.037, 0.026, -0.01)
	shape.lineTo(0.057, 0.348)
	shape.quadraticCurveTo(0.057, 0.387, 0.026, 0.389)
	shape.lineTo(-0.026, 0.389)
	shape.quadraticCurveTo(-0.057, 0.387, -0.057, 0.348)
	shape.closePath()
	const lip = shape.clone()
	const opening = new T.Path()
	opening.moveTo(-0.022, -0.007)
	opening.quadraticCurveTo(0, -0.034, 0.022, -0.007)
	opening.lineTo(0.053, 0.348)
	opening.quadraticCurveTo(0.053, 0.383, 0.026, 0.385)
	opening.lineTo(-0.026, 0.385)
	opening.quadraticCurveTo(-0.053, 0.383, -0.053, 0.348)
	opening.closePath()
	lip.holes.push(opening)
	p.add(
		'cover',
		plate(lip, 0.0097)
			.rotateY(Math.PI / 2)
			.translate(0.2444, 0, 0),
	)
	const shaftHole = new T.Path()
	shaftHole.absarc(0, 0, 0.01, 0, 2 * Math.PI, true)
	shape.holes.push(shaftHole)
	p.add(
		'cover',
		plate(shape, 0.0044)
			.rotateY(Math.PI / 2)
			.translate(0.2546, 0, 0),
	)
	for (const side of [-1, 1]) {
		p.cap('cover', [0.259, 0.355, side * 0.023], 'x', 0.022, 0.005, 28)
		p.ring('steel', [0.261, 0.355, side * 0.023], 'x', 0.017, 0.0014)
		p.cap('boot', [0.262, 0.355, side * 0.023], 'x', 0.011, 0.002)
		p.span('steel', [0.259, 0.336, side * 0.043], [0.259, 0.082, side * 0.019], 0.0019)
		for (const [y, z] of [
			[0.348, 0.049],
			[0.232, 0.038],
			[0.113, 0.028],
		])
			p.cap('alloy', [0.261, y, side * z], 'x', 0.0043, 0.005, 6)
	}
	p.cap('steel', [0.26, 0.186, 0], 'x', 0.022, 0.004, 30)
	p.cap('cover', [0.262, 0.186, 0], 'x', 0.018, 0.002, 30)
	p.cap('alloy', [0.263, 0.186, 0], 'x', 0.006, 0.003, 6)
}
