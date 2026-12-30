import * as T from 'three'
import { CORE_SHARE, travel } from './airway'
import { atInlet } from './framing'
import { instancedQuad } from './macro'
import { clamp, mix } from './model'

type Timeline = ReturnType<typeof travel>
const STEPS = 768
const PER_SECOND = 415
const PLANES = 40

// Uniform spacing in TIME, not distance. A slow section therefore holds
// more motes. The channels are axial position and the two squared radii.
function writeRow(buffer: Float32Array, path: Timeline, offset: number) {
	const { times, sections, start, dx, duration } = path
	let j = 1
	for (let k = 0; k < STEPS; k++) {
		const t = (duration * k) / (STEPS - 1)
		while (j + 1 < times.length && t > times[j]) j++
		const f = clamp((t - times[j - 1]) / (times[j] - times[j - 1]))
		const left = sections[j - 1],
			right = sections[j],
			i = 4 * (k + offset)
		buffer[i] = start + dx * (j - 1 + f)
		buffer[i + 1] = mix(left.inner, right.inner, f) ** 2
		buffer[i + 2] = mix(left.outer, right.outer, f) ** 2
		buffer[i + 3] = mix(left.speed, right.speed, f)
	}
}

export function tracerCounts(inner: number, outer: number) {
	return [Math.round(PER_SECOND * CORE_SHARE * inner), Math.round(PER_SECOND * (1 - CORE_SHARE) * outer)]
}

const lookup = /* glsl */ `
  uniform vec2 lifetime, screenSize;
  uniform float t, seed, sizePx, split, selected, originX, closeUp;
  uniform sampler2D paths;
  vec3 station(float k, float y){
    float i=clamp(k,0.,1.)*${STEPS - 1}.;
    vec2 u=vec2((floor(i)+.5)/${STEPS}.,y);
    return mix(texture2D(paths,u).xyz,texture2D(paths,u+vec2(1./${STEPS}.,0.)).xyz,fract(i));
  }
  vec4 project(float k,float y,float f,float z){
    vec3 s=station(k,y);
    float r=sqrt(mix(s.y,s.z,f));
    return projectionMatrix*viewMatrix*vec4(s.x,r,z,1.);
  }
`

const vertex =
	lookup +
	/* glsl */ `
  attribute vec3 parcel;
  varying vec4 data;
  varying vec2 tex;
  void main(){
    float q=parcel.x;
    float hot=1.-step(split,q);
    float ttl=mix(lifetime.y,lifetime.x,hot);
    float k=fract(t/ttl+parcel.y);
    float phase=parcel.z;
    float f=mix((q-split)/(1.-split),q/split,hot);
    float row=mix(.75,.25,hot);
    float z=.076+.043*phase;
    vec4 head=project(k,row,f,z);
    float closeness=abs(sqrt(q)-sqrt(seed));
    float lit=exp(-pow(closeness/.033,2.))*float(abs(hot-(1.-step(split,seed)))<.5);
    float bright=mix(.365+.495*hot, .066+lit*(.82+.39*hot), selected)*(1.+closeUp*1.14);
    float factor=phase*phase;
    // The length of the streak is the distance travelled during exposure.
    float exposure=mix(.031,.238,factor*factor)+hot*.084+lit*(.046+hot*.11)*selected;
    vec4 tail=project(k-exposure*(1.-.23*closeUp)/ttl,row,f,z);
    vec2 delta=(head.xy/head.w-tail.xy/tail.w)*screenSize*.5;
    float len=length(delta);
    vec2 direction=len>.0001 ? delta/len : vec2(1.,0.);
    float width=sizePx*(1.+closeUp*.33)*(.49+.78*factor)*(1.+selected*lit*(.49+.24*hot));
    vec2 v=direction*(uv.x-.5)*(len+width*4.)+vec2(-direction.y,direction.x)*position.y*width*4.;
    gl_Position=mix(tail,head,.5);
    gl_Position.xy+=v*2./screenSize*gl_Position.w;
    tex=vec2((uv.x-.5)*(len/width+4.),position.y*4.);
    float edge=smoothstep(.031,.129,k*(ttl/6.))*(1.-smoothstep(mix(.91,.967,hot),1.,k));
    data=vec4(bright*edge*(.42+.56*factor),len/width,hot,lit*selected);
  }
`
const fragment = /* glsl */ `
  varying vec2 tex;
  varying vec4 data;
  uniform float fade;
  void main(){
    float s=clamp(tex.x+data.y*.5,0.,data.y);
    vec2 d=vec2(tex.x+data.y*.5-s,tex.y);
    float fall=(1.+s)/(1.+data.y);
    float power=exp(-3.5*dot(d,d))*(.24+.76*fall)+.112*exp(-.84*dot(d,d));
    vec3 warm=mix(vec3(1.,.707,.374),vec3(1.,.534,.145),data.z);
    gl_FragColor=vec4(mix(warm,vec3(1.,.93,.67),pow(fall,3.)*.58+data.w*.24),power*data.x*fade);
  }
`

// An illuminated band through the same time-of-flight table. It carries
// no additional mass. Its axial motion and the dust remain phase locked,
// including when the finger is between two discrete tracer lanes.
const streakVertex =
	lookup +
	/* glsl */ `
  varying vec4 band;
  void main(){
    float k=uv.x;
    bool core=seed<split;
    float f=core?seed/split:(seed-split)/(1.-split);
    float row=core?.25:.75;
    float life=core?lifetime.x:lifetime.y;
    vec4 c=project(k,row,f,.098);
    vec4 a=project(max(k-.002,0.),row,f,.098);
    vec4 b=project(min(k+.002,1.),row,f,.098);
    vec2 along=normalize((b.xy/b.w-a.xy/a.w)*screenSize);
    float y=uv.y*2.-1.;
    float blur=(core?2.54:3.42)*(1.+closeUp*.78);
    gl_Position=c;
    gl_Position.xy+=vec2(-along.y,along.x)*2.*y*blur*sizePx/screenSize*c.w;
    band=vec4(k*life-t,y,smoothstep(originX-.22,originX+.01,station(k,row).x)*(1.-smoothstep(core?.972:.933,1.,k)),core?1.:0.);
  }
`
const streakFragment = /* glsl */ `
  varying vec4 band;
  uniform float fade;
  void main(){
    float drift=sin(band.x*16.)*.21+.72+.073*sin(band.x*39.);
    float d=band.y*band.y;
    float light=exp(-44.*d)*.58+exp(-4.8*d)*.27;
    vec3 hue=mix(vec3(1.,.736,.342),vec3(1.,.578,.166),band.w);
    gl_FragColor=vec4(hue,fade*band.z*drift*light);
  }
`

const plumeVertex = /* glsl */ `
  attribute vec3 mote;
  uniform float t, where, originX, closeUp;
  uniform vec2 screenSize;
  varying vec2 tex;
  varying float alpha;
  void main(){
    float k=fract(t*(.53+mote.z*.37)+mote.y);
    float r=sqrt(mote.x)*.167*(1.-.37*closeUp)*(.55+1.57*abs(k-.57));
    vec3 c=vec3(originX+(k-.5)*(.54-.24*closeUp),where+r*sin(mote.z*143.+k*.66),.101+r*cos(mote.z*143.));
    gl_Position=projectionMatrix*viewMatrix*vec4(c,1.);
    tex=uv*2.-1.;
    float glow=step(.99,mote.z);
    gl_Position.xy+=projectionMatrix[1][1]*position.xy*vec2(.023+.045*mote.z+.293*glow)*(1.-.46*closeUp)*vec2(screenSize.y/screenSize.x,1.);
    alpha=sin(k*3.14159)*(.39+.55*mote.z)*mix(1.,.65,glow);
  }
`
const plumeFragment = /* glsl */ `
  varying vec2 tex;
  varying float alpha;
  uniform float fade;
  void main(){
    float s=exp(-7.*dot(tex,tex));
    gl_FragColor=vec4(1.,.64+.23*s,.21+.32*s,alpha*s*fade);
  }
`

function sprites(attribute: string, values: Float32Array, material: T.ShaderMaterial) {
	const geo = instancedQuad()
	geo.setAttribute(attribute, new T.InstancedBufferAttribute(values, 3))
	const mesh = new T.Mesh(geo, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 2
	return mesh
}

export function dust() {
	const inner = travel(true),
		outer = travel(false)
	const data = new Float32Array(8 * STEPS)
	writeRow(data, inner, 0)
	writeRow(data, outer, STEPS)
	const paths = new T.DataTexture(data, STEPS, 2, T.RGBAFormat, T.FloatType)
	paths.needsUpdate = true
	const [a, b] = tracerCounts(inner.duration, outer.duration)
	const particles = new Float32Array((a + b) * 3)
	let n = 63397
	function rnd() {
		n = (Math.imul(n, 1664525) + 1013904223) >>> 0
		return n / 4294967296
	}
	for (let j = 0; j < a + b; j++) {
		const count = j < a ? a : b,
			lanes = j < a ? CORE_SHARE * PLANES : (1 - CORE_SHARE) * PLANES
		const i = j < a ? j : j - a
		particles[3 * j] = (j < a ? 0 : CORE_SHARE) + ((i % lanes) + 0.5 + (rnd() - 0.5) * 0.76) / PLANES
		particles[3 * j + 1] = (((Math.floor(i / lanes) + rnd()) * lanes) / count) % 1
		particles[3 * j + 2] = rnd()
	}
	const motes = Float32Array.from({ length: 272 * 3 }, rnd)
	const uniforms = {
		paths: { value: paths },
		lifetime: { value: new T.Vector2(inner.duration, outer.duration) },
		screenSize: { value: new T.Vector2() },
		sizePx: { value: 1 },
		t: { value: 0 },
		seed: { value: 0 },
		where: { value: 0 },
		originX: { value: 0 },
		closeUp: { value: 0 },
		selected: { value: 0 },
		split: { value: CORE_SHARE },
		fade: { value: 0 },
	}
	const settings = {
		uniforms,
		transparent: true,
		depthTest: false,
		depthWrite: false,
		blending: T.AdditiveBlending,
		toneMapped: false,
	}
	const specks = sprites(
		'parcel',
		particles,
		new T.ShaderMaterial({ ...settings, vertexShader: vertex, fragmentShader: fragment }),
	)
	const plume = sprites(
		'mote',
		motes,
		new T.ShaderMaterial({ ...settings, vertexShader: plumeVertex, fragmentShader: plumeFragment }),
	)
	const band = new T.Mesh(
		new T.PlaneGeometry(1, 1, STEPS - 1, 1),
		new T.ShaderMaterial({
			...settings,
			vertexShader: streakVertex,
			fragmentShader: streakFragment,
			side: T.DoubleSide,
		}),
	)
	band.material.forceSinglePass = true
	band.frustumCulled = false
	band.renderOrder = 1
	const group = new T.Group()
	group.add(specks, plume, band)
	return {
		group,
		paths,
		update(t: number, fade: number, share: number | null, gl: T.WebGLRenderer, close = 0) {
			group.visible = fade > 0
			if (!group.visible) return
			band.visible = share !== null
			uniforms.fade.value = fade
			const size = gl.getDrawingBufferSize(uniforms.screenSize.value)
			uniforms.sizePx.value = clamp(Math.min(size.x, size.y) * 0.00224, 1.61, 3.9)
			uniforms.t.value = t
			uniforms.seed.value = share ?? 0.28
			uniforms.selected.value = share === null ? 0 : 1
			const inlet = atInlet(uniforms.seed.value, close)
			uniforms.where.value = inlet.y
			uniforms.originX.value = inlet.x
			uniforms.closeUp.value = close
		},
	}
}
