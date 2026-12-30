import * as T from 'three'
import { bytes } from './assets'
import url from './art/circuit.bin?url'
import { clamp, ease, FLASH_AT, LEG_AT } from './model'
import type { Spot } from './settings'

type Cell = { id: number; stage: number; offset: number; count: number }
type Index = { index: [number, number, number][]; paths: number[][] }

export function readCircuit(data: Uint8Array) {
	const cursor = data.indexOf(10) + 1
	const { index, paths } = JSON.parse(new TextDecoder().decode(data.subarray(0, cursor))) as Index
	const cells = new Map<number, Cell>()
	const columns = new Uint16Array(data.buffer.slice(data.byteOffset + cursor, data.byteOffset + data.byteLength))
	const links = new Uint16Array(columns.length)
	let offset = 0
	for (const [id, stage, count] of index) {
		cells.set(id, { id, stage, count, offset })
		offset += count
	}
	if (links.length !== offset * 5) throw Error('Incomplete circuit')
	// Undo the parent-relative column packing in scripts/flybody/circuit.mjs.
	// Nodes are in tree order. Each cell starts with an absolute coordinate.
	for (let i = 0; i < offset; i++) {
		const back = columns[3 * offset + i] & 32767
		for (let j = 0; j < 5; j++) {
			const base = back && j !== 3 ? links[5 * (i - back) + j] : 0
			links[5 * i + j] = columns[j * offset + i] + base
		}
	}
	// Rigid placement in the brain in mm. Ease the neck into the longer,
	// separately scanned flybody thorax. All branches share this warp.
	function node(i: number) {
		const x = links[5 * i] / 8,
			y = links[5 * i + 1] / 8,
			z = links[5 * i + 2] / 8
		const v = ease(328, 648, z)
		return new T.Vector3(
			-0.74 + (z - 226.4) * 0.001 + v * 0.284,
			-0.044 + (229.6 - y) * 0.001 - v * 0.086,
			(x - 379.2 - 14 * v) * 0.001,
		)
	}
	const pathsByPosition = paths.map((ids) => {
		const p = node(cells.get(ids[0])!.offset)
		return { ids, x: (Math.abs(p.z) - 0.303) / 0.058, y: (p.y + 0.09) / 0.147, side: Math.sign(p.z) }
	})
	function nearest(spot: Spot) {
		const score = (p: (typeof pathsByPosition)[number]) =>
			(spot.x - p.x) ** 2 + (spot.y - p.y) ** 2 + (spot.side !== p.side ? 100 : 0)
		return pathsByPosition.reduce((a, b) => (score(a) < score(b) ? a : b)).ids
	}
	return { cells, paths, nearest, links, node }
}

export function eyePoint(spot: Spot) {
	if (spot.origin) return new T.Vector3(...spot.origin)
	const { x, y, side } = spot
	return new T.Vector3(-0.921 + 0.07 * (x ** 2 + y ** 2), -0.04 + 0.251 * y, side * (0.307 + 0.145 * x))
}

const vertexShader = /* glsl */ `
 attribute vec3 start,finish;
 attribute vec4 route;
 uniform vec2 pixels;
 uniform float front, alpha;
 varying float kind, hot, core, power;
 varying vec2 uvLine;
 void main(){
    kind=route.x;
    float contact=kind>6.5?0.:mix(route.y,route.z,position.x)+kind;
    float trail=front-contact;
    float show=smoothstep(-.022,.04,trail);
    hot=exp(-abs(trail)*10.6);
    core=route.w;
    vec4 a=projectionMatrix*modelViewMatrix*vec4(start,1.);
    vec4 b=projectionMatrix*modelViewMatrix*vec4(finish,1.);
    vec4 p=mix(a,b,position.x);
    uvLine=vec2(position.x*2.-1.,position.y);
    float scale=clamp(pixels.x/1250.,.96,1.95);
    if(kind>6.5){
       p.xy+=uvLine*(19.+6.*hot)*p.w*scale*2./pixels;
       power=alpha*1.34*(1.-smoothstep(4.88,5.09,front));
    }else{
       float giant=kind==5.?1.:0.;
       float fall=smoothstep(4.79,5.52,front);
       float radius=mix(1.42,5.9-3.3*fall+3.4*giant,core)+hot*3.8*core;
       radius*=clamp(pixels.x/1110.,.635,1.);
       vec2 dir=normalize((b.xy/b.w-a.xy/a.w)*pixels+.00001);
       p.xy+=(vec2(-dir.y,dir.x)*radius*position.y+dir*uvLine.x*min(2.5,radius*.27))*p.w*scale*2./pixels;
       float decay=kind<4.5?1.-.865*fall:1.;
       power=alpha*(.006+show*(.082+(.486+.51*giant)*core)+hot*(.12+.57*core))*decay;
       if(kind>5.5)power*=.49;
       if(kind>4.5 && core<.5)power*=.699;
    }
    gl_Position=p;
 }`
const fragmentShader = /* glsl */ `
 varying float kind,hot,core,power;
 varying vec2 uvLine;
 void main(){
   float r=kind>6.5?length(uvLine):abs(uvLine.y);
   float glow=exp(-r*r*5.)*(1.-smoothstep(.65,1.,r));
   float wire=exp(-r*r*(kind>6.5?58.:33.));
   vec3 light=kind<5.?vec3(1.,.49,.074):vec3(1.,.48,.115);
   light=mix(light,vec3(1.,.97,.78),min(1.,hot*.7+wire*.32));
   float intensity=power*(glow*.36+wire*1.07);
   gl_FragColor=vec4(light*intensity,intensity);
 }`

/** Only upload the current visual path and the bilateral motor pair.
 * Each segment joins a child to its original parent, never to a different neuron. */
export async function circuit(signal: AbortSignal) {
	const { node, cells, links, nearest, paths } = readCircuit(await bytes(url, signal))
	const common = [...cells.values()].filter((c) => c.stage >= 5)
	const size = (ids: number[]) => ids.reduce((n, id) => n + cells.get(id)!.count, 0)
	const max = 1 + size(common.map((c) => c.id)) + Math.max(...paths.map((ids) => size(ids.slice(0, 5))))
	const g = new T.InstancedBufferGeometry()
	g.setIndex([0, 1, 2, 2, 1, 3])
	g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
	const start = new T.InstancedBufferAttribute(new Float32Array(3 * max), 3),
		finish = new T.InstancedBufferAttribute(new Float32Array(3 * max), 3),
		route = new T.InstancedBufferAttribute(new Float32Array(4 * max), 4)
	g.setAttribute('start', start)
	g.setAttribute('finish', finish)
	g.setAttribute('route', route)
	let spot: Spot | undefined
	const trail: { t: number; p: T.Vector3 }[] = []
	const from = new T.Vector3(),
		to = new T.Vector3(),
		dot = new T.Vector3()
	function trace(at: Spot) {
		spot = at
		const input = nearest(at)
			.slice(0, 5)
			.map((id) => cells.get(id)!)
		from.copy(eyePoint(at))
		to.copy(node(input[0].offset))
		trail.length = 0
		let i = 1
		route.setXYZW(0, 7, 0, 0, 1)
		for (const cell of [...input, ...common]) {
			for (let k = cell.offset + 1; k < cell.offset + cell.count; k++) {
				const flags = links[k * 5 + 3],
					a = k - (flags & 32767)
				const p = node(a),
					q = node(k)
				if (cell.stage < 5 && flags >>> 15) trail.push({ t: cell.stage + links[k * 5 + 4] / 65535, p: q })
				start.setXYZ(i, p.x, p.y, p.z)
				finish.setXYZ(i, q.x, q.y, q.z)
				route.setXYZW(i, cell.stage, links[a * 5 + 4] / 65535, links[k * 5 + 4] / 65535, flags >>> 15)
				i++
			}
		}
		for (const attr of [start, finish, route]) {
			attr.clearUpdateRanges()
			attr.addUpdateRange(0, i * attr.itemSize)
			attr.needsUpdate = true
		}
		trail.sort((a, b) => a.t - b.t)
		g.instanceCount = i
	}
	const uniforms = { pixels: { value: new T.Vector2() }, front: { value: 0 }, alpha: { value: 0 } }
	const material = new T.ShaderMaterial({
		uniforms,
		vertexShader,
		fragmentShader,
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
	mesh.matrixAutoUpdate = false
	mesh.renderOrder = 6
	mesh.visible = false
	function display(at: Spot, seconds: number, alpha: number, w: number, h: number) {
		if (spot !== at) trace(at)
		const front = (uniforms.front.value =
			seconds < FLASH_AT
				? 5 * clamp((seconds - 0.31) / (FLASH_AT - 0.31))
				: 5 + ease(FLASH_AT, FLASH_AT + 0.29, seconds) + ease(FLASH_AT + 0.29, LEG_AT, seconds))
		if (front <= 5) {
			if (front === 0) dot.copy(from).lerp(to, ease(0, 0.31, seconds))
			else {
				const k = trail.findIndex((p) => p.t >= front)
				const next = trail[k < 0 ? trail.length - 1 : k],
					prior = trail[k - 1] ?? next
				dot.copy(prior.p).lerp(next.p, clamp((front - prior.t) / Math.max(0.00001, next.t - prior.t)))
			}
			for (const attr of [start, finish]) {
				attr.setXYZ(0, dot.x, dot.y, dot.z)
				attr.addUpdateRange(0, 3)
				attr.needsUpdate = true
			}
		}
		uniforms.alpha.value = alpha
		uniforms.pixels.value.set(w, h)
		mesh.visible = alpha > 0.001
	}
	return { mesh, display }
}
export type Circuit = Awaited<ReturnType<typeof circuit>>
