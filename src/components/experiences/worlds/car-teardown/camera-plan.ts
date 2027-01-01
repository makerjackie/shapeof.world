import * as T from 'three'
import type { Place } from './journey'
import type { DescentView } from './descent'
import { WALK_END } from './force'
import { systemProgress, type SystemId } from './parts'
import { VEHICLE_SPEC as S, TRANSMISSION_GEOMETRY as G, type Gear } from './vehicle-spec'

type V = [number, number, number]
export type Lens = { target: T.Vector3; offset: T.Vector3; cx: number; cy: number }
export interface CameraRequest {
	place: Place
	descentView?: DescentView
	width: number
	height: number
	selected: SystemId | null
	alternate: boolean
	gear?: Gear
	separation: number
	wheel: number
	/** Where the visitor stands on the way from the piston to the road, 0…WALK_END. */
	walk?: number
	clean: boolean
	/** Portrait area between the actual translated heading and the controls. */
	window?: { cy: number; fraction: number }
}

/** Fixed 36° perspective. We fit a real span in metres, then shift the principal
 * point toward the vacant space, without distorting the subject. */
export function planCamera(req: CameraRequest): Lens {
	const { place, width, height, selected, alternate, separation: t, clean } = req
	const aspect = width / Math.max(1, height)
	const side = aspect > 1 && height <= 510
	const tall = !side && ((width <= 720 && height >= width) || aspect <= 0.92)
	const opening = place === 'whole' || place === 'restore'
	const room = tall && !opening && !clean ? req.window : undefined
	const floor = room ? room.fraction : clean ? 1 : tall ? (height <= 620 ? 0.41 : 0.52) : side ? 0.55 : height < 690 ? 0.61 : 0.69
	// Hiding a portrait overlay may reveal more vertical space. Keep the same
	// horizontal span so a width-limited assembly never gets smaller.
	const stageWidth = tall ? 0.94 : clean ? 0.92 : side ? 0.6 : aspect < 1.24 ? 0.76 : 0.67
	const cx = clean || tall ? 0.5 : side ? 0.655 : aspect < 1.24 ? 0.568 : 0.608
	const cy = clean ? 0.5 : tall ? (opening ? (height <= 660 ? 0.618 : 0.555) : 0.485) : opening ? 0.515 : side ? 0.419 : 0.444
	const Y = S.wheels.radius,
		front = S.dimensions.frontAxleX,
		rear = S.dimensions.rearAxleX
	const set = (target: V, direction: V, spanX: number, spanY: number, min: number, x = cx, y = cy) => {
		const distance = Math.max(min, spanX / (stageWidth * aspect * 0.64984), spanY / (floor * 0.64984))
		return { target: new T.Vector3(...target), offset: new T.Vector3(...direction).setLength(distance), cx: x, cy: room?.cy ?? y }
	}
	switch (place) {
		case 'free': {
			// Follow the elevated body during the return from the parts bench.
			const up = T.MathUtils.smoothstep(t, 0, .43)
			return set([.16, .58 + .85 * up, 0], tall ? [1.46, 1.13, 1] : [.83, .58, 1.3],
				(tall ? 4.05 : 4.59) + 2.64 * up, (tall && room ? 3.18 : 2.8) + 1.56 * up, 5.8,
				clean || tall ? .5 : side ? .64 : .57, clean ? .5 : tall ? .545 : .455)
		}
		case 'whole':
			return set(
				[tall ? 0.272 : side ? 0.135 : 0.204, tall ? 0.556 : 0.64, 0],
				tall ? [1.35, 0.805, 1.075] : [1.035, 0.346, 1.279],
				tall ? 4.58 : side ? 5.21 : 4.97,
				2.65, 6,
				clean || tall ? 0.5 : side ? 0.65 : 0.63, cy,
			)
		case 'restore':
			return set(
				[tall ? .222 : .184, .64 + 1.48 * systemProgress('body',t), 0],
				tall ? [1.54, .69 - .401 * t, .867] : [.92, .283 + .037 * t, 1.22],
				(tall ? 4.38 : side ? 5.28 : 5.14) + 1.61*t,
				2.72 + 2.81 * t,
				6.0,
				clean || tall ? 0.5 : side ? 0.65 : 0.63,
				cy - 0.042 * t,
			)
		case 'bay':
			return set([1.573,.638,.012], [-.348,1.65,1.024], 1.445, .87, 1.73)
		case 'spark':
			return set([1.704, tall ? 0.57 : 0.55, 0], [1, 0.05, 0.074], 0.17, tall ? 0.3 : 0.225, 0.29, tall || clean ? 0.5 : 0.642)
		case 'piston':
			// Fit both cam lobes and the grip's lowest point as it turns through 180°.
			return set([1.704, 0.426, 0], [1, 0.053, 0.138], 0.3, side ? 0.586 : 0.556, 0.85, cx, side && !clean ? 0.397 : cy)
		case 'bank':
			return tall
				? set([1.556, 0.448, 0], [0.9, 0.32, 1], 0.59, 0.58, 0.9, 0.496)
				: set([1.556, 0.448, 0], [0.23, 0.144, 1], 0.705, 0.53, 1.04)
		case 'gear':
			if (alternate) {
				const sleeve = req.gear === 4 || req.gear === 3 ? '3-4' : req.gear === 'R' || req.gear === 5 ? '5-R' : '1-2'
				return set([G.sleeves[sleeve].x, 0.295, -0.002], [0.49, 0.41, 1], 0.23, 0.152, 0.244)
			}
			// Between two lines of words and a two-row shifter there is only a wide slot left.
			return tall && floor > 0.46
				? set([0.86, 0.275, 0], [1, 0.86, 0.62], 0.7, 0.82, 0.8, 0.425)
				: set([0.872, 0.275, 0], [0.24, 0.5, 1], 0.934, 0.34, 0.8)
		case 'descent':
			if (req.descentView === 'engine') return set([1.55, 0.45, 0], [0.29, 0.14, 1], 0.74, 0.54, 1.06)
			if (req.descentView === 'axle') return set([rear, Y, 0], [1.13, 0.61, -1], 0.286, 0.217, 0.39)
			if (req.descentView === 'disc')
				return set([front - 0.054, Y, S.wheels.frontTrack / 2], [-1.03, 0.68, 1.18], 0.51, 0.425, 0.83)
			if (side && height <= 360 && !clean)
				return set([-0.025, 0.39, 0], [0.38, 0.8, 1.19], 4.37, 2.2, 4.33, .67, .407)
			return set([-0.025, 0.39, 0], tall ? [1.15, 1.37, 0.68] : [0.38, 0.8, 1.19], tall ? 3.72 : 4.19, tall ? 3.88 : 2.06, 4.33, tall ? 0.47 : cx)
		case 'shaft': {
			// One shot per stop, joined into a single tracking move by `travel`.
			const stops: (() => Lens)[] = [
				() => (tall || clean ? set([1.64, 0.49, 0], [0.42, 0.17, 1], 0.25, 0.5, 0.42) : set([1.6, 0.475, 0], [0.26, 0.16, 1], 0.5, 0.42, 0.5)),
				() => (tall || clean ? set([1.63, 0.455, 0], [0.42, 0.12, 1], 0.25, 0.56, 0.46) : set([1.6, 0.45, 0], [0.28, 0.1, 1], 0.5, 0.43, 0.5)),
				() => set([1.56, 0.335, 0], tall ? [0.95, 0.42, 1] : [0.38, 0.2, 1], tall ? 0.52 : 0.66, 0.4, 0.62),
				() => (tall ? set([0.86, 0.275, 0], [1, 0.8, 0.7], 0.72, 0.8, 0.74, 0.425) : set([0.87, 0.31, 0], [0.24, 0.42, 1], 0.8, 0.33, 0.76, cx, side || clean ? cy : cy + 0.05)), // The long shaft passes below the readings.
				() => (tall ? set([-0.42, 0.33, 0], [1, 0.7, 0.42], 0.72, 1.12, 1.3) : set([-0.42, 0.33, 0], [0.62, 0.36, 1], 1.7, 0.5, 1.2)),
				() => set([rear, 0.385, 0], [0.93, 0.61, 1], 0.36, 0.24, 0.44),
				() => (tall ? set([rear, 0.36, 0.41], [1, 0.7, 0.1], 1.15, 0.8, 0.9) : set([rear, 0.36, 0], [1, 0.6, 0.12], 2.1, 0.8, 0.9)),
				() => set([rear + 0.04, Y, S.wheels.rearTrack / 2 - 0.02], [0.62, 0.24, 1], 0.86, 0.78, 1.2),
				() => (tall ? set([0.1, 0.3, 0.2], [1.7, 1.1, 0.35], 2.27, 2.6, 3, 0.54) : set([0.15, 0.3, 0], [1.5, 0.62, 0.85], 3.03, 1.58, 3, clean ? 0.5 : side ? 0.682 : 0.638)),
			]
			const walk = T.MathUtils.clamp(req.walk ?? WALK_END, 0, WALK_END),
				stop = Math.min(WALK_END - 1, Math.floor(walk))
			return travel(stops[stop](), stops[stop + 1](), walk - stop)
		}
		case 'diff':
			// Look a little further along the axle so the far tube rises clear of the title.
			if (!tall && !clean)
				return set([rear, 0.385, 0], [side ? 0.76 : 0.66, 0.72, -1], 0.4, 0.245, 0.48, side ? 0.69 : 0.66, side ? 0.38 : 0.41)
			return set([rear, 0.385, 0], [0.93, 0.61, -1], 0.355, 0.224, 0.435)
		case 'tyre':
			return set([rear + 0.035, Y - 0.04, S.wheels.rearTrack / 2], [-0.51, 0.33, 1.1], 1.35, 1.02, 1.62)
		case 'turn': {
			if (alternate) return set([0, 0.37, 0], [1, 0.8, 1], 4.68, 2.8, 5.2)
			// In plan view the two axes meet along the rear axle. Let the
			// centre enter the frame on tight turns and leave on gentle ones.
			const sign = Math.sign(req.wheel)
			const reach = Math.min(1, Math.abs(req.wheel) / 360)
			return set([0, 0.12, -sign * 1.67 * reach], [-0.026, 1, 0.0001], tall ? 6.95 : 4.94 + 2.4 * reach, tall ? 6.84 : 4.5, 7.2)
		}
		case 'brake':
			return alternate
				? set([0, 0.37, 0], [0.7, 0.83, 1.21], 4.31, 2.77, 5.1)
				: set([front - 0.081, Y, 0.97], [-1.58, 0.86, 0.79], 0.42, 0.36, 0.66)
		case 'spring':
			return set([front - 0.055, 0.449, 0.888], [0.74, 0.35, 1.38], 1.12, 1.054, 1.8)
		case 'layers': {
			const raised = systemProgress('body', t)
			return set(
				[0.07 + 0.27 * raised, 0.64 + 1.49 * raised, 0],
				tall ? [1.36 - 0.22 * t, 0.685 - 0.418 * t, 0.958] : [1.19 - 0.14 * t, 0.37 - 0.111 * t, 1.36],
				tall ? 4.78 + 1.65 * raised : 5.08 + 1.32 * raised,
				2.79 + 2.68 * raised,
				5.95,
				tall || clean ? 0.5 : side ? 0.605 : 0.556,
				clean ? 0.5 : tall ? (height <= 630 ? 0.384 : 0.435) : side ? 0.392 : 0.391,
			)
		}
		case 'workshop':
			switch (selected) {
				case 'powertrain':
					return set(
						[1.56, 0.455 + 0.16 * t + 0.27 * T.MathUtils.smoothstep(t, 0.04, 0.7), 0],
						[0.56, 0.42, 1.22],
						0.91 + 0.73 * t,
						0.82 + 1.17 * t,
						1.57,
						cx,
						clean ? 0.5 : 0.416,
					)
				case 'drivetrain':
					return set([0.81, 0.305, 0], [0.58, 0.58, 1.3], 1.3, 0.68, 1.52)
				case 'steering':
					return set([1.05, 0.52 + 0.09 * t, 0], [1.42, 0.85, 0.64], 3.18, 1.62, 3.34)
				case 'chassis':
					return set(
						[0, 0.48, 0],
						tall ? [1.31, 1.39, 0.19] : [0.84, 0.82, 1.19],
						4.96 + 1.26 * t,
						3.55 + 1.58 * t,
						5.2,
						cx,
						clean ? 0.5 : 0.394,
					)
				case 'electrical':
					return set([0, 0.55, 0], [0.81, 1.04, 1.33], 5.64, 3.66, 5.4, clean || tall ? 0.5 : 0.593, clean ? 0.5 : 0.407)
				case 'body':
					return set([.182, .696 + t * 1.53, 0], [1.03, .52, 1.28], 5.39 + .58 * t, 3.08 + 1.51 * t, 5.8, cx, clean ? 0.5 : 0.41)
				default:
					return set([front, 0.37, 1.1], [-0.62, 0.33, 1.16], 1.29, 0.65, 1.1)
			}
	}
}

/** An arc between two positions in the same vehicle, with a log-distance
 * dolly. Linear interpolation of camera XYZ can run through the crankcase.
 * The smoothstep ends have zero velocity and acceleration. */
export function travel(a: Lens, b: Lens, progress: number): Lens {
	const t = T.MathUtils.clamp(progress, 0, 1),
		s = t * t * t * (10 + t * (6 * t - 15))
	const first = new T.Spherical().setFromVector3(a.offset),
		last = new T.Spherical().setFromVector3(b.offset)
	const arc = Math.atan2(Math.sin(last.theta - first.theta), Math.cos(last.theta - first.theta))
	const lift = Math.sin(Math.PI * s) * Math.min(0.18, a.target.distanceTo(b.target) * 0.16)
	// For close-up to close-up moves, make room to see the connecting
	// component. The radius rejoins both endpoint velocities smoothly.
	const base = Math.exp(T.MathUtils.lerp(Math.log(first.radius), Math.log(last.radius), s))
	// Aim and lens distance must change together. With a linear aim a turn
	// centre several metres from the front wheel can keep a small caliper
	// outside the narrow portrait frustum until the very end of the move.
	const ratio = Math.log(last.radius / first.radius)
	const pan = Math.abs(ratio) < 1e-6 ? s : Math.expm1(ratio * s) / Math.expm1(ratio)
	const clearance = a.target.distanceTo(b.target) * Math.sin(Math.PI * s) * 0.87
	const offset = new T.Vector3().setFromSphericalCoords(
		Math.hypot(base, clearance) * (1 + lift * 0.75),
		Math.max(0.01, T.MathUtils.lerp(first.phi, last.phi, s) - lift),
		first.theta + s * arc,
	)
	return {
		target: a.target.clone().lerp(b.target, pan),
		offset,
		cx: T.MathUtils.lerp(a.cx, b.cx, s),
		cy: T.MathUtils.lerp(a.cy, b.cy, s),
	}
}

/**
 * MomentCard places a centre crop in the top 68% of a 1080 × 1350 image.
 * Use the audience's actual pose and angle, then compose with a second
 * camera. A wider desktop view would otherwise clip the front of the car.
 * The bottom fade needs a little additional room below the subject.
 */
export function momentCamera(source: T.PerspectiveCamera, req: CameraRequest, focused = false) {
	const { width, height } = req
	const cardWidth = 1080,
		cardHeight = 918
	const cardRatio = cardWidth / cardHeight
	const cropHeight = Math.min(1, width / height / cardRatio)
	const cropWidth = Math.min(1, (cardRatio * height) / width)
	const live = planCamera(req)
	const portrait = planCamera({ ...req, width: cardWidth, height: cardHeight, window: undefined, clean: true })
	// Parts already use a measured silhouette. Give those views a margin
	// within both dimensions of the remaining crop.
	const k = focused
		? Math.min(cropWidth / (width > height ? 0.71 : 0.94), cropHeight / (req.window?.fraction ?? 0.69)) * 0.91
		: ((cropHeight * live.offset.length()) / portrait.offset.length()) * 0.9
	const cy = 0.5 - 0.052 * cropHeight
	const copy = source.clone()
	copy.setViewOffset(width * k, height * k, width * (k * 0.5 - 0.5), height * (k * 0.5 - cy), width, height)
	return copy
}
