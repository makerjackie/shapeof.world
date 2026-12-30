import * as T from 'three'

// The machining drawings use mm. Convert once at the assembly boundary.
export const tau = Math.PI * 2
export const alloy = 0x989fa2
export const steel = 0x555b64
export const bright = 0xd9dcdb
export const shadow = 0x272830
export const copper = 0xc67243
export const amber = 0xd65813
export type Point = [number, number, number]
type Section = [number, number][]
const swatches = new Map<number, T.Color>()
const matrix = new T.Matrix4()
const normal = new T.Matrix3()
const vector = new T.Vector3()

export function pbr(metalness = .66, roughness = .31) {
	return new T.MeshStandardMaterial({vertexColors: true, metalness, roughness})
}

/** Long, parallel tool passes across a milled face. Keep the broader tool
 * marks at arm's length, and the fine scratches for the close view. */
export function milled(metalness: number, roughness: number) {
	const finish=pbr(metalness,roughness)
	finish.onBeforeCompile=shader=>{
		const local='varying float rake;\n'
		shader.vertexShader=local+shader.vertexShader.replace('#include <begin_vertex>',
			`#include <begin_vertex>
			rake = abs(normal.y)>.65 ? position.z : position.y;`)
		shader.fragmentShader=local+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
			`#include <roughnessmap_fragment>
			float span=fwidth(rake);
			float grain=(.7*cos(rake*1.74)+.3*sin(rake*3.11))*(1.-smoothstep(.34,1.7,span));
			grain+=(.6*cos(rake*9.33)+.4*sin(rake*16.81))*(1.-smoothstep(.05,.29,span));
			roughnessFactor+=.052*grain;
			diffuseColor.rgb*=1.+.068*grain;`)
	}
	return finish
}

/** Fine turning marks confined to the machined parts. The coordinates stay
 * fixed to the part and the marks fade away below pixel resolution. */
export function turned(metalness: number, roughness: number, laminated = false) {
	const material=pbr(metalness,roughness)
	if (laminated) material.defines={...material.defines,EV_LAMINATIONS:1}
	material.onBeforeCompile=shader=>{
		const local='varying vec4 evLathe;\n'
		shader.vertexShader=local+shader.vertexShader.replace('#include <begin_vertex>',
			`#include <begin_vertex>
			evLathe = vec4(position, abs(normal.z));`)
		shader.fragmentShader=local+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
			`#include <roughnessmap_fragment>
			float cutLine = mix(evLathe.z, length(evLathe.xy), evLathe.w);
			float pixel = fwidth(cutLine);
			float fine = (1. - smoothstep(.12,.62,pixel))
				* (.6*sin(cutLine*5.91) + .4*cos(cutLine*12.22));
			float feed = (1. - smoothstep(.64,2.15,pixel))
				* (.6*sin(cutLine*1.73) + .4*cos(cutLine*2.91));
			roughnessFactor = clamp(roughnessFactor + .066*fine + .03*feed,.15,.65);
			diffuseColor.rgb *= 1. + .07*fine + .055*feed;
			#ifdef EV_LAMINATIONS
				// Filter individual sheets and broader stack seams separately.
				float dz=fwidth(evLathe.z);
				float seam=abs(mod(evLathe.z+4.,8.)-4.);
				float packet=(1.-smoothstep(.12,.44+dz*.6,seam))*(1.-smoothstep(.65,2.,dz));
				float sheet=(.5+.5*cos(20.944*evLathe.z))*(1.-smoothstep(.045,.16,dz));
				float recess=(.46*packet+.29*sheet)*(1.-smoothstep(.13,.87,evLathe.w));
				diffuseColor.rgb *= 1.-recess;
				roughnessFactor += .17*recess;
			#endif`)
	}
	return material
}

export function group(parent: T.Object3D, name: string, x = 0, y = 0, z = 0) {
	const part = new T.Group()
	part.name = name
	part.position.set(x, y, z)
	parent.add(part)
	return part
}

export function polar(radius: number, angle: number, z: number): Point {
	return [radius * Math.cos(angle), radius * Math.sin(angle), z]
}

/** One indexed, vertex-coloured surface per rigid component/finish. Repeated
 * slots and conductors use the same geometry as an InstancedMesh. */
export class Machining {
	private position: number[] = []
	private normal: number[] = []
	private colour: number[] = []
	private index: number[] = []

	private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, rgb: number, gain = 1) {
		let c = swatches.get(rgb)
		if (!c) {
			c = new T.Color(rgb)
			swatches.set(rgb, c)
		}
		this.position.push(x, y, z)
		this.normal.push(nx, ny, nz)
		this.colour.push(gain*c.r, gain*c.g, gain*c.b)
	}

	/** Sweep a closed radius/Z section around the transverse shaft. Duplicate
	 * vertices at each profile corner for a crisp, light-catching machined edge. */
	turn(section: Section, rgb: number, count = 48, x = 0, y = 0, start = 0, end = tau) {
		for (let j = 0; j < section.length; j++) {
			const [r, z] = section[j]
			const [r2, z2] = section[(j + 1) % section.length]
			const dz = z2 - z, dr = r2 - r, d = Math.hypot(dz, dr)
			if (!d || !(r || r2)) continue
			const base = this.position.length / 3
			const ao = dz < 0 ? .64 : .99
			for (let k = 0; k <= count; k++) {
				const theta = start + (end - start) * k / count
				const c = Math.cos(theta), s = Math.sin(theta)
				this.vertex(x+r*c, y+r*s, z, c*dz/d, s*dz/d, -dr/d, rgb, ao)
				this.vertex(x+r2*c, y+r2*s, z2, c*dz/d, s*dz/d, -dr/d, rgb, ao)
				if (k < count) {
					const i = base + 2*k
					if (r) this.index.push(i, i+2, i+1)
					if (r2) this.index.push(i+1, i+2, i+3)
				}
			}
		}
	}

	ring(inside: number, radius: number, low: number, high: number, rgb: number, count = 48, bevel = 0, x = 0, y = 0) {
		const edge = Math.min(bevel, (high-low)/2, (radius-inside)/2)
		this.turn([[inside, low], [radius-edge, low], [radius, low+edge],
			[radius, high-edge], [radius-edge, high], [inside, high]], rgb, count, x, y)
	}

	/** Append a temporary primitive. The batch owns a copy of its vertices. */
	add(g: T.BufferGeometry, rgb: number, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) {
		const base = this.position.length / 3
		const p = g.getAttribute('position'), n = g.getAttribute('normal')
		matrix.makeRotationFromEuler(new T.Euler(rx, ry, rz, 'ZYX')).setPosition(x, y, z)
		normal.setFromMatrix4(matrix)
		for (let k = 0; k < p.count; k++) {
			vector.fromBufferAttribute(n, k).applyMatrix3(normal)
			const nx = vector.x, ny = vector.y, nz = vector.z
			vector.fromBufferAttribute(p, k).applyMatrix4(matrix)
			this.vertex(vector.x, vector.y, vector.z, nx, ny, nz, rgb)
		}
		const ix = g.index
		for (let k = 0; k < (ix?.count ?? p.count); k++) this.index.push(base + (ix ? ix.getX(k) : k))
		g.dispose()
	}

	box(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, rz = 0, rx = 0, ry = 0) {
		this.add(new T.BoxGeometry(w, h, d), colour, x, y, z, rz, rx, ry)
	}

	pipe(path: Point[], radius: number, colour: number, steps = 16, sides = 8) {
		const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)))
		this.add(new T.TubeGeometry(curve, steps, radius, sides), colour)
	}

	socket(x: number, y: number, z: number, radius: number, face = 1) {
		const from = face > 0 ? z : z-radius*.74
		this.ring(0, radius, from, from+radius*.74, bright, 10, radius*.13, x, y)
		const end = from + (face > 0 ? radius*.74 : 0)
		this.ring(0, radius*.53, end-.12, end+.12, shadow, 6, 0, x, y)
	}

	/** Local contact shadows for narrow grooves and permanently recessed faces.
	 * No dynamic shadow map, texture lookup or per-frame traversal. */
	occlude(visibility:(x:number,y:number,z:number,normalZ:number)=>number) {
		for (let i=0; i<this.position.length; i+=3) {
			const light=visibility(this.position[i],this.position[i+1],this.position[i+2],this.normal[i+2])
			this.colour[i]*=light
			this.colour[i+1]*=light
			this.colour[i+2]*=light
		}
	}

	geometry() {
		const g = new T.BufferGeometry()
		g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
		g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
		g.setAttribute('color', new T.Float32BufferAttribute(this.colour, 3))
		g.setIndex(this.index)
		return g
	}

	mount(parent: T.Object3D, name: string, mat: T.Material = pbr()) {
		const mesh = new T.Mesh(this.geometry(), mat)
		mesh.name = name
		parent.add(mesh)
		return mesh
	}

	repeat(parent: T.Object3D, name: string, count: number, mat: T.Material, offset = 0) {
		const mesh = new T.InstancedMesh(this.geometry(), mat, count)
		mesh.name = name
		for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.makeRotationZ(offset+tau*i/count))
		parent.add(mesh)
		return mesh
	}
}

/** Fade only while a cut is passing through this panel. Keep opaque materials
 * in the depth-writing pass at rest and stop drawing the removed parts. */
export function exposure(mesh: T.Mesh<T.BufferGeometry, T.Material>, amount: number) {
	const m = mesh.material
	mesh.visible = amount > .002
	if (!mesh.visible) return
	m.opacity = Math.min(1, amount)
	const fading = amount < .998
	if (m.transparent !== fading) {
		m.transparent = fading
		m.depthWrite = !fading
		m.needsUpdate = true
	}
}
