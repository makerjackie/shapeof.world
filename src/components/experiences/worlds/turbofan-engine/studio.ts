import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { AXIS, SLOW } from './airway'
import { dust } from './dust'
import { buildEngine } from './engine'
import { compose, type Pose } from './framing'
import { hangar } from './hangar'
import { lighting, shadowFragment, shadowVertex, SUN } from './light'
import { metal } from './metal'
import { DESIGN, smooth } from './model'
import { wake } from './wake'
import { workshop } from './workshop'
import dawn from './art/dawn-data.webp?url'

/** One WebGL context. The sky and the reflected highlights use the same
 * room. Cache both the sun map and the planar reflection between moves. */
export class Studio {
	readonly gl = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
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
		scene.add(place.plane, engine.engine, room.floor, this.dust.group, this.wake.group)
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
		// Oversample the moving titanium edges at desktop 1× as well.
		const ratio = Math.min(2, Math.max(1.28, window.devicePixelRatio || 1), Math.sqrt(2.45e6 / (w * h)))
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
		const blowing = this.wake.group.visible
		this.wake.group.visible = false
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
		this.wake.group.visible = blowing
	}

	draw(p: Pose, dt: number, fanAngle: number, source: number | null) {
		const { gl, camera, engine, place, lights } = this
		gl.info.reset()
		this.time += dt
		compose(camera, p, this.width, this.height)
		place.unproject.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
		lights.cut.value = p.cut
		lights.clockTime.value = this.time
		lights.air.value = p.wake
		engine.low.rotation.x = engine.fan.rotation.x = fanAngle
		engine.high.rotation.x = (-this.time * DESIGN.highRpm * Math.PI) / (30 * SLOW)
		this.wake.update(this.time, p.wake)
		this.maps(p)
		engine.details.visible = p.cut > -0.91
		this.dust.update(this.time, smooth((p.cut - 3) / 5.8), source, gl)
		gl.render(this.scene, camera)
		film({ camera, gl, delta: dt, angle: fanAngle, pose: p, source })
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
