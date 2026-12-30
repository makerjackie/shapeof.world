import * as T from 'three'
import { generator } from './hairs'

export function makeGrain() {
	const random = generator(3064)
	const map = new T.DataTexture(
		Uint8Array.from({ length: 256 * 256 * 4 }, () => random() * 256),
		256,
		256,
	)
	map.wrapS = map.wrapT = T.RepeatWrapping
	map.generateMipmaps = true
	map.minFilter = T.LinearMipmapLinearFilter
	map.magFilter = T.LinearFilter
	map.needsUpdate = true
	return map
}

export function lighting() {
	return {
		uLight: { value: new T.Vector3(-0.52, 1.244, -1.61).normalize() },
		uMap: { value: makeGrain() },
		uShadow: { value: null as T.Texture | null },
		uLightSpace: { value: new T.Matrix4() },
		uBody: { value: new T.Vector3() },
		uTips: { value: Array.from({ length: 6 }, () => new T.Vector3()) },
		uHand: { value: new T.Vector4(1, 0, 0, 0) },
		uFraming: { value: new T.Vector4(1, 1, 0, 0) },
		uFade: { value: 0 },
	}
}
export type Light = ReturnType<typeof lighting>

// The shadow is projected from above the frame, in units of the shorter side.
// Finger pads, tapered shafts and a wrist. Penumbra shrinks as the palm approaches.
export const HAND = /* glsl */ `
uniform vec4 uHand, uFraming;
float finger(vec2 p, vec2 root, vec2 pad, float width){
  vec2 v=pad-root;
  float t=clamp(dot(p-root,v)/dot(v,v),0.,1.);
  return length(p-root-t*v)-width*(1.-.215*t+.045*cos(t*12.6));
}
vec3 tissue(vec2 uv){
  float d=length((uv-vec2(.577,.463))*vec2(.98,.8));
  return mix(vec3(.037,.016,.026),vec3(.124,.048,.043),1.-smoothstep(.0,.67,d));
}
float handShade(float distance){
  if(uHand.z < .001) return 0.;
  vec2 r=(gl_FragCoord.xy-uFraming.zw)/min(uFraming.x,uFraming.y);
  vec2 dir=uHand.xy;
  vec2 p=vec2(dot(r,vec2(-dir.y,dir.x)),dot(r,dir));
  p.y-=mix(-.54,.41,uHand.w);
  p/=mix(.79,1.11,uHand.w);
  float d=finger(p,vec2(-.038,-.367),vec2(-.043, .00),.046);
  d=min(d,finger(p,vec2(.048,-.351),vec2(.075,-.028),.044));
  d=min(d,finger(p,vec2(-.11,-.361),vec2(-.153,-.045),.041));
  d=min(d,finger(p,vec2(-.169,-.377),vec2(-.245,-.131),.035));
  d=min(d,finger(p,vec2(.085,-.469),vec2(.246,-.233),.056));
  d=min(d,length((p-vec2(-.021,-.413))*vec2(.998,.882))-.193);
  d=min(d,finger(p,vec2(-.08,-.97),vec2(-.02,-.52),.153));
  float blur=distance+mix(.025,.006,uHand.w);
  return (1.-smoothstep(-blur,blur,d))*uHand.z;
}
`

// The same window lights the eye, the meniscus of the juice and the cuticle.
export const COMMON =
	HAND +
	/* glsl */ `
uniform sampler2D uMap;
uniform vec3 uLight, uBody;
varying vec3 vP, vLocal, vNormal, vDetail;
uniform float uFade;
vec3 random3(vec2 uv){ return texture2D(uMap, (uv + .5) / 256.).rgb; }
float noise(vec2 uv){ return random3(uv).r; }
float hash(vec2 p) {
  vec3 a = fract(p.xyx * .1031);
  a += dot(a, a.yzx + 33.33);
  return fract((a.x+a.y)*a.z);
}
const vec3 SUN = vec3(1.,.87,.66);
float sat(float f){return clamp(f,0.,1.);}
float pow5(float x){return x*x*x*x*x;}
float sq(float x){return x*x;}
float glint(vec3 N, vec3 H, float shine){ return pow(sat(dot(N,H)),shine); }
vec3 expose(vec3 x) {
  x = max(vec3(.00001), x);
  x = clamp((x * (2.12*x+.07))/(x*(2.04*x+.65)+.148),0.,1.);
  return pow(x, vec3(.454545));
}
float windowPane(vec3 r, float blur){
  // Split, slightly rectangular window. The main light comes from behind on the left.
  vec3 right = normalize(cross(uLight,vec3(0.,1.,0.)));
  vec2 q = vec2(dot(right,r),dot(cross(right,uLight),r));
  q /= max(.001,dot(uLight,r));
  vec2 d = abs(q + vec2(.05,-.04));
  return (1.-smoothstep(-blur,blur,max(d.x-.57,d.y-.72))) *
    smoothstep(.027-blur,.027+blur,min(d.x,d.y));
}
float shadeOfHand(vec3 p){return handShade(.003+.008*clamp(p.y,0.,2.));}
`

export const VERTEX = /* glsl */ `
  attribute vec3 detail;
  varying vec3 vP,vLocal,vNormal,vDetail;
  void main(){
    vLocal=position; vDetail=detail;
    vP=(modelMatrix*vec4(position,1.)).xyz;
    vNormal=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
  }
`

export function surface(uniforms: Light, fragment: string, params: T.ShaderMaterialParameters = {}) {
	return new T.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: COMMON + fragment, ...params })
}
