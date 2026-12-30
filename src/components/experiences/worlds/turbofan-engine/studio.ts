import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { SLOW } from './airway'
import { burner } from './burner'
import { compressor } from './compressor'
import { cooledBlade } from './cooling'
import { throttle } from './throttle'
import { shutter } from './shutter'
import { dust } from './dust'
import { buildEngine } from './engine'
import { compose, type Pose, type Shot } from './framing'
import { hangar } from './hangar'
import { lighting, shadowFragment, shadowVertex, SUN } from './light'
import { metal } from './metal'
import { DESIGN, smooth } from './model'
import { wake } from './wake'
import { prepare } from './prepare'
import { workshop } from './workshop'
import dawn from './art/dawn-data.webp?url'

export type Motion = {
	source: number | null
	pack: number
	fuel: number
	cover: number
	heat: number
	flow: number
	drive: number
	lever: number
}

/** One WebGL context. The sky and the reflected highlights use the same
 * room. Cache both the sun map and the planar reflection between moves. */
export class Studio {
	readonly gl = new T.WebGLRenderer({
		antialias: window.devicePixelRatio < 1.75,
		alpha: false,
		powerPreference: 'high-performance',
	})
	readonly camera = new T.PerspectiveCamera(39, 1, 0.08, 100)
	private scene = new T.Scene()
	private depth = new T.DepthTexture(2048, 2048, T.UnsignedIntType)
	private shadowMap = new T.WebGLRenderTarget(2048, 2048, { depthTexture: this.depth })
	private sunCam = new T.OrthographicCamera(-6.1, 6.1, 5.25, -5.25, 0.1, 27)
	private reflection = new T.WebGLRenderTarget(640, 400, {
		minFilter: T.LinearMipmapLinearFilter,
		generateMipmaps: true,
	})
	private lights = lighting(this.depth)
	private shadow = new T.ShaderMaterial({
		uniforms: { cut: this.lights.cut },
		vertexShader: shadowVertex,
		fragmentShader: shadowFragment,
		side: T.DoubleSide,
	})
	private place = hangar(this.lights, this.reflection.texture)
	private engine = buildEngine(metal(this.lights, 'OPENING'), metal(this.lights, 'SECTION'))
	private dust = dust()
	private fixture = metal(this.lights, 'FIXTURE')
	private room = workshop(this.fixture)
	private wake = wake(this.lights, this.fixture)
	private details = new T.Group()
	private booster = compressor(this.lights)
	private burner = burner(this.lights)
	private foil = cooledBlade(this.lights)
	private throttle = throttle(this.lights)
	readonly titleEdge = this.throttle.title
	private disc = shutter(this.lights)
	private prepare = prepare([
		this.engine.details,
		this.dust.group,
		this.booster.group,
		this.burner.group,
		this.foil.group,
		this.wake.group,
		this.throttle.group,
		this.disc,
	])
	private cameraSignature = ''
	private shadowState = ''
	private closed = false
	ready = false
	width = 1
	height = 1
	time = 0

	constructor(loaded: () => void) {
		const { gl, scene, engine, place, room } = this
		this.sunCam.position
			.copy(SUN)
			.multiplyScalar(13)
			.add(new T.Vector3(2, -0.45, 0))
		this.sunCam.lookAt(2, -0.45, 0)
		this.sunCam.updateMatrixWorld()
		this.lights.lightMatrix.value.multiplyMatrices(this.sunCam.projectionMatrix, this.sunCam.matrixWorldInverse)
		this.details.add(
			this.booster.group,
			this.burner.group,
			this.foil.group,
			this.wake.group,
			this.throttle.group,
			this.disc,
		)
		scene.add(place.plane, engine.engine, room.floor, this.dust.group, this.details)
		gl.info.autoReset = false
		gl.setClearColor(0, 0)
		const map = new T.TextureLoader().load(
			dawn,
			() => {
				if (this.closed) return
				this.ready = true
				loaded()
			},
			undefined,
			() => {
				if (!this.closed) {
					this.ready = true
					loaded()
				}
			},
		)
		map.wrapS = T.RepeatWrapping
		this.lights.hall.value = map
	}

	resize(w: number, h: number) {
		this.width = w
		this.height = h
		// Preserve both device pixels at 1440 × 900. Extra MSAA is only useful at low pixel ratios.
		const ratio = Math.min(2, Math.max(1.28, window.devicePixelRatio || 1), Math.sqrt(5.19e6 / (w * h)))
		this.gl.setPixelRatio(ratio)
		this.gl.setSize(w, h, false)
		const box = Math.min(1, 830 / Math.max(w, h))
		this.reflection.setSize(Math.round(box * w), Math.round(box * h))
		this.cameraSignature = ''
	}

	private maps(p: Pose) {
		const { gl, scene, place, lights, engine, camera } = this
		const shadow = p.cut > 7.5 ? 'cut' : p.cut < -1.8 ? 'solid' : String(p.cut)
		const shift = [p.aim, p.height, p.distance, p.yaw, p.pitch, p.roll, p.lens, p.cut, p.centerX, p.centerY].join('/')
		if (shift === this.cameraSignature && shadow === this.shadowState) return
		this.cameraSignature = shift
		place.plane.visible = this.dust.group.visible = false
		engine.details.visible = false
		this.details.visible = false
		engine.fan.visible = engine.guides.visible = false
		if (shadow !== this.shadowState) {
			this.shadowState = shadow
			scene.overrideMaterial = this.shadow
			gl.setRenderTarget(this.shadowMap)
			gl.render(scene, this.sunCam)
			scene.overrideMaterial = null
		}
		lights.mirror.value = true
		gl.setRenderTarget(this.reflection)
		gl.render(scene, camera)
		gl.setRenderTarget(null)
		lights.mirror.value = false
		engine.fan.visible = engine.guides.visible = true
		place.plane.visible = true
		this.details.visible = true
	}

	draw(p: Pose, dt: number, fanAngle: number, m: Motion, shot: Shot, value: number | null) {
		const { gl, camera, engine, place, lights } = this
		gl.info.reset()
		this.time += dt
		compose(camera, p, this.width, this.height)
		place.unproject.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
		lights.cut.value = p.cut
		lights.clockTime.value = this.time
		this.prepare(gl, this.scene, camera)
		const focus = p.press + p.fire + p.blade
		lights.focus.value = focus
		lights.fire.value = p.fire
		lights.blade.value = p.blade
		lights.air.value = m.drive
		lights.wake.value = p.wake
		engine.low.rotation.x = engine.fan.rotation.x = fanAngle
		engine.high.rotation.x = (-this.time * DESIGN.highRpm * Math.PI) / (30 * SLOW)
		const { source } = m
		// Swap rotor rows at the same physical scale. The surrounding section
		// remains in place as the light falls off at the edge of the close-up.
		const magnify = p.press > 0.226
		const rear = p.fire + p.blade
		// When a move is interrupted the pose can carry several weights.
		// Never render the assembled core and a second full burner together.
		const leavingBlade = p.wake > 0 && p.blade > 0 && p.fire < 0.14
		engine.engine.visible = rear < 0.47 || (leavingBlade && p.wake > 0.166)
		this.room.floor.visible = focus < 0.68
		if (focus < 0.18) this.maps(p)
		engine.details.visible = p.cut > -0.91 && (rear < 0.141 || leavingBlade)
		engine.low.visible = engine.high.visible = engine.stators.visible = !magnify
		this.dust.update(this.time, smooth((p.cut - 3) / 5.8) * smooth((p.split - 0.29) / 0.66), source, gl, p.close)
		this.wake.update(this.time, p.wake, m.flow)
		this.booster.update(
			magnify ? p.press : 0,
			m.pack,
			fanAngle,
			engine.high.rotation.x,
			Math.min(gl.domElement.width, gl.domElement.height),
		)
		this.burner.update(p.fire > 0.184 ? p.fire : 0, m.fuel, dt)
		this.foil.update(p.blade, m.cover, m.heat)
		this.throttle.update(camera, p, m.lever, this.width, this.height)
		this.disc.visible = m.drive > 0.012
		this.disc.material.uniforms.angle.value = fanAngle % (Math.PI * 2)
		this.disc.material.uniforms.opacity.value = smooth((m.drive - 0.012) / 0.062)
		engine.rotor.visible = engine.fasteners.visible = m.drive < 0.074
		gl.render(this.scene, camera)
		film({ camera, gl, delta: dt, angle: fanAngle, pose: p, source, m, shot, value })
	}

	dispose() {
		this.closed = true
		const mats = new Set<T.Material>()
		this.scene.traverse(o => {
			if (o instanceof T.Mesh || o instanceof T.Points) {
				o.geometry.dispose()
				for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m)
			}
			if (o instanceof T.InstancedMesh) o.dispose()
		})
		mats.forEach(m => m.dispose())
		this.lights.noiseTile.value.dispose()
		this.lights.hall.value?.dispose()
		this.dust.paths.dispose()
		this.shadow.dispose()
		this.shadowMap.dispose()
		this.reflection.dispose()
		this.gl.dispose()
		this.gl.domElement.remove()
	}
}
