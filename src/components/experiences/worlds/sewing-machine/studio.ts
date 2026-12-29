import * as T from 'three'
import { Batch, castings, vec, Yarn } from './geometry'
import { Cotton, underside, throatPlate, worktop } from './cloth'
import { basket, shuttleBed } from './bobbin'
import { CAPACITY, cutThreads, loopGauge, exposedShank, embroideryThread } from './fibres'
import { bar, hook, needle, presser, teeth } from './needle'
import type { Darning } from './drawing'
import { Embroidery } from './embroidery'
import { Pair } from './unpick'
import { regulator, witness, Section, SWING } from './tension'
import { seating } from './lock'
import { WindowLight } from './light'
import { Lens } from './lens'
import {
	AXLE,
	DEG,
	wrap,
	CLOTH,
	CRANK_OFFSET,
	D,
	ROD,
	SHAFT,
	STROKE,
	WHEEL_X,
	ease,
	machine,
	mix,
	type Point,
} from './model'
import { THICKNESS, length, thread } from './thread'

const revealAt = (zoom: number) => ease((zoom - 0.545) / 0.166)
function workshop(light: WindowLight) {
	const shader = new T.ShaderMaterial({
		uniforms: light.uniforms,
		depthWrite: false,
		depthTest: true,
		toneMapped: false,
		vertexShader: `varying vec2 p;
      void main(){ p = uv; gl_Position = vec4(position.xy,1.,1.); }`,
		fragmentShader: /* glsl */ `
      uniform float closeUp;
      uniform sampler2D grain;
      varying vec2 p;
      float band(float a,float b,float d,float x) {
        return smoothstep(a-d,a+d,x)*(1.-smoothstep(b-d,b+d,x));
      }
      float noise(vec2 xy) {return texture2D(grain,xy/256.).r;}
      uniform float aspect, travel;
      // Defocused sunlit leaves beyond the sash. Each layer has a slightly
      // different circle of confusion. Coordinates stay fixed to the room.
      float leaves(vec2 q, float grid, float shift) {
        vec2 cells = q * grid + shift;
        vec3 r = texture2D(grain,(floor(cells)+.5)/256.,-8.).rgb;
        vec2 d = fract(cells)-(.24+.52*r.rg);
        float disc = 1.-smoothstep(.12,.253,length(d));
        return disc*smoothstep(.61,.98,r.b);
      }
      void main() {
        vec2 q = vec2((p.x-.53)*clamp(aspect*.625,.78,1.28)+.53,p.y+.058*p.x-.014);
        q.x += (.055*q.y-.037) - .092*travel;
        q.y += .022*travel;
        vec2 uv = q*vec2(aspect/clamp(aspect*.625,.78,1.28),1.);
        float sun = smoothstep(.51,.927,q.y+.072*cos(q.x*24.)+.036*sin(49.*q.x));
        float branches = .48*noise(uv*6.45+vec2(1.,93.))+.31*noise(uv*13.)+.21*noise(uv*26.);
        float light = smoothstep(.20,.93,branches+.21*sun);
        vec3 view = mix(vec3(.215,.166,.112),vec3(.925,.764,.498),light);
        float discs = leaves(uv,10.,6.1)*.33+leaves(uv,14.1,64.)*.34+leaves(uv,23.,7.18)*.21;
        view+=discs*vec3(1.,.87,.57)*(.22+.78*light);
        view = mix(view,vec3(1.09,.947,.742),sun*.54*light);
        view += vec3(1.,.82,.49)*.21*band(.305,.471,.1,q.x)*sun;
        view *= .27+.73*smoothstep(.418,.715,q.y);
        float groove = noise(q*vec2(91.,1.3)+70.);
        vec3 wood=vec3(.106,.061,.034)+vec3(.174,.1,.055)*groove;
        wood+=vec3(.166,.104,.059)*band(.246,.264,.012,q.x);
        wood-=vec3(.049,.034,.015)*band(.274,.3,.01,q.x);
        wood+=vec3(.121,.074,.042)*band(.834,.869,.018,q.x);
        wood+=vec3(.18,.095,.048)*band(.958,.967,.02,q.x);
        float frame=band(.311,.795,.029,q.x)*band(.451,1.194,.022,q.y);
        frame*=1.-.95*band(.443,.463,.019,q.x);
        frame*=1.-.9*band(.661,.681,.015,q.x);
        frame*=1.-.89*band(.791,.825,.019,q.y);
        frame*=1.-.88*band(.512,.537,.013,q.y);
        vec3 color=mix(wood,view,frame);
        color += vec3(.36,.223,.087)*band(.291,.31,.01,q.x);
        color += vec3(.15,.105,.063)*band(.434,.442,.013,q.x);
        color += vec3(1.,.819,.573)*.196*band(.268,.459,.19,q.x)*band(.59,1.,.18,p.y);
        color += vec3(.287,.162,.065)*band(.429,.456,.013,q.y)*band(.27,.834,.017,q.x);
        color *= .23+.77*smoothstep(.36,.665,q.y);
        color*=.82+.18*smoothstep(.4,.53,q.x);
        vec2 spot=(p-vec2(.57,.37))*vec2(1.24,1.);
        vec3 interior=vec3(.04,.033,.028)+vec3(.091,.067,.055)*exp(-4.9*dot(spot,spot));
        interior+=vec3(.045,.039,.026)*noise(p*vec2(2.,4.)+11.);
        gl_FragColor=vec4(mix(color,interior,closeUp*smoothstep(.592,.817,travel)),1.);
      }`,
	})
	const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
	mesh.frustumCulled = false
	mesh.renderOrder = 100
	return mesh
}

const staticThread = (): Point[] => {
	const a: Point[] = [
		[191, 235.7, 13.7],
		[119, 224, 18.3],
		[35.2, 214, 23.6],
		[35.2, 213, 24.2],
		[54.8, 149, 38],
		[54.7, 146, 38],
	]
	for (let i = 0; i <= 24; i++) {
		const phi = 0.66 - (i / 24) * 3.92
		a.push([33 + 10.7 * Math.cos(phi), 124 + 10.7 * Math.sin(phi), 38.05])
	}
	a.push([18.35, 114.6, 38], [24.4, 154.8, 40.5])
	return a
}

function link(from: Point, to: Point, mesh: T.Mesh) {
	const a = vec(from),
		b = vec(to)
	mesh.position.addVectors(a, b).multiplyScalar(0.5)
	mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize())
}

export class Studio {
	readonly scene = new T.Scene()
	private readonly head = new T.Group()
	private readonly wide = new T.Group()
	private embroidery?: Embroidery
	private readonly crown = new T.Group()
	private readonly base = new T.Group()
	private readonly close = new T.Group()
	private readonly light = new WindowLight()
	private readonly lens = new Lens()
	private readonly cloth = new Cotton()
	private readonly background = workshop(this.light)
	private readonly nut = this.add(this.crown, regulator())
	private section?: Section
	pair?: Pair
	private readonly cylinder = this.add(this.wide, bar())
	private readonly point = this.add(this.head, needle())
	private readonly foot = this.add(this.head, presser())
	private readonly dog = this.add(this.head, teeth())
	private readonly beak = this.add(this.close, hook())

	private readonly wideLine: T.Mesh
	private readonly eyelet: T.Mesh
	private readonly lever: T.Mesh
	private readonly pull: T.Mesh
	private readonly coupler: T.Mesh
	private readonly rod: T.Mesh
	private readonly crank: T.Mesh
	private readonly red: Yarn
	private readonly cotton = new Yarn('upper', THICKNESS, CAPACITY.red, 27)
	private readonly cream = new Yarn('bobbin', 0.101, CAPACITY.cream, 18)
	private lower?: Point[]
	private closePose?: { angle: number; tall: boolean }
	private readonly cross = this.add(this.close, underside())
	private readonly spool = this.add(this.close, basket())
	private readonly needleYarn = new Yarn('upper', THICKNESS, CAPACITY.eye, 24)
	private readonly groove = this.add(this.wide, this.needleYarn)
	private readonly coarse = new Yarn('upper', 0.64, CAPACITY.coarse, 10)
	wheel!: T.Mesh

	private add(parent: T.Object3D, g: T.BufferGeometry) {
		const mesh = new T.Mesh(g, this.light.material)
		if (g instanceof Yarn) mesh.frustumCulled = false
		parent.add(mesh)
		return mesh
	}

	constructor() {
		this.scene.add(this.head, this.close)
		this.head.add(this.wide)
		this.nut.position.set(33, 124, 0)
		this.add(this.crown, witness())
		this.wide.add(this.crown, this.base)
		this.add(this.wide, worktop())
		this.add(this.base, this.cloth.cloth)
		this.add(this.base, this.cloth.seam)
		this.add(this.base, this.cloth.fuzz)
		this.add(this.close, throatPlate())
		this.add(this.close, shuttleBed())
		this.red = new Yarn('upper', 0.618, 60, 9)
		this.red.sweep(staticThread())
		this.add(this.wide, this.red)
		this.add(this.close, this.cotton)
		this.wideLine = this.add(this.wide, this.coarse)
		this.add(this.close, this.cream)
		const end = new Batch()
		end.ring([0, 0, 0], 2.55, 1.62, 'nickel')
		end.ring([1.46, 0, 0], 2.32, 0.38, 'brass')
		this.eyelet = this.add(this.wide, end.build())
		const post = new Batch()
		post.turn(
			[0, 0, 0],
			'y',
			[
				[-17.4, 1.6],
				[-15.7, 2.38],
				[-10, 2.1],
				[7, 1.96],
				[13, 1.47],
				[15.2, 1.57],
			],
			'nickel',
		)
		this.lever = this.add(this.wide, post.build())
		const fork = new Batch()
		fork.box([0, 0, 0], [2.44, 25, 4.71], 1.16, 'iron')
		for (const side of [-1, 1]) {
			fork.drum([1.4, 12.5 * side, 0], 'x', 8, 3.67, 'satin')
			fork.drum([5.32, 12.5 * side, 0], 'x', 1.5, 2.5, 'brass')
		}
		this.coupler = this.add(this.crown, fork.build())
		const rocker = new Batch()
		rocker.drum([0, 0, 0], 'y', 29.3, 1.91, 'iron')
		rocker.drum([0, 14.65, 0], 'x', 9.3, 3.66, 'nickel')
		this.pull = this.add(this.wide, rocker.build())
		const conrod = new Batch()
		conrod.drum([0, 0, 0], 'y', ROD, 3.7, 'iron')
		for (const sign of [-1, 1]) conrod.drum([0, (sign * ROD) / 2, 0], 'x', 7.68, 5.42, 'satin')
		this.rod = this.add(this.wide, conrod.build())
		const counter = new Batch()
		counter.drum([4.97, 0, 0], 'x', 2, 16.1, 'iron')
		counter.drum([0, -STROKE / 2, 0], 'x', 10.6, 4.07, 'nickel')
		counter.drum([6.1, 14.5 * Math.cos(CRANK_OFFSET), 14.5 * Math.sin(CRANK_OFFSET)], 'x', 6.8, 3.57, 'brass')
		this.crank = this.add(this.wide, counter.build())
		this.crank.position.y = SHAFT
		this.beak.position.y = AXLE
	}

	async load(signal: AbortSignal) {
		const [arm, wheel, fittings, bed] = await castings(signal)
		if (signal.aborted) return
		this.add(this.crown, arm)
		this.add(this.crown, fittings)
		this.add(this.base, bed)
		this.wheel = this.add(this.crown, wheel)
		this.wheel.position.set(WHEEL_X, SHAFT, 0)
	}

	pose(
		angle: number,
		zoom: number,
		experiment?: { step: string; t: number; tall: boolean; bottom?: number; aspect?: number; work?: Darning },
	) {
		// After the catch the lens pulls away while the shaft is held.
		// The cutaway shape depends on the shaft and the mobile gauge only.
		const tall = !!experiment?.tall
		if (zoom === 1 && this.closePose?.angle === angle && this.closePose.tall === tall) return
		this.closePose = zoom === 1 ? { angle, tall } : undefined
		const tension = experiment?.step === 'tension'
		const draw = experiment?.step === 'draw'
		if (draw && !this.embroidery) {
			this.embroidery = new Embroidery(this.light.material)
			this.scene.add(this.embroidery)
		}
		this.head.position.set(0, 0, 0)
		this.head.rotation.y = 0
		if (this.embroidery) this.embroidery.visible = draw
		if (draw && experiment.work) this.embroidery!.pose(experiment.aspect ?? 1, experiment.work, this.head)
		this.base.visible = !tension && !draw
		const split = experiment?.step === 'unpick'
		if (split && !this.pair) {
			this.pair = new Pair(this.light.material)
			this.scene.add(this.pair)
		}
		if (this.pair) this.pair.visible = split
		if (tension && !this.section) {
			this.section = new Section(this.light.material)
			this.scene.add(this.section)
		}
		if (this.section) this.section.visible = tension
		const setting = tension ? experiment.t * 2 - 1 : 0
		if (tension) this.section?.pose(setting, experiment.tall)
		this.light.uniforms.seat.value = seating(setting)
		this.nut.rotation.z = -setting * SWING
		this.nut.position.z = -0.91 * setting
		const p = machine(angle),
			line = thread(p)
		this.light.uniforms.travel.value = ease(zoom)
		this.light.uniforms.textile.value = tension ? 1 : split ? 2 : draw ? 3 : 0
		// In the tension close-up the whole needle is below the cut and
		// below its light. Its bounding sphere still touches the frustum
		// at the top of the stroke on short screens.
		this.point.visible = !split && !tension
		if (split) {
			this.light.uniforms.front.value = experiment.tall ? 13.4 : 9.84
			this.pair!.pose(experiment.tall, experiment.t, experiment.bottom ?? 0)
			return
		}
		this.light.uniforms.feed.value = p.feed.cloth
		const reveal = revealAt(zoom)
		this.crown.visible = zoom <= 0.54
		this.point.position.y = this.cylinder.position.y = p.eye
		this.foot.position.y = draw ? CLOTH + 0.26 + 0.137 * Math.sin(angle) : p.feed.foot
		this.dog.position.set(0, draw ? -3 : p.feed.y, p.feed.z)
		this.wheel.rotation.x = this.crank.rotation.x = angle
		this.beak.rotation.x = p.hook
		this.eyelet.position.fromArray(p.lever.eye)
		link(p.lever.c, p.lever.eye, this.lever)
		link(p.lever.b, p.lever.c, this.coupler)
		link(p.lever.c, D, this.pull)
		this.pull.position.x += 4.8
		link(p.pin, p.slide, this.rod)
		if (reveal < 1) {
			const detail = ease((zoom - 0.23) / 0.265)
			if (!tension && !draw)
				this.cloth.update(
					p.feed.cloth,
					p.feed.foot - CLOTH,
					line.tail,
					ease((p.lever.path - 110) / 22),
					mix(experiment?.tall ? 1.29 : 1.069, 0.277, detail),
				)
			this.wideLine.visible = zoom < 0.427 || zoom > 0.544
			this.groove.visible = !this.wideLine.visible
			if (this.wideLine.visible)
				this.coarse.sweep(
					draw ? embroideryThread(p, line, experiment?.work?.park ?? 1) : line.path,
					0,
					draw ? 0.36 : mix(0.64, THICKNESS, detail),
				)
			else {
				this.needleYarn.sweep(exposedShank(p, line), 0, mix(0.64, THICKNESS, detail))
			}
		}
		if (reveal > 0) {
			const phase = wrap(angle),
				d = phase / DEG
			const expose = ease((d - 190) / 28) * (1 - ease((d - 258) / 26))
			this.cross.position.set(-3.77 * expose, p.feed.foot - CLOTH, 0)
			this.light.uniforms.section.value = expose
			const { red, cream } = cutThreads(p, line, zoom)
			this.cotton.sweep(red, -length(line.path), experiment?.tall ? loopGauge(d) : THICKNESS)
			// The bobbin thread stays in place until the loop lifts it.
			// Its actual sampled path includes the feed and zoom-dependent
			// subdivisions, so this also works on reverse scrubs.
			const last = this.lower
			if (
				last?.length !== cream.length ||
				cream.some(([x, y, z], i) => x !== last[i][0] || y !== last[i][1] || z !== last[i][2])
			) {
				this.cream.sweep(cream)
				this.lower = cream
			}
		}
	}

	frameSampler() {
		if (!this.embroidery) return
		const print = this.embroidery.frame()
		this.head.visible = false
		this.light.uniforms.textile.value = 4
		this.light.uniforms.front.value = print.width
		return {
			width: print.width,
			release: () => {
				this.head.visible = true
				print.release()
			},
		}
	}
	hold(gl: T.WebGLRenderer) {
		this.lens.hold(gl)
	}
	render(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, zoom: number, blend = 1) {
		this.light.uniforms.aspect.value = camera.aspect
		this.light.uniforms.focal.value = camera.near / 0.035
		const reveal = revealAt(zoom)
		const layer = (inside: boolean) => {
			this.wide.visible = this.foot.visible = this.dog.visible = !inside && this.light.uniforms.textile.value !== 2
			this.close.visible = inside
			this.light.shadows(gl, this.scene, ease((zoom - 0.37) / 0.61), inside ? 1 : 0)
			this.lens.begin(gl, reveal, inside)
			this.scene.add(this.background)
			gl.render(this.scene, camera)
			this.scene.remove(this.background)
			if (!inside && reveal > 0) this.lens.expose(gl, camera, ease(zoom), 0, 1, true)
		}
		if (reveal < 1) layer(false)
		if (reveal > 0) layer(true)
		this.expose(gl, camera, zoom, blend)
	}
	expose(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, zoom: number, blend: number) {
		this.lens.expose(gl, camera, ease(zoom), revealAt(zoom), blend)
	}

	dispose() {
		this.scene.traverse(o => {
			if (o instanceof T.InstancedMesh) o.dispose()
			if (o instanceof T.Mesh) o.geometry.dispose()
		})
		this.background.material.dispose()
		this.background.geometry.dispose()
		this.light.dispose()
		this.lens.dispose()
	}
}
