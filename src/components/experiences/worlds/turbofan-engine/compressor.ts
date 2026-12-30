import * as T from 'three'
import { BOOST, HPC, INNER, OUTER, radius, sample } from './airway'
import { blade, thickness } from './blades'
import { Batch, aroundX, finish, radial, shade } from './geometry'
import { parcelAt } from './framing'
import { type Lighting } from './light'
import { detailed, sequence } from './macro'
import { mix, ROWS } from './model'
import { INITIAL_DIAMETER, parcel } from './process'

const rotor = /* glsl */ `
 uniform vec3 parcelCentre;
 uniform vec3 parcelTint;
 uniform float parcelSize;
 void main(){
   vec3 V=normalize(cameraPosition-wp), N=facing();
   float r=length(wp.yz);
   bool foil=surf.y>.5;
   vec2 uv=foil?st*vec2(.144,.19):vec2(wp.x,r*atan(wp.z,wp.y));
   vec3 fine=noise3(uv*vec2(878.,49.));
   float scale=noise(uv*64.);
   float brush=fine.y*.28+scale*.09;
   float gloss=tint.a+.06*fine.z+.026*scale;
   vec3 hue=tint.rgb*(1.+brush);
   float ao=surf.z*(.28+.72*smoothstep(-.17,.46,wp.z))*(.58+.42*smoothstep(-.55,.41,wp.y));
   float edge=0.;
   if(foil){
     // Rolled edges, honed along the span. Shadow under the neighbouring foil.
     edge=bell(st.x/.057)+bell((1.-st.x)/.036)+.65*bell((1.-st.y)/.034);
     ao*=(.028+.972*pow(st.y,.74))*(1.-.949*smoothstep(.18,.972,st.x));
     ao*=.35+.65*smoothstep(.27,.97,st.y+st.x*.31);
     hue*=vec3(.88,.96,1.04)*(.67+.43*bell((st.x-.26)/.17));
     gloss-=.055;
     gloss-=.09*edge;
   }
   vec3 light=alloy(N,V,hue,gloss,surf.x,ao);
   if(foil){
     light+=vec3(.71,.757,.793)*(.026+.94*edge)*ao*(.59+.3*sat(wp.y));
     light+=vec3(.17,.227,.316)*bell((st.x-.22)/.17)*ao;
     light+=vec3(1.7,1.26,.77)*ao*bell((st.x-.08-.36*st.y)/.074)*bell((wp.z-.48*wp.y)/.123);
   }
   vec3 ray=parcelCentre-wp;
   float fall=parcelSize/max(parcelSize*.62,length(ray));
   float sheen=.15+1.65*pow(sat(dot(reflect(-V,N),normalize(ray))),5.);
   light+=parcelTint*sq(fall)*(.13+.31*sheen)*ao;
   gl_FragColor=vec4(film(light)+grain(),1.);
 }
`

// The cloud contains the same motes at every pressure. The volume
// distribution is uniform in r^3, with no texture readback or refraction.
function moteCloud(lights: Lighting) {
	const shape = new T.BufferGeometry()
	shape.setAttribute('position', sequence(2730, 304))
	const density = { value: 1 },
		tone = { value: new T.Vector3() }
	const mat = new T.ShaderMaterial({
		uniforms: { ...lights, density, tone },
		vertexShader: /* glsl */ `
   uniform float clockTime,density;
   varying float alpha;
   void main(){
     float z=position.z*2.-1.;
     float a=position.x*6.2831853+clockTime*(.12+position.y*.34);
     float r=pow(position.y,.333333)*(.98+.044*sin(a*3.+z*4.+clockTime*1.62));
     float w=sqrt(1.-z*z);
     vec3 p=vec3(cos(a)*w,z,sin(a)*w)*r;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     gl_PointSize=density*(.67+3.81*position.x*position.z+4.*step(.961,position.y));
     alpha=.38+.44*r+.29*sin(a*329.+clockTime*4.);
   }
 `,
		fragmentShader: /* glsl */ `
   varying float alpha;
   uniform vec3 tone;
   void main(){
     vec2 v=gl_PointCoord*2.-1.;
     gl_FragColor=vec4(tone,alpha*exp(-dot(v,v)*3.4));
   }
 `,
		blending: T.AdditiveBlending,
		transparent: true,
		depthWrite: false,
	})
	const dust = new T.Points(shape, mat)
	dust.renderOrder = 3
	dust.frustumCulled = false
	// The camera-facing density integral and the motes share one pivot.
	const sprite = new T.Mesh(
		new T.PlaneGeometry(3.65, 3.65),
		new T.ShaderMaterial({
			uniforms: { ...lights, tone },
			vertexShader: /* glsl */ `
 varying vec2 st;
 void main(){
   st=position.xy;
   vec4 centre=modelViewMatrix*vec4(0.,0.,0.,1.);
   centre.xy+=position.xy*length(modelMatrix[0].xyz);
   gl_Position=projectionMatrix*centre;
 }
 `,
			fragmentShader: /* glsl */ `
 varying vec2 st;
 uniform vec3 tone;
 uniform sampler2D noiseTile;
 uniform float clockTime;
 void main(){
   vec2 q=st;
   float r=length(q);
   vec2 p=q*vec2(2.2,4.)+vec2(-clockTime*.65,clockTime*.22);
   float fog=texture2D(noiseTile,p/256.).r+.44*texture2D(noiseTile,p*3.5/256.).g;
   float d=r-.094*(fog-.66);
   float rim=exp(-abs(d-.964)*13.);
   float body=sqrt(max(1.-d*d,0.));
   float a=(.12+.177*fog)*body+.46*rim+.112*exp(-d*d*1.42);
   float absorb=.47*(1.-smoothstep(.84,1.03,d));
   gl_FragColor=vec4(tone*a,absorb+.41*a);
 }
 `,
			transparent: true,
			depthWrite: false,
		}),
	)
	sprite.renderOrder = 2
	const group = new T.Group()
	group.add(dust, sprite)
	return { group, tone, density }
}

export function compressor(lights: Lighting) {
	const group = new T.Group(),
		low = new T.Group(),
		high = new T.Group()
	const steel = finish('#bcc2c4', 0.288, 0.86, 1)
	const ring = finish('#6e757e', 0.243, 0.88, 0, 0.53)
	const dark = finish('#373536', 0.37, 0.74, 0, 0.48)
	const brass = finish('#ad8055', 0.31, 0.82)
	const metal = finish('#b3afb0', 0.27, 0.89)
	const cloud = moteCloud(lights)
	const centre = { value: new T.Vector3() },
		size = { value: 0.2 }
	const material = detailed(lights, rotor, { parcelCentre: centre, parcelTint: cloud.tone, parcelSize: size })
	const hub = new Batch()
	hub.lathe(sample(INNER, 1.258, 3.36, 55), dark, 112)
	hub.lathe(
		[
			[0.96, 0.485],
			[1.03, 0.484],
			[1.12, 0.487],
			[1.18, 0.496],
			[1.242, 0.544],
			[1.275, 0.546],
			[1.285, 0.538],
		],
		ring,
		112,
	)
	hub.lathe(
		[
			[3.36, 0.422],
			[3.382, 0.446],
			[3.403, 0.455],
			[3.441, 0.449],
			[3.46, 0.438],
			[3.502, 0.401],
			[3.536, 0.37],
			[3.54, 0.23],
		],
		ring,
		112,
	)
	for (const x of [1.062, 1.102, 1.194, 1.22, 2.054, 2.234, 2.277, 3.39, 3.428, 3.485]) {
		const rad = x < 1 ? 0.468 : x > 3.4 ? 0.435 : radius(INNER, x)
		hub.band(x, rad - 0.009, 0.024, 0.022, metal)
	}
	const bolts = new Batch()
	for (const x of [1.269, 2.071, 2.295, 3.391]) {
		const rad = radius(INNER, x)
		hub.band(x, rad - 0.026, 0.035, 0.064, ring)
		hub.band(x + 0.018, rad + 0.002, 0.009, 0.023, brass)
		bolts.rod([x - 0.016, rad + 0.019, 0], [x - 0.025, rad + 0.019, 0], 0.012, metal, 6)
		bolts.rod([x - 0.025, rad + 0.019, 0], [x - 0.026, rad + 0.019, 0], 0.005, dark, 6)
	}
	group.add(aroundX(bolts.geometry(), material, 42))
	function ringSet(range: readonly [number, number], count: number, number: number, shaft: T.Group) {
		const pitch = (range[1] - range[0]) / count
		for (let i = 0; i < count; i++) {
			const x = range[0] + pitch * (i + 0.311),
				n = number + 2 * i
			const base = radius(INNER, x),
				tip = radius(OUTER, x)
			// Shrouds are removed to expose only the rotor rows here. Stators
			// between them remain in the complete, installed section.
			const g = blade(
				(s, u, side) => {
					const lean = 0.56 + 0.58 * s
					const axial = x + pitch * ((u - 0.5) * (0.746 - 0.16 * s) + 0.035 * s + 0.054 * Math.sin(s * Math.PI))
					const r = mix(radius(INNER, axial) + 0.008, radius(OUTER, axial), s)
					const circumferential = ((base + tip) * Math.PI) / n
					const offset =
						circumferential * ((u - 0.5) * lean + 0.262 * Math.sin(Math.PI * u) + side * 0.109 * thickness(u))
					return radial(axial, r, offset / r)
				},
				shade(steel, 1 + 0.07 * Math.sin(i * 3.83)),
				5,
				8,
			)
			shaft.add(aroundX(g, material, n, i * 0.616))
			hub.lathe(
				sample(INNER, x - pitch * 0.354, x + pitch * 0.466, 4).map(([a, b]) => [a, b + 0.009]),
				shade(ring, 0.6),
			)
			hub.band(
				x + pitch * 0.55,
				radius(INNER, x + pitch * 0.55) - 0.006,
				pitch * 0.23,
				0.019,
				i % 3 === 0 ? brass : ring,
			)
			hub.band(x - pitch * 0.345, radius(INNER, x - pitch * 0.345), 0.008, 0.012, metal)
		}
	}
	ringSet(BOOST, ROWS.booster, 32, low)
	ringSet(HPC, ROWS.compressor, 40, high)
	group.add(new T.Mesh(hub.geometry(), material), low, high, cloud.group)

	function update(amount: number, u: number, fanAngle: number, highAngle: number, px: number) {
		group.visible = amount > 0
		if (!group.visible) return
		cloud.group.visible = amount > 0.57
		low.rotation.x = fanAngle
		high.rotation.x = highAngle
		const { diameter, temperature } = parcel(u)
		const ratio = diameter / INITIAL_DIAMETER
		centre.value.copy(parcelAt(u))
		cloud.group.position.copy(centre.value)
		cloud.group.scale.setScalar((size.value = diameter * 0.8))
		cloud.tone.value.set(1, 0.652 - (0.39 * (temperature - 288)) / 640, 0.148 - (0.114 * (temperature - 288)) / 640)
		cloud.density.value = Math.max(1, px * 0.00239 * ratio)
	}
	return { group, update }
}
