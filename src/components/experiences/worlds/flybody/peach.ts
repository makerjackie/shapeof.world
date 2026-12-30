import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Hairs, generator } from './hairs'
import { type Light, surface } from './light'
import { SOFT } from './shadow'

/** The cut edge curves away on the far side. The near bevel carries the skin.
 * Both the planted claws and every strand use this same height function. */
const rim = (x: number) => 1.31 - 0.126 * x - 0.043 * x * x + 0.094 * Math.sin(x * 1.72)
const front = (x: number, z: number) => z - rim(x)
function yOf(x: number, z: number) {
	const edge = Math.max(0, front(x, z) + 0.28),
		back = Math.max(0, -z - 1.35)
	return (
		-0.011 * (x - 0.5) ** 2 -
		0.011 * z * z -
		0.307 * edge ** 1.51 -
		0.23 * back ** 1.89 +
		0.011 * Math.sin(x * 4.3 + z * 2.4) * Math.sin(z * 6.1 - x * 0.57) +
		0.004 * Math.sin(z * 14.21 + x * 12.7)
	)
}
const angle = 0.48,
	c = Math.cos(angle),
	s = Math.sin(angle)
export function contactHeight(x: number, z: number) {
	return yOf(x * c + z * s, z * c - x * s)
}

const FLESH = /* glsl */ `
void main(){
  vec2 p=vLocal.xz;
  vec2 drift = random3(p*3.).rg-.5;
  vec3 V=normalize(cameraPosition-vP), H=normalize(uLight+V);
  vec2 q=p+.042*drift;
  float film = .65*noise(q*4.1+2.)+.35*noise(q*1.85);
  vec3 d1=random3(q*vec2(6.,12.)+3.);
  vec3 d2=random3(q*vec2(12.,26.)+d1.rg);
  vec3 d3=random3(q*vec2(33.,46.)+d2.gb);
  vec3 d4=random3(q*103.);
  float f=1.-abs(d2.g-.5)*2.;
  float pulp=.35*d1.r+.26*d2.g+.17*d3.b+.1*d4.g+.12*f;
  float g=vDetail.x + .11*(pulp-.5)+.14*drift.y;
  float skin=smoothstep(-.09,.062,g);
  float blush=smoothstep(-.97,.17,g+.64*drift.x+.24*d2.r);
  float vein = smoothstep(.75,.95,d1.g*.64+d2.r*.36);
  // The translucent pulp has a pale core and ragged red fibres at the skin.
  float strand=smoothstep(.53,.86,.48*d2.r+.31*d3.r+.21*noise(q*vec2(19.,6.)));
  vec3 color=mix(vec3(.96,.348,.087),vec3(1.,.872,.605),sat(1.14*pulp+.29*film+.18*vein));
  color = mix(color,vec3(.89,.071,.029),blush*(.34+.37*film+.26*strand));
  float fleck=.38*noise(p*2.3+drift)+.28*d2.x+.21*d3.x+.13*d4.y;
  vec3 peel=mix(vec3(.56,.017,.028),vec3(1.,.382,.119),smoothstep(.34,1.,fleck+.25*sin(p.x*1.34)));
  color=mix(color,peel,skin)*(.71+.44*pulp+.055*strand);
  float wet=(1.-skin)*smoothstep(.125,.64,film+.155*drift.x);
  vec2 slope=((d1.gb-.5)*.46+(d2.gb-.5)*.51+(d3.gb-.5)*.42+(d4.xy-.5)*.197);
  vec3 N=normalize(vNormal+vec3(slope.x,0.,slope.y)*(1.-.37*wet-.61*skin));
  float nl = sat(dot(N,uLight)+.1);
  float shadow = blocked(vP,1.);
  float occlusion = contact(vP);
  float hand = shadeOfHand(vP);
  float light = (1.-.86*shadow)*(1.-.89*hand);
  float fresnel=pow5(1.-sat(dot(N,V)));
  vec3 diffuse = color*(vec3(.216,.136,.118)*(1.-.54*hand) + SUN*(nl*.82+.152)*light);
  diffuse += color*vec3(.354,.148,.06)*(1.-skin)*smoothstep(.22,.73,pulp)*(.35+.65*light);
  // The oblique cut mirrors the far edge of the same window, broken into small ripples.
  vec3 R=reflect(-V,N);
  vec3 L=normalize(uLight+vec3(.85,-.36,-.36));
  float reflection=smoothstep(.961,.998,dot(L,R));
  float catchlight=windowPane(R,.064)+reflection*.46;
  float spec=(.018+.86*fresnel)*catchlight*(.31+wet*1.64);
  spec+=.89*glint(N,H,44.)+3.6*glint(N,H,344.);
  spec+=glint(R,L,287.)*wet*2.33;
  diffuse*=1.-.12*wet;
  vec3 gloss=mix(vec3(1.,.971,.896)*spec,SUN*(.29*fresnel+.018*fleck),skin);
  vec3 outLight = (diffuse+gloss*light)*(1.-occlusion);
  gl_FragColor=vec4(expose(outLight),1.);
}
`
const FUZZ = /* glsl */ `
void main(){
  vec3 V=normalize(cameraPosition-vP);
  float s=vDetail.x;
  vec3 pigment=mix(vec3(.36,.062,.03),vec3(.93,.386,.174),vDetail.z);
  vec3 lit = mix(pigment,vec3(1.,.82,.45),s*s*(.23+.77*pow(vDetail.z,5.)));
  lit *= (.24+s*.89)*(.42+1.56*vDetail.z)*(1.-.77*shadeOfHand(vP));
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
		field.setX(i, front(x, z))
	}
	g.setAttribute('detail', field)
	g.computeVertexNormals()
	const fruit = new T.Mesh(g, surface(light, SOFT + FLESH))
	group.add(fruit)

	// Individual peach trichomes on the near bevel, and a thinner halo on the back.
	const random = generator(42371),
		pile = new Hairs()
	for (let i = 0; i < 10400; i++) {
		const x = random() * 9 - 5,
			rear = i < 2720
		const z = rear ? -1.99 + random() * 0.72 : rim(x) + random() ** 1.34 * 1.76 - 0.071
		const length = (0.03 + 0.126 * random() ** 2) * (rear ? 1.32 : 1)
		const t = new T.Vector3(random() - 0.42, 1, rear ? -0.42 : 0.32 + random() * 0.51).normalize().multiplyScalar(length)
		pile.grow(
			new T.Vector3(x, yOf(x, z) - 0.007, z),
			t,
			new T.Vector3(0.44 * (random() - 0.45), -0.13, 0.27).multiplyScalar(length),
			0.00185 + random() * 0.00243,
			random(),
		)
	}
	group.add(new T.Mesh(pile.mesh(), surface(light, FUZZ, { side: T.DoubleSide })))

	// Each meniscus ends just below the local cut, including on the sloping rim.
	const spots = [
		[-1.51, 0.745, 0.179],
		[-1.723, 0.893, 0.064],
		[-1.86, 0.693, 0.044],
		[-1.32, 0.736, 0.062],
		[1.47, 0.67, 0.16],
		[1.23, 0.684, 0.036],
		[1.615, 0.454, 0.056],
		[1.645, 0.624, 0.082],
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
