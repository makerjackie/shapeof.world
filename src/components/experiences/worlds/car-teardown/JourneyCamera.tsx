import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import * as T from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { assemblyFrame, explodedAssemblyBounds, explodedAssemblyPoints } from './assembly-framing'
import { momentCamera, planCamera, posterLens, travel, type CameraRequest, type Lens } from './camera-plan'
import { resolveHit } from './part-hit'
import { inspectionLens } from './cabin-view'
import type { SceneProps } from './Scene'

const buttons = {
	left: CameraControlsImpl.ACTION.ROTATE,
	middle: CameraControlsImpl.ACTION.DOLLY,
	right: CameraControlsImpl.ACTION.TRUCK,
	wheel: CameraControlsImpl.ACTION.DOLLY,
}
type Room = { cy: number; fraction: number }
type Flight = {
	shot: number
	key: string
	from: Lens
	at: Lens
	time: number
	duration: number
	fitted?: Lens
	assemblyKey?: string
	focus?: { at: number; goal: Lens }
	frames: number
	lastChange: string
}

/** A single perspective camera stays in vehicle coordinates throughout the tour.
 * Controls take ownership on the first gesture, even in the middle of a cut. */
export function JourneyCamera(p: SceneProps & { phase: RefObject<number>; rebase?: [number, number, number] }) {
	const controls = useRef<CameraControls>(null)
	const flight = useRef<Flight | null>(null)
	const { size, scene, gl, camera: liveCamera } = useThree()
	const [clean, setClean] = useState(false)
	useEffect(() => {
		const root = gl.domElement.closest('.experience-page')
		if (!root) return
		const update = () => setClean(root.getAttribute('data-overlays-hidden') === 'true')
		const obs = new MutationObserver(update)
		obs.observe(root, { attributes: true, attributeFilter: ['data-overlays-hidden'] })
		update()
		return () => obs.disconnect()
	}, [gl])
	const { width, height } = size
	// Read actual title/card heights. English line breaks, large text and a
	// two-row shifter all change the space available on a short phone.
	const [room, setRoom] = useState<Room>()
	const shownRoom = useRef<Room | undefined>(undefined)
	useLayoutEffect(() => {
		const host = gl.domElement.closest<HTMLElement>('.ct-world')
		if (!host || height < width || clean || p.captureMode) {
			setRoom(undefined)
			return
		}
		const top = host.querySelector<HTMLElement>('.wk-card, .wk-title')
		const bottom = Array.from(host.querySelectorAll<HTMLElement>('.ct-systems, .ct-pickers, .ct-deck'))
		const measure = () => {
			const first = top ? top.offsetTop + top.offsetHeight + 5 : height * 0.18
			const last = Math.min(height, ...bottom.filter((el) => el.offsetHeight).map((el) => el.offsetTop)) - 7
			const cy = T.MathUtils.clamp((first + last) / (2 * height), 0.32, 0.65)
			const fraction = T.MathUtils.clamp((last - first) / height, 0.2, 0.62)
			setRoom((old) => (old?.cy === cy && old.fraction === fraction ? old : { cy, fraction }))
		}
		const observer = new ResizeObserver(measure)
		if (top) observer.observe(top)
		bottom.forEach((el) => observer.observe(el))
		measure()
		return () => observer.disconnect()
	}, [gl, clean, width, height, p.place, p.captureMode, p.selectedPart, p.assembly, p.selected, p.descentView])
	const request: CameraRequest = {
		place: p.place,
		descentView: p.descentView,
		width,
		height,
		selected: p.selected,
		alternate: p.alternate,
		gear: p.gear,
		separation: p.place === 'workshop' ? p.partsExplode : p.explode,
		wheel: p.place === 'turn' ? p.mechanisms.wheelAngle : 0,
		walk: p.walk,
		clean: clean || p.captureMode,
		window: room,
	}
	const currentPlan = useRef(request)
	currentPlan.current = request
	useLayoutEffect(() => {
		const capture = p.captureRef
		if (!capture || !(liveCamera instanceof T.PerspectiveCamera)) return
		capture.current = () => {
			if (gl.getContext().isContextLost()) return null
			const framed = momentCamera(liveCamera, currentPlan.current, !!(flight.current?.focus || flight.current?.fitted))
			try {
				gl.render(scene, framed)
				return gl.domElement.toDataURL('image/jpeg', 0.92)
			} finally {
				// Avoid presenting the card lens for a frame behind the modal.
				gl.render(scene, liveCamera)
			}
		}
		return () => {
			capture.current = null
		}
	}, [gl, scene, liveCamera, p.captureRef])
	// The same catalogue id can occur on either side of the car. Keep
	// the representative anchor for a menu selection separate from the
	// actual point the visitor touched. Project after controls and motion.
	const touched = useRef(new T.Vector3())
	useFrame(({ camera }) => {
		if (!p.partHit || p.place !== 'workshop') return
		const a = (p.partAnchorsRef.current['@hit'] ??= { x: 0, y: 0, visible: false })
		const v = resolveHit(p.partHit, touched.current)
		camera.updateMatrixWorld()
		v.project(camera)
		a.x = (1 + v.x) * width * 0.5
		a.y = (1 - v.y) * height * 0.5
		a.visible = v.z > -1 && v.z < 1
	}, 0.41)
	const followGear = p.place === 'gear' && p.alternate
	const key = [p.place, p.cue, followGear && p.gear, p.selected, p.assembly?.id, p.selectedPart, p.alternate, p.descentView, clean, width, height].join(
		'|',
	)
	const assemblyKey = p.place === 'workshop' && p.assembly ? [p.selected, p.assembly.id, width, height, clean].join('|') : undefined
	const grab = () => {
		if (p.interactionRef.current) return
		p.interactionRef.current = true
		p.onInteract()
	}
	useFrame(({ camera }, delta) => {
		const c = controls.current
		if (!c || !(camera instanceof T.PerspectiveCamera) || !width || !height) return
		let f = flight.current
		p.distanceRef.current = c.distance
		const cover = p.place === 'whole' && !p.captureMode && !p.reducedMotion && !p.explode
		const beforeHandoff = cover && p.spinFromRef.current === null
		const id = beforeHandoff ? key + '|poster' : key
		if (!f || f.key !== id) {
			// A gesture on the arriving car takes precedence over the opening dolly.
			if (f?.key === key + '|poster' && p.interactionRef.current) {
				f.key = id
				return
			}
			const target = c.getTarget(new T.Vector3(), false)
			const from = { target, offset: camera.position.clone().sub(target), cx: f?.at.cx ?? 0.5, cy: f?.at.cy ?? 0.5, crop: f?.at.crop }
			if (p.rebase && f && f.shot !== p.shot) from.target.add(new T.Vector3(...p.rebase))
			const snap = !f || beforeHandoff || p.captureMode || p.reducedMotion
			p.interactionRef.current = false
			// Travelling between two parts in the same assembly should never jump
			// to the car-sized establishing lens, even with motion disabled.
			const fitted = assemblyKey && f?.assemblyKey === assemblyKey ? f.fitted : undefined
			f = flight.current = {
				key: id,
				shot: p.shot,
				from,
				at: from,
				frames: 0,
				lastChange: '',
				time: 0,
				assemblyKey,
				fitted,
				duration: snap ? 0 : p.selectedPart ? 0.78 : followGear ? 0.65 : p.place === 'spark' ? (p.previous === 'layers' ? 1.95 : 1.52) : p.place === 'shaft' ? 1.85 : 1.32,
			}
		}
		if (p.interactionRef.current) {
			p.phase.current = 1
			return
		}
		f.frames++
		const { separation: sep, wheel } = request
		// A second line of words makes the stage a little shorter. Glide there, never jump.
		const old = shownRoom.current
		if (!room || !old || !f.duration) shownRoom.current = room
		else if (old.cy !== room.cy || old.fraction !== room.fraction) {
			const cy = T.MathUtils.damp(old.cy, room.cy, 7, Math.min(0.06, delta)),
				fraction = T.MathUtils.damp(old.fraction, room.fraction, 7, Math.min(0.06, delta))
			shownRoom.current = Math.abs(cy - room.cy) + Math.abs(fraction - room.fraction) < 0.0008 ? room : { cy, fraction }
		}
		const view = shownRoom.current
		const planned = { ...request, window: view, walk: p.walkRef.current }
		const stamp = [sep, wheel, view?.cy, view?.fraction, p.place === 'shaft' && p.walkRef.current].join('/')
		const fit = p.place === 'workshop' && p.assembly
		const pending = fit && !f.fitted && (f.frames < 150 || f.frames % 30 === 1)
		const part = p.selectedPart && p.place === 'workshop' ? p.selectedPart : ''
		// Late GLBs may arrive after hundreds of frames. A valid world point,
		// even one behind the current lens, can still be used to reframe.
		const anchor = part ? p.partAnchorsRef.current[part] : undefined
		const focusing = part && (!f.focus || f.focus.at !== sep) && (p.partHit || anchor?.world)
		if (!pending && !focusing && f.time >= f.duration && f.lastChange === stamp) return
		f.lastChange = stamp
		if (!isWorldPaused() && !document.hidden) f.time += Math.min(0.06, delta)
		p.phase.current = f.duration ? Math.min(1, f.time / f.duration) : 1
		let goal = beforeHandoff ? posterLens(width, height) : planCamera(planned)
		// Subassemblies can include many instanced teeth, vanes and bolt heads.
		// Sample their extracted silhouette once, after their matrices are live.
		if (fit && pending && f.frames > 3 && f.frames % 3 === 1) {
			const root = scene.getObjectByName('system-' + p.selected)
			if (root) {
				const box = explodedAssemblyBounds(root)
				if (!box.isEmpty() && Number.isFinite(box.min.x)) {
					const points = explodedAssemblyPoints(root)
					const frame = assemblyFrame(box, fit.view, width / height, camera.fov, width / height < 0.95, points.length ? points : undefined)
					const offset = frame.position.clone().sub(frame.center)
					if (height < 510 && width > height) offset.multiplyScalar(1.2)
					f.fitted = { ...goal, target: frame.center, offset }
					f.focus = undefined
				}
			}
		}
		if (f.fitted) {
			const factor = view ? Math.max(1, 0.392 / view.fraction) : 1
			goal = { ...f.fitted, cy: view?.cy ?? f.fitted.cy, offset: f.fitted.offset.clone().multiplyScalar(factor) }
		}
		// A selected part gets the unobstructed centre of the frame. Latch
		// the target once per separation, never chase a rotating vertex.
		// Fitting the assembly above can also invalidate the previous target.
		if (part && (!f.focus || f.focus.at !== sep)) {
			const world = p.partHit ? resolveHit(p.partHit, touched.current) : anchor?.world
			if (world && Number.isFinite(world.lengthSq())) {
				const radius = goal.offset.length()
				const span = anchor?.span ?? radius * 0.135
				const available = Math.min((width / height) * (room ? 0.85 : 0.56), room?.fraction ?? 0.56)
				const d = T.MathUtils.clamp(span / (0.65 * available), radius * 0.425, radius * 0.975)
				const detail = p.selected === 'body' ? inspectionLens(part, world, goal, width / height, room?.fraction) : undefined
				f.focus = { at: sep, goal: detail ?? { ...goal, target: world.clone(), offset: goal.offset.clone().setLength(d) } }
			}
		}
		if (part && f.focus) goal = { ...f.focus.goal, cy: view?.cy ?? f.focus.goal.cy }
		const lens = (f.at = f.time >= f.duration ? goal : travel(f.from, goal, f.time / f.duration))
		const pos = lens.target.clone().add(lens.offset)
		void c.setLookAt(pos.x, pos.y, pos.z, lens.target.x, lens.target.y, lens.target.z, false)
		const k = lens.crop ?? 1
		camera.setViewOffset(width * k, height * k, width * (k * 0.5 - lens.cx), height * (k * 0.5 - lens.cy), width, height)
		p.distanceRef.current = lens.offset.length()
	}, -1.5)
	return (
		<CameraControls
			ref={controls}
			makeDefault
			minDistance={0.092}
			maxDistance={42}
			minPolarAngle={0.001}
			maxPolarAngle={Math.PI * 0.499}
			smoothTime={0.22}
			draggingSmoothTime={0.095}
			onControlStart={grab}
			onControl={grab}
			mouseButtons={buttons}
		/>
	)
}
