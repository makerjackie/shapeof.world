import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import { FORCE } from './force'
import { VEHICLE_SPEC as S } from './vehicle-spec'

const x = S.engine.cylinder1X + 0.016
const axis = new T.Vector3(x, S.engine.crankY, 0)
const RADIUS = 0.112
const SWEEP = Math.PI * 0.74
/** Fingers are wide: anything from the pin to just outside the ring takes hold of the crank. */
const REACH = 0.165

/** A ring around the cut face of the crank. Take hold anywhere on it and the engine follows the hand,
 * tooth for tooth. The slider in the deck turns the same angle for anyone without a pointer. */
export function CrankHandle({ angleRef, turn }: { angleRef: RefObject<number>; turn: (degrees: number) => void }) {
	const { gl, camera, invalidate } = useThree()
	const knob = useRef<T.Group>(null)
	const grip = useRef<T.Mesh>(null)
	const held = useRef(false)
	const latest = useRef(turn)
	useLayoutEffect(() => {
		latest.current = turn
	}, [turn])
	const parts = useMemo(() => {
		// Two open arcs that end in arrow heads: this thing turns, and it turns this way.
		const arc = new T.TorusGeometry(RADIUS, 0.0028, 12, 72, SWEEP)
		const head = new T.ConeGeometry(0.0105, 0.024, 24)
		const grip = new T.CylinderGeometry(0.0155, 0.0155, 0.02, 40)
		const red = new T.MeshStandardMaterial({ color: FORCE, metalness: 0.1, roughness: 0.42 })
		return { arc, head, grip, red }
	}, [])
	useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts])
	useEffect(() => {
		const host = gl.domElement.closest<HTMLElement>('.ct-canvas') ?? gl.domElement
		const ray = new T.Raycaster(),
			plane = new T.Plane(new T.Vector3(1, 0, 0), -x),
			at = new T.Vector3()
		const point = (event: PointerEvent) => {
			const box = gl.domElement.getBoundingClientRect()
			ray.setFromCamera(new T.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera)
			return ray.ray.intersectPlane(plane, at)
		}
		let id = -1,
			last = 0
		const grab = (event: PointerEvent) => {
			if (event.button || id !== -1 || !point(event)) return
			if (at.distanceTo(axis) > REACH) return
			// The camera listens further in. This press belongs to the crank.
			event.stopPropagation()
			event.preventDefault()
			id = event.pointerId
			last = Math.atan2(at.z - axis.z, at.y - axis.y)
			held.current = true
			host.style.cursor = gl.domElement.style.cursor = 'grabbing'
		}
		const move = (event: PointerEvent) => {
			if (event.pointerId !== id || !point(event)) return
			event.stopPropagation()
			const now = Math.atan2(at.z - axis.z, at.y - axis.y)
			const step = Math.atan2(Math.sin(now - last), Math.cos(now - last))
			last = now
			if (step) latest.current((((angleRef.current + (step * 180) / Math.PI) % 720) + 720) % 720)
			invalidate()
		}
		const drop = (event: PointerEvent) => {
			if (event.pointerId !== id) return
			id = -1
			held.current = false
			host.style.cursor = gl.domElement.style.cursor = ''
		}
		host.addEventListener('pointerdown', grab, true)
		window.addEventListener('pointermove', move, true)
		window.addEventListener('pointerup', drop, true)
		window.addEventListener('pointercancel', drop, true)
		return () => {
			host.style.cursor = gl.domElement.style.cursor = ''
			host.removeEventListener('pointerdown', grab, true)
			window.removeEventListener('pointermove', move, true)
			window.removeEventListener('pointerup', drop, true)
			window.removeEventListener('pointercancel', drop, true)
		}
	}, [gl, camera, invalidate, angleRef])
	useFrame((_, delta) => {
		if (!knob.current || !grip.current) return
		knob.current.rotation.x = (angleRef.current * Math.PI) / 180
		// Enlarge the grip under the fingertip without changing its orbit.
		const size = T.MathUtils.damp(grip.current.scale.x, held.current ? 1.18 : 1, 14, Math.min(delta, 0.06))
		grip.current.scale.setScalar(size)
	})
	return (
		<group position={axis} name="crank-handle">
			<group ref={knob}>
				{[0, Math.PI].map((start) => (
					<group key={start} rotation-x={start}>
						{/* The torus lies in the plane of the cut, seen from the nose of the car. */}
						<mesh geometry={parts.arc} material={parts.red} rotation={[0, Math.PI / 2, 0]} />
						<mesh geometry={parts.head} material={parts.red} position={[0, Math.sin(SWEEP) * RADIUS, -Math.cos(SWEEP) * RADIUS]} rotation-x={SWEEP} />
					</group>
				))}
				<mesh ref={grip} geometry={parts.grip} material={parts.red} position={[0.004, RADIUS, 0]} rotation-z={Math.PI / 2} />
			</group>
		</group>
	)
}
