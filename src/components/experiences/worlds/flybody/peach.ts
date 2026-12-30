import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { generator } from './hairs'
import { type Light, surface } from './light'
import { SOFT } from './shadow'

/** A pair of rounded shoulders with a shallow suture. Geometry, fuzz, fluid
 * contact and the solver all use one height field, in the fruit's frame. */
const suture = (x: number, z: number) => x - 1.98 + 0.52 * z + 0.118 * z * z - 0.038 * Math.sin(2.9 * z)
function yOf(x: number, z: number) {
	const dx = x - 0.32,
		dz = z + 0.19
	const seam = suture(x, z)
	const hollow = 0.096 * Math.exp(-((seam / 0.238) ** 2)) + 0.049 * Math.exp(-((seam / 0.52) ** 2))
	const roll = Math.max(0, Math.abs(dz) - 1.38)
	return (
		0.024 -
		0.022 * dx * dx -
		0.022 * dz * dz -
		0.085 * roll ** 2 -
		hollow +
		0.005 * Math.sin(3.32 * x + z * 0.9) * Math.cos(4.2 * z - x * 0.57) +
		0.0013 * Math.sin(z * 12.5 + x * 9.6)
	)
}
const angle = 0.48,
	c = Math.cos(angle),
	s = Math.sin(angle)
export function contactHeight(x: number, z: number) {
	return yOf(x * c + z * s, z * c - x * s)
}

const SKIN = /* glsl */ `
vec3 peel(vec2 p, float seam){
  vec2 q=vec2(p.x+.48*p.y+.056*p.y*p.y,p.y);
  vec2 drift=random3(vec2(q.x*1.92,q.y*.95)).gb-.5;
  vec3 grain=random3(q*vec2(4.6,3.1)+drift*.73);
  vec3 bloom=random3(q*vec2(13.2,8.1)+2.*drift.xy+grain.xy*.51);
  vec3 pores=random3(q*vec2(35.,39.)+.48*bloom.rg);
  vec3 nap=random3(p*124.);
  float freckles=smoothstep(.72,.975,bloom.b*.26+pores.g*.74);
  float streak=noise(q*vec2(8.3,1.76)+drift*.56);
  float wave=sin(.93*p.x+.66*p.y+.43)+.24*cos(p.x*2.16+.23*p.y);
  float m=.51+.31*wave+.14*(p.y-.51)+.135*drift.x+.095*(streak-.5)+.105*(grain.r-.5)+.08*(bloom.r-.5);
  float shade=exp(-sq(seam*5.));
  m-=.17*exp(-sq(seam*1.74));
  vec3 yellow=vec3(1.13,.68,.186);
  vec3 apricot=vec3(1.13,.286,.084);
  vec3 carmine=vec3(.887,.059,.084);
  vec3 blush=mix(yellow,apricot,smoothstep(.06,.65,m));
  blush=mix(blush,carmine,smoothstep(.4,.96,m));
  blush=mix(blush,vec3(.547,.023,.058),smoothstep(.85,1.26,m)*.8);
  blush+=vec3(.19,.102,.047)*freckles+vec3(.055,.029,.026)*(bloom.b+nap.g-1.);
  return blush*(.77+.11*bloom.g+.19*pores.r+.155*nap.b)* (1.-.46*shade);
}
void main(){
  vec3 V=normalize(cameraPosition-vP);
  vec2 p=vLocal.xz;
  vec3 fuzz=random3(p*71.);
  vec3 color=peel(p,vDetail.x);
  vec3 N=normalize(vNormal+vec3(fuzz.gb-.5,fuzz.r-.5)*.052);
  float nl=dot(N,uLight), nv=sat(dot(N,V));
  float shadow=blocked(vP,1.);
  float ao=contact(vP);
  float hand=shadeOfHand(vP);
  float light=(1.-.87*shadow)*(1.-.88*hand);
  vec3 diffuse=color*(vec3(.287,.177,.168)*(1.-.66*hand) + SUN*(.9*sat(nl+.113)+.19)*light);
  // Grazing scatter from a fine translucent layer, strongest on the lit rim.
  float rim=pow(1.-nv,4.)*sat(nl+.26);
  vec3 glintColor=mix(color,vec3(1.,.652,.364),.33+.47*fuzz.r);
  vec3 velvet=glintColor*((.73+.58*fuzz.g)*rim+.025*sat(nl))*light;
  vec3 sheen=vec3(.994,.7,.49)*glint(N,normalize(uLight+V),19.)*.066*light;
  gl_FragColor=vec4(expose((diffuse+velvet+sheen)*(1.-ao)),1.);
}
`

const FUZZ = /* glsl */ `
void main(){
 float halo=vDetail.z;
 float tip=vDetail.y;
 vec3 peach=mix(vec3(.75,.223,.084),vec3(1.,.621,.288),vDetail.x);
 vec3 lit=mix(peach,vec3(1.,.787,.417),tip*halo);
 lit *= (.39+.43*tip+2.39*halo*tip)*(.64+vDetail.x)* (1.-.84*shadeOfHand(vP));
 gl_FragColor=vec4(expose(lit),1.);
}
`
const JUICE = /* glsl */ `
void main(){
  vec3 V=normalize(cameraPosition-vP);
  vec3 N=normalize(vNormal);
  vec3 r=reflect(-V,N);
  float nv=sat(dot(N,V)), nl=dot(N,uLight);
  float shape=pow5(1.-nv);
  float pane = windowPane(r,.033);
  float spot = glint(N,normalize(uLight+V),300.);
  float edge=smoothstep(.68,.98,vDetail.x);
  vec2 drift=random3(vLocal.xz*16.).rg;
  float pulp=noise(vLocal.xz*34.+drift)*.41+.41*drift.x+.18*drift.y;
  vec3 through=mix(vec3(.33,.078,.015),vec3(.953,.563,.29),.31+pulp*.41-.35*nl);
  float caustic=smoothstep(.47,.96,-nl)*(.49+.51*edge);
  vec3 gloss=mix(through,vec3(.195,.052,.014),sat(shape*.73+edge*.36));
  gloss+=SUN*(pane*(.73+shape*2.36)+2.93*caustic+spot*4.6);
  gloss+=vec3(.51,.48,.33)*smoothstep(.17,.38,r.y)*(.08+.71*shape);
  gloss*=1.-.85*shadeOfHand(vP);
  gl_FragColor=vec4(expose(gloss),1.);
}
`

export function peach(light: Light) {
	const group = new T.Group()
	group.rotation.y = -angle
	const g = new T.PlaneGeometry(17, 15, 204, 146)
	g.rotateX(-Math.PI / 2)
	const p = g.getAttribute('position'),
		field = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i),
			z = p.getZ(i)
		p.setY(i, yOf(x, z))
		field.setX(i, suture(x, z))
	}
	g.setAttribute('detail', field)
	g.computeVertexNormals()
	const fruit = new T.Mesh(g, surface(light, SOFT + SKIN))
	group.add(fruit)

	// Single tapered blades below a pixel in width, clustered on the backlit arc.
	const random = generator(42371)
	const filaments = new T.BufferGeometry()
	const count = 52000,
		points = new Float32Array(count * 9),
		signals = new Float32Array(count * 9)
	for (let i = 0; i < count; i++) {
		const x = random() * 10 - 5.4
		const z = i < 18600 ? -2.9 + 1.86 * random() : -2 + 5.98 * random()
		const length = 0.013 + 0.049 * random() ** 1.54
		const y = yOf(x, z) - 0.002
		const a = 2 * Math.PI * random()
		const width = 0.00079 + 0.00126 * random()
		const dx = width * Math.cos(a),
			dz = width * Math.sin(a)
		const nx = (yOf(x - 0.005, z) - yOf(x + 0.005, z)) * 100
		const nz = (yOf(x, z - 0.005) - yOf(x, z + 0.005)) * 100
		const tint = random(),
			halo = Math.max(0, Math.min(1, -nz * 3.41 + 0.21 * nx))
		points.set(
			[
				x + dx,
				y,
				z + dz,
				x - dx,
				y,
				z - dz,
				x + length * (nx + 0.57 * (random() - 0.5)),
				y + length,
				z + length * (nz + 0.65 * (random() - 0.48)),
			],
			i * 9,
		)
		signals.set([tint, 0, halo, tint, 0, halo, tint, 1, halo], i * 9)
	}
	filaments.setAttribute('position', new T.BufferAttribute(points, 3))
	filaments.setAttribute('detail', new T.BufferAttribute(signals, 3))
	filaments.setIndex(Array.from({ length: count * 3 }, (_, i) => i))
	group.add(new T.Mesh(filaments, surface(light, FUZZ, { side: T.DoubleSide })))

	// Each meniscus ends just below the peel, including on the sloping rim.
	const spots = [
		[-1.51, 0.745, 0.179],
		[-1.723, 0.893, 0.064],
		[-1.86, 0.693, 0.044],
		[-1.32, 0.736, 0.062],
		[2.145, 1.27, 0.14],
		[2.01, 1.39, 0.034],
		[1.87, 1.13, 0.045],
		[2.31, 1.22, 0.071],
		[2.38, 0.35, 0.074],
		[-2.64, -0.38, 0.185],
		[-2.44, -0.32, 0.067],
		[0.405, -0.43, 0.124],
	]
	const drops = spots.map(([x, z, r]) => {
		const g = new T.BufferGeometry()
		const points: number[] = [],
			detail: number[] = [],
			triangles: number[] = []
		const twist = random() * 6,
			width = r * (1.03 + random() * 0.48),
			depth = r * (0.6 + random() * 0.4)
		for (let j = 0; j <= 10; j++)
			for (let i = 0; i < 24; i++) {
				const t = j * 0.1,
					a = (i * Math.PI) / 12
				const rad = t * (1 + 0.08 * Math.cos(3 * a + twist) + 0.045 * Math.sin(7 * a - twist))
				const u = x + width * rad * Math.cos(a),
					v = z + depth * rad * Math.sin(a)
				const y = yOf(x, z) + t * t * (yOf(u, v) - yOf(x, z)) + r * (0.618 * Math.sqrt(Math.max(0, 1 - t * t)) - 0.049) - 0.004
				points.push(u, y, v)
				detail.push(t, 0, 0)
				if (j) {
					const k = j * 24 + i,
						n = j * 24 + ((i + 1) % 24)
					if (j > 1) triangles.push(k - 24, n - 24, k)
					triangles.push(k, n - 24, n)
				}
			}
		g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
		g.setAttribute('detail', new T.Float32BufferAttribute(detail, 3))
		g.setIndex(triangles)
		g.computeVertexNormals()
		return g
	})
	group.add(new T.Mesh(mergeGeometries(drops), surface(light, JUICE)))
	drops.forEach((g) => g.dispose())
	return group
}
