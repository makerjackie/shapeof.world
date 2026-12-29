import * as T from 'three'

import { film } from '~/components/experiences/world-kit/film'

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
import { footDrop, legSpan } from './rocket-geometry'
import { buildSky } from './sky'
import { buildTrails } from './trails'

function emitterAt(run: Flight, time: number, state: EmitterState) {
	const { height, firing } = sample(run, time)
	state.firing = firing && height < 400
	state.impinge = firing ? clamp((42 - height) / 36) ** 1.2 : 0
	state.cutoff = Math.max(0, time - (run.cutoff?.t ?? run.touchdown?.t ?? Infinity))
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

export function createTheatre(host: HTMLDivElement, descent: Descent, invalidate: () => void) {
	const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
	renderer.info.autoReset = false
	renderer.toneMapping = T.ACESFilmicToneMapping
	renderer.toneMappingExposure = 0.91
	renderer.shadowMap.enabled = true
	renderer.shadowMap.type = T.PCFShadowMap
	const canvas = renderer.domElement
	host.appendChild(canvas)
	const scene = new T.Scene()
	const camera = new T.PerspectiveCamera(30, 1, 1, 8600)
	const sun = new T.Vector3(Math.sin(SUN_AZIMUTH), Math.tan(SUN_ELEVATION), -Math.cos(SUN_AZIMUTH)).normalize()
	const sky = buildSky(sun, invalidate)
	const sea = buildWater(renderer, sky.air)
	const key = new T.DirectionalLight(new T.Color(1, 0.592, 0.287), 4.5)
	key.position.copy(sun).multiplyScalar(145)
	key.castShadow = true
	key.shadow.mapSize.set(1536, 1024)
	Object.assign(key.shadow.camera, { left: -56, right: 56, top: 54, bottom: -9, near: 20, far: 255 })
	key.shadow.camera.updateProjectionMatrix()
	key.shadow.normalBias = 0.032
	key.shadow.bias = -0.000075
	key.shadow.radius = 1.45
	const skyFill = new T.HemisphereLight(0xfff1e5, 0x8e99af, 0.26)
	const environment = reflectedLight(sun)
	scene.environment = environment
	scene.environmentIntensity = 0.38
	const booster = buildBooster(renderer, 'low')
	const noise = bakeNoise3D(renderer)
	const plume = buildPlume('high', noise.texture)
	const vessel = buildDroneship(renderer, 'low')
	const crew = recoveryCrew()
	const contact = contactShadow()
	const heading = 0.47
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
	const active = [0],
		fins = [0, 0, 0, 0]
	let current: Flight | null = null
	let prepared = false

	scene.add(
		sky.mesh,
		sea.mesh,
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
	booster.group.add(plume.jet, plume.gg, exhaust)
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
		const poster = new URLSearchParams(window.location.search).has('capture')
		renderer.setPixelRatio(
			poster
				? Math.min(window.devicePixelRatio, 3)
				: Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(maxPixels / (width * height))),
		)
		renderer.setSize(width, height, false)
	}
	resize()
	function draw(shot: Shot, progress = 1) {
		renderer.info.reset()
		const next = compose(shot, width, height)
		view = previous && progress < 1 ? dissolve(previous, next, smooth(0, 1, progress)) : next
		const v = view
		const { time, altitude, legs, stress } = v
		const near = altitude < 125
		if (shot.run !== current) {
			current = shot.run
			mist.reset()
		}
		frameCamera(camera, v, width, height)
		sky.update(camera, time)
		sea.update(time, camera.position.y)
		vessel.group.visible = altitude < 550
		// A direct change from the opening to the still can also pass
		// through these heights. Wait for the feet and the engine cutoff.
		const secured = v.crew > 0.98 && legs === 1 && altitude <= footDrop(1) + 0.001 && v.light === 0 && stress === 0
		vessel.setSecured(secured, heading)
		crew.group.visible = secured
		contact.mesh.visible = altitude < 16
		contact.mesh.material.opacity = smooth(16, 1.8, altitude)
		// Tilt about the downrange pair of feet at impact. The legs are at
		// 45 degrees to the local roll axis, so their lever is span / (2√2).
		const roll = 0.057 * stress
		const lift = legSpan() * Math.SQRT1_2 * 0.5 * Math.sin(roll)
		booster.group.position.set(0, altitude + lift, 0)
		booster.group.rotation.set(0, heading, v.lean - roll, 'YXZ')
		booster.update({
			legs,
			gridFins: 1,
			finDeflection: fins,
			firing: v.light > 0.02 ? active : [],
			throttle: v.throttle * v.light,
			time,
		})
		booster.group.updateMatrixWorld()
		emitterAt(shot.run, shot.time, state)
		const bounce = state.impinge * v.light + (near && state.cutoff > 0 ? Math.exp(-state.cutoff / 0.175) : 0)
		const flame = plumeShape(altitude)
		const intensity = v.light * flame.brightness
		plume.setTime(time)
		plume.jet.scale.set(flame.width, flame.length, flame.width)
		for (const jet of [plume.jet, plume.gg]) {
			jet.visible = intensity > 0.001
			const gas = jet === plume.gg
			const u = jet.material.uniforms
			u.uThrottle.value = 1
			u.uIntensity.value = intensity * (gas ? 0.37 : 1.56)
			u.uSoot.value = gas ? 0.16 : 0.64
			u.uImpinge.value = state.impinge * 0.38
			u.uNear.value = state.impinge
			u.uDeck.value.set(0, 1, 0, (altitude + jet.position.y) / jet.scale.y)
		}
		exhaust.position.set(0, -1.35, 0)
		exhaust.intensity = intensity * 163 * (0.93 + 0.07 * Math.sin(time * 47))
		deckLamp.position.set(0, 2.7, 0)
		deckLamp.intensity = bounce * 675 * mist.fireLight
		mist.update({
			time: shot.time,
			fxTime: shot.time,
			nearShip: near && v.crew < 0.1,
			camera,
			emitter: state,
			stateAt: (t) => emitterAt(shot.run, t, probe),
			deckFire: bounce,
			sunWorld: sun,
			sunColor: light,
			boosterFrame: booster.group.matrixWorld,
			legs,
			budget: 84,
		})
		projection.set(0, 0, 0).project(camera)
		deck.set(((projection.x + 1) * width) / 2, ((1 - projection.y) * height) / 2)
		trails.update(shot.run, shot.offset, width, height, deck, v.span, smooth(0.35, 1, v.trails))
		film({ renderer, scene, camera, view, shot, descent, booster, plume, sky, key, vessel })
		renderer.render(scene, camera)
		// Prepare the hidden plume, deck and trajectory materials while the
		// opening poster is still on screen. This also covers paused links.
		if (!prepared) {
			prepared = true
			renderer.compile(scene, camera)
		}
		if (!host.dataset.ready && sky.ready) host.dataset.ready = 'true'
	}
	return {
		draw,
		resize,
		begin() {
			previous = view
		},
		capture(shot: Shot, progress: number) {
			draw(shot, progress)
			return canvas.toDataURL('image/jpeg', 0.92)
		},
		dispose() {
			for (const item of [contact, crew, booster, vessel, sky, sea, mist, trails, noise, plume, environment, key.shadow])
				item.dispose()
			renderer.dispose()
			canvas.remove()
		},
	}
}
