import * as T from 'three'
import { ease, mix, wingAngles } from './model'
const reversal = 0.548
const threads = 6
const x = new T.Vector3(1, 0, 0),
	y = new T.Vector3(0, 1, 0),
	z = new T.Vector3(0, 0, 1)

export function stroke(phase: number, deploy = 1, resting = 0, spread = 0, fold = 0) {
	const beat = wingAngles(phase)
	const q = new T.Quaternion().setFromAxisAngle(z, mix(resting, 0.785, deploy))
	q.multiply(new T.Quaternion().setFromAxisAngle(y, mix(spread, beat.sweep, deploy)))
	q.multiply(new T.Quaternion().setFromAxisAngle(x, -beat.deviation * deploy))
	// The mesh chord points aft. The paper's zero is leading edge up.
	q.multiply(new T.Quaternion().setFromAxisAngle(z, mix(fold, beat.rotation - Math.PI / 2, deploy)))
	return q
}

// Thin strips originate at the same membrane tip as the rendered wing.
// Approximate roll-up and downward convection after ventral reversal, not CFD.
export function makeWake(hinge: T.Vector3, tip: T.Vector3) {
	const points: number[] = [],
		tangents: number[] = [],
		params: number[] = [],
		ix: number[] = []
	function mark(t: number, sign: number, r: number) {
		const p = tip.clone().multiplyScalar(r).applyQuaternion(stroke(t)).add(hinge)
		p.z *= sign
		return p
	}
	for (const sign of [1, -1]) {
		for (let line = -2; line < 3 * threads; line++) {
			const samples = 112
			for (let i = 0; i <= samples; i++) {
				const t = (i / samples) * (line < 0 ? 1 : reversal)
				const dir = mark(t + 0.002, sign, 1)
					.sub(mark(t - 0.002, sign, 1))
					.normalize()
				const index = points.length / 3
				for (const edge of [-1, 1]) {
					const span = line === -2 ? (edge === -1 ? 0.038 : 1) : 1
					points.push(...mark(t, sign, span).toArray())
					tangents.push(...dir.toArray())
					params.push(t, line, edge, sign)
				}
				if (i) ix.push(index - 2, index - 1, index, index, index - 1, index + 1)
			}
		}
	}
	const g = new T.BufferGeometry()
	g.setIndex(ix)
	g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
	g.setAttribute('tangentLine', new T.Float32BufferAttribute(tangents, 3))
	g.setAttribute('info', new T.Float32BufferAttribute(params, 4))
	// From downstroke through roll-up, store the fly's orientation at release.
	// There can be a forming bundle and two previous beats still drifting away.
	const emitted = Array.from({ length: 3 }, () => new T.Quaternion())
	const counterTurn = emitted.map((q) => q.clone())
	let prior = -1
	const uniforms = {
		counterTurn: { value: counterTurn },
		cycle: { value: 0 },
		strength: { value: 0 },
		blur: { value: 0 },
		pixels: { value: new T.Vector2(1, 1) },
	}
	const material = new T.ShaderMaterial({
		uniforms,
		transparent: true,
		depthWrite: false,
		side: T.DoubleSide,
		forceSinglePass: true,
		vertexShader: /* glsl */ `
   attribute vec4 info;
   attribute vec3 tangentLine;
   uniform float cycle, strength, blur;
   uniform vec4 counterTurn[3];
   vec3 turned(vec4 q,vec3 v) {
     return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
   }
   uniform vec2 pixels;
   varying float edge, alpha;
   varying vec3 hue;
   void main(){
    float phase=info.x, line=info.y;
    vec3 p=position;
    vec3 path=tangentLine;
    float angle=phase*6.283185, radius=1.58;
    edge=info.z;
    if(line< -1.5){
      // Integrated exposure of the membrane at rapid speeds.
      alpha=blur*(.19+.082*cos(angle*2.))*smoothstep(.02,.22,info.x)*(1.-smoothstep(.83,1.,info.x));
      hue=vec3(1.,.79,.52)+.19*cos(angle*5.+vec3(0.,2.,4.));
    }else if(line<-.5){
      float since=fract(cycle-phase);
      hue=vec3(1.,.87,.65);
      alpha=(.29+.64*exp(-since*4.))*(1.-.53*blur);
    }else{
      float thread=mod(line,${threads}.);
      int bundle=int(line/${threads}.);
      float age=cycle-${reversal}+float(bundle);
      float born=cycle+float(bundle)-phase;
      float drawn=smoothstep(.0,.025,born);
      float growth=smoothstep(.0,.82,age);
      vec3 n=normalize(cross(tangentLine,vec3(.44,.78,.24*info.w)));
      vec3 b=cross(tangentLine,n);
      float a=thread*1.0472+born*8.9+phase*12.;
      float r=(.026+.161*growth)*(.83+.17*sin(thread*5.+phase*9.));
      p+=r*drawn*(n*cos(a)+b*sin(a));
      p+=vec3(-.48,-1.24, .17*info.w)*(max(0.,age)+.19*max(0.,born));
      p+=n*.084*sin(12.*phase+age*4.)*growth;
      p=turned(counterTurn[bundle],p);
      path=turned(counterTurn[bundle],path);
      float ends=smoothstep(.0,.076,phase)*(1.-smoothstep(.48,${reversal},phase));
      hue=mix(vec3(1.,.91,.77),vec3(1.,.58,.27),thread/6.);
      alpha=ends*drawn*(.31+.57*smoothstep(.01,.18,age))*exp(-1.26*max(age,0.))*(1.-smoothstep(1.11,1.98,age))*(1.-.66*blur);
      radius=1.23+.138*thread;
    }
    alpha*=strength;
    vec4 q=projectionMatrix*modelViewMatrix*vec4(p,1.);
    vec4 u=projectionMatrix*modelViewMatrix*vec4(p+path*.04,1.);
    vec2 delta=normalize((u.xy/u.w-q.xy/q.w)*pixels+vec2(.0001));
    if(line>-1.5)q.xy+=vec2(-delta.y,delta.x)*radius*edge*2.*q.w/pixels*clamp(pixels.x/1320.,.92,1.63);
    gl_Position=q;
   }`,
		fragmentShader: /* glsl */ `
   varying float edge,alpha;
   varying vec3 hue;
   void main(){gl_FragColor=vec4(hue,alpha*(1.-smoothstep(.08,1.,abs(edge))));}`,
	})
	const mesh = new T.Mesh(g, material)
	mesh.renderOrder = 3
	mesh.frustumCulled = false
	mesh.visible = false
	return {
		mesh,
		uniforms,
		update(phase: number, amount: number, hz: number, attitude: T.Quaternion) {
			mesh.visible = amount > 0.001
			const cycle = phase % 1
			if (amount < 0.999 || hz > 14 || prior < 0 || (hz === 0 && prior !== cycle)) {
				for (const q of emitted) q.copy(attitude)
			} else {
				if (cycle < prior) {
					emitted[2].copy(emitted[1])
					emitted[1].copy(emitted[0])
				}
				if (cycle <= reversal || prior < reversal || cycle < prior) emitted[0].copy(attitude)
			}
			for (let i = 0; i < emitted.length; i++) counterTurn[i].copy(attitude).invert().multiply(emitted[i])
			prior = cycle
			uniforms.cycle.value = cycle
			uniforms.strength.value = amount
			uniforms.blur.value = ease(7, 17, hz)
		},
	}
}
