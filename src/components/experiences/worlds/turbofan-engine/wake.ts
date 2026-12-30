import * as T from 'three'
import { BYPASS_EXIT, CORE_EXIT, SLOW } from './airway'
import { Batch, finish } from './geometry'
import { DESIGN, smooth } from './model'
import { shared, type Lighting } from './light'
import { clothAngle, OUTSIDE } from './process'
import { instancedQuad, sequence } from './macro'

export const SHEETS = [
	{
		x: 4.87,
		y: 0.525,
		z: 1.146,
		share: OUTSIDE,
		exit: BYPASS_EXIT,
		speed: DESIGN.fanNozzle.speed,
		flow: DESIGN.bypassFlow,
	},
	{
		x: 6.51,
		y: 0.181,
		z: 0.616,
		share: 1 - OUTSIDE,
		exit: CORE_EXIT,
		speed: DESIGN.coreNozzle.speed,
		flow: DESIGN.coreFlow + DESIGN.fuelFlow,
	},
]
const M = 44,
	N = 21,
	LENGTH = 1.231,
	WIDTH = 0.452

// A transverse rod through a stitched pocket. All lengths are measured
// along the material, so lifting a panel never stretches the fabric.
export function hangingPoint(sheet: (typeof SHEETS)[number], s: number, b: number, drive: number, time: number) {
	const a = clothAngle(sheet.share, drive)
	const wind = drive * sheet.share
	const lateral = (b - 0.5) * WIDTH
	const flutter = 0.093 * wind * s * s * Math.sin(s * 10 - time * 8 + sheet.x + 2.5 * b)
	const fold = (0.011 + 0.018 * s) * Math.sin(b * 17 + s + sheet.x + drive * 0.4 * Math.sin(time * 4 - s * 7))
	const ripple = (s * 0.023 + wind * 0.064) * Math.sin(14 * s - time * 6.2 + 1.8 * b) * wind
	const offset = (fold + ripple) * smooth(s * 5)
	const arc = LENGTH * s
	return [
		sheet.x + arc * Math.sin(a) + Math.cos(a) * offset + flutter * 0.24,
		sheet.y - arc * Math.cos(a) + Math.sin(a) * offset + flutter,
		sheet.z + lateral + s * wind * 0.019 * Math.cos(time * 7 - s * 5 + b),
	] as const
}
const vertex = /* glsl */ `
 varying vec3 wp,normalWorld;
 varying vec2 st;
 void main(){
 wp=(modelMatrix*vec4(position,1.)).xyz;
 normalWorld=normal;st=uv;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
`

const fabric =
	shared +
	/* glsl */ `
 varying vec3 wp, normalWorld;
 varying vec2 st;
 void main(){
    vec3 n=normalize(normalWorld);
    if(dot(n,cameraPosition-wp)<0.)n=-n;
    float edge=min(st.y,1.-st.y);
    vec2 thread=st*vec2(471.,173.);
    float weave=.14*sin(TAU*thread.x)*sin(TAU*thread.y)*max(0.,1.-fwidth(thread.x));
    float stitch=line(edge-.022,.003)*step(.42,fract(79.*st.x));
    float border=line(edge-.058,.012)+line(edge-.092,.005);
    float hem=line(st.x-.961,.008);
    vec3 linen=mix(vec3(.73,.647,.468),vec3(.172,.071,.033),.81*border);
    linen*=.98+weave-.34*stitch-.19*hem-.34*(1.-smoothstep(.0,.025,edge))+.088*noise(st*vec2(138.,63.));
    if(wp.z>.88)linen=mix(vec3(.63,.708,.79),vec3(.09,.133,.192),.78*border)*(1.+weave-.29*stitch-.19*hem);
    float ao=.32+.68*smoothstep(.0,.09,st.x);
    float grazing=abs(dot(n,sun));
    float relief=1.+.154*noise(st*vec2(31.,163.))+.11*noise(st*vec2(29.,80.));
    vec3 color=linen*relief*(vec3(.225,.226,.264)+keyColor*(.068+grazing*.46+sat(dot(n,sun))*.15))*ao;
    color+=vec3(.051,.031,.011)*(1.-abs(dot(n,normalize(cameraPosition-wp))));
    gl_FragColor=vec4(film(color)+grain(),1.);
 }
`

function sheetMesh(i: number, m: T.Material) {
	const shape = new T.PlaneGeometry(1, 1, M, N)
	const positions = shape.getAttribute('position')
	for (const attr of [positions, shape.getAttribute('normal')]) {
		if (attr instanceof T.BufferAttribute) attr.setUsage(T.DynamicDrawUsage)
	}
	const mesh = new T.Mesh(shape, m)
	mesh.frustumCulled = false
	let cached = -1
	function update(time: number, wind: number) {
		if (!wind && wind === cached) return
		cached = wind
		for (let j = 0; j <= N; j++)
			for (let k = 0; k <= M; k++) {
				const p = hangingPoint(SHEETS[i], k / M, j / N, wind, time)
				positions.setXYZ(j * (M + 1) + k, ...p)
			}
		positions.needsUpdate = true
		shape.computeVertexNormals()
	}
	return { mesh, update }
}

// A few loose warp threads follow the free edge of the outer panel.
// Their first vertex uses an exact stitch on the cloth grid.
function fringe() {
	const steps = 9
	const g = new T.BufferGeometry()
	const strands = [0, 1, 3, 4, 8, 9, 13, 15, 16, 19, 20, 21]
	const xyz = new T.BufferAttribute(new Float32Array(strands.length * (steps + 1) * 6), 3)
	xyz.setUsage(T.DynamicDrawUsage)
	const index: number[] = []
	for (let i = 0; i < strands.length; i++)
		for (let k = 0; k < steps; k++) {
			const j = (i * (steps + 1) + k) * 2
			index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
		}
	g.setIndex(index)
	g.setAttribute('position', xyz)
	const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xc7deee, side: T.DoubleSide }))
	mesh.frustumCulled = false
	function update(t: number, wind: number) {
		const angle = clothAngle(OUTSIDE, wind)
		for (const [i, row] of strands.entries()) {
			const b = row / N
			const length = 0.039 + 0.104 * (0.5 + 0.5 * Math.sin(i * 64.11 + 1.5))
			const [x, y, z] = hangingPoint(SHEETS[0], 1, b, wind, t)
			for (let k = 0; k <= steps; k++) {
				const f = k / steps,
					d = f * length
				const w = 0.0027 * (1 - 0.79 * f * f)
				const ripple = d * (0.22 * Math.sin(18 * d + i * 6.57 - 9 * t) + 0.12 * Math.cos(4 * f + i - 12.7 * t)) * wind
				const j = (i * (steps + 1) + k) * 2
				for (const side of [-1, 1]) {
					const offset = ripple + side * w
					xyz.setXYZ(
						j + (side + 1) / 2,
						x + d * Math.sin(angle) + offset * Math.cos(angle),
						y - d * Math.cos(angle) + offset * Math.sin(angle),
						z + d * (b - 0.5) * 0.28 + side * w,
					)
				}
			}
		}
		xyz.needsUpdate = true
	}
	return { mesh, update }
}

// Equal mass per tracer. Faster or shorter visible paths hold fewer
// particles, even when the injection rate is the same.
export function jetPopulation(i: number) {
	const { exit, x, flow, speed } = SHEETS[i]
	const distance = x - exit + LENGTH * Math.sin(clothAngle(SHEETS[i].share, 1)) + 0.39
	const lifetime = (distance * SLOW) / speed
	return { lifetime, distance, count: Math.ceil(flow * lifetime * 1.14) }
}

function trail(i: number, lights: Lighting, wind: T.IUniform<number>) {
	const { exit, y, z } = SHEETS[i]
	const { count, lifetime, distance } = jetPopulation(i)
	const geometry = instancedQuad()
	geometry.setAttribute('parcel', new T.InstancedBufferAttribute(sequence(count, i + 228).array, 3))
	geometry.instanceCount = count
	const material = new T.ShaderMaterial({
		uniforms: { ...lights, wind },
		vertexShader: /* glsl */ `
 attribute vec3 parcel;
 uniform float clockTime,wind;
 varying vec3 tex;
 void main(){
   float t=fract(clockTime/${lifetime}+parcel.x);
   float a=6.2831853*parcel.y;
   float r=sqrt(parcel.z)*${i === 0 ? '.184' : '.083'};
   vec2 delta=vec2(sin(a),cos(a))*r;
   float x=t*${distance};
   // A selected, illuminated wedge of each nozzle annulus.
   vec2 line=vec2(${y - 0.137},${z})+delta*(1.+x*x*.087);
   line.y-=${i === 0 ? '.0' : '.071'};
   line.x+=.021*x*sin(parcel.z*79.+x*6.-clockTime*3.);
   float exposure=(.0043+.0155*parcel.z*parcel.z)*${SHEETS[i].speed / SLOW};
   vec3 p=vec3(${exit}+x+position.x*exposure,line);
   vec4 projected=projectionMatrix*modelViewMatrix*vec4(p,1.);
   projected.y+=position.y*projectionMatrix[1][1]*(.0095+.0145*parcel.z);
   gl_Position=projected;
   tex=vec3(uv*2.-1.,smoothstep(.0,.081,t)*(1.-smoothstep(.49,1.,t))*(.52+.44*parcel.z));
 }
 `,
		fragmentShader: /* glsl */ `
 uniform float wind;
 varying vec3 tex;
 void main(){
   float s=exp(-3.5*dot(tex.xy,tex.xy));
   gl_FragColor=vec4(${i === 0 ? '.718,.914,1.' : '.88,.93,.98'},min(1.,s*tex.z*wind*1.26));
 }
 `,
		transparent: true,
		depthWrite: false,
	})
	const mesh = new T.Mesh(geometry, material)
	mesh.frustumCulled = false
	return mesh
}

export function wake(lights: Lighting, fixtures: T.ShaderMaterial) {
	const group = new T.Group(),
		rig = new Batch()
	const steel = finish('#b2afa3', 0.266, 0.8),
		black = finish('#3f3d3c', 0.328, 0.74)
	const bronze = finish('#dcaa56', 0.31, 0.72)
	for (const { x, y, z } of SHEETS) {
		for (const sign of [-1, 1]) {
			const anchor = z + sign * (WIDTH * 0.5 + 0.031)
			rig.rod([x, y, anchor], [x, 6, anchor], 0.0058, steel, 8)
			rig.rod([x, y + 0.016, anchor], [x, y + 0.084, anchor], 0.014, black)
			rig.rod([x, y + 0.046, anchor], [x, y + 0.074, anchor], 0.0155, bronze)
			rig.rod([x, y, anchor - 0.021], [x, y, anchor + 0.021], 0.026, steel, 12)
		}
		rig.rod([x, y, z - 0.284], [x, y, z + 0.284], 0.016, black, 16)
		rig.rod([x, y, z - 0.226], [x, y, z + 0.226], 0.019, bronze, 20)
	}
	const material = new T.ShaderMaterial({
		uniforms: lights,
		vertexShader: vertex,
		fragmentShader: fabric,
		side: T.DoubleSide,
	})
	const sheets = SHEETS.map((_, i) => sheetMesh(i, material))
	const threads = fringe()
	const wind = { value: 0 }
	const jets = SHEETS.map((_, i) => trail(i, lights, wind))
	group.add(new T.Mesh(rig.geometry(), fixtures), ...sheets.map(s => s.mesh), threads.mesh, ...jets)
	function update(time: number, amount: number, drive: number) {
		group.visible = amount > 0.354
		if (!group.visible) return
		group.position.y = 5.1 * (1 - smooth((amount - 0.354) / 0.618))
		// The ceiling hoist only moves the panels. Air always leaves the nozzle.
		wind.value = drive * smooth((amount - 0.852) / 0.128)
		for (const s of sheets) s.update(time, drive)
		threads.update(time, drive)
		for (const j of jets) {
			j.position.y = -group.position.y
			j.visible = wind.value > 0.001
		}
	}
	return { group, update }
}
