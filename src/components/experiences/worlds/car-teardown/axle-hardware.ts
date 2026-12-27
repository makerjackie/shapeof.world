import { STEERING_GEOMETRY as G, TRANSMISSION_GEOMETRY as T, VEHICLE_SPEC as S } from './vehicle-spec'

function boreEnd(radius: number, mate: number, width: number, bore: number) {
	const ratio = 1 - width / Math.hypot(radius, mate)
	return { start: mate * ratio, end: mate, neck: bore * ratio, shoulder: bore }
}
const D = S.transmission.differential,
	F = S.transmission.finalDrive

/** Both the root shaft and the conical bore taper towards the same apex.
 * Return the axial sections in metres, in [radius, station] order. */
export function driveEnds() {
	const side = boreEnd((G.bevelModule * D.sideTeeth) / 2, (G.bevelModule * D.planetTeeth) / 2, G.bevelFaceWidth, G.sideGearBore)
	const pinion = boreEnd(
		(T.finalDriveModule * F.driver) / 2,
		(T.finalDriveModule * F.driven) / 2,
		T.finalDriveFaceWidth,
		G.halfshaftRadius * 0.6,
	)
	const z = G.carrierLength / 2,
		x = Math.max(G.axleHousingRadius, S.transmission.driveshaftEndX - S.transmission.differentialX)
	const axle: [number, number][] = [
		[0, side.start],
		[side.neck, side.start],
		[side.shoulder, side.end],
		[0.0165, side.end],
		[0.0165, side.end + 0.0016],
		[0.0155, side.end + 0.0026],
		[0.011, side.end + 0.003],
		[0.011, z - 0.003],
		[0.012, z - 0.0023],
		[0.012, z],
		[0, z],
	]
	const input: [number, number][] = [
		[0, pinion.start],
		[pinion.neck, pinion.start],
		[pinion.shoulder, pinion.end],
		[0.012, pinion.end],
		[0.013, pinion.end + 0.001],
		[0.013, x - 0.011],
		[0.017, x - 0.01],
		[0.017, x - 0.006],
		[0.0152, x - 0.006],
		[0.0152, x - 0.0045],
		[0.017, x - 0.0045],
		[0.017, x],
		[0, x],
	]
	return { axle, input }
}
