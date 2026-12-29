import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, type IUniform } from 'three'
import { dripLanes, groundY, wind } from './eaves'
import { eave } from './survey'

/** Three populations in one draw. Diffuse sky rain, clumps breaking
 * off the middle of each pan tile, then droplets leaving the pavement.
 * All integrate the same wind line as the wet edge on the ground. */
export function showers(uniforms: Record<string, IUniform>) {
	const geometry = new BufferGeometry()
	const xyz = [],
		uv = [],
		index = []
	let state = 9004
	const random = () => (state = Math.imul(state, 16807) >>> 0) / 4294967296
	const near = -14,
		far = Math.min(43, dripLanes.right)
	const streaks = 4800,
		sheets = (far - near) * 78,
		spray = 3600
	for (let i = 0; i < streaks + sheets + spray; i++) {
		const kind = i < streaks ? 0 : i < streaks + sheets ? 1 : 2
		const x = kind === 1 ? (near + ((i - streaks) % (far - near)) + 0.5) * eave.pitch : random()
		const speed = random(),
			phase = random(),
			idx = i * 4
		for (let j = 0; j < 4; j++) {
			xyz.push(x, phase, speed)
			uv.push((j & 1) * 2 - 1, kind * 2 + (j >> 1))
		}
		index.push(idx, idx + 1, idx + 2, idx + 2, idx + 1, idx + 3)
	}
	geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
	geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
	geometry.setIndex(index)
	const material = new ShaderMaterial({
		uniforms,
		transparent: true,
		depthWrite: false,
		vertexShader: `
		varying float alpha;
		varying vec2 at;
		varying float core;
		uniform float rain,clock;
		uniform vec2 rainEdge;
		float hash(float a){return fract(sin(a*700.13)*3546.52);}
		void main(){
			float kind=floor(uv.y*.5);
			float a=position.x,phase=position.y,speed=position.z;
			float h=hash(speed),w=hash(phase);
			float x=mix(-8550.,14200.,a);
			float height=rainEdge.y;
			float z=rainEdge.x+50.+6770.*speed;
			float dist=height+${Math.abs(groundY).toFixed(1)};
			float t=fract(phase+clock*(.81+.39*h));
			float y=5710.-t*8870.;
			float breadth=3.2+5.2*h;
			float len=94.+h*185.;
			at=vec2(uv.x,mod(uv.y,2.));
			core=0.;
			alpha=rain*(.17+h*.55);
			if(kind<.5){
				float defocus=smoothstep(4110.,6730.,speed*6770.);
				alpha*=.67-.46*defocus;
				breadth+=defocus*6.;
			}else if(kind<1.5){
				float drop=.36*t+.64*t*t;
				float spread=21.+139.*drop;
				x=a+(h-.5)*spread;
				z=rainEdge.x+61.+(speed-.5)*spread+39.*drop;
				y=height-drop*dist;
				core=.68+.44*speed;
				len=min(drop*dist+18.,32.+speed*123.+62.*(1.-t));
				breadth=4.5+4.9*h;
				float stream=.437+.41*hash(a)+.26*sin(.014*a+1.67*clock)+.12*hash(.91*a);
				alpha*=stream*(1.43-.43*t);
			}else{
				t=fract(phase+clock*(2.85+1.44*speed));
				x=mix(-4350.,12860.,a);
				z=rainEdge.x+62.+(h-.43)*(speed<.65?299.:4920.);
				float rise=(23.+94.*w*w)*4.*t*(1.-t);
				y=${groundY.toFixed(1)}+rise;
				z+=t*(hash(h)-.5)*469.;
				len=5.+22.*speed;
				alpha*=smoothstep(rainEdge.x-80.,rainEdge.x+96.,z)*(1.-t)*1.37;
				core=.51;
				breadth=4.+speed*6.;
			}
			y+=len*at.y;
			z+=${wind}*(y-height);
			if(kind>1.5)z+=len*at.y*(hash(speed)-.6)*1.9;
			if(y<${groundY.toFixed(1)} || (z< -260. && y<height && abs(x)<329.))alpha=0.;
			alpha*=1.-.89*smoothstep(1990.,13060.,x);
			vec4 eye=modelViewMatrix*vec4(x,y,z,1.);
			eye.x+=at.x*breadth;
			gl_Position=projectionMatrix*eye;
		}`,
		fragmentShader: `
		varying float alpha;
		varying vec2 at;
		varying float core;
		void main(){
			float w=1.-abs(at.x),t=at.y;
			float tail=smoothstep(0.,.17,t)*(1.-smoothstep(.25,1.,t));
			float light=alpha*w*tail*(.9+.31*core);
			gl_FragColor=vec4(.912,.963,1.,min(.97,light));
		}`,
	})
	const mist = new Mesh(geometry, material)
	mist.frustumCulled = false
	mist.renderOrder = 8
	return mist
}
