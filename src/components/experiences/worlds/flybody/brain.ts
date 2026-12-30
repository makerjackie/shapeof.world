import * as T from 'three'
import { bytes } from './assets'
import central from './art/central.bin?url'
import optic from './art/optic.bin?url'

// One path at a time. There is no segment between cells or from the end
// of one branch back to the start of another.
export function branches(
	data: Uint8Array,
	visit: (a: T.Vector3, b: T.Vector3, cell: number, group: number, trunk: boolean) => void,
) {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
	let cell = -1,
		group = 0,
		trunk = false
	const p = new T.Vector3(),
		next = new T.Vector3()
	const delta = (v: number) => (v << 22) >> 22
	for (let i = 0; i < view.byteLength; i += 4) {
		const w = view.getUint32(i, true),
			flag = w >>> 30
		if (flag === 3) {
			cell++
			group = w & 3
			continue
		}
		if (flag) {
			p.set((w >> 20) & 1023, (w >> 10) & 1023, w & 1023)
			trunk = flag === 1
		} else {
			next.set(p.x + delta(w >> 20), p.y + delta(w >> 10), p.z + delta(w))
			visit(p, next, cell, group, trunk)
			p.copy(next)
		}
	}
	return cell + 1
}

const VERTEX = /* glsl */ `
attribute vec3 start, finish;
attribute vec4 dye;
uniform vec2 pixels;
varying vec3 color;
varying vec2 edge;
void main(){
  vec4 a=projectionMatrix*modelViewMatrix*vec4(start,1.);
  vec4 b=projectionMatrix*modelViewMatrix*vec4(finish,1.);
  vec2 dir=normalize((b.xy/b.w-a.xy/a.w)*pixels+vec2(.00001));
  float depth=(modelViewMatrix*vec4(start,1.)).z-modelViewMatrix[3].z;
  float blur=1.-smoothstep(-.108,.086,depth);
  vec4 p=mix(a,b,position.x);
  float radius=(dye.w+.75*blur)*clamp(pixels.x/1350.,.89,1.54);
  p.xy+=(vec2(-dir.y,dir.x)*radius*position.y + dir*(position.x-.5)*.94)*p.w*2./pixels;
  gl_Position=p;
  color=dye.rgb*(1.17-.965*blur);
  edge=position.xy;
}
`
const FRAGMENT = /* glsl */ `
varying vec2 edge;
varying vec3 color;
uniform float alpha;
void main(){
  float d=abs(edge.y);
  float a=alpha*(1.-smoothstep(.015,.98,d))*.64;
  gl_FragColor=vec4(color*a,a);
}
`
// False colour. Give each arbor one hue and attenuate branches behind the focal plane.
const DYES = [
	[
		[1, 0.65, 0.22],
		[1, 0.38, 0.13],
		[0.96, 0.2, 0.115],
	],
	[
		[1, 0.61, 0.28],
		[0.82, 0.14, 0.13],
		[0.87, 0.27, 0.31],
	],
	[
		[0.74, 0.12, 0.24],
		[0.45, 0.24, 0.87],
		[0.43, 0.36, 0.77],
	],
	[
		[1, 0.68, 0.35],
		[1, 0.69, 0.17],
		[0.99, 0.4, 0.11],
	],
]
export async function brain(signal: AbortSignal) {
	const files = await Promise.all([bytes(optic, signal), bytes(central, signal)])
	const starts: number[] = [],
		ends: number[] = [],
		colors: number[] = []
	const point = (a: T.Vector3) => [(a.x - 474) * 0.0008, (287 - a.y) * 0.0008, (283 - a.z) * 0.0008]
	for (const file of files)
		branches(file, (a, b, k, region, trunk) => {
			starts.push(...point(a))
			ends.push(...point(b))
			const j = ((k * 17) % 19) / 19,
				bright = (0.45 + 0.69 * j) * (region === 2 ? 0.79 : 1.14) * (trunk ? 1.37 : 0.94)
			const [r, g, blue] = DYES[region][k % 3]
			colors.push(r * bright, g * bright, blue * bright, trunk ? 1.32 : 0.93)
		})
	const g = new T.InstancedBufferGeometry()
	g.setIndex([0, 1, 2, 2, 1, 3])
	g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
	g.setAttribute('start', new T.InstancedBufferAttribute(new Float32Array(starts), 3))
	g.setAttribute('finish', new T.InstancedBufferAttribute(new Float32Array(ends), 3))
	g.setAttribute('dye', new T.InstancedBufferAttribute(new Float32Array(colors), 4))
	const uniforms = { pixels: { value: new T.Vector2() }, alpha: { value: 0 } }
	const material = new T.ShaderMaterial({
		uniforms,
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		transparent: true,
		depthWrite: false,
		depthTest: false,
		blending: T.CustomBlending,
		blendEquation: T.AddEquation,
		blendSrc: T.OneMinusDstColorFactor,
		blendDst: T.OneFactor,
		side: T.DoubleSide,
		forceSinglePass: true,
	})
	const mesh = new T.Mesh(g, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 4
	return { mesh, uniforms }
}
export type Brain = Awaited<ReturnType<typeof brain>>
