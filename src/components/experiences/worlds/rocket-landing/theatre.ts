import * as T from 'three'

import { film } from '~/components/experiences/world-kit/film'

import { airflow } from './airflow'
import { bakeNoise3D } from './bake'
import { buildBooster, ggExitLocal } from './booster'
import { compose, dissolve, frameCamera, SUN_AZIMUTH, SUN_ELEVATION, type Shot, type View } from './camera'
import { buildDeckVfx } from './deck-vfx'
import { clamp, plumeShape, sample, smooth, type Descent, type Flight } from './descent'
import { buildDroneship } from './droneship'
import { buildWater } from './ocean'
import { newEmitterState, type EmitterState } from './particles'
import { buildPlume, deckFireReach } from './plume'
import { contactShadow, recoveryCrew } from './recovery'
import { CENTER_HEIGHT, COLD_GAS, ENGINE_POSITIONS, firingEngines, footDrop, GRID_FIN, legFoot, legSpan } from './rocket-geometry'
import { sights } from './sights'
import { HEADING } from './practice'
import { buildSky } from './sky'
import { buildTrails } from './trails'

function emitterAt(shot: Shot, time: number, state: EmitterState) {
	const { run, attempt } = shot
	const practice = attempt?.sample(time)
	const { height, firing } = practice ? { height: practice.y - practice.deck.y, firing: practice.lit } : sample(run, time)
	state.firing = firing && height < 400
	state.impinge = firing ? clamp((42 - height) / 36) ** 1.2 : 0
	state.cutoff = practice
		? attempt?.ignition !== null && attempt?.outcome !== 'climb'
			? Math.max(0, practice.since)
			: 0
		: Math.max(0, time - (run.cutoff?.t ?? run.touchdown?.t ?? Infinity))
	state.reach = deckFireReach(height)
	return state
}

// A tiny linear environment for metal. The sun disc itself is provided by the
// direct light. Water, horizon and sky form the three broad reflection bands.
function reflectedLight(sun: T.Vector3) {
	const w = 128,
		h = 64
	const texels = new Uint16Array(w * h * 4)
	const color = new T.Color()
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const lat = Math.PI * ((y + 0.5) / h - 0.5),
				az = Math.PI * 2 * ((x + 0.5) / w - 0.5)
			const facing = Math.max(0, Math.cos(az) * sun.x + Math.sin(az) * sun.z)
			const band = Math.exp(-Math.abs(lat) * 4)
			const amber = band * (0.2 + 2.75 * facing ** 8)
			const sky = lat > 0 ? 1 : 0.19
			color.setRGB(0.31 * sky + amber, 0.39 * sky + 0.5 * amber, 0.56 * sky + 0.21 * amber)
			const pos = (y * w + x) * 4
			texels[pos] = T.DataUtils.toHalfFloat(color.r)
			texels[pos + 1] = T.DataUtils.toHalfFloat(color.g)
			texels[pos + 2] = T.DataUtils.toHalfFloat(color.b)
			texels[pos + 3] = T.DataUtils.toHalfFloat(1)
		}
	const texture = new T.DataTexture(texels, w, h, T.RGBAFormat, T.HalfFloatType)
	texture.mapping = T.EquirectangularReflectionMapping
	texture.needsUpdate = true
	return texture
}

export function createTheatre(host: HTMLDivElement, descent: Descent, invalidate: () => void, calm = () => false) {
	const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
	renderer.info.autoReset = false
	renderer.toneMapping = T.ACESFilmicToneMapping
	renderer.toneMappingExposure = 0.91
	renderer.shadowMap.enabled = true
	renderer.shadowMap.type = T.PCFShadowMap
	const canvas = renderer.domElement
	const page = host.closest<HTMLElement>('.experience-page')
	const poster = new URLSearchParams(window.location.search).has('capture')
	host.appendChild(canvas)
	const scene = new T.Scene()
	const camera = new T.PerspectiveCamera(30, 1, 1, 8600)
	const sun = new T.Vector3(Math.sin(SUN_AZIMUTH), Math.tan(SUN_ELEVATION), -Math.cos(SUN_AZIMUTH)).normalize()
	const sky = buildSky(sun, invalidate)
	const sea = buildWater(renderer, sky.air)
	const key = new T.DirectionalLight(new T.Color(1, 0.689, 0.412), 4.05)
	key.position.copy(sun).multiplyScalar(145)
	key.castShadow = true
	key.shadow.mapSize.set(1536, 1024)
	Object.assign(key.shadow.camera, { left: -56, right: 56, top: 54, bottom: -9, near: 20, far: 255 })
	key.shadow.camera.updateProjectionMatrix()
	key.shadow.normalBias = 0.032
	key.shadow.bias = -0.000075
	key.shadow.radius = 1.45
	const skyFill = new T.HemisphereLight(0xddeeff, 0x66819c, 0.42)
	const environment = reflectedLight(sun)
	scene.environment = environment
	scene.environmentIntensity = 0.38
	const booster = buildBooster(renderer, 'low')
	const noise = bakeNoise3D(renderer)
	const plume = buildPlume('high', noise.texture)
	const vessel = buildDroneship(renderer, 'low')
	const crew = recoveryCrew()
	const contact = contactShadow()
	const heading = HEADING
	const wake = airflow()
	const dial = sights(vessel.group)
	const group = booster.group
	const sideJets = [1, 5].map((i) => {
		const jet = plume.jet.clone()
		const [x, z] = ENGINE_POSITIONS[i]
		jet.position.set(x, 0, z)
		jet.rotation.z = 0.23 * Math.sign(x)
		return jet
	})
	const forward = new T.Vector3(),
		beam = new T.Vector3()
	const aim = key.target
	const dusk = key.color.clone(),
		noon = new T.Color(1, 0.962, 0.915)
	const sol = new T.Vector3(0.91, 0.55, -0.172).normalize()
	const zenith = new T.Vector3(0.664, 0.873, -0.392).normalize()
	const yAxis = new T.Vector3(0, 1, 0),
		rollQ = new T.Quaternion()
	const grip = new T.Vector2()
	const pods = [new T.Vector2(), new T.Vector2()]
	const settling = new T.Quaternion(),
		pose = new T.Euler()
	contact.mesh.rotation.y = heading
	const trails = buildTrails(descent)
	const exhaust = new T.PointLight(0xff8a32, 0, 31, 1.7)
	const deckLamp = new T.PointLight(0xff8530, 0, 30, 1.6)
	const mist = buildDeckVfx('low', renderer, invalidate)
	const state = newEmitterState(),
		probe = newEmitterState()
	const light = key.color.clone().multiplyScalar(key.intensity)
	const deck = new T.Vector2(),
		projection = new T.Vector3()
	let width = 0,
		height = 0
	let previous: View | null = null,
		view: View | null = null
	const active = firingEngines(1),
		bank = firingEngines(3),
		fins = [0, 0, 0, 0]
	let current: Flight | Shot['attempt'] = undefined
	let compiled = false
	let waitUntil = 0
	let compilation: Promise<void> | undefined

	scene.add(
		sky.mesh,
		sea.mesh,
		aim,
		wake.mesh,
		dial.mesh,
		key,
		skyFill,
		vessel.group,
		booster.group,
		deckLamp,
		crew.group,
		contact.mesh,
		trails.group,
		mist.group,
	)
	booster.group.add(plume.jet, plume.gg, exhaust, ...sideJets)
	ggExitLocal(0, plume.gg.position)
	booster.setLight(sun, light)
	// Skip small hardware in the long shadow map. The feet have a separate
	// contact term so the last few centimetres are visible from a distance.
	scene.traverse((obj) => {
		if (obj instanceof T.Mesh && obj.castShadow) {
			obj.geometry.computeBoundingSphere()
			if ((obj.geometry.boundingSphere?.radius ?? 0) < 0.72 && obj.parent !== crew.group) obj.castShadow = false
		}
	})

	function resize() {
		width = Math.max(1, host.clientWidth)
		height = Math.max(1, host.clientHeight)
		const maxPixels = 1_780_000
		const dpr = window.devicePixelRatio || 1
		const ratio = poster ? Math.min(dpr, 3) : Math.min(dpr, 2, Math.sqrt(maxPixels / (width * height)))
		renderer.setDrawingBufferSize(width, height, ratio)
	}
	resize()
	// Warm both nozzle materials, the sea's separate FFT scenes, and the
	// transparent passes behind the poster. compile() alone misses the FFT
	// and defers first-use work (vertex arrays, texture bindings, shadow maps).
	function compile() {
		const run = descent.ideal
		booster.update({ legs: 1, gridFins: 1, finDeflection: fins, firing: active, throttle: 1, time: 0 })
		frameCamera(camera, compose({ chapter: 'home', run, time: run.outcomeTime, offset: 0 }, width, height), width, height)
		const linked = () => {
			compiled = true
			invalidate()
		}
		// If the parallel extension fails, the warm draw also works synchronously.
		compilation = renderer.compileAsync(scene, camera).then(linked, linked)
	}
	function warm() {
		sea.update(0, 0)
		mist.group.visible = true
		renderer.setScissor(0, 0, 2, 2)
		renderer.setScissorTest(true)
		renderer.render(scene, camera)
		renderer.setScissorTest(false)
		mist.group.visible = false
		compilation = undefined
		invalidate()
	}
	function draw(shot: Shot, progress = 1, card = false) {
		renderer.info.reset()
		if (!compiled && !compilation) compile()
		// Drain decoded maps behind the poster before the warm draw can
		// bind an entire atlas set. Late downloads never hold up playback.
		if (sky.upload(renderer) || mist.uploadAtlas()) {
			invalidate()
			if (!host.dataset.ready) return
		}
		if (!compiled) return
		if (compilation) return warm()
		// Allow fast secondary decodes to finish in the same pre-roll.
		// A slow or missing atlas must never gate the start of the flight.
		if (!host.dataset.ready && sky.ready && (sky.decoding || (!mist.ready && !mist.failed))) {
			const now = performance.now()
			if (!waitUntil) waitUntil = now + 320
			if (now < waitUntil) return invalidate()
		}
		const next = compose(shot, width, height)
		if (card) {
			if (shot.chapter === 'burn') next.centerX = 0.676
			else if (shot.chapter !== 'steer') next.centerX = 0.526
			if (shot.chapter === 'home') next.centerY -= 0.014
		}
		view = previous && progress < 1 ? dissolve(previous, next, smooth(0, 1, progress)) : next
		const v = view
		const { time, altitude, legs, stress } = v
		const near = altitude < 125
		const flight = shot.attempt ?? shot.run
		if (flight !== current) {
			current = flight
			mist.reset()
		}
		frameCamera(camera, v, width, height, calm())
		const boat = vessel.group
		boat.visible = altitude < 550
		boat.position.set(0, v.heave, 0)
		boat.scale.setScalar(1)
		boat.rotation.set(v.pitch, 0, v.roll)
		mist.group.position.copy(boat.position)
		mist.group.quaternion.copy(boat.quaternion)
		contact.mesh.position.set(0, 0.012 + v.heave, 0)
		contact.mesh.quaternion.copy(boat.quaternion).multiply(rollQ.setFromAxisAngle(yAxis, heading))
		dial.update(camera, v, width, height)
		const shade = !card && !poster && page && page.dataset.overlaysHidden !== 'true'
		const layout = width < 0.92 * height ? (shot.chapter === 'home' ? 0.34 : 0.43) : -1 - v.trails
		sky.air.uFrame.value.set(1 / canvas.width, 1 / canvas.height, 96 / height, shade ? layout : 0)
		sky.update(camera, v, dial.ship)
		sea.update(time, camera.position.y, v.wake, v.pierce, v.spray)

		const high = v.space + v.high + v.glide
		const neutral = Math.max(high, 0.57 * v.cold)
		beam.copy(sun).lerp(sol, high).lerp(zenith, v.glide).normalize()
		key.color.copy(dusk).lerp(noon, neutral)
		key.intensity = 4.05 - 1.1 * neutral + 0.62 * v.dawn
		skyFill.intensity = 0.42 + 0.073 * v.dawn + 0.33 * v.space + 0.43 * v.glide + 0.39 * v.obstacle * smooth(0.1, 0.7, v.tilt)
		aim.position.set(0, Math.max(0, altitude - 5 - 21 * v.space), 0)
		key.position.copy(beam).multiplyScalar(145).add(aim.position)
		light.copy(key.color).multiplyScalar(key.intensity)
		booster.setLight(beam, light, v.space + v.high)
		vessel.deck.envMapIntensity = 1 + 3 * smooth(0.115, 0.91, v.tilt)
		vessel.deck.polygonOffset = v.glide + v.flyby > 0 && altitude > 620
		vessel.deck.polygonOffsetFactor = -0.65
		vessel.deck.polygonOffsetUnits = -2
		// A direct change from the opening to the still can also pass
		// through these heights. Wait for the feet and the engine cutoff.
		const secured = v.crew > 0.98 && legs === 1 && altitude <= footDrop(1) + 0.001 && v.light === 0 && stress === 0
		vessel.setSecured(secured || (v.lock > 0.98 && legs === 1 && v.light === 0), heading)
		crew.group.visible = secured
		contact.mesh.visible = altitude < 16 && v.gear < 1
		contact.mesh.scale.setScalar(legFoot(1, v.stroke).radial / legFoot(1).radial)
		contact.mesh.material.opacity = smooth(16, 1.8, altitude) * (1 - v.gear)
		// Tilt about the downrange pair of feet at impact. The legs are at
		// 45 degrees to the local roll axis, so their lever is span / (2√2).
		const roll = 0.057 * stress
		const lift = legSpan() * Math.SQRT1_2 * 0.5 * Math.sin(roll)
		const yaw = heading + (v.yaw - heading) * high
		group.rotation.set(0, yaw, v.lean - roll, 'YXZ')
		if (v.glide) group.rotateY(v.glide * 1.04)
		if (v.obstacle > 0) {
			const landed = v.drift * (1 - v.gear) * v.obstacle
			settling.setFromEuler(pose.set(v.pitch * landed, 0, v.roll * landed - v.bend)).multiply(rollQ.setFromAxisAngle(yAxis, heading))
			group.quaternion.slerp(settling, v.obstacle)
		}
		group.position.set(v.x, altitude + lift, 0)
		if (v.glide > 0) {
			forward.set(0, 41, 0).applyQuaternion(group.quaternion)
			group.position.x -= forward.x * v.glide
			group.position.z -= forward.z * v.glide
		}
		// In free flight integration tracks the centre of mass. The other
		// shots are registered to the engine plane for precise contact.
		if (v.space > 0) {
			forward.set(0, CENTER_HEIGHT * v.space, 0).applyQuaternion(group.quaternion)
			group.position.y += CENTER_HEIGHT * v.space
			group.position.sub(forward)
		}
		fins[0] = fins[1] = v.deflection
		fins[2] = fins[3] = -v.deflection
		booster.update({
			legs,
			damage: v.gear,
			stroke: v.stroke,
			heat: v.heat,
			gridFins: v.fins,
			finDeflection: fins,
			firing: v.light > 0.02 ? (v.extra > 0.5 ? bank : active) : [],
			throttle: v.throttle * v.light,
			time,
		})
		booster.group.updateMatrixWorld()
		wake.update(v, group)
		if (v.space > 0.99)
			for (const [i, pod] of pods.entries()) {
				projection
					.set(i ? 2.16 : -2.16, COLD_GAS.height, 0)
					.applyMatrix4(group.matrixWorld)
					.project(camera)
				pod.set((projection.x + 1) * width * 0.5, (1 - projection.y) * height * 0.5)
			}
		if (v.glide > 0) {
			projection
				.set(GRID_FIN.span * 1.03, 0, 0.27)
				.applyMatrix4(booster.deflects[1].matrixWorld)
				.project(camera)
			grip.set((projection.x + 1) * width * 0.5, (1 - projection.y) * height * 0.5)
		}
		emitterAt(shot, shot.time, state)
		if (progress < 1) {
			state.impinge *= smooth(42, 8, altitude)
			state.cutoff = 0
		}
		const bounce = state.impinge * v.light + (near && state.cutoff > 0 ? Math.exp(-state.cutoff / 0.175) : 0)
		const flame = plumeShape(altitude)
		const intensity = v.light * flame.brightness
		plume.setTime(time)
		plume.jet.scale.set(flame.width, flame.length, flame.width)
		for (const side of sideJets) {
			side.visible = v.extra > 0.5 && intensity > 0.001
			side.scale.copy(plume.jet.scale)
		}
		for (const jet of [plume.jet, plume.gg]) {
			jet.visible = intensity > 0.001
			const gas = jet === plume.gg
			const u = jet.material.uniforms
			u.uThrottle.value = 1
			u.uEntry.value = v.extra
			u.uIntensity.value = intensity * (gas ? 0.37 : 1.56 - 0.11 * v.extra)
			u.uSoot.value = gas ? 0.16 : 0.64
			u.uImpinge.value = state.impinge * 0.38
			u.uNear.value = state.impinge
			u.uDeck.value.set(0, 1, 0, (altitude + jet.position.y) / jet.scale.y)
		}
		exhaust.position.set(0, -1.35, 0)
		exhaust.intensity = intensity * 163 * (0.93 + 0.07 * Math.sin(time * 47))
		deckLamp.position.set(Math.min(v.x, 13), 2.7 + v.heave, 0)
		deckLamp.intensity = bounce * 675 * mist.fireLight + v.fire * (338 + 69 * Math.cos(time * 31))
		mist.update({
			time: shot.time,
			fxTime: shot.time,
			nearShip: near && v.crew < 0.1 && (progress === 1 || altitude < 42),
			stroke: v.stroke,
			haze: shot.chapter === 'home' ? 1 - smooth(1.7, 5.7, v.since) : 1,
			camera,
			emitter: state,
			stateAt: (t) => emitterAt(shot, t, probe),
			deckFire: bounce,
			sunWorld: sun,
			sunColor: light,
			boosterFrame: booster.group.matrixWorld,
			legs,
			budget: 84,
		})
		projection.set(0, 0, 0).project(camera)
		deck.set(((projection.x + 1) * width) / 2, ((1 - projection.y) * height) / 2)
		const trailsInFrame = smooth(1.04, 0.81, deck.y / height)
		trails.update(shot.run, shot.offset, width, height, deck, v.span, smooth(0.35, 1, v.trails) * trailsInFrame)
		film({ renderer, scene, camera, view, shot, descent, booster, plume, sky, key, vessel, grip, pods, dial, wake })
		renderer.render(scene, camera)
		if (!host.dataset.ready && sky.ready) host.dataset.ready = 'true'
	}
	return {
		draw,
		grip,
		pods,
		resize,
		begin() {
			previous = view
		},
		capture(shot: Shot, progress: number) {
			if (!host.dataset.ready) return null
			// MomentCard uses the top 68% of a 1080 × 1350 portrait. A
			// centre crop of a phone canvas would lose both nose and deck.
			// Keep the simulation fixed, frame once for that aperture, then
			// put back the viewer's original projection in the same task.
			const w = width,
				h = height,
				ratio = renderer.getPixelRatio()
			try {
				width = 1080
				height = 918
				renderer.setDrawingBufferSize(width, height, 1)
				draw(shot, 1, true)
				return canvas.toDataURL('image/jpeg', 0.95)
			} finally {
				width = w
				height = h
				renderer.setDrawingBufferSize(w, h, ratio)
				draw(shot, progress)
			}
		},
		dispose() {
			canvas.remove()
			const release = () => {
				for (const item of [contact, crew, booster, vessel, sky, sea, mist, trails, noise, plume, environment, key.shadow, wake, dial])
					item.dispose()
				renderer.dispose()
			}
			// Three's compileAsync still refers to the materials while polling.
			if (compilation) void compilation.then(release)
			else release()
		},
	}
}
