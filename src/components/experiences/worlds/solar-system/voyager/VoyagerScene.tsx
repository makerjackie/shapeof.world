import { useEffect, useMemo, useRef, type ComponentRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useExperienceI18n } from '~/i18n/experience'
import { BODIES, ORBITS, PLANET_IDS, type BodyId } from '../bodies'
import { Globe } from '../globe'
import { orbitPathPoints } from '../orbital-model'
import { kmToUnits, UNITS_PER_AU } from '../scale-model'
import { Sky } from '../Sky'
import { Pictures } from '../textures'
import { bodyPosition, bodyTrack, covers, craftPosition, sampleTrack, worldPosition, DAY, type Ephemeris } from './ephemeris'
import { sampleJourney, type Journey } from './journey'
export type CameraMode = 'cinema' | 'observer' | 'ship' | 'free'
const KM = kmToUnits(1)
const isBody = (id: string): id is BodyId => Object.hasOwn(BODIES, id)
const ORBIT_TINT = new THREE.Color('#cfe0f5')

/** Original schematic geometry in metres; dish diameter 3.7 m, boom ~13 m. */
function Spacecraft({ inspection = false }: { inspection?: boolean }) {
	const dish = useMemo(
		() =>
			new THREE.LatheGeometry(
				Array.from({ length: 25 }, (_, i) => {
					const r = (1.85 * i) / 24
					return new THREE.Vector2(r, (r * r) / 6)
				}),
				48,
			),
		[],
	)
	useEffect(() => () => dish.dispose(), [dish])
	return (
		<group scale={inspection ? 1 : KM / 1000} rotation={[0.5, 0, 0.3]}>
			<mesh geometry={dish}>
				<meshStandardMaterial color="#e2dacc" roughness={0.48} metalness={0.3} side={THREE.DoubleSide} />
			</mesh>
			<mesh position={[0, -0.5, 0]}>
				<cylinderGeometry args={[0.9, 0.9, 0.7, 10]} />
				<meshStandardMaterial color="#b89b4e" metalness={0.65} roughness={0.4} />
			</mesh>
			<mesh position={[0, 0.9, 0]}>
				<cylinderGeometry args={[0.04, 0.04, 1.8, 8]} />
				<meshStandardMaterial color="#bec5ca" />
			</mesh>
			<mesh position={[5, -0.6, 0]} rotation={[0, 0, Math.PI / 2]}>
				<cylinderGeometry args={[0.025, 0.025, 10, 6]} />
				<meshStandardMaterial color="#b7bdc4" />
			</mesh>
			<mesh position={[-2.4, -0.8, 0]} rotation={[0, 0, Math.PI / 2]}>
				<cylinderGeometry args={[0.035, 0.035, 4, 6]} />
				<meshStandardMaterial color="#c1c5c8" />
			</mesh>
			{[0, 1, 2].map((i) => (
				<mesh key={i} position={[-3.3 - i * 0.5, -0.8, 0]} rotation={[0, 0, Math.PI / 2]}>
					<cylinderGeometry args={[0.23, 0.23, 0.44, 12]} />
					<meshStandardMaterial color="#42464d" metalness={0.7} roughness={0.7} />
				</mesh>
			))}
			<mesh position={[0, -0.85, 0.7]} rotation={[Math.PI / 2, 0, 0]}>
				<cylinderGeometry args={[0.16, 0.16, 0.025, 32]} />
				<meshStandardMaterial color="#c5a24a" metalness={0.8} roughness={0.25} />
			</mesh>
		</group>
	)
}

/** A planet or moon at its archived place, wearing the same pictures as in the tour. */
function Body({ id, data, time, pictures, still }: { id: BodyId; data: Ephemeris; time: MutableRefObject<number>; pictures: Pictures; still: boolean }) {
	const globe = useMemo(() => {
		const value = new Globe(id)
		value.group.scale.setScalar(BODIES[id].km * KM)
		value.group.rotation.z = -THREE.MathUtils.degToRad(BODIES[id].tilt)
		return value
	}, [id])
	const { size } = useThree()
	const spare = useMemo(() => ({ light: new THREE.Vector3(), at: new THREE.Vector3() }), [])
	useEffect(() => () => globe.dispose(), [globe])
	useFrame(({ camera, clock }, delta) => {
		if (id !== 'sun') {
			const t = Math.min(time.current, data.end)
			const track = bodyTrack(data, id, t)
			globe.group.visible = !!track && covers(track, t)
			if (!globe.group.visible) return
			globe.group.position.set(...worldPosition(sampleTrack(track!, t)))
		}
		globe.group.updateWorldMatrix(true, false)
		spare.at.setFromMatrixPosition(globe.group.matrixWorld)
		const pixels = ((BODIES[id].km * KM) / spare.at.distanceTo(camera.position)) * size.height
		globe.group.visible = id === 'sun' || pixels > 0.2
		if (!globe.group.visible) return
		globe.near = pixels > 90
		globe.pixels = pixels
		spare.light.copy(globe.group.position).normalize().negate()
		globe.update(camera as THREE.PerspectiveCamera, pictures, spare.light, still ? 0 : (clock.elapsedTime * 0.12) / BODIES[id].hours, Math.min(delta, 0.05), clock.elapsedTime)
	}, -0.5)
	return <primitive object={globe.group} />
}

function OrbitLine({ id }: { id: (typeof PLANET_IDS)[number] }) {
	const line = useMemo(() => {
		const points = orbitPathPoints(ORBITS[id], 420).map((v) => v * UNITS_PER_AU)
		const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3))
		return new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: new THREE.Color(BODIES[id].tone).lerp(ORBIT_TINT, 0.35), transparent: true, opacity: 0.42 }))
	}, [id])
	useEffect(
		() => () => {
			line.geometry.dispose()
			line.material.dispose()
		},
		[line],
	)
	return <primitive object={line} />
}

function Trail({
	data,
	journey,
	elapsed,
	origin,
}: {
	data: Ephemeris
	journey: Journey
	elapsed: MutableRefObject<number>
	origin: MutableRefObject<THREE.Vector3>
}) {
	const geometry = useMemo(() => {
		const value = new THREE.BufferGeometry()
		value.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3))
		return value
	}, [])
	const material = useMemo(
		() =>
			new THREE.LineBasicMaterial({
				color: data.mission === 1 ? '#edc98a' : '#9cc9e7',
				transparent: true,
				opacity: 0.64,
				depthTest: false,
			}),
		[data.mission],
	)
	const line = useMemo(() => new THREE.Line(geometry, material), [geometry, material])
	const positions = geometry.attributes.position.array as Float32Array
	const last = useRef('')
	useEffect(
		() => () => {
			geometry.dispose()
			material.dispose()
		},
		[geometry, material],
	)
	useFrame(() => {
		const key = `${elapsed.current}:${origin.current.x}:${origin.current.y}:${origin.current.z}`
		if (last.current === key) return
		last.current = key
		const s = sampleJourney(journey, elapsed.current)
		const local = !['overview', 'future'].includes(s.chapter.target)
		const from = local ? s.chapter.from : data.start
		const to = Math.max(from + 1, s.time)
		for (let i = 0; i < 600; i++) {
			const t = from + ((to - from) * i) / 599
			const p = new THREE.Vector3(...worldPosition(craftPosition(data, t)))
			if (local) {
				// Encounter arc is explicitly planet-relative, not a frozen heliocentric path.
				const track = bodyTrack(data, s.chapter.target, t)
				if (track && covers(track, t)) p.sub(new THREE.Vector3(...worldPosition(sampleTrack(track, t))))
				p.add(new THREE.Vector3(...worldPosition(bodyPosition(data, s.chapter.target, s.time)))).sub(origin.current)
			} else p.sub(origin.current)
			p.toArray(positions, i * 3)
		}
		geometry.attributes.position.needsUpdate = true
		geometry.setDrawRange(0, 600)
		line.frustumCulled = false
	})
	return <primitive object={line} />
}

/** The sky keeps its distance wherever the camera goes. */
function Follow({ pictures }: { pictures: Pictures }) {
	const group = useRef<THREE.Group>(null)
	useFrame(({ camera }) => {
		group.current?.position.copy(camera.position)
		group.current?.scale.setScalar(Math.max((camera as THREE.PerspectiveCamera).near * 4, 1e-6))
	}, -0.4)
	return <Sky group={group} pictures={pictures} radius={1} />
}

export function VoyagerScene({
	data,
	journey,
	elapsed,
	cameraMode,
	reducedMotion,
	onFree,
}: {
	data: Ephemeris
	journey: Journey
	elapsed: MutableRefObject<number>
	cameraMode: CameraMode
	reducedMotion: boolean
	onFree: () => void
}) {
	const tx = useExperienceI18n()
	const { camera, size, gl } = useThree()
  const immersive = useRef(false)
  useEffect(() => {
    const shell = gl.domElement.closest('[data-overlays-hidden]')
    const update = () => { immersive.current = shell?.getAttribute('data-overlays-hidden') === 'true' }
    update()
    const observer = new MutationObserver(update)
    if (shell) observer.observe(shell, { attributes: true, attributeFilter: ['data-overlays-hidden'] })
    return () => observer.disconnect()
  }, [gl])
	const pictures = useMemo(() => new Pictures(gl), [gl])
	useEffect(() => () => pictures.dispose(), [pictures])
	useFrame(() => pictures.step(), -4)
	const orbit = useRef<ComponentRef<typeof OrbitControls>>(null)
	const universe = useRef<THREE.Group>(null),
		craft = useRef<THREE.Group>(null),
		marker = useRef<THREE.Group>(null)
	const time = useRef(data.start),
		days = useRef(0),
		origin = useRef(new THREE.Vector3())
	const state = useRef(sampleJourney(journey, elapsed.current))
	const first = useRef(true),
		originChapter = useRef('')
	const localBodies = useMemo(
		() =>
			Array.from(new Set(data.encounters.flatMap((e) => [e.id, ...Object.keys(e.moons)]))).filter(isBody).filter((id) => BODIES[id].parent),
		[data],
	)
	useFrame(() => {
		const s = sampleJourney(journey, elapsed.current)
		state.current = s
		time.current = s.time
		days.current = (Math.min(s.time, data.end) - 946728000) / DAY
		const close = !['overview', 'future'].includes(s.chapter.target)
		const globalCamera = camera.position.clone().add(origin.current)
		if (cameraMode === 'ship') origin.current.set(...worldPosition(craftPosition(data, s.time)))
		else if (close) origin.current.set(...worldPosition(bodyPosition(data, s.chapter.target, s.time)))
		else origin.current.set(0, 0, 0)
		if (originChapter.current !== s.chapter.id + cameraMode) {
			camera.position.copy(globalCamera).sub(origin.current)
			originChapter.current = s.chapter.id + cameraMode
		}
		universe.current?.position.copy(origin.current).negate()
		const ship = new THREE.Vector3(...worldPosition(craftPosition(data, s.time)))
		craft.current?.position.copy(ship)
		marker.current?.position.copy(ship)
		if (universe.current) universe.current.visible = cameraMode !== 'ship'
	}, -3)
	useFrame((_, delta) => {
		const s = state.current,
			close = !['overview', 'future'].includes(s.chapter.target)
		const ship = new THREE.Vector3(...worldPosition(craftPosition(data, s.time))).sub(origin.current)
		const c = camera as THREE.PerspectiveCamera
		c.fov = cameraMode === 'observer' ? 60 : 46
		c.near = cameraMode === 'ship' ? 0.01 : 1e-10
		c.far = Math.max(60000, ship.length() * 8)
		if (size.width <= 720 && !immersive.current && cameraMode === 'cinema' && close) c.setViewOffset(size.width, size.height, 0, size.height * .06, size.width, size.height)
    else c.clearViewOffset()
    c.updateProjectionMatrix()
		if (craft.current) craft.current.visible = cameraMode !== 'observer'
		if (cameraMode === 'ship') {
			const direction = new THREE.Vector3(-0.6, 0.5, 1).normalize()
			camera.position.copy(direction).multiplyScalar(18 / Math.min(1, size.width / size.height))
			camera.lookAt(0, 0, 0)
			orbit.current?.target.set(0, 0, 0)
			first.current = true
		} else if (cameraMode === 'observer') {
			camera.position.copy(ship)
			const target = close ? new THREE.Vector3() : new THREE.Vector3().sub(origin.current)
			camera.lookAt(target)
			if (orbit.current) orbit.current.target.copy(target)
		} else if (cameraMode === 'cinema') {
			const body = isBody(s.chapter.target) ? s.chapter.target : 'earth'
			const r = BODIES[body].km * KM
			const extent = close ? (r * (body === 'saturn' ? 7 : 4.3) * (size.width <= 720 && !immersive.current ? 1.15 : 1)) / Math.min(1, size.width / size.height) : Math.max(35, ship.length() * 1.8) / Math.min(1, size.width / size.height)
			const sunward = origin.current.clone().negate().normalize()
			const direction = close
				? new THREE.Vector3(sunward.x * 0.8 - sunward.z * 0.55, 0.38, sunward.z * 0.8 + sunward.x * 0.55).normalize()
				: new THREE.Vector3(0.15, 0.85, 1).normalize()
			// Slow orbit makes the illuminated limb legible; no motion with reduced-motion.
			if (!reducedMotion) direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), (s.progress - 0.5) * 0.22)
			const target = close ? new THREE.Vector3() : ship.clone().multiplyScalar(0.4)
			const desired = target.clone().addScaledVector(direction, extent)
			if (first.current || reducedMotion) {
				camera.position.copy(desired)
				first.current = false
			} else {
				const current = camera.position.clone().sub(target),
					length = Math.max(current.length(), 1e-10)
				const mix = 1 - Math.exp(-Math.min(delta, 0.05) * 4)
				camera.position.copy(target).add(
					current
						.normalize()
						.lerp(direction, mix)
						.normalize()
						.multiplyScalar(Math.exp(THREE.MathUtils.lerp(Math.log(length), Math.log(extent), mix))),
				)
			}
			camera.lookAt(target)
			orbit.current?.target.copy(target)
		} else orbit.current?.update()
		if (craft.current)
			craft.current.lookAt(new THREE.Vector3(...worldPosition(bodyPosition(data, 'earth', Math.min(s.time, data.end)))).sub(origin.current))
	}, -1)
	const initial = sampleJourney(journey, elapsed.current)
	const future = initial.chapter.future
	const overview = ['overview', 'future'].includes(initial.chapter.target)
	return (
		<>
			<color attach="background" args={['#02050a']} />
			<ambientLight intensity={0.35} color="#b8c5d9" />
			<Follow pictures={pictures} />
			<group ref={universe}>
				<Body id="sun" data={data} time={time} pictures={pictures} still={reducedMotion} />
				{overview && (
					<Html center zIndexRange={[1, 0]}>
						<span className="vg-ship-marker" data-sun="true">
							<i />
							{tx('太阳')}
						</span>
					</Html>
				)}
				{!future && PLANET_IDS.map((id) => <Body key={id} id={id} data={data} time={time} pictures={pictures} still={reducedMotion} />)}
				{overview && !future && PLANET_IDS.map((id) => <OrbitLine key={id} id={id} />)}
				{!future && localBodies.map((id) => <Body key={id} id={id} data={data} time={time} pictures={pictures} still={reducedMotion} />)}
				<group ref={craft}>
					<Spacecraft />
				</group>
				{cameraMode !== 'observer' && cameraMode !== 'ship' && (
					<group ref={marker}>
						<Html center zIndexRange={[1, 0]}>
							<span className="vg-ship-marker">
								<i />
								{tx(data.mission === 1 ? '旅行者 1 号' : '旅行者 2 号')}
							</span>
						</Html>
					</group>
				)}
				{['interstellar', 'present'].includes(initial.chapter.id) && (
					<mesh rotation={[Math.PI / 2, 0, 0]}>
						<ringGeometry args={[119.8 * UNITS_PER_AU, 120.2 * UNITS_PER_AU, 256]} />
						<meshBasicMaterial color="#849ca9" opacity={0.35} transparent side={THREE.DoubleSide} />
					</mesh>
				)}
				{future && (
					<group rotation={[Math.PI / 2, 0, 0]}>
						{[2000, 100000].map((au) => (
							<mesh key={au}>
								<ringGeometry args={[au * UNITS_PER_AU * 0.999, au * UNITS_PER_AU * 1.001, 256]} />
								<meshBasicMaterial color="#697589" opacity={0.35} transparent side={THREE.DoubleSide} />
							</mesh>
						))}
					</group>
				)}
			</group>
			{cameraMode === 'ship' ? (
				<>
					<Spacecraft inspection />
					<directionalLight position={[4, 6, 8]} intensity={3} />
				</>
			) : (
				<Trail data={data} journey={journey} elapsed={elapsed} origin={origin} />
			)}
			<OrbitControls
				ref={orbit}
				makeDefault
				enabled={cameraMode !== 'observer' && cameraMode !== 'ship'}
				enablePan={false}
				enableDamping={!reducedMotion}
				minDistance={1e-9}
				maxDistance={1e8}
				onStart={onFree}
			/>
		</>
	)
}
