import { useOwnedGroup } from './resource-lifetime'
import * as T from 'three'
import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from './animation'
import { mergeOwned, radialGeometry } from './repeated-geometry'
import { createAnnulus, LAYSHAFT_Y } from './transmission-geometry'
import { TRANSMISSION_GEOMETRY as G, VEHICLE_SPEC as S } from './vehicle-spec'
import type { TransmissionState } from './transmission-model'

const TAU = Math.PI * 2

function plate(shape: T.Shape, thickness: number) {
	return new T.ExtrudeGeometry(shape, {
		depth: thickness - 0.00056,
		curveSegments: 32,
		bevelEnabled: true,
		bevelThickness: 0.00028,
		bevelSize: 0.00022,
		bevelSegments: 1,
	})
		.translate(0, 0, -(thickness - 0.00056) / 2)
		.rotateY(Math.PI / 2)
}

function arc(start: number, end: number, inner: number, outer: number, width: number) {
	const path = new T.Shape()
	path.absarc(0, 0, outer, start, end, false)
	path.absarc(0, 0, inner, end, start, true)
	path.closePath()
	return plate(path, width)
}

function makeFork() {
	const y = G.forkRailY,
		z = G.forkRailZ
	const a = 0.087 * Math.PI,
		r = G.sleeveRadius
	const yoke = arc(-a, Math.PI + a, r + 0.0028, r + 0.0069, 0.0072)
	const pad = arc(-a, a, r + 0.00043, r + 0.00272, 0.01065)
	const shoes = mergeOwned([pad, pad.clone().rotateY(Math.PI)])
	// In the plate's local XY plane horizontal points toward -Z.
	const throat = new T.Shape()
	throat.moveTo(0.004, 0.0219)
	throat.lineTo(0.003, 0.026)
	throat.bezierCurveTo(-0.002, 0.032, -z + 0.008, y + 0.001, -z + 0.004, y + 0.0028)
	throat.lineTo(-z + 0.004, y - 0.0033)
	throat.lineTo(-0.011, 0.024)
	throat.lineTo(-0.009, 0.0205)
	throat.closePath()
	const bridge = mergeOwned([yoke, plate(throat, 0.0071)])
	const guide = createAnnulus(0.0054, G.forkRailRadius + 0.00018, 0.0155).translate(0, y, z)
	const bush = createAnnulus(0.0039, G.forkRailRadius + 0.00008, 0.0164).translate(0, y, z)
	const ribs = mergeOwned(
		[-1, 1].map((sign) => new T.CylinderGeometry(0.0013, 0.0013, 0.0078, 6).rotateZ(Math.PI / 2).translate(0, 0.0012, sign * (r + 0.0047))),
	)
	return { bridge, shoes, guide, bush, ribs }
}

function useParts<Kit extends Record<string, T.BufferGeometry>>(make: () => Kit) {
	const geometry = useMemo(make, [make])
	useOwnedGroup(geometry)
	return geometry
}

/** Only the bronze shoes reach down between the rotating sleeve shoulders.
 * The yoke and its rail bush slide axially without following shaft spin. */
export function SelectorFork() {
	const g = useParts(makeFork)
	return (
		<>
			<mesh geometry={g.bridge}>
				<meshStandardMaterial color="#748da3" metalness={0.75} roughness={0.31} />
			</mesh>
			<mesh geometry={g.shoes}>
				<meshStandardMaterial color="#ba8453" metalness={0.74} roughness={0.3} />
			</mesh>
			<mesh geometry={g.guide}>
				<meshStandardMaterial color="#708497" metalness={0.78} roughness={0.31} />
			</mesh>
			<mesh geometry={g.bush}>
				<meshStandardMaterial color="#ba8756" metalness={0.82} roughness={0.25} />
			</mesh>
			<mesh geometry={g.ribs}>
				<meshStandardMaterial color="#283748" metalness={0.72} roughness={0.32} />
			</mesh>
		</>
	)
}

const pitch = (G.shaftRadius + G.bearingRadius) * 0.5
const ball = 0.0018,
	count = 11
// Pure rolling with a fixed outer race, zero contact angle.
const cageRatio = 0.5 * (1 - ball / pitch)
function makeBearing() {
	const races = mergeOwned([
		createAnnulus(pitch - ball, G.shaftRadius, G.bearingWidth),
		createAnnulus(G.bearingRadius, pitch + ball, G.bearingWidth),
	])
	const balls = radialGeometry(new T.SphereGeometry(ball, 12, 8), count, pitch, 'x')
	const cage = mergeOwned([
		...[-1, 1].map((sign) => createAnnulus(pitch + 0.00081, pitch - 0.00081, 0.00034).translate(sign * 0.00208, 0, 0)),
		radialGeometry(new T.CylinderGeometry(0.00038, 0.00038, 0.0042, 6).rotateZ(Math.PI / 2), count, pitch, 'x').rotateX(TAU / (count * 2)),
	])
	return { races, balls, cage }
}
const bearings = [
	['input', G.layshaftFrontX, S.transmission.axisY, 'inputAngle'],
	['output', G.caseRearX, S.transmission.axisY, 'outputAngle'],
	['layshaft-front', G.layshaftFrontX, LAYSHAFT_Y, 'layshaftAngle'],
	['layshaft-rear', G.layshaftRearX, LAYSHAFT_Y, 'layshaftAngle'],
] as const

export function ShaftBearings({ stateRef }: { stateRef: RefObject<TransmissionState> }) {
	const parts = useParts(makeBearing)
	const carriers = useRef<(T.Group | null)[]>([])
	useFrame(() => {
		for (let i = 0; i < bearings.length; i++) {
			const carrier = carriers.current[i]
			if (carrier) carrier.rotation.x = stateRef.current[bearings[i][3]] * cageRatio
		}
	})
	return (
		<>
			{bearings.map(([name, x, y], i) => (
				<group key={name} position={[x, y, 0]} userData={{ partId: 'gearbox-bearing-' + name }}>
					<mesh geometry={parts.races}>
						<meshStandardMaterial color="#8f9daa" metalness={0.84} roughness={0.31} />
					</mesh>
					<group
						ref={(el) => {
							carriers.current[i] = el
						}}
					>
						<mesh geometry={parts.balls}>
							<meshStandardMaterial color="#c9d3dc" metalness={0.94} roughness={0.18} />
						</mesh>
						<mesh geometry={parts.cage}>
							<meshStandardMaterial color="#b38f5b" metalness={0.78} roughness={0.28} />
						</mesh>
					</group>
				</group>
			))}
		</>
	)
}
