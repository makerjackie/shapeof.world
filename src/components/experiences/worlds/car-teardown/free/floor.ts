import * as T from 'three'
import { shadowOutline } from '../shadow-outline'

const span = 17.6

/** Look through the paper at the nearest underside. Each channel measures
 * a different reach of the same softbox, from rubber contact to the wide
 * penumbra of a raised panel. The mip chain integrates larger footprints. */
export function studioFloor(chassis: T.Group) {
	const target = new T.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
	const camera = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, .001, 5)
	camera.position.set(0, -.04, 0)
	camera.up.set(0, 0, 1)
	camera.lookAt(0, 1, 0)
	camera.layers.set(3)
	const ink = new T.ShaderMaterial({
		side: T.DoubleSide,
		vertexShader: `
			varying float height;
			void main() {
				height = max(position.y, 0.);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: `
			varying float height;
			void main() {
				gl_FragColor = exp(-height * vec4(18., 4., 1.42, .35));
			}`,
	})
	const outline = shadowOutline(ink)
	const glass = ink.clone()
	glass.fragmentShader = glass.fragmentShader.replace('= exp', '= .22 * exp')
	outline.soft.material = glass
	const paper = new T.ShaderMaterial({
		toneMapped: false,
		uniforms: { midpoint: { value: 0 }, blend: { value: 1 }, pressure: { value: new T.Vector3() }, pan: { value: 1 }, lift: { value: 0 }, occlusion: { value: target.texture }, span: { value: span } },
		vertexShader: `
			varying vec2 floorPosition;
			void main() {
				vec4 p = modelMatrix * vec4(position, 1.);
				floorPosition = p.xz;
				gl_Position = projectionMatrix * viewMatrix * p;
			}`,
		fragmentShader: `
			uniform sampler2D occlusion;
			uniform float span;
			uniform float midpoint;
			uniform float blend;
			uniform float lift;
			uniform float pan;
			uniform vec3 pressure;
			varying vec2 floorPosition;
			float grain(vec2 p) {
				vec3 q = fract(vec3(p.xyx) * vec3(.1031, .103, .0973));
				q += dot(q, q.yzx + 33.33);
				return fract((q.x + q.y) * q.z);
			}
			vec4 soften(vec2 uv, float lod) {
				vec2 d = vec2(exp2(lod) / 1024., 0.) * .64;
				return .25 * (textureLod(occlusion, uv+d.xy, lod) + textureLod(occlusion, uv-d.xy, lod)
					+ textureLod(occlusion, uv+d.yx, lod) + textureLod(occlusion, uv-d.yx, lod));
			}
			void main() {
				vec2 p = floorPosition;
				vec2 uv = (p - vec2(midpoint, 0.)) / span + .5;
				vec2 light = vec2(-.437, -.368) / span;
				float shadow = 0.;
				if (max(abs(uv.x-.5), abs(uv.y-.5)) < .5) {
					float contact = textureLod(occlusion, uv, .45).r;
					float fraction = pressure.z * pressure.z * (1. - smoothstep(.12,.72,distance(p,pressure.xy)));
					contact *= 1. + fraction;
					float close = soften(uv + .039*light, 1.34 - .73 * fraction).g * (1. + .8 * fraction);
					float soft = soften(uv + .18*light, 2.67).b;
					float wide = soften(uv + .46*light, 3.78).a;
					shadow = 1. - pow(1. - min(.95, .34 * contact + .39 * close + .317 * soft + .245 * wide), 1.55);
				}
				// The enclosed floor pan casts a broad shadow even through
				// the gaps between the individually stamped crossmembers.
				vec2 sill = abs(p - vec2(2. * midpoint + .105, .06)) - vec2(1.79, .57);
				float under = length(max(sill, 0.)) + min(max(sill.x, sill.y), 0.);
				float contact = (1. - smoothstep(-.16, .54 + lift, under)) * (.71 - 2.3 * lift) * pan;
				shadow = 1. - (1. - shadow) * (1. - contact);
				float radius = length((p - vec2(-1.3, -1.9)) * vec2(.87, 1.));
				vec3 paper = mix(vec3(.823, .817, .8), vec3(.474, .468, .45), smoothstep(0., 10.4, radius));
				float falloff = smoothstep(1.1,9.,length(p));
				paper = mix(mix(vec3(.815,.776,.715),vec3(.597,.558,.503),falloff), paper, blend);
				float speck = grain(gl_FragCoord.xy) - .5;
				paper += speck * .015;
				gl_FragColor = vec4(paper * (1. - shadow * vec3(1., 1.005, 1.02)), 1.);
				#include <colorspace_fragment>
			}`,
	})
	const plane = new T.Mesh(new T.PlaneGeometry(160, 160), paper)
	plane.name = 'studio-paper'
	plane.layers.set(2)
	plane.rotation.x = -Math.PI / 2
	plane.position.y = -.002
	const root = new T.Group()
	root.add(plane, outline.solid, outline.soft)
	const saved = new T.Color()
	return {
		root, blend: paper.uniforms.blend, pressure: paper.uniforms.pressure.value,
		expose(gl: T.WebGLRenderer, scene: T.Scene, lift: number, pan = 1) {
			// Keep both the rolling chassis and the stationary engine
			// inside the contact map while they are still far apart.
			const mid = chassis.position.x * .5
			if (camera.position.x !== mid) {
				const size = Math.max(span, 2 * Math.abs(mid) + 7)
				camera.position.x = paper.uniforms.midpoint.value = mid
				camera.zoom = span / size
				paper.uniforms.span.value = size
				camera.updateProjectionMatrix()
			}
			paper.uniforms.pan.value = pan
			paper.uniforms.lift.value = lift
			const prev = gl.getRenderTarget(), bg = scene.background, alpha = gl.getClearAlpha()
			gl.getClearColor(saved)
			try {
				outline.update(scene)
				scene.background = null
				gl.setClearColor(0, 0)
				gl.shadowMap.needsUpdate = true
				gl.setRenderTarget(target)
				gl.render(scene, camera)
			} finally {
				gl.setRenderTarget(prev)
				gl.setClearColor(saved, alpha)
				scene.background = bg
				gl.shadowMap.needsUpdate = false
			}
		},
		dispose() {
			outline.dispose()
			for (const item of [ink, glass, target, plane.geometry, paper]) item.dispose()
		},
	}
}
