import { TRANSMISSION_GEOMETRY as G } from './vehicle-spec'

/** Push-type diaphragm clutch. The spring pivots between its inner fingers
 * and outer rim. Separation and disc centring are enlarged for inspection. */
export function clutchPose(engagement: number) {
	const release = (1 - Math.max(0, Math.min(1, engagement))) * G.clutchReleaseTravel
	const plate = G.clutchDiscX - (G.clutchThickness + G.pressurePlateThickness) / 2 - release
	const back = plate - G.pressurePlateThickness / 2
	const inner = G.clutchDiscX - G.clutchThickness / 2 - G.pressurePlateThickness - 0.02 + release
	return {
		plate,
		disc: G.clutchDiscX - release / 2,
		bearing: inner - G.bearingWidth / 2,
		fingerInner: inner,
		fingerOuter: back,
		pivot: (inner + back) / 2,
	}
}
