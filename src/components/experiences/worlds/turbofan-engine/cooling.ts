import * as T from 'three'
import { blade, thickness } from './blades'
import { Batch, cross, finish, normal, sub, type Point } from './geometry'
import { type Lighting } from './light'
import { closeVertex, closeSurface, detailed, reveal } from './macro'
import { mix } from './model'
import { wallTemperature } from './process'

const centre = new T.Vector3(4.18, 0.522, 0.16)

// An enlarged blade section. The stacking axis, turning angle, chord
// and shoulder fillets all vary with height. u travels from nose to tail.
export function airfoil(s: number, u: number, side: number): Point {
	const chord = mix(0.525, 0.383, s)
	const twist = -0.36 + s * 0.649
	const axial = (u - 0.5) * chord
	const fillet = 0.028 * Math.exp(-s * 40)
	const offset = 4 * u * (1 - u) * (0.069 + s * 0.029) - side * thickness(u) * (0.144 - 0.037 * s + fillet)
	return [
		4.18 + axial * Math.cos(twist) - offset * Math.sin(twist) + 0.068 * s - 0.048 * Math.sin(s * Math.PI),
		0.231 + s * 0.803 + 0.019 * u + 0.039 * sq(u - 0.38) + 0.018 * s * Math.sin(u * 3.62),
		0.086 + offset * Math.cos(twist) + axial * Math.sin(twist) + 0.044 * s,
	]
}
function sq(v: number) {
	return v * v
}

const holes = /* glsl */ `
 // Same parameterisation on the alloy and film. Each row is staggered.
 // Use the most recent row that the gas has passed over.
 vec3 passage(vec2 uv){
   float u=uv.x;
   float row=u<.108?.073:u<.415?.154:u<.794?.457:.855;
   float v=uv.y*(row<.17?22.:row<.51?17.:26.)+floor(row*16.)*.38;
   float enabled=smoothstep(.039,.067,uv.y)*(1.-smoothstep(.943,.984,uv.y));
   return vec3(u-row,fract(v)-.5,enabled);
 }
`

const skin =
	holes +
	/* glsl */ `
 uniform float cover,heat;
 void main(){
   vec3 N=facing(),V=normalize(cameraPosition-wp);
   vec2 p=st*vec2(.51,.85);
   vec3 granule=noise3(p*810.);
   vec3 file=noise3(p*vec2(388.,21.));
   vec3 crystal=noise3(p*99.+file.xy*.41);
   vec3 tarnish=noise3(p*22.+crystal.xy*.56);
   float edge=min(min(st.x,1.-st.x),min(1.-st.y,st.y*.72)*1.38);
   float gloss=.38+.111*granule.x+.146*file.y+.109*tarnish.z;
   float flank=bell((st.x-.124)/.046)+.76*bell((st.x-.961)/.043)+.84*bell((st.y-.981)/.022);
   float burn=tarnish.r*.14+crystal.y*.057+edge*1.16;
   vec3 oxide=.77+.29*cos(vec3(0.,1.2,2.69)+burn*17.);
   float rough=clamp(gloss-.068*flank,.15,.52);
   vec3 tinting=tint.rgb*oxide*(1.+.21*granule.y+.28*file.z+.12*crystal.x);
   vec3 perturb=vec3(granule.xy,0.)*.07+vec3(file.x,crystal.y,0.)*.043;
   N=normalize(N+perturb);
   float ao=(.108+.81*smoothstep(.0,.117,st.y))*(.63+.34*smoothstep(.1,.8,st.y));
   vec3 light=alloy(N,V,tinting,rough,surf.x,ao);
   vec3 h=passage(st);
   vec2 q=vec2(h.x/.020,h.y/.208);
   float d=length(q);
   float vis=h.z*(1.-smoothstep(.79,1.5,fwidth(d)));
   float hole=(1.-smoothstep(.79,1.01,d))*vis;
   float lip=bell((d-1.04)/.156)*vis;
   float jet=bell(h.y/.36)*exp(-abs(h.x)*18.)*h.z;
   light+=vec3(.042,.012,.004)*(.19+ao*sat(1.-2.*edge))+vec3(.172,.098,.024)*flank*ao;
   light+=vec3(.24,.48,.73)*(1.-cover)*jet*.073;
   float depth=edge+.054*tarnish.g+.023*crystal.r;
   float front=1.-smoothstep(heat*.55-.23,heat*.55+.012,depth);
   float hot=heat*(.34+.67*front+1.05*exp(-5.61*edge)+.12*crystal.x);
   light*=1.-heat*.53;
   light+=vec3(.95,.049,.002)*hot*hot*.73+vec3(.6,.22,.028)*pow(hot,5.)*.154;
   light*=1.-hole*.985;
   light+=lip*vec3(1.,.713,.334)*(.024+.31*sat(q.x-.6*q.y))*(1.+heat);
   light+=vec3(.214,.137,.063)*hole*sat(-q.x-.48)*.9;
   gl_FragColor=vec4(film(light)+grain(),1.);
 }
`

const cooling =
	holes +
	/* glsl */ `
 uniform float cover;
 void main(){
   vec3 h=passage(st);
   float u=h.x;
   float s=st.x-clockTime*.277;
   vec3 eddy=noise3(vec2(s*4.7,st.y*14.));
   vec3 fine=noise3(vec2(s*14.,st.y*63.)+eddy.xy*1.35);
   float flow=abs(fract(h.y+.5-.36*u+eddy.x*u*1.34+fine.y*.046)-.5);
   float lobe=bell(flow/(.109+u*1.196))*exp(-u*6.42);
   float streak=bell((flow-.084)/(.039+u*.59))*exp(-u*9.);
   float bed=smoothstep(.094,.26,st.x);
   float fog=clamp(.57+eddy.g*.57+fine.x*.31,.01,1.);
   float edge=smoothstep(.046,.12,st.x)*(1.-smoothstep(.884,1.,st.x));
   float glint=pow(1.-sat(dot(facing(),normalize(cameraPosition-wp))),2.);
   float plume=(lobe*(.381+.26*eddy.z)+streak*.341)*smoothstep(.003,.034,u);
   float opacity=(plume+.54*bed*fog+glint*.49)*edge;
   opacity*=.85+.23*fine.x+.37*eddy.x;
   opacity*=1.-smoothstep(.0,.98,cover+u*.36);
   gl_FragColor=vec4(mix(vec3(.396,.721,.868),vec3(.786,.953,1.),fog),opacity*h.z);
 }
`

// A second curved skin just outside the metal keeps the film attached
// through both the twist and the rounded leading edge. No screen copy.
function filmGeometry() {
	const b = new Batch(),
		white = finish('#ffffff', 1, 0)
	const nx = 46,
		ny = 38
	for (let j = 0; j <= ny; j++)
		for (let i = 0; i <= nx; i++) {
			const s = j / ny,
				u = i / nx
			const p = airfoil(s, u, -1)
			const ds = sub(airfoil(s + 0.001, u, -1), airfoil(s - 0.001, u, -1))
			const du = sub(airfoil(s, u + 0.001, -1), airfoil(s, Math.max(0, u - 0.001), -1))
			const n = normal(cross(du, ds)),
				k = b.count
			b.vertex([p[0] + n[0] * 0.012, p[1] + n[1] * 0.012, p[2] + n[2] * 0.012], n, white, u, s)
			if (i && j) b.join(k - nx - 2, k - nx - 1, k - 1, k)
		}
	return b.geometry()
}

const rootSurface = /* glsl */ `
 uniform float heat;
 void main(){
  vec3 N=facing(),V=normalize(cameraPosition-wp);
  vec2 q=vec2(wp.x,wp.y+wp.z*.51);
  vec3 chips=noise3(q*591.);
  float scuff=noise(q*vec2(73.,688.));
  float groove=noise(q*vec2(596.,19.));
  vec3 c=alloy(N,V,tint.rgb*(1.+.21*chips.x+.22*scuff+.17*groove),tint.a+.12*scuff,surf.x,surf.z);
  float rim=pow(1.-sat(dot(V,N)),2.);
  c+=vec3(1.,.25,.04)*(.09+.77*heat)*smoothstep(.113,.24,wp.y)*(.31+.83*rim);
  gl_FragColor=vec4(film(c)+grain(),1.);
 }
`

function mounting() {
	const b = new Batch()
	const worn = finish('#896c52', 0.337, 0.79),
		bright = finish('#c3a87a', 0.315, 0.85),
		iron = finish('#60584b', 0.36, 0.79)
	const dark = finish('#181617', 0.6, 0.66)
	const skew = 0.295
	const X: Point = [Math.cos(skew), 0, -Math.sin(skew)],
		Z: Point = [Math.sin(skew), 0, Math.cos(skew)]
	b.block([4.18, 0.231, 0.128], [0.655, 0.056, 0.345], worn, 0.009, [X, [0, 1, 0], Z])
	b.block([4.18, 0.197, 0.128], [0.604, 0.019, 0.319], bright, 0.004, [X, [0, 1, 0], Z])
	b.block([4.18, 0.152, 0.128], [0.526, 0.085, 0.241], iron, 0.012, [X, [0, 1, 0], Z])
	// Captive fir-tree serrations, including a land on each machined tooth.
	const rows = [
		[0.135, 0.235],
		[0.103, 0.228],
		[0.086, 0.192],
		[0.063, 0.19],
		[0.055, 0.235],
		[0.044, 0.23],
		[0.014, 0.174],
		[0.001, 0.17],
		[-0.007, 0.207],
		[-0.019, 0.2],
		[-0.046, 0.144],
		[-0.059, 0.139],
		[-0.066, 0.173],
		[-0.079, 0.167],
		[-0.104, 0.114],
		[-0.115, 0.11],
	]
	const locate = (x: number, y: number, z: number): Point => [
		4.18 + x * X[0] + z * Z[0],
		y,
		0.128 + x * X[2] + z * Z[2],
	]
	for (let i = 1; i < rows.length; i++) {
		const [y0, w0] = rows[i - 1],
			[y1, w1] = rows[i]
		for (const side of [-1, 1]) {
			const start = b.count
			const n = normal([X[0] * side * (y0 - y1), w1 - w0, X[2] * side * (y0 - y1)])
			for (const [y, x] of [
				[y0, w0],
				[y1, w1],
			]) {
				for (const z of [-0.122, 0.122]) b.vertex(locate(x * side, y, z), n, i % 4 === 2 ? bright : iron)
			}
			b.join(start, start + 1, start + 2, start + 3)
			const face = b.count
			for (const [y, x] of [
				[y0, w0],
				[y1, w1],
			])
				for (const dir of [-1, 1]) {
					b.vertex(
						locate(x * dir, y, 0.122 * side),
						normal([Z[0] * side + 0.15 * dir, 0, Z[2] * side]),
						worn,
						0,
						0,
						i === 1 ? 0.76 : 1,
					)
				}
			b.join(face, face + 1, face + 2, face + 3)
		}
	}
	b.block([4.18, -0.114, 0.128], [0.216, 0.009, 0.237], iron, 0.003, [X, [0, 1, 0], Z])
	for (let i = 0; i < 9; i++) {
		const x = (i - 4) * 0.053
		b.rod(locate(x, 0.229, 0.17), locate(x, 0.229, 0.174), 0.011, bright, 24)
		b.rod(locate(x, 0.229, 0.174), locate(x, 0.229, 0.175), 0.008, dark, 24)
	}
	return b.geometry()
}

export function cooledBlade(lights: Lighting) {
	const group = new T.Group()
	const cover = { value: 0 },
		heat = { value: 0 }
	const leaf = blade(airfoil, finish('#ad7947', 0.31, 0.86), 36, 44)
	const mat = detailed(lights, skin, { cover, heat })
	const film = new T.Mesh(
		filmGeometry(),
		new T.ShaderMaterial({
			uniforms: { ...lights, cover },
			vertexShader: closeVertex,
			fragmentShader: closeSurface + cooling,
			side: T.DoubleSide,
			depthWrite: false,
			transparent: true,
			forceSinglePass: true,
		}),
	)
	const foot = new T.Mesh(mounting(), detailed(lights, rootSurface, { heat }))
	group.add(new T.Mesh(leaf, mat), foot, film, rotorRim(lights, heat, leaf))
	function update(amount: number, block: number, soak: number) {
		if (!reveal(group, centre, amount, 0.251, 0.895)) return
		cover.value = block
		const cold = wallTemperature(0.68)
		heat.value = (wallTemperature(0.68 * (1 - soak)) - cold) / (wallTemperature(0) - cold)
		film.visible = block < 0.98
	}
	return { group, update }
}

// A partial turbine wheel behind the enlarged specimen. The last
// platform ends at the section, exposing the fir-tree attachment.
function rotorRim(lights: Lighting, heat: T.IUniform<number>, leaf: T.BufferGeometry) {
	const group = new T.Group()
	const shell = new Batch()
	const steel = finish('#8e7765', 0.294, 0.86),
		bronze = finish('#906541', 0.36, 0.78)
	const iron = finish('#403c38', 0.42, 0.82),
		recess = finish('#171415', 0.52, 0.67)
	const from = -1.12,
		arc = 1.073
	const rings = (x: number, r: number, w: number, h: number, m = steel) => {
		const c = 0.007
		shell.lathe(
			[
				[x - w * 0.5, r],
				[x - w * 0.5, r + h - c],
				[x - w * 0.5 + c, r + h],
				[x + w * 0.5 - c, r + h],
				[x + w * 0.5, r + h - c],
				[x + w * 0.5, r],
			],
			m,
			72,
			0.55,
			from,
			arc,
		)
	}
	shell.lathe(
		[
			[3.887, 2.445],
			[3.887, 3.195],
			[3.853, 3.226],
			[3.84, 3.28],
			[3.836, 3.39],
			[3.841, 3.401],
			[3.852, 3.406],
			[4.521, 3.406],
			[4.531, 3.395],
			[4.538, 3.276],
			[4.511, 3.183],
			[4.511, 2.51],
		],
		iron,
		96,
		0.63,
		from,
		arc,
	)
	for (const x of [3.732, 3.762, 3.809, 4.554, 4.589]) rings(x, 3.18, 0.029, 0.197, bronze)
	rings(3.606, 2.46, 0.171, 0.782, iron)
	rings(3.714, 2.46, 0.062, 0.786, steel)
	rings(3.827, 2.46, 0.078, 0.781, iron)
	rings(4.627, 2.46, 0.059, 0.77, iron)
	const hub = new T.Mesh(shell.geometry(), detailed(lights, rootSurface, { heat }))
	hub.position.y = -3.25
	hub.position.z = 0.12
	group.add(hub)
	const cut = new Batch()
	cut.block([4.184, -0.309, -0.026], [0.684, 0.896, 0.068], iron, 0.011)
	for (const sign of [-1, 1]) {
		const x = 4.184 + sign * 0.368
		cut.block([x, -0.305, 0.024], [0.051, 0.846, 0.256], bronze, 0.008)
		cut.block([x - sign * 0.034, -0.316, 0.007], [0.015, 0.865, 0.196], steel, 0.003)
		for (const y of [0.046, -0.168, -0.381]) {
			cut.rod([x, y, 0.147], [x, y, 0.168], 0.019, steel, 16)
			cut.rod([x, y, 0.168], [x, y, 0.17], 0.012, recess, 6)
		}
	}
	for (const y of [-0.174, -0.189, -0.214]) {
		cut.block([4.184, y, 0.014], [0.672, 0.009, 0.022], steel, 0.003)
	}
	cut.block([4.183, -0.327, 0.032], [0.491, 0.23, 0.052], recess, 0.006)
	cut.rod([4.183, -0.327, 0.045], [4.183, -0.327, 0.067], 0.087, bronze, 32)
	cut.rod([4.183, -0.327, 0.066], [4.183, -0.327, 0.069], 0.064, iron, 32)
	cut.rod([4.183, -0.327, 0.068], [4.183, -0.327, 0.081], 0.047, steel, 6)
	group.add(new T.Mesh(cut.geometry(), detailed(lights, rootSurface, { heat })))
	const surround = detailed(
		lights,
		/* glsl */ `
 void main(){
 vec3 N=facing(),V=normalize(cameraPosition-wp);
 float edge=bell((st.x-.083)/.117)+bell((st.y-.955)/.083);
 float shade=.34+.61*st.y;
 vec3 c=alloy(N,V,vec3(.195,.061,.028),.63,.74,.144*shade);
 c+=vec3(.058,.012,.006)*edge*shade;
 gl_FragColor=vec4(film(c)+grain(),1.);
 }`,
	)
	for (let i = 1; i <= 6; i++) {
		const adjacent = new T.Mesh(leaf, surround)
		const theta = -0.119 * i
		adjacent.rotation.x = theta
		adjacent.position.set(0, -3.25 * (1 - Math.cos(theta)), 3.25 * Math.sin(theta))
		group.add(adjacent)
		const step = new Batch()
		step.block([4.18, 0.211, 0.111], [0.64, 0.124, 0.41], iron, 0.009)
		const platform = new T.Mesh(step.geometry(), surround)
		platform.rotation.copy(adjacent.rotation)
		platform.position.copy(adjacent.position)
		group.add(platform)
	}
	return group
}
