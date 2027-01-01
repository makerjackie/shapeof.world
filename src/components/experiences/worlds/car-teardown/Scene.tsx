import { lazy, memo, Suspense, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { displayBatches } from './display-batches'
import { prepareOutlines } from './shadow-outline'
import { primeMaterials } from './prime-materials'
import { useContinuity } from './continuity'
import type { PartHit } from './part-hit'
import { JourneyCamera } from './JourneyCamera'
import type { Place, Setup } from './journey'
import type { Descent, DescentView } from './descent'
import { useMotorAudio } from './motor-audio'
import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import type { Assembly } from './subassemblies'
import { type Mechanisms } from './MechanismControls'
import { SYSTEMS, systemOffset, type SystemId } from './parts'
import { CrankHandle } from './CrankHandle'
import { VEHICLE_SPEC as S, type Gear } from './vehicle-spec'
import type { PartAnchors } from './EnginePartsUI'
import { advanceTransmission, type TransmissionState } from './transmission-model'
import { crankPhase, straightAxle } from './driveline'
import { advanceSteering } from './steering-model'
import { advanceBrake } from './brake-model'
import { advanceSuspension } from './suspension-model'
import { isWorldPaused } from '~/lib/world-playback'
import { loadCarAsset } from './asset-loader'
import { useFine } from '~/components/experiences/world-kit/fine'
import { createStudioEnvironment } from '~/components/experiences/automotive/studio-light'
import { DRIVEN, FORCE, forceFront, forceUniforms } from './force'
import { type AssetProgress, CAR_ASSET_BYTES } from './asset-config'
import { CarAssetContext, ConceptBody, ConceptWheel, layerProgress } from './ConceptCar'
import { Coupe } from './Coupe'
import { coupeAnchor, coupeOffset } from './coupe-layout'
import { Studio, STAGE } from './Studio'
import { AnimationScope } from './animation'
import { guardHiddenGroup } from './visibility'
import type { Session } from './free/session'
import { inspectionEvents } from './pointer-events'
const loadFree = () => import('./free/Stage')
const FreeStage = lazy(loadFree)
const loadCad = () => import('./CadEngine').then((m) => ({ default: m.CadEngine }))
// Dragging the assembly moves a parent group. Its hundreds of fasteners stay in place.
const CadEngine = memo(lazy(loadCad))
const loadMechanisms = () => import('./MechanismScene')
const MechanismsScene = lazy(loadMechanisms)

// A decoded GLB can be ready before the code drawing it. The two lazily
// loaded assemblies must both be mounted before the downhill clock runs.
function Mounted({ flag }: { flag: RefObject<boolean> }) {
	useLayoutEffect(() => {
		flag.current = true
		return () => { flag.current = false }
	}, [flag])
	return null
}

export type ProjectedAnchor = { x: number; y: number; visible: boolean; world?: T.Vector3; span?: number }
export type AnchorMap = Partial<Record<SystemId, ProjectedAnchor>>
export type SceneProps = {
	session?: Session
	descent?: Descent
	descentView?: DescentView
	descentPins: RefObject<HTMLDivElement | null>
	onDescentEnd: () => void
	place: Place
	previous: Place
	departure: Setup
	cue: number
	shot: number
	requestedShot: RefObject<number>
	alternate: boolean
	cutaway: 'single' | 'bank'
	unwrappedAngleRef: RefObject<number>
	distanceRef: RefObject<number>
	captureMode: boolean
	engineView: 'bay' | 'section' | 'assembly'
	onLoad: (state: AssetProgress) => void
	assembly?: Assembly
	mechanisms: Mechanisms
	explode: number
	partsExplode: number
	/** The visitor turns the crank by hand. */
	onTurnCrank: (degrees: number) => void
	/** Position of the slider along the way from the piston to the road. */
	walk: number
	/** The same position, eased. Camera and colour read this one, so they arrive together. */
	walkRef: RefObject<number>
	gear: Gear
	transmissionView: 'gearbox' | 'path'
	transmissionRef: RefObject<TransmissionState>
	hoveredPart: string | null
	selectedPart: string | null
	partAnchorsRef: RefObject<PartAnchors>
	partHit?: PartHit
	onHoverPart: (id: string | null, hit?: PartHit) => void
	onSelectPart: (id: string, hit?: PartHit) => void
	onOpenSystem: (id: SystemId, assembly?: string) => void
	selected: SystemId | null
	rpm: number
	slowdown: number
	pausedRef: RefObject<boolean>
	reducedMotion: boolean
	angleRef: RefObject<number>
	anchorsRef: RefObject<AnchorMap>
	interactionRef: RefObject<boolean>
	onInteract: () => void
	onReady: () => void
	onLost: (lost: boolean) => void
	/** Called once the loaded car and its studio caches have been drawn (the poster hand-off point). */
	onFirstFrame: () => void
	/** Filled with a redraw-and-read of the current frame for the shell's share card. */
	captureRef?: RefObject<(() => string | null) | null>
}

// Three leaves uniform lookup to the first visible frame, even for
// precompiled materials. Spread those lookups over the parked frames.
function preparePull(gl: T.WebGLRenderer, root: T.Object3D) {
	const cancel = prepareOutlines(root)
	const programs = gl.info.programs?.slice() ?? []
	const lookup = () => {
		const until = performance.now() + 2
		while (programs.length && performance.now() < until) {
			const program = programs.pop()!
			if (program.program) program.getUniforms()
		}
		if (programs.length) frame = requestAnimationFrame(lookup)
	}
	let frame = requestAnimationFrame(lookup)
	return () => {
		cancelAnimationFrame(frame)
		cancel?.()
	}
}

// Follow the existing engine back from the bench into the coupe. A shared
// or half-finished floor opens immediately at its saved pose.
function returningFromBench(p: SceneProps) {
	return p.place === 'free' && p.previous === 'workshop' && p.explode > 0 && !p.reducedMotion &&
		!p.captureMode && !Object.keys(p.session?.layout.floor ?? {}).length
}
function Contents(current: SceneProps) {
	const { view: prior, phase, rebase, pulling, seating } = useContinuity(returningFromBench(current) ? { ...current, place: 'restore' } : current, current.place === 'free' ? .215 : undefined)
	// Hand the last half of the move directly to the prelit loose
	// assemblies. Mounting another full Coupe between the two shots
	// would rebuild all its geometry, buffers and materials for half a second.
	const p = current.place === 'free' && !seating ? current : prior
	const { gl, scene, size, camera } = useThree()
	const motor = useMotorAudio()
	const free = p.place === 'free'
	useEffect(() => {
		if (!free) return
		motor.sleep()
		return () => motor.sync()
	}, [free, motor, p.place])
	// A point-light count change invalidates every physically lit material.
	// Keep the flash in the studio rig, dark except in the firing chamber.
	const [flash] = useState(() => new T.PointLight(0xffffff, 0, 0.135))
	const incomingWheel = useRef({ shot: -1, angle: 0 })
	const clearing = p.place === 'layers' && current.place === 'spark'
	const overview = p.place === 'whole' || p.place === 'layers' || (p.place === 'restore' && !seating)
	useLayoutEffect(() => {
		camera.near = overview && !clearing && !pulling ? 0.08 : 0.01
		camera.updateProjectionMatrix()
	}, [camera, overview, clearing, pulling])
	const [car, setCar] = useState<GLTF | null>(null),
		[engine, setEngine] = useState<GLTF | null>(null)
	const [detailRequested, setDetailRequested] = useState(false)
	const approaching = p.place === 'brake' || p.place === 'workshop' || current.place === 'free'
	useEffect(() => {
		if (!approaching || !car || !engine) return
		let active = true
		void loadFree().then(m => { if (active) m.prepare(scene,car,engine,gl) })
		return () => { active = false }
	}, [approaching, car, engine, scene, gl])
	useEffect(() => () => {
		if (scene.userData.releaseWorkshop) scene.userData.releaseWorkshop()
	}, [scene])
	const bankReady = useRef(false), chassisReady = useRef(false)
	const shell = useRef<Element | null>(null)
	const lostContext = useRef(false)
	const still = useRef({ view: new T.Matrix4(), projection: new T.Matrix4(), revision: '', width: 0, height: 0 })
	useEffect(() => {
		const canvas = gl.domElement
		shell.current = canvas.closest('.experience-page')
		const lost = (event: Event) => {
			event.preventDefault()
			lostContext.current = true
			motor.sleep()
			p.onLost(true)
		}
		const restored = () => {
			lostContext.current = false
			still.current.revision = ''
			motor.sync()
			p.onLost(false)
		}
		const refresh = () => { still.current.revision = '' }
		document.addEventListener('visibilitychange', refresh)
		window.addEventListener('pageshow', refresh)
		canvas.addEventListener('webglcontextlost', lost)
		canvas.addEventListener('webglcontextrestored', restored)
		return () => {
			document.removeEventListener('visibilitychange', refresh)
			window.removeEventListener('pageshow', refresh)
			canvas.removeEventListener('webglcontextlost', lost)
			canvas.removeEventListener('webglcontextrestored', restored)
		}
	}, [gl, motor, p.onLost])
	const shellLift = useRef<T.Group>(null),
		turntable = useRef<T.Group>(null),
		rearSpin = useRef(0),
		shadowState = useRef({ revision: '', last: -Infinity })
	// During the hand-off the engine doesn't jump between two different
	// world origins. Preserve the previous separation and move the stand
	// and camera together until the camera has isolated the casting.
	const base: [number, number, number] = overview || seating ? coupeOffset('Mounts', p.explode)
		: p.selected && !seating ? [0, 0, 0] : [...systemOffset('powertrain', p.explode)]
	if (p.selected === 'powertrain' || pulling) base[1] += 0.27 * T.MathUtils.smoothstep(p.partsExplode, 0.04, 0.7)
	const needDetails = free || p.explode > 0.001 || p.selected !== null || p.place === 'layers'
	// On the way down to the engine the bodywork keeps rising, clear of the lens and of the words.
	const onFloor = overview || (seating && current.place !== 'free') || p.place === 'bay'
	// The car stands on the paper. A part held up on its own only leaves a soft patch under it.
	const shadowOverview = onFloor || p.place === 'descent' || p.place === 'shaft'
	const contact = p.selected === 'body' || onFloor || p.place === 'descent' ? 0.55 : p.place === 'tyre' || p.place === 'spring' || p.place === 'turn' ? 0 : 0.26
	const shadowBucket = (t: number) => (t === 0 || t === 1 ? t : (Math.floor(t * 5) + 0.5) / 5)
	// Keep the closed car free of the hidden transmission, suspension and CAD assemblies.
	const mechanismsShown = clearing || pulling || p.selected !== null || p.explode > 0.002
	const revision = [
		p.place,
		p.assembly?.id,
		shadowBucket(p.explode),
		shadowBucket(p.partsExplode),
		p.engineView,
		p.transmissionView,
		p.gear,
		p.alternate,
		p.descentView,
		p.selected === 'body' ? p.selectedPart : '',
		!!car,
		!!engine,
	].join('/')
	const revisionRef = useRef(revision)
	const lastEdit = useRef(0)
	useLayoutEffect(() => { lastEdit.current = performance.now() })
	const firstFrames = useRef(0)
	const shadowTime = useRef(-1)
	const onLoad = useRef(p.onLoad)
	onLoad.current = p.onLoad
	useEffect(() => {
		const environment = createStudioEnvironment()
		scene.environment = environment
		return () => {
			if (scene.environment === environment) scene.environment = null
			environment.dispose()
		}
	}, [scene])
	useLayoutEffect(() => { scene.environmentIntensity = free ? .58 : overview ? 0.845 : 1.02 }, [free, overview, scene])
	useEffect(() => {
		if (car) return
		let live = true
		const progress = (state: AssetProgress) => {
			if (live) onLoad.current(state)
		}
		loadCarAsset('coupe.glb', 'body', progress)
			.then((asset) => {
				if (!live) return
				setCar(asset)
				p.onReady()
				progress({ phase: 'body', loaded: 1, total: 1, ready: true })
			})
			.catch((error) => {
				console.error(error)
				progress({ phase: 'body', loaded: 0, total: 0, ready: false, error: String(error) })
			})
		return () => { live = false }
	}, [car])
	const preload = p.place === 'whole'
	useEffect(() => {
		if (!(needDetails || preload) || detailRequested) return
		if (!free) void loadCad()
		setDetailRequested(true)
		const progress = (s: AssetProgress) => onLoad.current(s)
		if (needDetails) progress({ phase: 'mechanisms', loaded: 0, total: CAR_ASSET_BYTES['engine.glb'], ready: false })
		loadCarAsset('engine.glb', 'mechanisms', progress)
			.then((asset) => {
				setEngine(asset)
				progress({ phase: 'mechanisms', loaded: 1, total: 1, ready: true })
			})
			.catch((error) => {
				progress({ phase: 'mechanisms', loaded: 0, total: 0, ready: false, error: String(error) })
			})
	}, [needDetails, preload, detailRequested])
	useFrame(({ camera, clock }, delta) => {
		if (free) return
		// The lazy components may mount after the asset promise and its first shadow capture.
		revisionRef.current = revision + '/' + Number(bankReady.current) + Number(chassisReady.current)
		flash.intensity = 0
		const w = p.walkRef
		if (p.place === 'shaft') {
			w.current = p.reducedMotion || p.captureMode ? p.walk : T.MathUtils.damp(w.current, p.walk, 9, Math.min(delta, 0.06))
			if (Math.abs(w.current - p.walk) < 0.0005) w.current = p.walk
		}
		// Pulled apart, nothing pushes anything: the shafts go back to bare steel.
		forceUniforms.uForceFront.value = p.place === 'shaft' ? forceFront(w.current) : p.place === 'layers' ? -1 : 99
		forceUniforms.uForceColor.value.set(p.descent ? DRIVEN : FORCE)
		// The R3F root can commit one frame after the controls. Never
		// advance a newly cued angle with the outgoing shot's speed.
		if (p.shot !== p.requestedShot.current) return
		// An open share sheet must not consume the rest of a braking trace.
		const covered = lostContext.current || shell.current?.getAttribute('data-panel-open') === 'true'
		const dt = Math.min(delta, 0.06),
			m = p.mechanisms,
			paused = covered || p.place === 'layers' || p.pausedRef.current || isWorldPaused() || document.hidden
		const waitingForRig = !!p.descent && (!engine || !car || !bankReady.current || !chassisReady.current)
		if (p.descent) {
			const replay = p.descent
			if (!paused && !waitingForRig && !replay.ended) {
				replay.seek(replay.time + dt / p.slowdown)
				if (replay.ended) p.onDescentEnd()
			}
			const { drive, phase, angle, steering, brake } = replay.pose
			p.transmissionRef.current = drive
			p.unwrappedAngleRef.current = angle
			p.angleRef.current = phase
			m.steeringRef.current = steering
			m.brakeRef.current = brake
		} else {
			// Give the selector four times as long under the inspection lens.
			// Scaling both arguments preserves crank and gear speeds.
			const selectionRate = p.place === 'gear' && p.alternate ? 0.25 : 1
			p.transmissionRef.current = advanceTransmission(p.transmissionRef.current, {
				dt: dt * selectionRate,
				rpm: p.rpm,
				slowdown: p.slowdown * selectionRate,
				requestedGear: p.gear,
				paused,
			})
			const drive = p.transmissionRef.current
			p.unwrappedAngleRef.current = (drive.inputAngle * 180) / Math.PI
			if (!paused) p.angleRef.current = crankPhase(drive)
			if (p.shot !== incomingWheel.current.shot) incomingWheel.current = { shot: p.shot, angle: m.steeringRef.current.wheelAngle }
			const straightening = current.place === 'tyre' && p.place === 'turn'
			m.steeringRef.current =
				p.selected === 'drivetrain'
					? straightAxle(m.steeringRef.current, drive)
					: advanceSteering(m.steeringRef.current, {
							dt,
							slowdown: p.slowdown,
							paused: paused || p.selected !== 'steering',
							wheelAngle: straightening
								? incomingWheel.current.angle * (1 - T.MathUtils.smoothstep(phase.current, 0.07, 0.72))
								: m.wheelAngle,
							speedKmh: m.steeringSpeed,
						})
			m.brakeRef.current = advanceBrake(m.brakeRef.current, {
				dt,
				slowdown: p.slowdown,
				paused: paused || p.selected !== 'brakes',
				pedalForceN: m.pedalForce,
				speedKmh: m.brakeSpeed,
				restartToken: m.brakeRestart,
			})
			advanceSuspension(m.suspensionRef.current, {
				dt,
				slowdown: p.slowdown,
				paused: paused || p.selected !== 'chassis',
				speedKmh: m.suspensionSpeed,
				bumpHeight: m.bumpHeight,
				damping: m.damping,
				restartToken: m.suspensionRestart,
			})
		}
		const drive = p.transmissionRef.current
		rearSpin.current = drive.wheelAngle
		motor.frame(covered || waitingForRig ? { ...p, captureMode: true } : p, dt, p.distanceRef.current)
		// The poster is this exact frame; report it once the car and the studio caches have been drawn.
		const awaitingCad = waitingForRig || (!engine && (p.selected === 'powertrain' || p.place === 'layers' || p.place === 'shaft'))
		if (car && !awaitingCad && firstFrames.current >= 0 && ++firstFrames.current > 8) {
			firstFrames.current = -1
			p.onFirstFrame()
		}
		// The key light's shadow map only changes when something moves in front of it.
		const s = shadowState.current
		const running =
			!paused &&
			mechanismsShown &&
			(p.selected === 'powertrain' ||
				p.selected === 'drivetrain' ||
				p.selected === 'steering' ||
				p.selected === 'brakes' ||
				p.selected === 'chassis' ||
				(p.selected === null && p.explode > 0))
		const scrubbed = p.descent && paused && shadowTime.current !== p.descent.time
		const due =
			scrubbed ||
			revisionRef.current !== s.revision ||
			(running && clock.elapsedTime - s.last > (onFloor ? 0.18 : shadowOverview ? 1 / 16 : 1 / 24))
		if (due) {
			shadowTime.current = p.descent?.time ?? -1
			gl.shadowMap.needsUpdate = true
			s.revision = revisionRef.current
			s.last = clock.elapsedTime
		}

		if (import.meta.env.DEV) {
			scene.userData.carInspection = {
				angle: p.angleRef.current,
				input: drive.inputAngle,
				output: drive.outputAngle,
				rpm: p.descent?.frame.ice.rpm ?? drive.inputRpm,
				descent: p.descent?.frame,
				slow: p.slowdown,
				place: p.place,
				steering: m.steeringRef.current,
				brake: m.brakeRef.current,
				suspension: m.suspensionRef.current,
				gear: p.transmissionRef.current.gear,
				wheelRpm: p.transmissionRef.current.wheelRpm,
				carLoaded: !!car,
				engineLoaded: !!engine,
				engine: scene
					.getObjectByName('cad-engine')
					?.children[0]?.children.filter((n) => n.userData.kind === 'piston')
					.map((n) => ({ name: n.name, y: n.position.y, kind: n.userData.kind })),
				camera: camera.position.toArray(),
			}
		}
	}, -2)
	// JourneyCamera sets the incoming movement phase at -1.5. Sampling
	// the previous shot here would lift the entire car for a single frame.
	useFrame(() => {
		if (shellLift.current) shellLift.current.position.y = clearing ? 3.4 * T.MathUtils.smoothstep(phase.current, 0, 0.44) : 0
	}, -1.4)
	// Read the camera after orbit controls and the travelling lens have both settled.
	useFrame(({ camera }) => {
		if (p.place === 'layers') {
			camera.updateMatrixWorld()
			const viewport = gl.domElement.getBoundingClientRect()
			const host = gl.domElement.closest('.ct-world')?.getBoundingClientRect()
			for (const sys of SYSTEMS) {
				const v = new T.Vector3(...coupeAnchor(sys.id, p.explode))
				if (rebase) v.add(new T.Vector3(...rebase))
				v.project(camera)
				p.anchorsRef.current[sys.id] = {
					x: viewport.left - (host?.left ?? 0) + ((v.x + 1) * size.width) / 2,
					y: viewport.top - (host?.top ?? 0) + ((1 - v.y) * size.height) / 2,
					visible: v.z < 1,
				}
			}
		}
	}, .4)
	// Prepare the hidden CAD and its shadow silhouettes after the first
	// frame. Never do the extra work during a live pull or camera move.
	const primed = useRef<T.Object3D | null>(null)
	const cancelPrep = useRef<(() => void) | undefined>(undefined)
	useLayoutEffect(() => () => {
		cancelPrep.current?.()
		cancelPrep.current = undefined
		primed.current = null
	}, [p.place, engine, car, gl])
	const groups = useRef<{ key: string; display: ReturnType<typeof displayBatches> } | undefined>(undefined)
	useLayoutEffect(() => () => {
		groups.current?.display.dispose()
		groups.current = undefined
	}, [])
	// Legacy teardown labels run at +0.4. A positive-priority callback takes over
	// R3F's render loop; keep one explicit final render after those projections.
	useFrame(({ gl, scene, camera, clock }) => {
		if (free) {
			groups.current?.display.dispose()
			groups.current = undefined
			return
		}
		// Wait for the last contact pass and camera easing, then reuse the frame until the next edit.
		const last = still.current
		const { width, height } = gl.domElement
		const stationary = (!mechanismsShown && !p.selected) || overview || p.pausedRef.current
		const parked = stationary && firstFrames.current < 0 && phase.current === 1 &&
			performance.now() - lastEdit.current > 600 && clock.elapsedTime - shadowState.current.last > 0.3
		if (parked && !gl.shadowMap.needsUpdate && width === last.width && height === last.height && revisionRef.current === last.revision &&
			last.view.equals(camera.matrixWorld) && last.projection.equals(camera.projectionMatrix)) return
		const wide = (mechanismsShown || overview) && !['spark', 'piston', 'brake', 'tyre', 'gear', 'diff', 'spring'].includes(p.place)
		let key = ''
		if (wide && turntable.current && gl.extensions.has('WEBGL_multi_draw')) {
			key = overview
				? ['coupe', !!engine, !!car, bankReady.current].join('/')
				: [p.place, p.selected, p.engineView, p.assembly?.id, p.transmissionView, p.descentView, p.alternate,
					p.cutaway, !!engine, !!car, bankReady.current, chassisReady.current].join('/')
		}
		// The engine collapses on the same inspection table. Keep its
		// programs and instance buffer until the prepared car takes over.
		if (current.place === 'free' && seating && groups.current) key = groups.current.key
		if ((groups.current?.key ?? '') !== key) {
			groups.current?.display.dispose()
			groups.current = undefined
			if (key && turntable.current) {
				turntable.current.updateWorldMatrix(true, true)
				groups.current = { key, display: displayBatches(scene, turntable.current, overview) }
			}
		}
		if (p.place === 'whole' && bankReady.current && turntable.current && !mechanismsShown) {
			// Wait for Suspense to commit the engine before collecting meshes.
			const root = turntable.current
			const bank = root.getObjectByName('cad-engine')
			if (bank && bank !== primed.current && primeMaterials(gl, camera, scene, root)) {
				primed.current = bank
				cancelPrep.current?.()
				cancelPrep.current = preparePull(gl, root)
			}
		}
		if (groups.current) groups.current.display.draw(() => gl.render(scene, camera))
		else gl.render(scene, camera)
		last.revision = parked ? revisionRef.current : ''
		if (parked) {
			last.width = width
			last.height = height
			last.view.copy(camera.matrixWorld)
			last.projection.copy(camera.projectionMatrix)
		}
		if (import.meta.env.DEV) {
			scene.userData.frameInfo = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
			gl.info.reset()
		}
	}, 1)
	// Keep the bank asleep while following its shaft and wheels. Return to
	// the same hardware for the exploded view. Direct road links never mount
	// the engine. The closed coupe keeps it staged behind its shell.
	const bankMounted = useRef(false)
	const parked = bankMounted.current && ['gear', 'diff', 'tyre', 'turn', 'brake', 'spring'].includes(p.place)
	// Keep the CAD in memory while inspecting the final drive or calliper.
	// A cropped bank floating beside a single rotor suggests a false link.
	const bankVisible = !parked && p.descentView !== 'disc' && p.descentView !== 'axle'
	useEffect(() => {
		bankMounted.current = !!engine && (parked || p.place === 'bank' || p.place === 'shaft' || !!p.descent)
	}, [engine, parked, p.place])
	const bay = p.selected === 'powertrain' && p.engineView === 'bay'
	const showBody = !p.selected || bay || p.selected === 'body' || (!engine && p.selected === 'powertrain')
	const showWheels = showBody && p.selected !== 'body'
	// Register the expensive mesh intersection only for actual taps in the
	// exploded view. Pointer drags and wheel gestures still belong to orbit.
	const openAt = (event: ThreeEvent<MouseEvent>) => {
		if (event.delta > 5 || event.button !== 0) return
		event.stopPropagation()
		let id: SystemId = 'body'
		for (let node: T.Object3D | null = event.object; node && node !== turntable.current; node = node.parent) {
			if (/^Wheel(Front|Rear)[LR](-spin)?$/.test(node.name)) {
				p.onOpenSystem('chassis', 'all')
				return
			}
			const system = SYSTEMS.find((sys) => node!.name === 'system-' + sys.id || node!.userData.coupeSystem === sys.id)
			if (system) {
				id = system.id
				break
			}
		}
		const x = event.point.x
		const assembly =
			id === 'brakes'
				? x < 0
					? 'brake-rear'
					: x > 0.9
						? 'brake-front'
						: 'hydraulics'
				: id === 'drivetrain'
					? x < -0.94
						? 'rear-axle'
						: x < 0.53
							? 'propshaft'
							: 'gearbox'
					: id === 'chassis'
						? x < 0
							? 'susp-rear'
							: 'susp-front'
						: id === 'steering' || id === 'electrical'
							? 'all'
							: undefined
		p.onOpenSystem(id, assembly)
	}
	if (free && p.session) return car && engine ? (
		<Suspense fallback={null}>
			<FreeStage asset={car} engine={engine} session={p.session} sceneProps={p} />
		</Suspense>
	) : null
	return (
		<CarAssetContext.Provider value={car}>
			<color attach="background" args={[STAGE.background]} />
			<primitive object={flash} />
			<hemisphereLight args={['#fffaf2', '#b8ada0', 0.42]} />
			<directionalLight
				position={overview ? [2.33, 6.37, 4.55] : [2, 7, 4]}
				intensity={overview ? 1.54 : 1.75}
				color="#fff4e6"
				castShadow
				onUpdate={(light) => light.layers.enable(3)}
				shadow-mapSize={size.width < 900 ? [1024, 1024] : [2048, 2048]}
				shadow-camera-left={-6}
				shadow-camera-right={6}
				shadow-camera-top={6}
				shadow-camera-bottom={-6}
				shadow-bias={-0.00008}
				shadow-normalBias={0.006}
			/>
			{/* A kicker from behind keeps the tyres and the black trim off the paper. */}
			<directionalLight position={[-4.5, 3.2, -4]} intensity={overview ? 0.61 : 1.1} color="#fff8ef" />
			<group position={(p.place === 'layers' && rebase) || [0, 0, 0]}>
				<Studio
					contact={clearing ? 0.013 : overview ? 0.32 : contact}
					lift={shellLift}
					coupe={overview ? p.explode : undefined}
					overview={shadowOverview}
					mobile={size.width < 900}
					revision={revisionRef}
				/>
				<group ref={turntable} onClick={p.place === 'layers' && !pulling ? openAt : undefined}>
					{overview && car && (
						<Coupe
							asset={car}
							amount={p.explode}
							detailed={mechanismsShown}
							lift={shellLift}
							bank={base}
							leaving={clearing || pulling || p.place === 'restore'}
						/>
					)}
					{!overview && car && (<>
						{showBody && (
							<ConceptBody
								asset={car}
								amount={bay ? 0 : p.selected === 'body' ? p.partsExplode : p.explode}
								hood={bay}
								dive={bay && current.place === 'spark' ? phase : undefined}
								inspection={{
									active: p.selected === 'body',
									hovered: p.hoveredPart,
									selected: p.selectedPart,
									anchorsRef: p.partAnchorsRef,
									onHover: p.onHoverPart,
									onSelect: p.onSelectPart,
								}}
							/>
						)}
						{showWheels &&
							(['front', 'rear'] as const).flatMap((axle) =>
								([-1, 1] as const).map((side) => (
									<ConceptWheel
										key={axle + side}
										asset={car}
										axle={axle}
										side={side}
										explode={bay ? 0 : layerProgress(p.explode, 0.65)}
										rearSpinRef={p.explode > 0 && !bay ? rearSpin : undefined}
									/>
								)),
							)}
					</>)}
					<group name="mechanisms" visible={mechanismsShown} onUpdate={guardHiddenGroup}>
						<AnimationScope.Provider value={mechanismsShown}>
							{engine && (mechanismsShown || overview) && (!p.selected || p.selected === 'powertrain' || p.place === 'shaft' || p.descent || parked) && (
								<group name="system-powertrain" position={base} visible={bankVisible} onUpdate={guardHiddenGroup}>
									<AnimationScope.Provider value={bankVisible && mechanismsShown}>
										<Suspense fallback={null}>
											<Mounted flag={bankReady} />
											<CadEngine
												asset={engine}
												enclosed={!p.selected || bay}
												layersPhase={p.place === 'layers' ? phase : undefined}
												flash={flash}
												angleRef={p.angleRef}
												rpm={p.rpm}
												fuelCut={!!p.descent}
												push={p.descent ? 'driven' : 'stroke'}
												stateRef={p.transmissionRef}
												mode={p.place === 'shaft' || p.descent ? 'section' : p.selected ? p.engineView : 'assembly'}
												cutaway={parked ? 'bank' : p.cutaway}
												unwrappedAngleRef={p.unwrappedAngleRef}
												pausedRef={p.pausedRef}
												explode={p.selected === 'powertrain' || pulling ? p.partsExplode : 0}
												inspection={overview ? undefined : {
													active: p.selected === 'powertrain' && p.place === 'workshop',
													hovered: p.hoveredPart,
													selected: p.selectedPart,
													anchorsRef: p.partAnchorsRef,
													onHover: p.onHoverPart,
													onSelect: p.onSelectPart,
												}}
											/>
										</Suspense>
									</AnimationScope.Provider>
								</group>
							)}
							{!overview && detailRequested && mechanismsShown && (
								<Suspense fallback={null}>
									<Mounted flag={chassisReady} />
									<MechanismsScene {...p} />
								</Suspense>
							)}
						</AnimationScope.Provider>
					</group>
				</group>
			</group>
			{p.place === 'piston' && !p.captureMode && engine && <CrankHandle angleRef={p.angleRef} turn={p.onTurnCrank} />}
			<JourneyCamera {...current} phase={phase} rebase={rebase} />
		</CarAssetContext.Provider>
	)
}
export function CarScene(p: SceneProps) {
	// Screens with large pixels are drawn finer for as long as the computer keeps up.
	const [dpr, watch] = useFine([1, typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 2 : 1.6], 0.32, true)
	return (
		<Canvas
			className="ct-canvas"
			frameloop={p.place === 'free' && !returningFromBench(p) ? 'demand' : 'always'}
			// Restored with part inspection: no picking while orbiting, 4 mm line tolerance, nearest hit
			// per object, hidden alternatives skipped.
			events={inspectionEvents}
			shadows={{ type: T.PCFShadowMap }}
			// Posters are captured at the device ratio.
			dpr={p.captureMode ? [1, 3] : dpr}
			camera={{ position: [3.3, 1.85, 3.8], fov: 36, near: 0.01, far: 200 }}
			gl={{
				antialias: true,
				powerPreference: 'high-performance',
				toneMapping: T.NeutralToneMapping,
				toneMappingExposure: 0.96,
				localClippingEnabled: true,
			}}
			onCreated={({ scene, camera, gl }) => {
				// Studio floor and contact shadow occupy layer 2.
				camera.layers.enable(2)
				// Contents requests shadow-map updates only when a caster moves.
				gl.shadowMap.autoUpdate = false
				gl.shadowMap.needsUpdate = true
				if (import.meta.env.DEV) {
					const w = window as unknown as { __carScene: T.Scene; __carCamera: T.Camera; __carRenderer: T.WebGLRenderer }
					w.__carScene = scene
					w.__carCamera = camera
					w.__carRenderer = gl
					// Count every pass of a frame (shadow, reflection, contact shadow, main), not only the last render call.
					gl.info.autoReset = false
				}
			}}
		>
			{!p.captureMode && watch}
			<Contents {...p} />
		</Canvas>
	)
}
