import { bottomThread, fairlead } from './cast'
import { densify } from './geometry'
import { CLOTH, DEG, PITCH, ease, mix, wrap, type Point, type Pose } from './model'
import { THICKNESS, length, type thread } from './thread'

type Thread = ReturnType<typeof thread>
// Ring counts include the transition poses. See fibres.test.ts.
export const CAPACITY = { coarse: 260, eye: 678, red: 1940, cream: 1170 }

// On a narrow screen the lowest part of the loop spans fewer than
// three pixels. Open up only the free segments beyond the steel cheeks.
// The eye, the contact with the hook and the stitch keep their true gauge.
export function loopGauge(degrees: number) {
	const spread = ease((degrees - 78) / 45) * (1 - ease((degrees - 144) / 34))
	if (!spread) return THICKNESS
	return ([x, y]: Point) => {
		const free = Math.max(ease((-0.2 - x) / 3.4), ease((x - 5.92) / 1.45))
		return THICKNESS * (1 + spread * ease((-y - 6.6) / 9.5) * (0.072 + 0.59 * free))
	}
}

export function exposedShank(p: Pose, line: Thread) {
	// The solid bed occludes everything below it. Do not tessellate
	// that same long bight here and then again for the revealed layer.
	const shank = line.path.slice(-line.strand.length - 10)
	const under = shank.findIndex(point => point[1] < -0.88)
	if (under >= 0) shank.length = under + 1
	const spacing = Math.max(0.047, length(shank) / 546)

	return densify(shank, p.eye + 1, spacing)
}

// A clipped free tail stays in the eye when the finished sample is
// drawn away. It cannot leave a second stitch under the parked foot.
export function embroideryThread(p: Pose, line: Thread, park: number) {
	if (p.eye < 2.9) return line.path
	const upper = line.path.slice(0, 1 - line.strand.length)
	const pull = ease((park - 0.224) / 0.343)
	const y = mix(CLOTH, Math.max(2.1, p.eye - 8.3), pull)
	const span = p.eye - y
	const free = fairlead(
		upper.at(-1)!,
		[
			[[1.12, p.eye - 0.58, 0], 0.34],
			[[1.33 + pull * 0.72, p.eye - 0.38 * span, -0.36 * pull], 1.31],
			[[0.48 + pull * 2.09, p.eye - 0.84 * span, -1.32 * pull], 0.87],
		],
		[1.3 * pull, y, -2.34 * pull],
		4,
	)
	return [...upper, ...free.slice(1)]
}

export function cutThreads(p: Pose, line: Thread, zoom: number) {
	const phase = wrap(p.angle),
		d = phase / DEG
	// Resolve twisted fibres finely at the piercing and at the knot.
	// Subdividing the loaded polyline never alters its length.
	// During the travelling section both the solid bed and the exposed
	// mechanism contribute. Coarser *linear* subdivisions on the distant
	// shot preserve every bend and keep both passes inside the budget.
	const detail = ease((zoom - 0.705) / 0.174)
	const pitch = mix(0.247, mix(0.03, 0.12, ease((d - 37) / 56) * (1 - ease((d - 167) / 46))), detail)
	const lower = bottomThread(phase, line.tail, p.feed.foot)
	const seam = [...line.path],
		top = p.feed.foot
	// Continue both colours into completed stitches beyond the measured
	// span. There is no loose end in the magnified section.
	let z = line.tail + PITCH
	for (let j = 0; j < 2; j++, z += PITCH) {
		const t = top - CLOTH * 0.48
		seam.push(
			...fairlead(
				seam.at(-1)!,
				[
					[[0.419, top + 0.096, z - PITCH + 0.037], 0.244],
					[[0.013, top + 0.137, z - 1.6], 0.41],
					[[-0.225, top + 0.067, z - 0.36], 0.27],
					[[-0.254, t, z], 0.17],
					[[-0.146, t - 0.229, z], 0.139],
					[[0.146, t - 0.229, z], 0.139],
					[[0.254, t, z], 0.17],
				],
				[0.38, top - 0.095, z],
				3,
			).slice(1),
		)
		lower.push(
			...fairlead(
				lower.at(-1)!,
				[
					[[0.021, t, z + 0.21], 0.113],
					[[0, top - CLOTH - 0.095, z + 0.69], 0.446],
					[[0, top - CLOTH - 0.101, z + PITCH - 0.56], 0.435],
				],
				[0, t, z + PITCH],
				5,
			).slice(1),
		)
	}
	const red = densify(seam, 1.5, pitch)
	// Distant completed stitches continue back beyond the field of view
	// while the shank and the cut cloth are in the same frame.
	if (zoom < 0.828)
		for (let j = 0; j < 13; j++, z += PITCH) {
			red.push(
				[0.035, top + 0.086, z - PITCH + 0.294],
				[0, top + 0.134, z - PITCH * 0.462],
				[-0.04, top + 0.09, z - 0.271],
				[0, top - 0.33, z],
			)
		}

	return { red, cream: densify(lower, 3, mix(0.167, 0.047, detail)) }
}
