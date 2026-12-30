import * as T from 'three'
import { AXIS } from './airway'
import { Finish } from './geometry'

// Position of the camera in the original log-radiance panorama. World
// coordinates here put the fan axis at y=0, the hangar floor at -AXIS.
export const SUN = new T.Vector3(-0.84, 0.345, 0.94).normalize()

export function grainMap() {
	const data = new Uint8Array(256 * 256 * 4)
	let n = 5491
	for (let i = 0; i < data.length; i++) {
		n ^= n << 13
		n ^= n >>> 17
		n ^= n << 5
		data[i] = n & 255
	}
	const t = new T.DataTexture(data, 256, 256)
	t.wrapS = t.wrapT = T.RepeatWrapping
	t.generateMipmaps = true
	t.minFilter = T.LinearMipMapLinearFilter
	t.magFilter = T.LinearFilter
	t.needsUpdate = true
	return t
}

export function lighting(depth: T.DepthTexture) {
	return {
		hall: { value: null as T.Texture | null },
		noiseTile: { value: grainMap() },
		lightDepth: { value: depth },
		lightMatrix: { value: new T.Matrix4() },
		sun: { value: SUN },
		cut: { value: -3 },
		mirror: { value: false },
		clockTime: { value: 0 },
		air: { value: 0 },
		wake: { value: 0 },
		focus: { value: 0 },
		fire: { value: 0 },
		blade: { value: 0 },
	}
}
export type Lighting = ReturnType<typeof lighting>

export const shared = /* glsl */ `
  const float PI = 3.14159265;
  const float TAU = 6.28318531;
  const float axisY = ${AXIS};
  uniform sampler2D hall, noiseTile, lightDepth;
  uniform mat4 lightMatrix;
  uniform vec3 sun;
  uniform float cut, clockTime, air, focus, fire, blade, wake;
  uniform bool mirror;
  float sat(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float bell(float x){return exp(-x*x);}
  float line(float d,float w){
    float aa=max(fwidth(d)*.55,.00001);
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
  vec3 noise3(vec2 p){return texture2D(noiseTile,p/256.).xyz-.5;}
  float noise(vec2 p){return noise3(p).x;}
  // Log2(1+16L)/8. Mips filter in log space for frosted reflections.
  vec3 probe(vec3 v,float mip){
    vec2 p=vec2(atan(v.z,v.x)/TAU+.5,asin(clamp(v.y,-1.,1.))/PI+.5);
    return (exp2(textureLod(hall,p,mip).rgb*8.)-1.)*.0625;
  }
  // Short filmic shoulder, restrained saturation in warm highlights.
  vec3 film(vec3 c){
    c=max(vec3(0.),c);
    c*=1.14;
    c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
    c=min(c,vec3(1.));
    return pow(c,vec3(.454545));
  }
  float grain(){
    return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.013;
  }
  // Shadow camera encloses the cradle, stairs and tool chest. Its depth
  // only follows the moving edge of the section.
  float sunlight(vec3 p,vec3 normal,float penumbra) {
    vec3 m = (lightMatrix*vec4(p+normal*.003,1.)).xyz*.5+.5;
    if(max(abs(m.x-.5),abs(m.y-.5))>.499 || m.z>1. || m.z<0.) return 1.;
    float bias=.00033+.00046*(1.-sat(dot(normal,sun)));
    vec2 off=vec2(.91,.37)*penumbra/2048.;
    vec4 d=vec4(texture2D(lightDepth,m.xy+off).r,texture2D(lightDepth,m.xy-off).r,
      texture2D(lightDepth,m.xy+vec2(-off.y,off.x)).r,texture2D(lightDepth,m.xy+vec2(off.y,-off.x)).r);
    return dot(smoothstep(vec4(m.z-bias-.00029),vec4(m.z-bias+.00029),d),vec4(.25));
  }
  float door(vec3 p) {
    // Project to the real aperture in the +z wall.
    vec3 at=p+sun*((16.-p.z)/sun.z);
    float rim=min(min(at.x+18.,-6.-at.x),10.67-at.y-axisY);
    return smoothstep(-.105,.105,rim);
  }
  vec3 keyColor=vec3(2.53,1.72,.99);
`

export const sweep = /* glsl */ `
  float dist=wp.x+.49*wp.y-cut;
  #ifdef SECTION
    if(dist>0.) discard;
  #elif defined(OPENING)
    if(dist<0. && wp.z>.0001) {
      int part=int(surf.y+.5);
      bool fan=part==${Finish.carbon} || part==${Finish.strut};
      bool rotor=part==${Finish.compressor} || part==${Finish.turbine} || part==${Finish.hotBlade};
      bool nose=part==${Finish.spinner};
      float edge=fan?abs(wp.y)*.51 : rotor ? (abs(wp.y)-.103)*5. : nose ? .47 : .0001;
      if(wp.z>edge)discard;
    }
  #endif
`
export const shadowVertex = /* glsl */ `
  varying vec3 wp;
  void main(){
    wp = (modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }
`
// Only the exterior shell passes this test. The stand is below the cowl.
export const shadowFragment = /* glsl */ `
  uniform float cut;
  varying vec3 wp;
  void main(){
    if(wp.x+.49*wp.y<cut && wp.z>.001 && wp.y> -1.99 && length(wp.yz)<1.98)discard;
    gl_FragColor=vec4(0.);
  }
`
