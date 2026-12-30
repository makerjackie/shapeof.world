import * as T from 'three'
import { SLOW } from './airway'
import { Batch, aroundX, finish, radial, TAU } from './geometry'
import { shared, type Lighting } from './light'
import { detailed, sequence } from './macro'
import { DESIGN, ROWS } from './model'
import { fuelSetting } from './process'

const PORT = 3.565
const PILOT = 0.497,
	MAIN = 0.411
const count = ROWS.nozzlePairs

// The camera sees the two swirl cups from downstream. Each liner is
// turned about the engine axis, each cup about its own, offset axis.
const surface = /* glsl */ `
  uniform float mainPower, power;
  void main(){
   if(wp.x<3.348&&wp.x<3.348-8.01*smoothstep(.27,.94,fire))discard;
   vec3 V=normalize(cameraPosition-wp),N=facing();
   float r=length(wp.yz),x=wp.x;
   float a=atan(wp.z,wp.y);
   float k=a*${count}./TAU;
   vec2 pos=vec2(r+x*.44,k*.08);
   vec3 detail=noise3(pos*vec2(1250.,102.));
   vec3 scale=noise3(pos*88.+.47*detail.xy);
   vec3 patina=noise3(pos*23.+scale.xy);
   float t=patina.x*.64+scale.x*.13+detail.r*.082+sin(r*159.+x*12.+patina.y)*.26;
   vec3 oxide=.71+.32*cos(vec3(0.,1.1,2.5)+t*7.);
   vec3 hue=tint.rgb*(.98+.29*detail.x+.16*scale.z)*mix(vec3(1.),oxide,.67);
   float ao=surf.z;
   if(surf.y>1.5){
     // Staggered cooling perforations and their rolled lip.
     vec2 q=vec2(k*8.,(r+.43*x)*166.);
     q.x+=mod(floor(q.y),2.)*.5;
     vec2 h=fract(q)-.5;
     float vis=1.-smoothstep(.32,.92,max(fwidth(q.x),fwidth(q.y)));
     ao*=1.-.98*vis*(1.-smoothstep(.19,.28,length(h)));
     hue+=.38*vis*bell((length(h)-.27)/.049)*sat(h.y*4.);
   }
   vec3 c=alloy(N,V,hue,tint.a+detail.z*.06+patina.z*.05,surf.x,ao);
   float hot=(power*bell((r-.497)/.042)+mainPower*bell((r-.411)/.039))*smoothstep(3.31,3.54,wp.x);
   float pol=abs(fract(k+.5)-.5);
   float highlight=hot*(.26+.82*bell(pol/.26));
   float warm=bell((r-.461)/.127)*(.54+power*.34+mainPower*.44)*smoothstep(3.31,3.58,wp.x);
   float pad=.039+(.106+mainPower*.147)*sat((x-3.493)*8.);
   vec3 bounce=vec3(1.,.283,.037)*warm*pad*(.6+.29*patina.x);
   vec3 blue=vec3(.019,.251,.57)*highlight*(.105+sq(N.x)*.78+sq(N.y)*.19);
   c+=ao*(bounce+blue)*(.7+.24*detail.r+.12*sin(clockTime*5.+k*3.3));
   c*=.14+.86*smoothstep(2.811,3.517,wp.x);
   gl_FragColor=vec4(film(c)+grain(),1.);
  }
`

function housing(mat: T.Material) {
	const stator = new T.Group(),
		shaft = new T.Group(),
		shell = new Batch()
	const nickel = finish('#ad9574', 0.32, 0.83)
	const cobalt = finish('#736e66', 0.319, 0.81, 2, 0.61)
	const copper = finish('#ac754a', 0.36, 0.83)
	const dark = finish('#252328', 0.43, 0.63, 0, 0.29)
	const steel = finish('#b8b4ac', 0.269, 0.88)
	shell.lathe(
		[
			[3.26, 0.325],
			[3.31, 0.541],
			[3.387, 0.586],
			[3.504, 0.574],
			[3.527, 0.563],
			[3.527, 0.321],
			[3.49, 0.287],
			[3.32, 0.287],
		],
		dark,
		168,
	)
	shell.lathe(
		[
			[3.481, 0.579],
			[3.539, 0.591],
			[3.601, 0.583],
			[3.644, 0.572],
			[3.648, 0.555],
			[3.645, 0.55],
			[3.596, 0.545],
			[3.564, 0.538],
			[3.546, 0.527],
			[3.539, 0.505],
			[3.536, 0.373],
			[3.547, 0.368],
			[3.628, 0.351],
			[3.711, 0.347],
			[3.719, 0.342],
			[3.717, 0.323],
			[3.693, 0.317],
			[3.56, 0.307],
			[3.539, 0.293],
			[3.518, 0.271],
			[3.518, 0.245],
		],
		cobalt,
		192,
	)
	shell.lathe(
		[
			[3.41, 0.535],
			[3.446, 0.626],
			[3.48, 0.656],
			[3.564, 0.663],
			[3.592, 0.651],
			[3.592, 0.604],
			[3.587, 0.594],
			[3.556, 0.582],
		],
		nickel,
		192,
	)
	for (const [x, r, w, h] of [
		[3.606, 0.579, 0.016, 0.028],
		[3.579, 0.642, 0.036, 0.028],
		[3.519, 0.653, 0.035, 0.021],
		[3.712, 0.342, 0.009, 0.009],
		[3.546, 0.439, 0.018, 0.023],
		[3.563, 0.537, 0.006, 0.016],
		[3.585, 0.541, 0.005, 0.021],
		[3.629, 0.548, 0.005, 0.021],
		[3.539, 0.271, 0.024, 0.041],
		[3.526, 0.252, 0.019, 0.012],
	]) {
		shell.band(x, r, w, h, nickel, 180)
	}
	shell.lathe(
		[
			[3.54, 0.455],
			[3.611, 0.459],
			[3.613, 0.457],
			[3.613, 0.451],
			[3.61, 0.45],
			[3.54, 0.451],
		],
		copper,
		180,
	)
	shell.lathe(
		[
			[3.51, 0.259],
			[3.508, 0.217],
			[3.478, 0.202],
			[3.47, 0.155],
			[3.552, 0.116],
			[3.567, 0.083],
			[3.516, 0.04],
		],
		dark,
		144,
	)
	// The annular liner nests in the last compressor case. The outer
	// flanges and seam stay in the frame as the camera moves aft.
	const back = finish('#625b52', 0.396, 0.78, 0, 0.48)
	shell.lathe(
		[
			[0.75, 0.742],
			[1.05, 0.696],
			[1.55, 0.629],
			[1.82, 0.619],
			[2.069, 0.533],
			[2.599, 0.503],
			[3.124, 0.512],
			[3.278, 0.549],
			[3.332, 0.55],
			[3.371, 0.592],
			[3.398, 0.612],
			[3.473, 0.632],
		],
		back,
		140,
	)
	for (const [x, r] of [
		[1.821, 0.619],
		[2.32, 0.526],
		[2.593, 0.504],
		[2.73, 0.503],
		[2.78, 0.503],
		[2.821, 0.503],
		[3.112, 0.508],
		[3.253, 0.54],
		[3.298, 0.55],
		[3.427, 0.612],
	]) {
		shell.band(x, r - 0.005, 0.038, 0.033, nickel, 128)
	}
	const rotor = new Batch()
	rotor.lathe(
		[
			[3.42, 0.04],
			[3.473, 0.128],
			[3.514, 0.135],
			[3.532, 0.13],
			[3.535, 0.099],
			[3.553, 0.092],
			[3.567, 0.084],
			[3.606, 0.084],
			[3.626, 0.081],
			[3.633, 0.076],
			[3.633, 0.052],
			[3.625, 0.05],
			[3.53, 0.05],
		],
		nickel,
		128,
	)
	rotor.band(3.612, 0.083, 0.022, 0.007, steel)
	rotor.band(3.531, 0.13, 0.019, 0.009, copper)
	const nut = new Batch()
	nut.rod([3.532, 0.113, 0], [3.544, 0.113, 0], 0.007, steel, 6)
	nut.rod([3.544, 0.113, 0], [3.545, 0.113, 0], 0.003, dark, 8)
	shaft.add(new T.Mesh(rotor.geometry(), mat), aroundX(nut.geometry(), mat, 16))
	const segment = new Batch()
	for (const dist of [PILOT, MAIN]) {
		const cup = new Batch()
		cup.lathe(
			[
				[3.536, 0.034],
				[3.546, 0.038],
				[3.55, 0.038],
				[3.564, 0.035],
				[3.566, 0.033],
				[3.566, 0.03],
				[3.562, 0.028],
				[3.549, 0.022],
				[3.548, 0.009],
				[3.56, 0.009],
				[3.561, 0.006],
				[3.56, 0.0035],
				[3.537, 0.002],
			],
			nickel,
			40,
		)
		cup.band(PORT - 0.004, 0.034, 0.004, 0.0023, steel, 32)
		cup.lathe(
			[
				[3.547, 0.029],
				[3.547, 0.002],
				[3.53, 0.001],
			],
			dark,
			32,
		)
		for (let i = 0; i < 12; i++) {
			const a = (TAU * i) / 12
			cup.beam(radial(3.552, 0.012, a), radial(3.555, 0.024, a + 0.38), 0.0018, 0.006, copper, 0, [1, 0, 0])
		}
		const g = cup.geometry()
		g.translate(0, dist, 0)
		stator.add(aroundX(g, mat, count))
	}
	for (const [x, r, rad] of [
		[3.592, 0.628, 0.012],
		[3.716, 0.333, 0.0068],
		[3.539, 0.287, 0.0078],
		[3.647, 0.563, 0.005],
	]) {
		segment.rod([x - 0.002, r, 0], [x + 0.003, r, 0], rad * 1.32, copper, 16)
		segment.rod([x + 0.003, r, 0], [x + 0.012, r, 0], rad, steel, 6)
		segment.rod([x + 0.012, r, 0], [x + 0.013, r, 0], rad * 0.54, dark, 6)
	}
	segment.rod([3.556, 0.676, 0], [3.556, 0.613, 0], 0.016, steel, 10)
	segment.cable(
		[
			[3.556, 0.676, 0],
			[3.554, 0.691, 0.002],
			[3.526, 0.717, 0.023],
			[3.46, 0.721, 0.061],
			[3.42, 0.664, 0.066],
		],
		0.008,
		copper,
		8,
	)
	segment.beam([3.498, 0.123, 0], [3.496, 0.253, 0.066], 0.026, 0.011, cobalt, 0.0018, [1, 0, 0])
	stator.add(aroundX(segment.geometry(), mat, count), new T.Mesh(shell.geometry(), mat), shaft)
	return { stator, shaft }
}

// Each instance bounds a tilted volume downstream of one swirl cup.
// Integrate a ray through the volume in nozzle-local space. No camera
// billboards, scene colour copies or screen-sized offscreen targets.
function jets(lights: Lighting, strength: T.IUniform<number>, r: number, main: T.IUniform<number>) {
	const uniforms = { ...lights, strength, mainPower: main, radius: { value: r } }
	const mat = new T.ShaderMaterial({
		uniforms,
		side: T.FrontSide,
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
 uniform float strength,mainPower,clockTime,radius;
 varying vec3 local,ray;
 varying vec4 fireState;
 void main(){
   float seed=float(gl_InstanceID)*13.783+radius*363.;
   vec3 v=fract(sin(seed*vec3(1.1,3.13,4.31))*473.36);
   float t=clockTime*(2.9+v.z*2.7)+seed;
   float gust=sin(t+v.x*3.)*.56+sin(t*1.591+v.y*9.)*.44;
   float power=.822+.178*mainPower;
   float len=(.138+.313*v.x)*(.816+.184*strength)*power*(1.+.237*gust);
   vec2 lean=vec2(.026*sin(t*.72)+(.453-radius)*.69,.048+.034*sin(t*.741+seed))*power;
   vec3 size=vec3(len,.067,.097);
   vec3 origin=vec3(${PORT},radius,0.);
   vec3 eye=transpose(mat3(instanceMatrix))*cameraPosition-origin;
   eye.yz-=lean*(eye.x/len);
   local=position*vec3(1.,2.,2.)+vec3(.5,0.,0.);
   ray=local-eye/size;
   vec3 p=origin+size*local;
   p.yz+=lean*local.x;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
   fireState=vec4(seed,t,.64+.43*v.y+.19*gust,power);
 }`,
		fragmentShader:
			shared +
			/* glsl */ `
 uniform float strength,mainPower;
 varying vec3 local,ray;
 varying vec4 fireState;
 void main(){
   float seed=fireState.x, time=fireState.y;
   // The front surface is the entry point. Find the opposite box face.
   vec3 advance=normalize(ray);
   vec3 end=mix(vec3(0.,-1.,-1.),vec3(1.),step(vec3(0.),advance));
   vec3 d=abs(end-local)/max(abs(advance),vec3(.00001));
   float span=min(d.x,min(d.y,d.z));
   const int steps=5;
   float stepSize=span/float(steps);
   vec3 stride=advance*stepSize;
   vec3 p=local+stride*.5;
   vec3 radiance=vec3(0.);
   float density=0.;
   for(int i=0;i<steps;i++,p+=stride){
     float h=p.x;
     vec2 a=p.yz;
     float envelope=smoothstep(.0,.23,h)*(1.-smoothstep(.19,1.,h));
     float drift=h*4.53-time*.72;
     vec2 uv=a*vec2(1.38,1.95)+vec2(drift,drift*.613)+seed;
     vec3 roll=textureLod(noiseTile,uv/256.,0.).xyz-.5;
     vec3 eddy=textureLod(noiseTile,(uv*2.35+roll.xy*1.73+vec2(.2,.7)*time)/256.,0.).xyz-.5;
     vec3 f=textureLod(noiseTile,(uv*vec2(5.4,7.4)+eddy.zy*1.97)/256.,0.).xyz-.5;
     vec2 wander=vec2(.18,.163)*sin(vec2(1.61,1.03)*drift+vec2(seed,.3))+.23*roll.xy+.11*eddy.yz;
     vec2 offset=a-wander*smoothstep(.0,.45,h);
     float radius=length(offset*vec2(1.27,1.));
     float width=fireState.w*(.163+.742*envelope);
     float swirl=roll.z*.608+eddy.y*.423+f.x*.307;
     float dist=radius-(width+.44*swirl);
     float contour=bell((dist+.113)/.13);
     float body=(1.-smoothstep(-.36,.13,dist))*(.58+1.2*swirl+.32*f.y);
     float weight=max(0.,body+contour*(.24+.46*eddy.x))*
       smoothstep(.0,.08,h)*(1.-smoothstep(.61+swirl*.39,1.,h))*(1.-smoothstep(.61,1.,max(abs(a.x),abs(a.y))));
     float mixPoint=smoothstep(.157,.429,h+.117*roll.x+.097*eddy.z+.062*swirl);
     vec3 blue=mix(vec3(.024,.255,.92),vec3(.35,.895,1.),sat(.19+swirl+.62*contour));
     vec3 amber=mix(vec3(1.,.163,.012),vec3(1.,.819,.293),sat(.949-.97*h+swirl+.56*contour));
     radiance+=weight*mix(blue,amber,mixPoint);
     density+=weight;
   }
   float glow=density*stepSize*strength*fireState.z*(3.29+.37*mainPower);
   float alpha=1.-exp(-glow);
   vec3 c=radiance/max(.0001,density);
   gl_FragColor=vec4(min(c*(.887+.21*alpha),vec3(1.,.897,.982)),alpha);
 }`,
	})
	const jet = new T.InstancedMesh(new T.BoxGeometry(), mat, count)
	const transform = new T.Matrix4()
	for (let i = 0; i < count; i++) jet.setMatrixAt(i, transform.makeRotationX((TAU * i) / count))
	jet.frustumCulled = false
	jet.renderOrder = 2
	// Light scattered along the common flame front. Its low opacity lets
	// the injector mouths remain visible when only the pilot ring is lit.
	const halo = new T.Mesh(
		new T.PlaneGeometry(1, 1, 150, 5),
		new T.ShaderMaterial({
			uniforms,
			side: T.DoubleSide,
			transparent: true,
			depthWrite: false,
			forceSinglePass: true,
			vertexShader: /* glsl */ `
 uniform float radius,clockTime;
 varying vec2 st;
 void main(){
   float a=uv.x*6.2831853, s=uv.y*2.-1.;
   vec2 n=vec2(cos(a),sin(a));
   vec3 p=vec3(3.607+.009*sin(a*13.-clockTime*2.),n*(radius+s*.092));
   st=vec2(uv.x,s);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
			fragmentShader:
				shared +
				/* glsl */ `
 uniform float strength,mainPower;
 varying vec2 st;
 void main(){
   float a=st.x*TAU;
   float eddy=noise(vec2(cos(a),sin(a))*12.+vec2(st.y,clockTime));
   float d=st.y+.226*eddy;
   float glow=(.164+.26*mainPower)*strength*exp(-6.84*d*d);
   gl_FragColor=vec4(vec3(.062,.45,.89),glow*(.88+.42*eddy));
 }`,
		}),
	)
	halo.frustumCulled = false
	halo.renderOrder = 1
	const dust = new T.BufferGeometry()
	dust.setAttribute('position', sequence(4800, Math.round(r * 1e5)))
	const spray = new T.Points(
		dust,
		new T.ShaderMaterial({
			uniforms,
			blending: T.AdditiveBlending,
			transparent: true,
			depthWrite: false,
			vertexShader: /* glsl */ `
 uniform float clockTime,radius,strength;
 varying float alpha;
 void main(){
 float q=position.x*30.;
 float a=floor(q)*6.2831853/30.;
 float s=fract(clockTime*2.49+position.z);
 float rad=(.001+s*.042)*sqrt(position.y);
 float yaw=fract(q)*6.2831853+s*1.2;
 vec2 y=vec2(cos(a),sin(a));
 vec2 p=y*(radius+cos(yaw)*rad)+vec2(-y.y,y.x)*sin(yaw)*rad;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(3.566+s*.082,p,1.);
 gl_PointSize=1.6+2.4*position.y*position.z;
 alpha=sin(s*3.14159)*strength;
 }
 `,
			fragmentShader: /* glsl */ `
 varying float alpha;
 void main(){gl_FragColor=vec4(.5,.834,1.,alpha*.148*exp(-12.*dot(gl_PointCoord-.5,gl_PointCoord-.5)));}
 `,
		}),
	)
	spray.frustumCulled = false
	spray.renderOrder = 3
	const group = new T.Group()
	group.add(jet, spray, halo)
	return group
}

export function burner(lights: Lighting) {
	const mainPower = { value: 0 },
		power = { value: 1 }
	const mat = detailed(lights, surface, { mainPower, power })
	const { stator: group, shaft } = housing(mat)
	const main = jets(lights, mainPower, MAIN, mainPower)
	group.add(jets(lights, power, PILOT, mainPower), main)

	function update(amount: number, u: number, dt: number) {
		group.visible = amount > 0
		if (!group.visible) return
		const fuel = fuelSetting(u)
		power.value = Math.sqrt(fuel.pilot / (DESIGN.fuelFlow * 0.47))
		mainPower.value = Math.sqrt(fuel.inner / (DESIGN.fuelFlow * 0.53))
		main.visible = mainPower.value > 0.002
		shaft.rotation.x -= (dt * fuel.high * Math.PI) / (30 * SLOW)
	}
	return { group, update }
}
