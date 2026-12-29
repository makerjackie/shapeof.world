import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, type IUniform } from 'three'
import { groundY, wind } from './eaves'

/** All streaks, the sheet breaking from the tile ends and the little
 * crowns on the paving are generated in one roof-local draw. */
export function showers(uniforms: Record<string, IUniform>) {
	const geometry = new BufferGeometry()
	const xyz = [],
		uv = [],
		index = []
	let state = 9004
	const random = () => (state = Math.imul(state, 16807) >>> 0) / 4294967296
	for (let i = 0; i < 4930; i++) {
		const kind = i < 2700 ? 0 : i < 3210 ? 1 : 2
		const x = random(),
			speed = random(),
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
		uniform float rain,clock;
		uniform vec2 rainEdge;
		float hash(float a){return fract(sin(a*700.13)*3546.52);}
		void main(){
			float kind=floor(uv.y*.5);
			float a=position.x,phase=position.y,speed=position.z;
			float h=hash(speed);
			float x=(a-.5)*9410.;
			float height=rainEdge.y;
			float z=rainEdge.x-2310.+4710.*speed;
			float dist=height+${Math.abs(groundY).toFixed(1)};
			float t=fract(phase+clock*(.81+.39*h));
			float y=4110.-t*7630.;
			float breadth=2.3+4.8*h;
			float length=63.+h*162.;
			at=vec2(uv.x,mod(uv.y,2.));
			alpha=rain*(.14+h*.51);
			if(kind<.5){
				// Sky rain and the clear shadow on the lee side.
				alpha*=step(0.,z-rainEdge.x+max(abs(x)-922.,0.)*2.5+(y>height+236.?665.:0.));
				if(abs(x)>1000.) alpha*=.37;
				if(y<height+192.&&z<rainEdge.x+98.)alpha*=.16;
			}else if(kind<1.5){
				x=(floor(a*6.)-2.5)*300.+(h-.5)*76.;
				z=rainEdge.x+43.+speed*65.;
				y=height-(.48*t+.52*t*t)*dist;
				alpha*=1.93;
				length=32.+t*105.;
				breadth=3.1+speed*3.7;
			}else{
				t=fract(phase+clock*(2.65+.95*speed));
				x=(a-.5)*2806.;
				z=rainEdge.x+97.+(h-.42)*(speed<.73?341.:3300.);
				float rise=(49.+145.*hash(phase))*4.*t*(1.-t);
				y=${groundY.toFixed(1)}+rise;
				z+=t*(speed-.5)*496.;
				length=14.+25.*speed;
				alpha*=(1.-t)*step(rainEdge.x-212.,z)*1.8;
				breadth=5.+speed*7.;
			}
			y+=length*at.y;
			z+=${wind}*(y-height)+breadth*at.x;
			if(kind>1.5)z+=length*at.y*(speed-.6)*1.9;
			if(y<${groundY.toFixed(1)} || (z<0. && y<height && abs(x)>1190.))alpha=0.;
			gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,z,1.);
		}`,
		fragmentShader: `
		varying float alpha;
		varying vec2 at;
		void main(){
			float w=1.-abs(at.x),g=1.-abs(at.y*2.-1.);
			gl_FragColor=vec4(.855,.918,.941,alpha*w*g);
		}`,
	})
	const mist = new Mesh(geometry, material)
	mist.frustumCulled = false
	mist.renderOrder = 8
	return mist
}
