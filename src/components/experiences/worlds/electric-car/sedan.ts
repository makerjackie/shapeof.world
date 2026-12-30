import * as T from 'three'
import { carFinish } from '~/components/experiences/automotive/finish'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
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

const paint = '#5684ae'
const fixed: Record<string, [number, number, number]> = {
	Carpet: [0x252830, 0.04, 0.88],
	Silver: [0xabc1ce, 0.73, 0.225],
	Stitch: [0xe4d2b4, 0.02, 0.59],
	Back: [0x33383c, 0.12, 0.456],
	Panel: [0x22252b, 0.09, 0.576],
	Jamb: [0x163751, 0.42, 0.37],
	Welt: [0x938172, 0.06, 0.584],
}

function finish(key: string) {
	if (key === 'Hide') return trimFinish(0xb6a08a, false)
	if (key === 'Vent') return trimFinish(0xd4c1a8, true)
	if (key === 'WheelHide') return trimFinish(0x282628, false)
	if (key === 'Leather') return trimFinish(0x57504b, false)
	if (key === 'Signal' || key === 'Charge') {
		const m = surface(0x97dbdd, 0.18, 0.35)
		m.emissive.copy(m.color)
		m.emissiveIntensity = 0.42
		return m
	}
	if (fixed[key]) return surface(...fixed[key])
	const m = carFinish(key, paint)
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
export function prepareSedan(asset: T.Group): Sedan {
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
			const key = original.name === 'Signal' && name === 'Socket' ? 'Charge' : original.name
			const tinted = !!o.geometry.getAttribute('color')
			const id = key + (tinted ? '-ao' : '')
			let mat = materials.get(id)
			if (!mat) {
				mat = finish(key)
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

/** Clip distances still handle every crossing triangle. Order the indices
 * once so the closed half of each rigid assembly never reaches the vertex
 * shader once the cut has crossed the centreline. Both hill and road cuts
 * use the same buffer. Hatch rotation about Z preserves this partition. */
export function halfRanges(model: Sedan) {
	const ranges: { geometry: T.BufferGeometry; left: number; right: number }[] = []
	for (const key of names) {
		if (key === 'Flap' || key === 'Socket') continue
		model[key].traverse((o) => {
			if (!(o instanceof T.Mesh)) return
			const g = o.geometry as T.BufferGeometry
			const z = g.getAttribute('position')
			const index = g.index
			if (!index || index.count < 450) return
			const order = index.array.slice()
			let l = 0,
				r = index.count
			for (let i = 0; i < index.count; i += 3) {
				const a = index.getX(i),
					b = index.getX(i + 1),
					c = index.getX(i + 2)
				if (Math.max(z.getZ(a), z.getZ(b), z.getZ(c)) < 0) {
					order[l++] = a
					order[l++] = b
					order[l++] = c
				} else if (Math.min(z.getZ(a), z.getZ(b), z.getZ(c)) > 0) {
					order[--r] = c
					order[--r] = b
					order[--r] = a
				}
			}
			let iMid = l
			for (let i = 0; i < index.count; i += 3) {
				const a = index.getX(i),
					b = index.getX(i + 1),
					c = index.getX(i + 2)
				if (Math.min(z.getZ(a), z.getZ(b), z.getZ(c)) <= 0 && Math.max(z.getZ(a), z.getZ(b), z.getZ(c)) >= 0) {
					order[iMid++] = a
					order[iMid++] = b
					order[iMid++] = c
				}
			}
			index.array.set(order)
			ranges.push({ geometry: g, left: l, right: r })
		})
	}
	let last = 0
	return (side: number) => {
		if (side === last) return
		last = side
		for (const { geometry: g, left, right } of ranges) {
			g.setDrawRange(side < 0 ? left : 0, side > 0 ? right : Infinity)
		}
	}
}
