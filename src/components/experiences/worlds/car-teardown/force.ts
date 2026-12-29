import * as T from 'three'
import { VEHICLE_SPEC as S, STEERING_GEOMETRY as DG } from './vehicle-spec'

/**
 * One colour means one thing in this world: red metal is carrying the push of the burning gas.
 * Everything else keeps its own finish. The same red is the paint of the car and the accent of the page.
 */
export const FORCE = '#cf2f0e'
/** Coasting downhill the wheels turn the engine. The same parts, the other way round, in slate blue. */
export const DRIVEN = '#2f6088'

/** Places to stop on the way from the piston to the road, in the order the push passes through them. */
export const stations = ['piston', 'rod', 'crank', 'gearbox', 'propshaft', 'final', 'halfshaft', 'wheel'] as const
export type Station = (typeof stations)[number]
/** The slider runs 0…8. Each whole number is a station and 8 is the whole line seen at once. */
export const WALK_END = stations.length

const rear = S.dimensions.rearAxleX
/** Distance along the way, in metres. Moving parts light as one piece; long shafts fill as the push
 * travels down them. X runs from the nose to the tail, then the way turns outward along Z. */
const along = (x: number) => 0.4 + (S.engine.cylinder1X + 0.02 - x)
const axleStart = along(rear)
export const REACH = {
	piston: 0,
	rod: 0.18,
	/** Front of the crank to the wheel rims, all on one ruler. */
	line: along,
	axle: (z: number) => axleStart + Math.abs(z),
	hub: axleStart + S.wheels.rearTrack / 2 - 0.06,
} as const

/** How far the red has reached when the slider stands at each station. The next part is still bare. */
const front: readonly number[] = [
	0.12,
	0.36,
	along(1.3),
	along(S.transmission.outputX + 0.02),
	along(S.transmission.driveshaftEndX + 0.07),
	axleStart + DG.carrierLength / 2 + 0.03,
	REACH.hub - 0.03,
	REACH.hub + 0.62,
	REACH.hub + 0.7,
]
export function forceFront(walk: number) {
	const w = Math.min(WALK_END, Math.max(0, walk))
	const i = Math.min(front.length - 2, Math.floor(w))
	return front[i] + (front[i + 1] - front[i]) * (w - i)
}
export const stationAt = (walk: number) => (walk > WALK_END - 0.5 ? undefined : stations[Math.min(stations.length - 1, Math.max(0, Math.round(walk)))])

/** Shared by every load-bearing material on the page. Outside the walk the red is everywhere at once. */
export const forceUniforms = {
	uForceFront: { value: 99 },
	uForceColor: { value: new T.Color(FORCE) },
}

type Reach = {
	/** Whole-part reach, or the reach at the world origin when an axis is given. */
	base: number
	/** World direction in which the push travels through the part. */
	axis?: readonly [number, number, number]
	/** Add |z|: a half shaft carries the push outward on both sides. */
	outward?: boolean
	/** Metres over which the red fades in at the front. */
	soft?: number
	/** Distance from this wheel centre (x, y) instead of along an axis. */
	hub?: readonly [number, number]
}

// Materials with the same reach can be batched. Their loads remain per instance.
export const forceReach = new WeakMap<T.MeshStandardMaterial, Reach>()

/** Teach a standard material to turn red once the push arrives. Returns the 0…1 load of this part. */
export function carryForce(material: T.MeshStandardMaterial, { base, axis = [0, 0, 0], outward = false, soft = 0.05, hub }: Reach) {
	if (material.onBeforeCompile === T.Material.prototype.onBeforeCompile) forceReach.set(material, { base, axis, outward, soft, hub })
	const load = { value: 1 }
	const uniforms = {
		uForceLoad: load,
		uForceAxis: { value: new T.Vector4(...axis, base) },
		uForceShape: { value: new T.Vector4(Number(outward), soft, hub ? hub[0] : 0, hub ? hub[1] : 0) },
		uForceHub: { value: Number(!!hub) },
	}
	const before = material.onBeforeCompile.bind(material)
	const key = material.customProgramCacheKey.bind(material)()
	material.onBeforeCompile = (shader, renderer) => {
		before(shader, renderer)
		Object.assign(shader.uniforms, forceUniforms, uniforms)
		shader.vertexShader =
			'varying vec3 vForceAt;\nvarying float vForceLoad;\nuniform float uForceLoad;\n' +
			shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
			#ifdef USE_BATCHING_COLOR
				vForceLoad = vColor.a;
				vColor.a = 1.;
			#else
				vForceLoad = uForceLoad;
			#endif
			#ifdef USE_BATCHING
				vForceAt = (modelMatrix * batchingMatrix * vec4(transformed, 1.)).xyz;
			#else
				vForceAt = (modelMatrix * vec4(transformed, 1.)).xyz;
			#endif`)
		shader.fragmentShader =
			'varying vec3 vForceAt;\nvarying float vForceLoad;\nuniform float uForceFront, uForceHub;\nuniform vec3 uForceColor;\nuniform vec4 uForceAxis, uForceShape;\n' +
			shader.fragmentShader.replace(
				'#include <metalnessmap_fragment>',
				`#include <metalnessmap_fragment>
				float forceAt = dot(vForceAt, uForceAxis.xyz) + uForceAxis.w + uForceShape.x * abs(vForceAt.z);
				forceAt += uForceHub * length(vForceAt.xy - uForceShape.zw);
				float forceLit = (1. - smoothstep(uForceFront - uForceShape.y, uForceFront, forceAt)) * vForceLoad;
				diffuseColor.rgb = mix(diffuseColor.rgb, uForceColor, forceLit * .96);
				metalnessFactor = mix(metalnessFactor, .46, forceLit);
				roughnessFactor = mix(roughnessFactor, .31, forceLit);
				totalEmissiveRadiance += uForceColor * (forceLit * .10 + 3.2 * forceLit * (1. - forceLit) * step(uForceFront, 50.));`,
			)
	}
	material.customProgramCacheKey = () => key + '|force'
	material.needsUpdate = true
	material.userData.forceLoad = load
	return load
}
