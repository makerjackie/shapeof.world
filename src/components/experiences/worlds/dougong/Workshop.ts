import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import meshUrl from './art/w2.bin?url'
import lightUrl from './art/ao.webp?url'
import roomUrl from './art/shop.webp?url'
import gardenUrl from './art/shower.webp?url'
import { Pagoda } from './pagoda'
import { Projection, revealSeat, setback } from './projection'
import vertexShader from './wood.vert?raw'
import lighting from './light.glsl?raw'
import contactShader from './contact.glsl?raw'
import { contactUniforms, loadPath, type Seat } from './contacts'
import grainShader from './wood.frag?raw'
import yardVertex from './yard.vert?raw'
import yardShader from './yard.frag?raw'
import { Bench, centreOf, kitIndex, placeOf, mixPlace, up, type Carry } from './assembly'
import { drip, eave, overhang } from './survey'
import { paving, groundY, plinth, postH, rainGarden, roof, support, wind } from './eaves'
import { showers } from './rain'
import { decode, type Model } from './decode'
import { frame, levels, screen, shot, dissolve, towerSpan } from './framing'
import {
	kit,
	kitLayer,
	inkPlane,
	compression,
	pressure,
	reachAt,
	slideFraction,
	swayAt,
	type Chapter,
	type Pose,
} from './story'
import { shavings } from './shavings'
import { blend, clamp, ease, movingLayer, overview, type Part } from './model'
export type Change = { from: Pose; progress: number }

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
function wall(room: T.Texture, horizon: T.Texture, garden: T.Texture) {
	const uniforms = {
		garden: { value: garden },
		mask: { value: new T.Vector2() },
		horizon: { value: horizon },
		dusk: { value: 0 },
		far: { value: 0 },
		height: { value: 0.5 },
		weather: { value: 0 },
		room: { value: room },
		ratio: { value: 1 },
		clock: { value: 0 },
		pitch: { value: 0 },
		eye: { value: new T.Vector4() },
		orbit: { value: 0 },
	}
	const material = new T.ShaderMaterial({
		uniforms,
		depthWrite: false,
		vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,1.,1.);}',
		fragmentShader: `
      varying vec2 at;
      uniform sampler2D room,horizon,garden;
      uniform float dusk,height,far;
      uniform float ratio,clock,pitch,weather,orbit;
      uniform vec2 mask;
      uniform vec4 eye;
      // Back-project a ray onto each of the three shop planes. Distances
      // are from the plate camera, with the lens focused on the work.
      vec4 plate(vec2 p,float depth,float index){
        vec2 uv=.5+(p*(depth+eye.z)/eye.w+eye.xy)/depth;
        uv=clamp(uv,.004,.996);
        return texture2D(room,vec2(uv.x,(uv.y+index)/3.));
      }
      float random(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
      void main(){
        float alpha=mask.x>0.?mask.x*smoothstep(mask.y-.094,mask.y+.009,at.y):1.;
        if(alpha<.001){gl_FragColor=vec4(0.);return;}
        vec2 p=(at-.5)*min(vec2(1.),vec2(ratio*.646,1.55/ratio));
        p.x+=.131*(1.-smoothstep(.4,1.47,ratio));
        p.y-=pitch*.181;
        vec3 c=vec3(0.);
        if(max(dusk,weather)<1.){
          vec4 skylight=plate(p,7.6,2.);
          vec4 rack=plate(p,6.1,1.);
          vec4 bench=plate(p,4.05,0.);
          bench.rgb*=1.-.34*smoothstep(.117,.355,bench.r);
          c=mix(mix(skylight.rgb,rack.rgb,rack.a),bench.rgb,bench.a);
          vec2 r=(p-vec2(.37,.28))*vec2(1.36,1.);
          float halo=exp(-dot(r,r)*5.2);
          float beam=p.x-p.y*.612;
          float shaft=smoothstep(.035,.18,beam)*(1.-smoothstep(.28,.48,beam));
          c=c*vec3(.708,.754,.781)+vec3(.063,.082,.098);
          c+=vec3(.133,.157,.175)*(halo*(.64+.35*shaft)+.27*shaft)*(1.17-c.r);
          c+=vec3(.018,.022,.025)*smoothstep(-.41,.33,p.x);
          // Sparse motes in the path from the transom.
          vec2 k=vec2(at.x*ratio,at.y)*12.+vec2(.025*clock,-.033*clock);
          vec2 cell=floor(k);
          vec2 dotPos=vec2(random(cell*3.),random(cell-7.));
          vec2 v=fract(k)-(.1+dotPos*.8);
          float dust=exp(-dot(v,v)*3800.)*pow(random(cell+31.),3.);
          c+=vec3(.36,.36,.34)*dust*max(.32,halo);
          c=mix(c,c.bgr*vec3(.53,.71,.89)+vec3(.08,.114,.129)*at.y,weather);
        }
        if(dusk+weather>.0001) {
          float ratioX=min(1.,.61*ratio);
          if(dusk>.0){
            vec2 sky=vec2(.5+(at.x-.5)*ratioX/3.12+orbit*.15915494,(at.y-height)*.934+.118);
            vec3 sunset=texture2D(horizon,sky).rgb;
            c=mix(c,sunset,dusk);
          }
          if(weather>.0){
            vec2 back=vec2((1.-at.x)*mix(.53,1.,ratioX),.036+.91*at.y);
            vec3 wash=texture2D(garden,back).rgb;
            c=mix(c,wash*vec3(.8,.855,.914),weather);
          }
        }
        gl_FragColor=vec4(c+(random(gl_FragCoord.xy)-.5)*.013,alpha);
      }`,
	})
	const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
	// Draw the background at the far plane after opaque geometry. In a
	// close-up most fragments can be rejected before sampling any layers.
	mesh.renderOrder = 2
	mesh.frustumCulled = false
	return mesh
}

type Prop = T.Mesh<T.BufferGeometry, T.ShaderMaterial>
type Timber = { piece: Part; object: Prop; centre: T.Vector3 }
type SetPieces = { post: Prop; stone: Prop; eave: Prop; wings?: Prop; rain: Prop; wall: Prop; ground: Prop }
export class Workshop {
	private renderer: T.WebGLRenderer
	private scene = new T.Scene()
	private lamp = new T.OrthographicCamera(-1, 1, 1, -1, 100, 15000)
	private camera = new T.PerspectiveCamera(22, 1, 360, 78000)
	private pieces = new T.Group()
	private model: Model | null = null
	private seats: Seat[] = []
	private projection?: Projection
	private wood: Timber[] = []
	private depth = makeShadow()
	// Only the rain chapter allocates this target on the GPU. The floor
	// samples a reflection of layer 2, so neither it nor the rain can
	// feed back into the image. Cache across stationary shower frames.
	private water = new T.WebGLRenderTarget(1, 1)
	private reflected = new T.PerspectiveCamera()
	private reflectedView = ''
	private shadow = shadowMaterial()
	private light = new T.Texture()
	private room = new T.Texture()
	private horizon = new T.Texture()
	private garden = new T.Texture()
	private wall = wall(this.room, this.horizon, this.garden)
	private headroom = wall(this.room, this.horizon, this.garden)
	private pagoda?: Pagoda
	private streaming?: Promise<void>
	private grain = randomField()
	private shared = {
		sun: { value: new T.Vector3(1.06, 1.04, 0.955).normalize() },
		lamp: { value: new T.Matrix4() },
		sunShadow: { value: this.depth.depthTexture },
		court: { value: this.water.texture },
		sunDistance: { value: this.depth.texture },
		noiseMap: { value: this.grain },
		visibility: { value: this.light },
		viewport: { value: new T.Vector2(1, 1) },
		sweep: { value: 1 },
		turn: { value: 0 },
		opened: { value: 0 },
		closeup: { value: 0 },
		widthMm: { value: 1 },
		dusk: { value: 0 },
		rain: { value: 0 },
		clock: { value: 0 },
		rainEdge: { value: new T.Vector2() },
		load: { value: 0 },
		plateShadow: { value: 1 },
		path: { value: -1 },
		beam: { value: 0 },
		slide: { value: 0 },
		postHeight: { value: 0 },
	}
	private oldLight = ''
	private readonly multisample: boolean
	private fixtures?: SetPieces
	private bench: Prop
	private curls: Prop
	private ghost?: Prop
	private footprints = kit.map(() => new T.Vector4(0, 0, 0, 0))
	table?: Bench
	get screen() {
		return screen(this.w, this.h, this.titleBottom, this.toolsTop)
	}
	private showTitle = -1
	private showCaption = -1
	private titleBottom = 0
	private toolsTop = 0
	private w = 0
	private h = 0
	private disposed = false
	private request = new AbortController()
	pivot = { x: 0.666, y: 0.46, pitch: 0.282 }

	constructor(
		canvas: HTMLCanvasElement,
		private refresh: () => void,
		private failed: () => void,
	) {
		this.renderer = new T.WebGLRenderer({
			canvas,
			antialias: true,
			alpha: false,
			powerPreference: 'high-performance',
		})
		this.multisample = !!this.renderer.getContext().getContextAttributes()?.antialias
		this.renderer.info.autoReset = false
		this.renderer.outputColorSpace = T.LinearSRGBColorSpace
		this.renderer.setClearColor(0xffffff)
		this.scene.add(this.wall, this.pieces, this.headroom)
		const cover = this.headroom
		cover.name = 'headroom'
		cover.material.uniforms = { ...this.wall.material.uniforms, mask: cover.material.uniforms.mask }
		cover.material.transparent = true
		cover.material.depthTest = false
		cover.renderOrder = 7
		this.wall.layers.enable(2)
		this.pieces.layers.enable(1)
		this.lamp.layers.set(1)
		const table = new T.PlaneGeometry(59000, 14500)
		table.rotateX(-Math.PI / 2)
		table.rotateY(-0.185)
		table.translate(0, -0.04, 4040)
		table.setAttribute('wear', new T.BufferAttribute(new Float32Array(4), 1))
		const bench = (this.bench = new T.Mesh(table, this.material()))
		bench.material.transparent = true
		bench.material.depthWrite = false
		bench.renderOrder = 3
		this.scene.add(bench)
		const curls = (this.curls = new T.Mesh(shavings(), this.material()))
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
			// Mark just outside the actual cheek of the mortise.
			stock.z = p.id === 'nidao' ? stock.y - 77 : p.id === 'short-x' ? stock.y - 95 : Math.min(69, stock.y * 0.57)
		}
		return new T.ShaderMaterial({
			vertexShader,
			fragmentShader: lighting + contactShader + grainShader,
			alphaToCoverage: !!p && this.multisample,
			defines: p ? {} : { TABLE: 1 },
			uniforms: {
				...this.shared,
				...contactUniforms(this.seats, p?.id ?? ''),
				coverage: { value: 1 },
				footprints: { value: this.footprints },
				clipAt: { value: 10000 },
				clipBase: { value: -10000 },
				centre: { value: centre },
				axis: { value: axis },
				stock: { value: stock },
				air: { value: new T.Vector2() },
				mark: { value: 0 },
				seated: { value: 0 },
				registerCut: { value: 0 },
				inkPlane: { value: new T.Vector3(inkPlane.x, inkPlane.z, inkPlane.slope) },
				pressure: { value: 0 },
				wet: { value: 0 },
			},
		})
	}

	async load(chapter: Chapter) {
		const loader = new T.ImageLoader()
		const [model, room, light, garden] = await Promise.all([
			fetch(meshUrl, { signal: this.request.signal }).then(async (response) => {
				if (!response.ok) throw Error('Missing bracket')
				return decode(new Uint8Array(await response.arrayBuffer()))
			}),
			loader.loadAsync(roomUrl),
			loader.loadAsync(lightUrl),
			loader.loadAsync(gardenUrl),
		])
		if (this.disposed) return
		this.model = model
		this.seats = loadPath(model)
		this.garden.image = garden
		this.garden.needsUpdate = true
		this.room.image = room
		this.room.needsUpdate = true
		this.light.image = light
		this.light.flipY = false
		this.light.generateMipmaps = false
		this.light.minFilter = T.LinearFilter
		this.light.needsUpdate = true
		this.projection = new Projection(model)
		const attrs = {
			position: this.projection.position,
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
			this.wood.push({ piece, object, centre: centreOf(piece) })
		}
		this.table = new Bench(
			this.camera,
			model.parts,
			this.wood.map((k) => k.object),
		)
		this.ghost = new T.Mesh(
			this.wood[0].object.geometry,
			new T.ShaderMaterial({
				transparent: true,
				depthWrite: false,
				vertexShader: `varying vec3 n,v; attribute float wear; varying float rim; void main(){
				rim=wear;
				vec4 p=modelMatrix*vec4(position,1.);
				n=mat3(modelMatrix)*normal;
				v=cameraPosition-p.xyz;
				gl_Position=projectionMatrix*viewMatrix*p;
			}`,
				fragmentShader: `varying vec3 n,v; varying float rim; void main(){
				float edge=pow(1.-abs(dot(normalize(n),normalize(v))),3.);
				gl_FragColor=vec4(.964,.975,.956,.126+.249*edge+.304*rim);
			}`,
			}),
		)
		this.ghost.renderOrder = 5
		this.pieces.add(this.ghost)
		if (chapter === 'tower') await this.warm()
	}

	private makeSet() {
		const add = (geometry: T.BufferGeometry, name = '', shadows = true) => {
			const mesh = new T.Mesh(
				geometry,
				new T.ShaderMaterial({
					alphaToCoverage: shadows && this.multisample,
					defines: shadows ? {} : { PAVING: 1 },
					vertexShader: yardVertex,
					fragmentShader: lighting + contactShader + yardShader.replaceAll('WIND_X', String(wind)),
					side: shadows ? T.DoubleSide : T.FrontSide,
					uniforms: {
						...this.shared,
						...contactUniforms(this.seats, name),
						pedestal: { value: Number(name === 'post') },
						wallSection: { value: 0 },
						roofLine: { value: 0 },
						coverage: { value: 1 },
					},
				}),
			)
			if (name) mesh.name = name
			if (shadows) {
				mesh.layers.enable(1)
				mesh.layers.enable(2)
			}
			this.pieces.add(mesh)
			return mesh
		}
		const rain = showers(this.shared)
		this.pieces.add(rain)
		return {
			post: add(support(), 'post'),
			stone: add(plinth()),
			eave: add(roof(), 'rafters'),
			wall: add(rainGarden()),
			ground: add(paving(), '', false),
			rain,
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

	private sunlight(y: number, sceneDepth: number, refresh: boolean) {
		const { lamp, renderer, shared, scene } = this
		const mid = new T.Vector3(0, 1023 + y * 0.5 - sceneDepth * 0.4, 0)
		const radius = 2280 + y * 0.48 + sceneDepth * 0.7
		lamp.position.copy(mid).addScaledVector(shared.sun.value, 7100)
		lamp.lookAt(mid)
		lamp.right = lamp.top = radius
		lamp.left = lamp.bottom = -radius
		lamp.updateProjectionMatrix()
		lamp.updateMatrixWorld()
		shared.lamp.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse)
		shared.widthMm.value = 2 * radius
		if (!refresh) return
		renderer.setRenderTarget(this.depth)
		scene.overrideMaterial = this.shadow
		renderer.render(scene, lamp)
		renderer.setRenderTarget(null)
		scene.overrideMaterial = null
	}

	private reflect(floor: number) {
		const { camera, reflected, water, renderer, scene } = this
		const key = [
			this.w,
			this.h,
			...camera.projectionMatrix.elements,
			...camera.position.toArray(),
			...camera.quaternion.toArray(),
			this.oldLight,
		].join(',')
		if (key === this.reflectedView) return
		this.reflectedView = key
		const scale = Math.min(0.64, 870 / Math.max(this.w, this.h))
		water.setSize(Math.round(this.w * scale), Math.round(this.h * scale))
		reflected.copy(camera, false)
		reflected.layers.set(2)
		reflected.position.y = 2 * floor - camera.position.y
		reflected.rotation.x = -camera.rotation.x
		// The off-centre projection around the title is mirrored too.
		reflected.projectionMatrix.elements[9] *= -1
		reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
		reflected.updateMatrixWorld()
		renderer.setRenderTarget(water)
		renderer.render(scene, reflected)
		renderer.setRenderTarget(null)
	}

	// A direct jump from the first chapter can outrun the exterior download.
	// Hold the last view and resume the move from its start when it is ready.
	canPullBack() {
		if (this.pagoda) return true
		this.captions(0, 0)
		void this.warm()
		return false
	}
	private captions(title: number, caption: number) {
		if (title === this.showTitle && caption === this.showCaption) return
		this.showTitle = title
		this.showCaption = caption
		const style = this.renderer.domElement.parentElement?.style
		style?.setProperty('--dg-title', String(title))
		style?.setProperty('--dg-body', String(caption))
	}
	private warm() {
		if (this.streaming) return this.streaming
		const { clientWidth: w, clientHeight: h } = this.renderer.domElement
		const { phone, low } = this.w ? this.screen : screen(w, h, 0, 0)
		const small = phone || low || window.matchMedia('(pointer: coarse)').matches
		return (this.streaming = Pagoda.make(small, this.renderer, this.grain, this.horizon, this.request.signal)
			.then((t) => {
				if (!t) return
				this.pieces.add(t.group)
				this.pagoda = t
				this.refresh()
			})
			.catch(() => {
				if (!this.disposed) this.failed()
			}))
	}
	draw(pose: Pose, time: number, change?: Change, hand?: Carry, selected = -1, returning?: Carry) {
		if (!this.model || !this.w || this.disposed) return
		const { renderer, shared, screen: s } = this
		renderer.info.reset()
		const f = change?.progress ?? 1,
			prev = change?.from ?? pose
		const mix = (a: number, b: number) => blend(a, b, f)
		const weight = (id: Chapter) => mix(Number(prev.chapter === id), Number(pose.chapter === id))
		const play = (p: Pose, chapter: Chapter, otherwise: number) => (p.chapter === chapter ? p.action : otherwise)
		const phase = (id: Chapter, otherwise: number) => mix(play(prev, id, otherwise), play(pose, id, otherwise))
		const fit = weight('fit'),
			press = weight('press'),
			reach = weight('reach'),
			shake = weight('shake'),
			tower = weight('tower')
		const lab = press + reach + shake
		if (lab + tower > 0) this.warm()
		const retreat = phase('tower', 0)
		// When entering from the rain or load chapter, lower the section
		// before bringing up the exterior. They never draw over each other.
		const above = ease((tower - 0.4) / 0.6)
		const cut = 1 - ease(tower / 0.4)
		const loadOf = (p: Pose) => (p.chapter === 'press' ? compression(p) : 1)
		const load = mix(loadOf(prev), loadOf(pose))
		const trace = (pose.chapter === 'press' ? pose : prev).trace
		shared.path.value = trace
		shared.beam.value = trace > 0 && load >= 1 ? press * press * ease(trace / 0.035) : 0
		const travel = reachAt(phase('reach', 1))
		const y = levels(pose)
		if (change)
			levels(prev).forEach((v, i) => {
				y[i] = mix(v, y[i])
			})
		const pull = mix(prev.pull, pose.pull),
			active = movingLayer(pull)
		const next = shot(s, pose, this.model.parts)
		const lens = change ? dissolve(shot(s, prev, this.model.parts), next, f) : next
		this.pivot = frame(this.camera, s, lens)
		// Leave the near eave unobstructed. In portrait wait for the top
		// of the spire to clear the lettering during the pullback.
		const title =
			pose.chapter === 'tower' ? (s.phone ? ease((retreat - 0.816) / 0.166) : ease((retreat - 0.06) / 0.219)) : 1
		const caption =
			pose.chapter === 'tower' ? (s.phone ? ease((retreat - 0.903) / 0.094) : ease((retreat - 0.714) / 0.261)) : 1
		this.captions(title, caption)
		const yaw = lens.yaw
		this.pieces.rotation.y = shared.turn.value = yaw
		const slide = mix(prev.base, pose.base) * (1 - 0.78 * phase('shake', 0))
		this.pieces.position.x = shared.slide.value = slide
		const slip = mix(prev.slip, pose.slip),
			tilt = swayAt(slip)
		this.wall.material.uniforms.clock.value = shared.clock.value = time
		this.wall.material.uniforms.weather.value = shared.rain.value = reach
		this.wall.material.uniforms.pitch.value = this.pivot.pitch - 0.283
		// Parallax stops at the edge of the rendered plates. Zoom and
		// off-centre compositions remain continuous through a close-up.
		this.wall.material.uniforms.eye.value.set(
			0.138 * Math.tanh(lens.at.x / 533) - 0.46 * Math.tanh(mix(prev.x, pose.x)),
			0.156 * Math.tanh((lens.at.y - 1023) / 772) + 0.4 * Math.tanh(mix(prev.y, pose.y)),
			0.43 * Math.tanh((lens.distance - 6620) / 3570),
			1.14 + 0.4 * Math.log(mix(prev.zoom, pose.zoom)),
		)
		this.wall.material.uniforms.dusk.value = tower
		this.wall.material.uniforms.orbit.value = yaw + 0.36 - 0.34 * (1 - retreat)
		this.wall.material.uniforms.height.value = 1 - lens.cy + (Math.tan(lens.pitch) * lens.distance) / lens.span
		// In portrait the lifted timbers pass out of focus under the copy.
		// Continue the same window up to the header, with a soft edge.
		const mask = s.phone
			? weight('open') * ease(pull / 0.079) * (1 - overview(pull)) + shake * phase('shake', 0)
			: 0
		this.headroom.visible = mask > 0.0001
		this.headroom.material.uniforms.mask.value.set(
			mask,
			1 - Math.min(0.39, this.titleBottom / s.h + 0.064 - 0.049 * shake),
		)
		shared.sweep.value = ease(time / 4.6)
		shared.opened.value = pull
		shared.closeup.value = weight('open') * ease(pull / 0.09) * (1 - overview(pull)) + phase('shake', 0)
		shared.load.value = load * press
		shared.dusk.value = tower
		shared.sun.value.set(1.06, 1.04 + 0.24 * reach, 0.955 - 1.67 * reach).normalize()
		if (this.pagoda) {
			shared.sun.value.lerp(this.pagoda.sun.clone().applyAxisAngle(up, yaw), tower).normalize()
			this.pagoda.frame(this.camera, time, above, retreat, shared.viewport.value, towerSpan(s))
		}
		shared.plateShadow.value = 1 - lab - tower
		const stage = lab + tower
		const post = (shared.postHeight.value = blend(942, postH, reach + tower))
		const floor = -(post + 376.5) * stage
		this.bench.position.y = floor
		this.curls.position.y = floor
		this.bench.visible = tower + reach < 1
		this.curls.visible = stage < 0.01 && fit < 0.1
		this.bench.material.uniforms.coverage.value = 1 - tower - reach
		if (stage > 0 && !this.fixtures) this.fixtures = this.makeSet()
		const edge = setback(travel)
		this.projection?.move(travel)
		if (this.fixtures) {
			const set = this.fixtures
			const show = (prop: Prop, v: number) => {
				prop.visible = v > 0.001
				prop.material.uniforms.coverage.value = v
			}
			show(set.post, stage)
			set.post.scale.y = post / postH
			show(set.stone, lab * cut)
			set.stone.position.y = postH - post
			show(set.wall, reach * cut)
			set.wall.material.uniforms.wallSection.value = 1
			set.eave.material.uniforms.roofLine.value = 1
			show(set.ground, reach * cut)
			set.ground.material.transparent = true
			set.ground.material.depthWrite = false
			set.ground.renderOrder = 2
			set.rain.visible = reach * cut > 0
			show(set.eave, (press + reach) * cut)
			// The last third of the push settles the contact planes.
			const rise = y[15] + (1 - ease(load / 0.36)) * 923 + edge * Math.tan(eave.slope)
			set.eave.position.set(0, rise, -edge)
			if (reach > 0 && !set.wings) {
				const source = set.eave.material
				const wings = new T.Mesh(
					roof(true),
					new T.ShaderMaterial({
						vertexShader: source.vertexShader,
						fragmentShader: source.fragmentShader,
						side: T.DoubleSide,
						alphaToCoverage: this.multisample,
						uniforms: { ...source.uniforms, coverage: { value: 0 } },
					}),
				)
				wings.layers.enable(1)
				wings.layers.enable(2)
				this.pieces.add(wings)
				set.wings = wings
			}
			if (set.wings) {
				show(set.wings, reach * cut)
				set.wings.position.copy(set.eave.position)
			}
			shared.rainEdge.value.set(overhang - edge, drip + rise)
		}
		const markLevel = active === 7 || active === 4 ? active - 1 : active
		const marking = this.wood.find((t) => t.piece.level === markLevel && !t.piece.id.endsWith('-1'))
		for (const v of this.footprints) v.w = 0
		for (const { object, piece, centre } of this.wood) {
			const i = piece.level,
				u = object.material.uniforms
			const index = kitIndex(piece.id)
			const show = (p: Pose) => p.chapter !== 'fit' || i <= 4 || i === 6 || i === 7 || (i === 5 && p.built >= 3)
			const alpha = mix(Number(show(prev)), Number(show(pose)))
			object.visible = alpha > 0.001
			if (!object.visible) continue
			u.coverage.value = alpha
			object.position.set(0, y[i], tilt.travel * slideFraction(piece))
			object.rotation.set(tilt.angle, 0, 0)
			if (slip) {
				object.position.applyQuaternion(object.quaternion)
				object.position.y += tilt.rise
			}
			u.seated.value = 0
			u.clipAt.value = 10000
			u.clipBase.value = -10000
			let mark = weight('open') * (1 - overview(pull)) * Number(piece === marking?.piece)
			let upAir = 0,
				downAir = 0
			if (fit > 0) {
				const current = pose.chapter === 'fit' ? pose : prev
				const staying = i <= (kitLayer[current.built - 1] ?? 1)
				if (index >= 0) {
					const home = { at: centre, angle: 0, roll: 0, free: 0 }
					const place = placeOf(piece, current, s, returning?.index === index ? returning : hand)
					const item = mixPlace(home, place, fit)
					object.rotation.set(0, item.angle, item.roll, 'ZYX')
					object.position.add(item.at).sub(centre.clone().applyQuaternion(object.quaternion))
					u.seated.value = item.free
					const stock = item.at.clone().applyAxisAngle(up, yaw)
					this.footprints[index].set(
						stock.x,
						stock.z,
						yaw + item.angle + (piece.grain === 'z' ? Math.PI / 2 : 0),
						item.free * (1 - ease((item.at.y - 0.5 * (piece.max[1] - piece.min[1])) / 280)),
					)
					if (index === (hand?.index ?? (selected >= 0 ? selected : current.built))) mark = fit
					if (!staying) upAir = downAir = fit
				}
				if (i === (kitLayer[current.built - 1] ?? 1) || (i === 5 && current.built === 3) || i === 7) upAir = fit
				if (i === 5 && current.built === 3) {
					object.position.y += fit * 148 * (1 - ease((time - this.pinStart) / 0.225))
				}
			}
			if (reach > 0) {
				// Only the outboard end passes the plane of this elevation.
				const front = piece.min[2] > 490
				if (front) {
					object.position.z -= edge
					u.coverage.value *= revealSeat(travel)
					object.visible = u.coverage.value > 0.001
				}
				u.clipBase.value = blend(-10000, -1170, reach)
			}
			const above = (y[i + 1] ?? y[i]) - y[i],
				below = y[i] - (y[i - 1] ?? 0)
			u.air.value.set(Math.max(upAir, 1 - Math.exp(-above / 48)), Math.max(downAir, 1 - Math.exp(-below / 48)))
			u.pressure.value = press * pressure(load, i)
			u.registerCut.value = shake * Number(['liaoyan', 'timu', 'ling-dou1', 'ling'].includes(piece.id))
			u.wet.value = 0
			u.mark.value = mark
		}
		if (this.ghost) {
			const first = pose.built === 0
			const target = this.wood.find((t) => t.piece.id === kit[pose.built])
			this.ghost.visible = !!target && fit > 0.98 && pose.lean < 0 && (first || !!hand)
			if (target) this.ghost.geometry = target.object.geometry
		}
		// During an orbit the tower and its setting sun rotate together.
		// Transform the receiver coordinates, but reuse the same depth map.
		const fixed = tower === 1
		const lightKey = [
			fixed ? 0 : yaw,
			pull,
			fit,
			pose.built,
			pose.lean,
			load,
			travel,
			stage,
			reach,
			slip,
			slide,
			tower,
		].join(',')
		const dirty = this.oldLight !== lightKey || !!(hand || returning || change) || time - this.pinStart < 0.26
		if (dirty || fixed) {
			this.sunlight(y.at(-1)!, lab * post + fit * 997, dirty)
			this.oldLight = hand || returning ? '' : lightKey
		}
		if (reach * cut > 0.001) this.reflect(groundY)
		film({ camera: this.camera, scene: this.scene, pose, renderer, parts: this.model.parts, hand, lens, time })
		renderer.render(this.scene, this.camera)
	}
	pinStart = -1

	photo() {
		return this.renderer.domElement.toDataURL('image/jpeg', 0.94)
	}
	dispose() {
		this.disposed = true
		this.request.abort()
		this.depth.dispose()
		this.water.dispose()
		this.shadow.dispose()
		this.room.dispose()
		this.horizon.dispose()
		this.garden.dispose()
		this.pagoda?.dispose()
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
