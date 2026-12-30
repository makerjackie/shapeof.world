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
   float count=row<.17?22.:row<.51?17.:26.;
   float shift=floor(row*16.)*.38;
   float v=uv.y*count+shift;
   float centre=(floor(v)+.5-shift)/count;
   float enabled=step(.065,centre)*step(centre,.958);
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
   float gloss=.36+.018*granule.x+.028*file.y+.059*tarnish.z;
   float flank=bell((st.x-.124)/.046)+.76*bell((st.x-.961)/.043)+.84*bell((st.y-.981)/.022);
   float burn=tarnish.r*.14+crystal.y*.057+edge*1.16;
   vec3 oxide=.77+.29*cos(vec3(0.,1.2,2.69)+burn*17.);
   float rough=clamp(gloss-.068*flank,.15,.52);
   vec3 tinting=tint.rgb*oxide*(1.+.106*granule.y+.106*file.z+.081*crystal.x);
   // The grain modulates the alloy, not the direction of the reflected
   // hangar door. Only the long tool marks bend the reflection.
   vec3 polish=noise3(p*vec2(42.,5.));
   vec3 perturb=vec3(polish.xy,0.)*.007;
   N=normalize(N+perturb);
   float ao=(.066+.852*smoothstep(.014,.124,st.y))*(.63+.34*smoothstep(.1,.8,st.y));
   // At the platform the curved fillet is shielded from the open door.
   float sky=smoothstep(.021,.123,st.y);
   vec3 light=alloyFiltered(N,V,tinting,rough,surf.x,ao,1.18+2.1*(1.-sky),.4*length(fwidth(N)));
   light=mix(vec3(.009,.004,.002),light,sky);
   vec3 h=passage(st);
   vec2 q=vec2(h.x/.020,h.y/.208);
   float d=length(q);
   float vis=h.z*(1.-smoothstep(.79,1.5,fwidth(d)));
   float aa=clamp(fwidth(d)*.6,.087,.42);
   float hole=(1.-smoothstep(.9-aa,.9+aa,d))*vis;
   float lip=bell((d-1.04)/(.084+aa))*.18/(.084+aa)*vis;
   float jet=bell(h.y/.36)*bell(h.x/.033)*h.z*(1.-smoothstep(.017,.034,abs(h.x)));
   light+=vec3(.042,.012,.004)*(.19+ao*sat(1.-2.*edge))+vec3(.172,.098,.024)*flank*ao;
   light+=vec3(.24,.48,.73)*(1.-cover)*jet*.094;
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

const cooling = /* glsl */ `
 uniform float cover;
 // Each jet starts at the same (staggered) location as its hole.
 // Their footprints widen until they overlap. No resets at row boundaries.
 float plume(float origin, float count, float wobble, float speed){
   float u=max(st.x-origin,0.);
   float v=st.y*count+floor(origin*16.)*.38;
   float dy=fract(v+wobble*u*2.3+speed*u)-.5;
   float spread=.14+.611*(1.-exp(-u*24.));
   float fade=smoothstep(.001,.031,u)*exp(-u*11.6);
   return mix(bell(dy/spread),.79,smoothstep(.037,.113,u))*fade;
 }
 void main(){
   float s=st.x-clockTime*.225;
   vec3 gust=noise3(vec2(s*4.3,st.y*8.1));
   vec3 roll=noise3(vec2(s*8.1,st.y*18.)+gust.xy*.86);
   vec3 wisp=noise3(vec2(s*17.1,st.y*38.)+roll.yz*.86);
   float wobble=gust.x+roll.y*.36+wisp.x*.15;
   float jets=plume(.073,22.,wobble,-.46)+plume(.154,22.,wobble,.63)
       +plume(.457,17.,wobble,.98)+plume(.855,26.,wobble,.68);
   float bed=smoothstep(.084,.281,st.x)*(1.-smoothstep(.886,1.,st.x));
   float haze=sat(.54+.47*gust.y+.39*roll.z+.18*wisp.x);
   float rim=1.-sat(dot(facing(),normalize(cameraPosition-wp)));
   float edge=smoothstep(.045,.096,st.y)*(1.-smoothstep(.933,.996,st.y));
   float opacity=(jets*(.453+.092*roll.x)+bed*(.112+.376*haze+rim*rim*.32))*edge;
   opacity*=(.94+.16*wisp.g+.21*roll.g)*(1.-smoothstep(.89,1.,st.x));
   opacity*=1.-smoothstep(.0,.98,cover);
   vec3 vapor=mix(vec3(.188,.587,.87),vec3(.734,.925,1.),sat(haze+.72*jets));
   gl_FragColor=vec4(vapor,opacity);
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
			b.vertex([p[0] + n[0] * 0.004, p[1] + n[1] * 0.004, p[2] + n[2] * 0.004], n, white, u, s)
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
  // At a grazing angle a whole bevel may fit within a single pixel.
  // Broaden its specular lobe as well as the reflection map footprint.
  float slope=length(fwidth(N));
  float rough=min(.86,tint.a+.04*scuff+slope*.91);
  vec3 c=alloyFiltered(N,V,tint.rgb*(1.+.125*chips.x+.109*scuff+.123*groove),rough,surf.x,surf.z,.83+min(3.,slope*7.),slope);
  float rim=pow(1.-sat(dot(V,N)),2.);
  c+=vec3(1.,.25,.04)*(.09+.77*heat)*smoothstep(.113,.24,wp.y)*(.31+.83*rim);
  // At a silhouette narrower than a pixel the interpolated normal can
  // even flip across the two faces. Put the underside back in shadow.
  c*=1.-.56*smoothstep(.54,1.1,slope);
  // Shadow where the foot meets the airfoil. Invert the root's twist
  // and follow the camber and the thickness of both skins.
  if(wp.y>.252){
    vec2 q=wp.xz-vec2(4.178,.087);
    float chord=dot(q,vec2(.941,-.339))/.522+.5;
    float u=sat(chord);
    float side=dot(q,vec2(.339,.941))-.28*u*(1.-u);
    float radius=.78*(.2969*sqrt(u)-.126*u-.3516*u*u+.2843*u*u*u-.1036*u*u*u*u);
    float gap=max(abs(side)-radius,max(-chord,chord-1.)*.522);
    float contact=(1.-smoothstep(.0,.042,gap))*smoothstep(.252,.259,wp.y);
    c=mix(c,vec3(.009,.004,.002)+vec3(.61,.087,.005)*heat*heat,contact*.94);
  }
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
