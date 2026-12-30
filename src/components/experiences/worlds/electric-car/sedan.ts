import * as T from 'three'
import { carFinish } from '~/components/experiences/automotive/finish'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SUN } from './mountain-pass'
import { bakeFinish, fixedFinish, surface } from './fabrication'

/** Fine pores, with the pattern filtered away well before a pixel can alias.
 * Reference local position rather than screen coordinates so it moves with
 * the seat when passengers adjust the rail. */
function trimFinish(color: number, perforated: boolean) {
	const material = surface(color, 0.028, perforated ? 0.634 : 0.573)
	material.envMapIntensity = 0.58
	material.customProgramCacheKey = () => (perforated ? 'cushion' : 'leather')
	material.onBeforeCompile = (shader) => {
		shader.vertexShader =
			'varying vec3 upholstery;\n' +
			shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n upholstery=position;')
		shader.fragmentShader =
			'varying vec3 upholstery;\n' +
			shader.fragmentShader.replace(
				'#include <color_fragment>',
				`
      #include <color_fragment>
      vec2 fabric=vec2(upholstery.z,upholstery.y+upholstery.x)*160.;
      float masking=1.-smoothstep(.17,.68,max(fwidth(fabric.x),fwidth(fabric.y)));
      vec2 spot=fract(fabric+vec2(.5*mod(floor(fabric.y),2.),0.))-.5;
      float pores=1.-smoothstep(.07,.23,length(spot));
      float seam=.89+.11*smoothstep(.415,.82,upholstery.y);
      float grain=.92+.08*fract(sin(dot(floor(fabric*4.),vec2(.212,4.128)))*341.17);
      diffuseColor.rgb*=seam*mix(1.,grain-pores*${perforated ? '.48' : '.12'},masking);
    `,
			)
	}
	return material
}

/** Book-matched walnut veneer. The same cut runs across the dashboard
 * and along the doors. Ring spacing changes slowly across the width, then
 * breaks into short dark pores along the grain. Coordinates in millimetres. */
function veneer() {
	const mat = surface(0xa46138, .043, .41)
	mat.envMapIntensity = .68
	mat.customProgramCacheKey = () => 'walnut'
	mat.onBeforeCompile = shader => {
		const local = 'varying vec3 timber;\n'
		shader.vertexShader = local + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      timber=position*1000.;`)
		shader.fragmentShader = local + shader.fragmentShader
			.replace('#include <color_fragment>', `
        #include <color_fragment>
        float u=abs(timber.z) > 705. && timber.x > -818. ? timber.x : abs(timber.z);
        float v=timber.y;
        float curl=sin(u*.021+.73*sin(v*.065))+sin(u*.009+v*.033);
        float r=v+.81*curl+u*.024;
        float ring=r*.94+1.25*sin(.44*r+.88*sin(.018*u));
        float feather=1.-smoothstep(.83,3.25,fwidth(ring));
        float lateWood=pow(.5+.5*sin(ring),4.);
        vec2 p=vec2(u*.095,r*3.47);
        vec2 cell=floor(p);
        float pore=fract(sin(dot(cell,vec2(.275,6.47)))*2238.84);
        float fiber=sin(12.44*r+u*.163+3.7*pore)*(1.-smoothstep(.12,.34,fwidth(r)));
        float tone=.84+.155*sin(r*.381+.071*curl)-.34*lateWood*feather+.133*fiber;
        diffuseColor.rgb*=vec3(tone,tone*tone*.72+.28,tone*tone);
      `)
			.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor+=.064*fiber+.064*lateWood*feather;`)
	}
	return mat
}

const paint = '#5684ae'
const fixed: Record<string, [number, number, number]> = {
	Carpet: [0x252830, 0.04, 0.88],
	Silver: [0xabc1ce, 0.73, 0.225],
	Stitch: [0xe4d2b4, 0.02, 0.59],
	Back: [0x48413a, 0.12, 0.456],
	Panel: [0x22252b, 0.09, 0.576],
	Jamb: [0x163751, 0.42, 0.37],
	Welt: [0x938172, 0.06, 0.584],
}

/** For the pass, replace the photographer's strip lights in the clear layer
 * with the warm sky, the broken silhouette of the far ridge and the road.
 * Use the same world-space sun as the background, including when orbiting. */
function sunset(material: T.MeshStandardMaterial, glass: boolean, dusk: { value: number }) {
	const studio = material.onBeforeCompile
	const key = material.customProgramCacheKey()
	material.customProgramCacheKey = () => key + '-pass'
	material.onBeforeCompile = function (shader, renderer) {
		studio.call(this, shader, renderer)
		shader.uniforms.dusk = dusk
		shader.uniforms.evSun = { value: SUN }
		shader.fragmentShader = 'uniform float dusk;\nuniform vec3 evSun;\n' + shader.fragmentShader
			.replace('float band = studioRay(p,r);', 'float band = studioRay(p,r)*(1.-dusk);')
			.replace('#include <opaque_fragment>', `
        if (dusk>.5) {
          float sun=clamp(dot(r,normalize(evSun)),0.,1.);
          float y=r.y;
          float ridge=.049+.019*sin(r.x*19.+r.z*6.)+.011*cos(r.x*37.)+.004*cos(r.z*63.);
          float aa=.016+.52*fwidth(y);
          float above=smoothstep(ridge-aa,ridge+aa,y);
          vec3 horizon=mix(vec3(.92,.565,.361),vec3(1.86,.92,.386),pow(sun,8.));
          vec3 sky=mix(horizon,vec3(.31,.539,.869),smoothstep(.092,.53,y));
          sky+=vec3(2.49,1.45,.633)*pow(sun,70.);
          sky+=vec3(6.7,4.6,2.89)*pow(sun,930.);
          vec3 ground=mix(vec3(.051,.042,.033),vec3(.169,.147,.119),smoothstep(.065,.49,-y));
          vec3 reflection=mix(ground,sky,above);
          ${glass ? `
            diffuseColor.a = min(.92,.64+.27*fresnel+.131*above)*(opacity/.58);
            outgoingLight=outgoingLight*.53+reflection*(.168+.52*fresnel);
          ` : `
            outgoingLight*=vec3(.69,.73,.81);
            outgoingLight+=(1.-shut)*reflection*(.087+.71*fresnel);
          `}
        }
        #include <opaque_fragment>`)
	}
}

/** Light through the glass roof and windscreen. Project the two openings
 * onto each fragment in car coordinates so the shadow of the header moves
 * over the upholstery when a seat slides. Both panes have a soft edge. */
function throughRoof(material: T.MeshStandardMaterial, daylight: { value: number }) {
	const base = material.onBeforeCompile
	const key = material.customProgramCacheKey()
	material.customProgramCacheKey = () => key + '-roof'
	material.onBeforeCompile = function (shader, renderer) {
		base.call(this, shader, renderer)
		shader.uniforms.daylight = daylight
		const varying = 'varying vec3 trimPoint;\n'
		shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      trimPoint=(modelMatrix*vec4(transformed,1.)).xyz;`)
		shader.fragmentShader = varying + 'uniform float daylight;\n' + shader.fragmentShader
			.replace('#include <opaque_fragment>', `
        if(daylight>.001) {
          vec3 sun=normalize(vec3(.54,1.,-.46));
          vec2 roof=trimPoint.xz+sun.xz*(1.506-trimPoint.y)/sun.y;
          float edge=min(.626-abs(roof.y),min(roof.x+1.082,.922-roof.x));
          float header=abs(roof.x+.343)-.047;
          float window=smoothstep(-.044,.046,min(edge,header));
          float angle=max(0.,dot(inverseTransformDirection(normal,viewMatrix),sun));
          float bounce=smoothstep(.32,.99,trimPoint.y);
          float wash=window*(.097+.96*angle);
          vec3 sunlit=outgoingLight*(.64+.32*bounce)+diffuseColor.rgb*
            (vec3(.099,.116,.14)*bounce+vec3(1.,.874,.69)*wash);
          outgoingLight=mix(outgoingLight,sunlit,daylight);
        }
        #include <opaque_fragment>`)
	}
}

function finish(key: string, dusk: { value: number }) {
	if (key === 'Walnut') return veneer()
	if (key === 'Hide') return trimFinish(0xb6a08a, false)
	if (key === 'Vent') return trimFinish(0xd4c1a8, true)
	if (key === 'WheelHide') return trimFinish(0x282628, false)
	if (key === 'Leather') return trimFinish(0x57504b, false)
	if (key === 'Signal' || key === 'Charge') {
		const m = surface(0x91abc7, 0.18, 0.35)
		m.emissive.copy(m.color)
		m.emissiveIntensity = 0.18
		return m
	}
	if (fixed[key]) return surface(...fixed[key])
	const m = carFinish(key, paint)
	if (key === 'Glass' || key === 'Paint') sunset(m, key === 'Glass', dusk)
	if (key === 'Led') {
		m.color.set(0xc7e8ff)
		m.emissive.set(0xe7f5ff)
		m.emissiveIntensity = 1.67
	}
	return m
}

const names = ['Body', 'Windows', 'Gate', 'BackGlass', 'Flap', 'Socket', 'Room', 'Instruments', 'Sliders'] as const
export type Sedan = Record<(typeof names)[number], T.Object3D>

/** GLTFLoader can represent a one-finish part as a mesh instead of a
 * group. Use the exported part name for placement in both cases. */
export function prepareSedan(asset: T.Group, lighting: { dusk: { value: number }; daylight: { value: number } }): Sedan {
	const model = {} as Sedan
	const materials = new Map<string, T.MeshStandardMaterial>()
	for (const name of names) {
		const part = asset.getObjectByName(name)
		const metals: T.Mesh[] = []
		if (!part) throw new Error('Missing sedan assembly ' + name)
		model[name] = part
		part.traverse((o) => {
			if (!(o instanceof T.Mesh)) return
			const original = o.material as T.Material
			const key = original.name === 'Signal' && name === 'Socket' ? 'Charge' : original.name === 'Cap' ? 'Paint' : original.name
			const tinted = !!o.geometry.getAttribute('color')
			const id = key + (tinted ? '-ao' : '')
			let mat = materials.get(id)
			if (!mat) {
				mat = finish(key, lighting.dusk)
				if (['Walnut', 'Leather', 'Hide', 'Vent', 'WheelHide'].includes(key)) throughRoof(mat, lighting.daylight)
				mat.side = T.DoubleSide
				mat.name = key
				mat.vertexColors = tinted
				materials.set(id, mat)
			}
			o.material = mat
			original.dispose()
			if (o !== part && !mat.transparent && mat.emissive.getHex() === 0 && mat.envMapIntensity === 1 && key !== 'Paint') {
				bakeFinish(o.geometry, mat)
				metals.push(o)
			}
			if (key === 'Glass') o.renderOrder = 2
			if (key === 'Cover' || key === 'Smoke') o.renderOrder = 1
		})
		// Only rigid, non-emitting materials can share a draw. Keep
		// independently pivoted panes and the charging ring separate.
		if (metals.length) {
			const geometry = mergeGeometries(metals.map((m) => m.geometry))
			const finish = fixedFinish()
			if (name === 'Room' || name === 'Sliders' || name === 'Instruments') throughRoof(finish, lighting.daylight)
			finish.side = T.DoubleSide
			for (const m of metals) {
				part.remove(m)
				m.geometry.dispose()
			}
			part.add(new T.Mesh(geometry, finish))
		}
	}
	return model
}

/** Each triangle belongs to the band of its vertex nearest the midplane.
 * A moving cut can then skip whole bands without dropping a single edge
 * that straddles the blade. Keep cross-centre triangles in bin zero. The
 * tailgate turns about Z and the slide rails move in X, so this partition
 * holds for both poses. The little charging door turns about Y. */
export function halfRanges(model: Sedan) {
	const bins = 24 // metre on either side of the tunnel
	const ranges: { geometry: T.BufferGeometry; start: Int32Array }[] = []
	for (const key of names) {
		if (key === 'Flap' || key === 'Socket') continue
		model[key].traverse((o) => {
			if (!(o instanceof T.Mesh)) return
			const g = o.geometry as T.BufferGeometry
			const z = g.getAttribute('position')
			const index = g.index
			if (!index || index.count < 450) return
			const band = new Uint8Array(index.count / 3)
			const start = new Int32Array(bins * 2 + 2)
			for (let i = 0; i < index.count; i += 3) {
				const a = z.getZ(index.getX(i)), b = z.getZ(index.getX(i + 1)), c = z.getZ(index.getX(i + 2))
				const min = Math.min(a, b, c), max = Math.max(a, b, c)
				const near = min > 0 ? min : max < 0 ? max : 0
				const magnitude = Math.min(bins, Math.ceil(Math.abs(near) * bins))
				const bin = bins + Math.sign(near) * magnitude
				band[i / 3] = bin
				start[bin + 1] += 3
			}
			for (let i = 1; i < start.length; i++) start[i] += start[i - 1]
			const cursor = start.slice(), src = index.array.slice()
			for (let i = 0; i < index.count; i += 3) {
				const bin = band[i / 3]
				const at = cursor[bin]
				index.array[at] = src[i]
				index.array[at + 1] = src[i + 1]
				index.array[at + 2] = src[i + 2]
				cursor[bin] += 3
			}
			ranges.push({ geometry: g, start })
		})
	}
	let last = 0
	return (side: number, offset = 0) => {
		const remaining = T.MathUtils.clamp(Math.ceil(offset * bins), 0, bins)
		const cut = side * (bins - remaining)
		if (cut === last) return
		last = cut
		for (const { geometry, start } of ranges) {
			const begin = start[Math.max(0, -cut)]
			const end = start[2 * bins + 1 - Math.max(0, cut)]
			geometry.setDrawRange(begin, end - begin)
		}
	}
}
