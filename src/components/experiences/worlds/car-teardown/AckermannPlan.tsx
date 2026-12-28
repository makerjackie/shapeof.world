import { useOwnedResource } from './resource-lifetime'
import { useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { STEERING_WHEELS, wheelPosition, type SteeringState } from './steering-model'
import { STEERING_GEOMETRY as G } from './vehicle-spec'

const amber = new T.Color('#d63a17')
const blue = new T.Color('#2f6088')
const silver = new T.Color('#8d857a')
const chalk = new T.Color('#2a2521')
type Point = [x: number, z: number]
const y = G.constructionY

/** The road plane carries all four circular tracks and the wheel axes.
 * Native GL lines are a single device pixel. A ribbon has a physical width
 * and remains readable on high-density displays and when orbiting. */
function draft() {
	const capacity = 6400
	const geometry = new T.BufferGeometry()
	const coord = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
	const color = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
	geometry.setAttribute('position', coord)
	geometry.setAttribute('color', color)
	let i = 0
	const mark = ([x, z]: Point, h: number, ink: T.Color) => {
		coord.setXYZ(i, x, h, z)
		color.setXYZ(i++, ink.r, ink.g, ink.b)
	}
	const line = (a: Point, b: Point, ink: T.Color, w: number, h: number = y) => {
		const dx = b[0] - a[0],
			dz = b[1] - a[1]
		const d = Math.hypot(dx, dz)
		if (d < 0.00001) return
		const u = (-0.5 * w * dz) / d,
			v = (0.5 * w * dx) / d
		const p: Point = [a[0] + u, a[1] + v],
			q: Point = [b[0] - u, b[1] - v]
		mark(p, h, ink)
		mark([b[0] + u, b[1] + v], h, ink)
		mark(q, h, ink)
		mark(q, h, ink)
		mark([a[0] - u, a[1] - v], h, ink)
		mark(p, h, ink)
	}
	const arc = (x: number, z: number, r: number, start: number, end: number, ink: T.Color, w: number, n = 60, h: number = y) => {
		const at = (a: number): Point => [x + r * Math.cos(a), z + r * Math.sin(a)]
		let p = at(start)
		for (let j = 1; j <= n; j++) {
			const q = at(start + ((end - start) * j) / n)
			line(p, q, ink, w, h)
			p = q
		}
	}
	const paint = (s: SteeringState) => {
		i = 0
		const turn = s.turnCenter && s.radius <= G.constructionMaxRadius
		for (const id of STEERING_WHEELS) {
			const [x, , z] = wheelPosition(id)
			const left = id.endsWith('Left'),
				front = id.startsWith('front')
			const steer = front ? (left ? s.leftAngle : s.rightAngle) : 0
			const ink = left ? blue : amber
			const dx = Math.cos(steer),
				dz = -Math.sin(steer)
			const at = (d: number, o = 0): Point => [x + dx * d - dz * o, z + dz * d + dx * o]
			// The witness stripes point along the tangent to each path.
			const top = 0.8
			line(at(-0.314), at(0.29), ink, 0.034, top)
			line(at(0.29), at(0.151, 0.075), ink, 0.036, top)
			line(at(0.29), at(0.151, -0.075), ink, 0.036, top)
			if (front && Math.abs(steer) > 0.004) {
				arc(x, z, 0.445, 0, -steer, ink, 0.027, 22, top)
				line([x + 0.355, z], [x + 0.511, z], silver, 0.017, top)
				line(at(0.355), at(0.511), ink, 0.023, top)
			}
			if (turn && s.turnCenter) {
				const [cx, , cz] = s.turnCenter
				const r = s.wheelRadii[id]
				const alpha = Math.atan2(z - cz, x - cx)
				const span = G.constructionArcLength / (2 * r)
				arc(cx, cz, r, alpha - span, alpha + span, ink, 0.017)
				// The rear axes coincide. Draw the longer one just once.
				if (front || s.sign > 0 !== left) {
					const ray = (d: number): Point => [x + ((cx - x) * d) / r, z + ((cz - z) * d) / r]
					const end = Math.min(9, r - 0.125)
					for (let t = 0.18; t < end; t += 0.148) line(ray(t), ray(Math.min(end, t + 0.09)), silver, 0.016, y + 0.014)
				}
			} else line(at(-1.78), at(1.78), ink, 0.016)
		}
		if (turn && s.turnCenter) {
			const [x, , z] = s.turnCenter
			arc(x, z, 0.112, 0, Math.PI * 2, chalk, 0.023)
			line([x - 0.057, z], [x + 0.057, z], chalk, 0.018)
			line([x, z - 0.057], [x, z + 0.057], chalk, 0.018)
		}
		coord.needsUpdate = color.needsUpdate = true
		geometry.setDrawRange(0, i)
	}
	return { geometry, paint }
}

export function AckermannPlan({ stateRef }: { stateRef: RefObject<SteeringState> }) {
	const sheet = useMemo(draft, [])
	const last = useRef(NaN)
	useFrame(() => {
		const s = stateRef.current
		if (s.wheelAngle === last.current) return
		last.current = s.wheelAngle
		sheet.paint(s)
	})
	useOwnedResource(sheet.geometry)
	return (
		<mesh name="wheel-paths" geometry={sheet.geometry} frustumCulled={false} renderOrder={2}>
			<meshBasicMaterial vertexColors toneMapped={false} transparent opacity={0.96} depthWrite={false} side={T.DoubleSide} />
		</mesh>
	)
}
