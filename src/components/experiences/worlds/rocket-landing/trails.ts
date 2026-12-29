import * as T from 'three'

import { EXAMPLE_MS, ignitionPosition, TURN_PREVIEW, type Descent, type Flight } from './descent'
import { NOISE_GLSL } from './glsl'

export function pinPath(w: number, h: number) {
	const portrait = w < h * 0.92
	if (portrait && h < 730) return { x: w * 0.176, mid: h * 0.503, reach: h * 0.108 }
	if (h < 500) return { x: w * 0.45, mid: h * 0.36, reach: h * 0.145 }
	return portrait ? { x: w * 0.19, mid: h * 0.44, reach: h * 0.117 } : { x: w * 0.45, mid: h * 0.313, reach: h * 0.16 }
}

// These are smoke trails drawn into the picture. The burn starts in a magnified
// section of the fall. Lateral separation lets us see all three vertical flights.
// The last few metres (including the turnaround) are registered to the deck.
const segments = 150
function trail() {
	const vertices = new Float32Array((segments + 1) * 6)
	const uv = new Float32Array((segments + 1) * 4)
	const faces: number[] = []
	for (let i = 0; i <= segments; i++) {
		uv.set([0, i / segments, 1, i / segments], i * 4)
		const a = i * 2
		if (i < segments) faces.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
	}
	const geometry = new T.BufferGeometry()
	const attribute = new T.BufferAttribute(vertices, 3).setUsage(T.DynamicDrawUsage)
	geometry.setAttribute('position', attribute)
	geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
	geometry.setIndex(faces)
	const material = new T.ShaderMaterial({
		side: T.DoubleSide,
		transparent: true,
		depthWrite: false,
		depthTest: false,
		forceSinglePass: true,
		uniforms: { chosen: { value: 0 }, alpha: { value: 1 }, seed: { value: 0 } },
		vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }
    `,
		fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      varying vec2 vUv;
      uniform float chosen,alpha,seed;
      void main(){
        float t = vUv.y;
        vec2 s = vec2(vUv.x*3.4,t*63.+seed);
        float noise = rlFbm2(s,4);
        float q = 2.*vUv.x-1.;
        float f = abs(q+.37*(noise-.48));
        float wisp = smoothstep(.19,.78,noise)*exp(-4.*f*f);
        float strand = exp(-9.*abs(q+.105*(noise-.5)));
        float fringe = exp(-2.8*f);
        float core = exp(-35.*abs(q+.048*(noise-.5)));
        float body = 0.61*wisp+.58*strand+.34*core;
        vec3 color = mix(vec3(.97,.89,.79),mix(vec3(1.,.43,.10),vec3(1.,.96,.71),strand+core),chosen);
        float soft = (1.-smoothstep(.53,1.,abs(q)))*smoothstep(0.,.037,t)*(1.-smoothstep(.96,1.,t));
        float opacity = mix(.72*body,1.23*body+.19*fringe,chosen);
        gl_FragColor = vec4(color, min(1.,opacity)*soft*alpha);
      }
    `,
	})
	const mesh = new T.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 11
	const line = Array.from({ length: segments + 1 }, () => new T.Vector2())
	function draw(
		run: Flight,
		offset: number,
		slot: number,
		chosen: boolean,
		w: number,
		h: number,
		deck: T.Vector2,
		span: number,
		fade: number,
	) {
		const pin = pinPath(w, h)
		const y = pin.mid + ignitionPosition(offset) * pin.reach
		const width = Math.max(9, h * 0.022)
		const dx = Math.min((deck.x - pin.x) * 0.28, h * 0.114)
		const stop = deck.y - ((run.stop?.h ?? 0) * h) / span
		const startHeight = run.ignitionState!.h
		const turn = run.stop ? 0.76 : 1
		const across = run.stop ? 0.76 : 1
		const bend = slot === 1 ? 1.81 : 1.57
		const end = deck.x - (slot === 1 ? dx * 1.37 : slot === -1 ? dx * 0.82 : 0)
		for (let i = 0; i <= segments; i++) {
			const t = i / segments
			const k = Math.min(1, t / turn)
			const up = Math.max(0, (t - turn) / 0.24)
			const state = run.pointAt(run.ignition + k * (run.outcomeTime - run.ignition) + up * TURN_PREVIEW)
			const f = Math.max(0, state.h - (run.stop?.h ?? 0)) / (startHeight - (run.stop?.h ?? 0))
			// Keep a finite scale at zero height so a real stop has a
			// horizontal tangent. Continue the lateral tangent on the way up.
			const compressed = f * (1.01 / (0.01 + f)) ** 0.27
			const py = up > 0 ? deck.y - (state.h * h) / span : stop - (stop - y) * compressed
			const rise = up * (1 + (bend - 1) * (1 - up) ** 2)
			const px = pin.x + (end - pin.x) * (across * k ** bend + (1 - across) * rise)
			line[i].set(px, py)
		}
		const normal = new T.Vector2()
		for (let i = 0; i <= segments; i++) {
			const p = line[i]
			normal.subVectors(line[Math.min(segments, i + 1)], line[Math.max(i - 1, 0)]).normalize()
			const size = width * (0.61 + (0.68 * i) / segments) * (chosen ? 1 : 0.93)
			for (let j = 0; j < 2; j++) {
				const r = (j ? 1 : -1) * size
				vertices[(2 * i + j) * 3] = (2 * (p.x - r * normal.y)) / w - 1
				vertices[(2 * i + j) * 3 + 1] = 1 - (2 * (p.y + r * normal.x)) / h
			}
		}
		attribute.needsUpdate = true
		material.uniforms.chosen.value = +chosen
		material.uniforms.seed.value = slot * 7.8
		material.uniforms.alpha.value = fade
	}
	return {
		mesh,
		draw,
		dispose() {
			geometry.dispose()
			material.dispose()
		},
	}
}

export function buildTrails(descent: Descent) {
	const group = new T.Group()
	group.renderOrder = 3
	const paths = [trail(), trail(), trail()]
	const reference = new T.ShaderMaterial({
		transparent: true,
		depthTest: false,
		depthWrite: false,
		uniforms: { top: { value: new T.Vector2() }, span: { value: new T.Vector2() }, fade: { value: 0 } },
		vertexShader: `
      varying vec2 coord;
      uniform vec2 top, span;
      void main() {
        coord = uv;
        gl_Position = vec4(top + position.xy*span,0.,1.);
      }
    `,
		fragmentShader: `
      varying vec2 coord;
      uniform float fade;
      void main() {
        float t = abs(coord.y-.5);
        float dx = abs(coord.x-.5);
        float drift = .28*exp(-dx*28.) * (1.-smoothstep(.36,.5,t));
        float glow = min(.93,exp(-length(vec2(dx*4.,min(t,abs(t-.29))*48.))));
        gl_FragColor = vec4(1.,.90,.75,(drift+glow)*fade);
      }
    `,
	})
	const fall = new T.Mesh(new T.PlaneGeometry(), reference)
	fall.frustumCulled = false
	fall.renderOrder = 10
	group.add(fall)
	const baseline = [descent.early, descent.ideal, descent.late]
	group.add(...paths.map((p) => p.mesh))
	return {
		group,
		update(run: Flight, offset: number, w: number, h: number, deck: T.Vector2, span: number, fade: number) {
			group.visible = fade > 0
			if (!group.visible) return
			const pin = pinPath(w, h)
			reference.uniforms.top.value.set((2 * pin.x) / w - 1, 1 - (2 * pin.mid) / h)
			reference.uniforms.span.value.set(42 / w, (5.6 * pin.reach) / h)
			reference.uniforms.fade.value = fade
			const slot = run.stop ? -1 : run.outcome === 'crash' ? 1 : 0
			paths.forEach((path, i) => {
				const selected = i === slot + 1
				path.draw(selected ? run : baseline[i], selected ? offset : (i - 1) * EXAMPLE_MS, i - 1, selected, w, h, deck, span, fade)
			})
		},
		dispose() {
			paths.forEach((p) => p.dispose())
			fall.geometry.dispose()
			reference.dispose()
		},
	}
}
