import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import meshUrl from './art/w2.bin?url'
import lightUrl from './art/ao.webp?url'
import roomUrl from './art/shop.webp?url'
import vertexShader from './wood.vert?raw'
import fragmentShader from './wood.frag?raw'
import { decode, type Model } from './decode'
import { frame, type Pose } from './framing'
import { shavings } from './shavings'
import { ease, lifts, movingLayer, type Part } from './model'

function randomField() {
	const pixels = new Uint8Array(256 * 256 * 4)
	let seed = 272130
	for (let i = 0; i < pixels.length; i++) {
		seed ^= seed << 13
		seed ^= seed >>> 17
		seed ^= seed << 5
		pixels[i] = seed >>> 24
	}
	const tex = new T.DataTexture(pixels, 256, 256)
	tex.generateMipmaps = true
	tex.wrapS = tex.wrapT = T.RepeatWrapping
	tex.magFilter = T.LinearFilter
	tex.minFilter = T.LinearMipmapLinearFilter
	tex.needsUpdate = true
	return tex
}

const makeShadow = () => {
	const size = 1536
	const depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType)
	depthTexture.compareFunction = T.LessEqualCompare
	depthTexture.magFilter = depthTexture.minFilter = T.LinearFilter
	return new T.WebGLRenderTarget(size, size, { depthTexture })
}
const shadowMaterial = () =>
	new T.ShaderMaterial({
		side: T.DoubleSide,
		vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
		// Keep two bytes of blocker depth for penumbra estimation. The
		// hardware comparison still uses the high-precision depth attachment.
		fragmentShader: `void main(){
    float z=gl_FragCoord.z, tail=fract(z*255.);
    gl_FragColor=vec4(z-tail/255.,tail,0.,1.);
  }`,
	})

/** The back wall is out of focus. The bench and the joinery share a real
 * light-space depth buffer, so turning the wood changes its cast shadow. */
function wall(room: T.Texture) {
	const uniforms = { room: { value: room }, ratio: { value: 1 }, clock: { value: 0 }, pitch: { value: 0 } }
	const material = new T.ShaderMaterial({
		uniforms,
		depthTest: false,
		depthWrite: false,
		vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,1.,1.);}',
		fragmentShader: `
      varying vec2 at;
      uniform sampler2D room;
      uniform float ratio,clock,pitch;
      float random(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
      void main(){
        vec2 p=at;
        p.x=(p.x-.5)*min(1.,ratio*.625)+mix(.733,.5,smoothstep(.4,1.52,ratio));
        p.y=.894+(p.y-1.)*min(1.,1.6/ratio)-pitch*.34;
        vec3 c=texture2D(room,p).rgb;
        vec2 r=(p-vec2(.88,.89))*vec2(1.6,1.);
        float halo=exp(-dot(r,r)*5.5);
        c=mix(c*vec3(.87,.89,.956),c, .38*halo)+vec3(.146,.107,.076)*halo;
        // Sparse motes in the path from the transom.
        vec2 k=vec2(at.x*ratio,at.y)*12.+vec2(.025*clock,-.033*clock);
        vec2 cell=floor(k);
        vec2 dotPos=vec2(random(cell*3.),random(cell-7.));
        vec2 v=fract(k)-(.1+dotPos*.8);
        float dust=exp(-dot(v,v)*3800.)*pow(random(cell+31.),3.);
        c+=vec3(.32,.26,.17)*dust*max(.23,halo);
        gl_FragColor=vec4(c+(random(gl_FragCoord.xy)-.5)*.013,1.);
      }`,
	})
	const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
	mesh.renderOrder = -20
	mesh.frustumCulled = false
	return mesh
}

type Timber = { piece: Part; object: T.Mesh<T.BufferGeometry, T.ShaderMaterial> }
export class Workshop {
	private renderer: T.WebGLRenderer
	private scene = new T.Scene()
	private lamp = new T.OrthographicCamera(-1, 1, 1, -1, 100, 15000)
	private camera = new T.PerspectiveCamera(22, 1, 360, 78000)
	private pieces = new T.Group()
	private model: Model | null = null
	private wood: Timber[] = []
	private depth = makeShadow()
	private shadow = shadowMaterial()
	private light = new T.Texture()
	private room = new T.Texture()
	private wall = wall(this.room)
	private grain = randomField()
	private shared = {
		sun: { value: new T.Vector3(1.01, 0.942, 1.128).normalize() },
		lamp: { value: new T.Matrix4() },
		sunShadow: { value: this.depth.depthTexture },
		sunDistance: { value: this.depth.texture },
		noiseMap: { value: this.grain },
		visibility: { value: this.light },
		viewport: { value: new T.Vector2(1, 1) },
		sweep: { value: 1 },
		turn: { value: 0 },
		opened: { value: 0 },
		widthMm: { value: 1 },
	}
	private oldYaw = NaN
	private oldPull = NaN
	private titleBottom = 0
	private toolsTop = 0
	private w = 0
	private h = 0
	private disposed = false
	private request = new AbortController()
	pivot = { x: 0.666, y: 0.46, pitch: 0.282 }

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
		this.renderer.info.autoReset = false
		this.renderer.outputColorSpace = T.LinearSRGBColorSpace
		this.renderer.setClearColor(0xffffff)
		this.scene.add(this.wall, this.pieces)
		this.pieces.layers.enable(1)
		this.lamp.layers.set(1)
		const table = new T.PlaneGeometry(22400, 9000)
		table.rotateX(-Math.PI / 2)
		table.rotateY(-0.185)
		table.translate(0, -0.04, 1420)
		table.setAttribute('wear', new T.BufferAttribute(new Float32Array(4), 1))
		const bench = new T.Mesh(table, this.material())
		bench.material.transparent = true
		bench.material.depthWrite = false
		bench.renderOrder = 3
		this.scene.add(bench)
		const curls = new T.Mesh(shavings(), this.material())
		curls.layers.enable(1)
		curls.name = 'bench-shavings'
		curls.material.defines = { SHAVING: 1 }
		curls.material.side = T.DoubleSide
		this.scene.add(curls)
	}

	private material(p?: Part, seed = 1) {
		const centre = new T.Vector3(),
			axis = new T.Vector3(1, 0, 0),
			stock = new T.Vector4(seed, 0, 0, 0)
		if (p) {
			const lo = new T.Vector3(...p.min),
				hi = new T.Vector3(...p.max)
			centre.addVectors(lo, hi).multiplyScalar(0.5)
			axis.set(0, 0, 0)
			axis[p.grain] = 1
			stock.y = (hi[p.grain] - lo[p.grain]) * 0.5
			// On the transverse arm, bring the paint right up to the lap.
			stock.z = p.id === 'nidao' ? stock.y - 108 : Math.min(69, stock.y * 0.57)
			stock.w = p.grain === 'y' ? Math.min(31, stock.y * 0.44) : 12
		}
		return new T.ShaderMaterial({
			vertexShader,
			fragmentShader,
			defines: p ? {} : { TABLE: 1 },
			uniforms: {
				...this.shared,
				centre: { value: centre },
				axis: { value: axis },
				stock: { value: stock },
				air: { value: new T.Vector2() },
				mark: { value: 0 },
			},
		})
	}

	async load() {
		const loader = new T.ImageLoader()
		const [model, room, light] = await Promise.all([
			fetch(meshUrl, { signal: this.request.signal }).then(async (response) => {
				if (!response.ok) throw Error('Missing bracket')
				return decode(new Uint8Array(await response.arrayBuffer()))
			}),
			loader.loadAsync(roomUrl),
			loader.loadAsync(lightUrl),
		])
		if (this.disposed) return
		this.model = model
		this.room.image = room
		this.room.needsUpdate = true
		this.light.image = light
		this.light.flipY = false
		this.light.generateMipmaps = false
		this.light.minFilter = T.LinearFilter
		this.light.needsUpdate = true
		const attrs = {
			position: new T.BufferAttribute(model.position, 3),
			normal: new T.BufferAttribute(model.normal, 3, true),
			wear: new T.BufferAttribute(model.wear, 1, true),
			uv: new T.BufferAttribute(model.uv, 2, true),
		}
		for (const [i, piece] of model.parts.entries()) {
			const geometry = new T.BufferGeometry()
			for (const [key, attribute] of Object.entries(attrs)) geometry.setAttribute(key, attribute)
			const idx = model.index.subarray(piece.offset, piece.offset + piece.count)
			geometry.setIndex(new T.BufferAttribute(idx, 1))
			geometry.boundingBox = new T.Box3(new T.Vector3(...piece.min), new T.Vector3(...piece.max))
			geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new T.Sphere())
			const object = new T.Mesh(geometry, this.material(piece, (i + 1) * 7.137))
			object.layers.enable(1)
			object.name = piece.id
			this.pieces.add(object)
			this.wood.push({ piece, object })
		}
	}

	resize(width: number, height: number, titleBottom: number, toolsTop: number) {
		if (width < 1 || height < 1) return
		if (titleBottom) this.titleBottom = titleBottom
		if (toolsTop) this.toolsTop = toolsTop
		if (width === this.w && height === this.h) return
		this.w = width
		this.h = height
		const pixels = Math.min(2.2, Math.max(devicePixelRatio, 1.2), Math.sqrt(2.7e6 / (width * height)))
		this.renderer.setPixelRatio(pixels)
		this.renderer.setSize(width, height, false)
		this.renderer.getDrawingBufferSize(this.shared.viewport.value)
		this.wall.material.uniforms.ratio.value = width / height
	}

	private sunlight(y: number) {
		const { lamp, renderer, shared, scene } = this
		const mid = new T.Vector3(0, 1023 + y * 0.5, 0)
		const radius = 2120 + y * 0.46
		lamp.position.copy(mid).addScaledVector(shared.sun.value, 7100)
		lamp.lookAt(mid)
		lamp.right = lamp.top = radius
		lamp.left = lamp.bottom = -radius
		lamp.updateProjectionMatrix()
		lamp.updateMatrixWorld()
		shared.lamp.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse)
		shared.widthMm.value = 2 * radius
		renderer.setRenderTarget(this.depth)
		scene.overrideMaterial = this.shadow
		renderer.render(scene, lamp)
		renderer.setRenderTarget(null)
		scene.overrideMaterial = null
	}

	draw(pose: Pose, time: number) {
		if (!this.model || !this.w || this.disposed) return
		const { renderer, shared } = this
		renderer.info.reset()
		const y = lifts(pose.pull),
			active = movingLayer(pose.pull)
		this.pivot = frame(this.camera, this.w, this.h, pose, this.model.parts, y, this.titleBottom, this.toolsTop)
		this.wall.material.uniforms.clock.value = time
		this.wall.material.uniforms.pitch.value = this.pivot.pitch - 0.283
		this.pieces.rotation.y = shared.turn.value = pose.yaw
		shared.sweep.value = ease(time / 4.6)
		shared.opened.value = pose.pull
		const marking = this.wood.find((t) => t.piece.level === active && !t.piece.id.endsWith('-1'))
		for (const { object, piece } of this.wood) {
			const i = piece.level,
				u = object.material.uniforms
			object.position.y = y[i]
			const up = (y[i + 1] ?? y[i]) - y[i],
				down = y[i] - (y[i - 1] ?? 0)
			u.air.value.set(1 - Math.exp(-up / 52), 1 - Math.exp(-down / 52))
			u.mark.value = pose.chapter * Number(piece === marking?.piece)
		}
		if (this.oldYaw !== pose.yaw || this.oldPull !== pose.pull) {
			this.sunlight(y.at(-1)!)
			this.oldYaw = pose.yaw
			this.oldPull = pose.pull
		}
		film({ camera: this.camera, scene: this.scene, pose, renderer, parts: this.model.parts })
		renderer.render(this.scene, this.camera)
	}

	photo() {
		return this.renderer.domElement.toDataURL('image/jpeg', 0.94)
	}
	dispose() {
		this.disposed = true
		this.request.abort()
		this.depth.dispose()
		this.shadow.dispose()
		this.room.dispose()
		this.grain.dispose()
		this.light.dispose()
		this.scene.traverse((o) => {
			if (o instanceof T.Mesh) {
				o.geometry.dispose()
				o.material.dispose()
			}
		})
		this.renderer.dispose()
	}
}
