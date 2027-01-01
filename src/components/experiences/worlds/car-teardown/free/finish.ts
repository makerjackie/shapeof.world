import * as T from 'three'
import { carFinish } from '~/components/experiences/automotive/finish'
import { coupePaint } from '../coupe-model'

/** One long stripbox, tilted across the work area. The full-size flanks
 * and detached bonnet see the same source even high above the floor. */
export function studioFinish(id: string, colored: boolean) {
	const m = carFinish(id === 'Edge' ? 'Mirror' : id === 'Hem' ? 'Jamb' : id, coupePaint)
	m.name = id
	m.vertexColors = colored
	switch (id) {
		case 'Rotor':
			m.color.set('#b9b7af')
			m.metalness = .71
			break
		case 'Liner': m.color.set('#424143'); m.roughness = .66; break
		case 'Hide': m.color.set('#985734'); break
		case 'Glass':
			m.opacity = .46
			m.color.set('#1d3431')
			break
		case 'Edge':
			m.color.set('#4c8f7b')
			m.metalness = .13
			m.roughness = .21
			m.transparent = true
			m.opacity = .71
			m.depthWrite = false
			m.forceSinglePass = true
			break
		case 'Hem':
			m.color.set('#a12a22')
			m.metalness = .49
			m.roughness = .31
			break
		case 'Jamb': m.color.set('#842320'); break
		case 'Leather': m.color.set('#40302b'); break
		case 'Zinc':
		case 'Stamp':
			m.color.set(id === 'Stamp' ? '#5b5c5d' : '#858789')
			m.roughness = .405
			m.envMapIntensity = .57
			break
		case 'Aluminium': m.color.set('#90908f'); break
		case 'Bright': m.color.set('#c6c3bd'); break
		case 'Paint': paint(m); break
	}
	return m
}
function paint(m: T.MeshStandardMaterial) {
	m.color.multiplyScalar(.67)
	const coat = m.onBeforeCompile
	m.onBeforeCompile = (shader, renderer) => {
		coat.call(m, shader, renderer)
		shader.fragmentShader = shader.fragmentShader
			// The v4 panel shader darkens missing seams at distance. These
			// parts have an actual hem, so only keep their baked micro-AO.
			.replace('outgoingLight *= 1.-shut;', '')
			.replace('#include <opaque_fragment>', `
				float up = smoothstep(.12,.84,r.y);
				vec3 source = p + (4.7 - p.y)*r/max(.05,r.y);
				float d = source.z - source.x*.15;
				float edge = 1. - smoothstep(.097,.77,abs(d+.56));
				float soft = 1. - smoothstep(.21,2.03,abs(d+.51));
				float flagSide = smoothstep(-1.,1.25,d+.5);
				outgoingLight *= 1. - .42*up*flagSide;
				outgoingLight += vec3(1.,.942,.84) * up * (.13*edge + .021*soft);
				#include <opaque_fragment>
			`)
	}
	m.customProgramCacheKey = () => 'free-studio-metal'
}
