import { useOwnedResource } from './resource-lifetime'
import { useMemo, type RefObject } from 'react'
import * as T from 'three'
import { StudioShadows } from './StudioShadows'
import { STUDIO_SPEC as G } from './vehicle-spec'

/** A roll of warm grey paper. The far floor resolves exactly to the page and clear colour, so the
 * sweep has no horizon and the canvas has no edge. */
export const STAGE = {
	background: '#cbc5bc',
	floor: '#e9e4dc',
	/** Full light within this radius of the car; beyond it the paper falls off into the background. */
	lit: 1.1,
	fade: 9,
} as const

/** Unlit paper: a pool of light under the subject. Vertex colours are linear. */
export function createStageFloor() {
	const rings = new T.RingGeometry(0.001, STAGE.fade + 12, 128, 160)
	const positions = rings.getAttribute('position')
	const colors = new Float32Array(positions.count * 3)
	const floor = new T.Color(STAGE.floor),
		background = new T.Color(STAGE.background),
		color = new T.Color()
	for (let i = 0; i < positions.count; i++) {
		const r = Math.hypot(positions.getX(i), positions.getY(i))
		color.copy(floor).lerp(background, T.MathUtils.smootherstep(r, STAGE.lit, STAGE.fade))
		color.toArray(colors, i * 3)
	}
	rings.setAttribute('color', new T.BufferAttribute(colors, 3))
	return rings
}

/** Paper and one soft contact shadow. The shadow is captured again only when the view changes. */
export function Studio({
	contact,
	mobile,
	shadowMoving,
	shadowPose,
	revision,
}: {
	mobile: boolean
	contact: number
	shadowMoving: () => boolean
	shadowPose: RefObject<number>
	revision: string
}) {
	const floor = useMemo(createStageFloor, [])
	useOwnedResource(floor)
	return (
		<>
			{/* Studio surfaces live on layer 2: the main camera sees them; shadow capture and picking do not. */}
			<mesh geometry={floor} rotation-x={-Math.PI / 2} position-y={G.floorY} onUpdate={(mesh) => mesh.layers.set(2)}>
				<meshBasicMaterial vertexColors toneMapped={false} depthWrite dithering />
			</mesh>
			{contact > 0 && <StudioShadows mobile={mobile} moving={shadowMoving} revision={revision} pose={shadowPose} strength={contact} />}
		</>
	)
}
