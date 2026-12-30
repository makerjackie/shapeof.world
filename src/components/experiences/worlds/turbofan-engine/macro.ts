import * as T from 'three'
import { type Lighting, shared } from './light'
import { smooth } from './model'

export const closeVertex = /* glsl */ `
 attribute vec4 paint;
 attribute vec3 props;
 varying vec3 wp,norm,surf;
 varying vec2 st;
 varying vec4 tint;
 void main(){
   mat4 m=modelMatrix;
   #ifdef USE_INSTANCING
     m=m*instanceMatrix;
   #endif
   wp=(m*vec4(position,1.)).xyz;
   norm=mat3(m)*normal;
   st=uv;
   tint=paint;
   surf=props;
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
`

// The large window and two narrow, warm reflections in its jambs can
// still be seen along the polished edges inside the open machine.
export const closeSurface =
	shared +
	/* glsl */ `
 varying vec3 wp,norm,surf;
 varying vec2 st;
 varying vec4 tint;
 vec3 alloyFiltered(vec3 N, vec3 V, vec3 base, float rough, float metal, float ao, float spread, float footprint){
   vec3 R=reflect(-V,N);
   float rim=1.-sat(dot(N,V));
   vec3 f0=mix(vec3(.046),base,metal);
   vec3 fres=mix(f0,vec3(1.),sq(sq(rim)));
   float light=sat(dot(N,sun));
   vec3 wall=probe(R,rough*6.4+1.45+spread);
   float key=sat(dot(R,sun));
   float line1=bell((R.x+.23)/(.035+.36*rough))*smoothstep(.05,.42,R.y);
   float line2=bell((R.y+.45)/(.012+.127*rough))*sat(.5-R.z);
   vec3 lamp=vec3(1.,.753,.48)*(pow(key,9./sq(rough+.046))*3.8+line2*.7)+vec3(.87,.92,1.)*line1*1.7;
   // Average the small sources when neighbouring normals span a
   // wider angle than their reflection. This suppresses subpixel glints.
   lamp/=1.+sq(footprint/max(.033,.19*rough));
   vec3 spec=(.60*wall+lamp)*(1.-rough*.69);
   vec3 diffuse=base*(.09+sat(N.y)*.15+vec3(1.,.767,.525)*light*.93)*(1.-.83*metal);
   return (diffuse+spec*fres)*ao;
 }
 vec3 alloy(vec3 N, vec3 V, vec3 base, float rough, float metal, float ao){
   return alloyFiltered(N,V,base,rough,metal,ao,0.,0.);
 }
 vec3 facing(){
   vec3 n=normalize(norm);
   return dot(n,cameraPosition-wp)<0.?-n:n;
 }
`

export function detailed(lights: Lighting, shader: string, uniforms: Record<string, T.IUniform> = {}) {
	return new T.ShaderMaterial({
		uniforms: { ...lights, ...uniforms },
		vertexShader: closeVertex,
		fragmentShader: closeSurface + shader,
		side: T.DoubleSide,
	})
}

// Keep the pivot at the actual row of the engine during a close-up.
export function reveal(group: T.Group, pivot: T.Vector3, amount: number, min = 0.05, end = 0.86) {
	const f = smooth((amount - min) / (end - min))
	group.visible = f > 0
	if (!group.visible) return false
	group.scale.setScalar(f)
	group.position.copy(pivot).multiplyScalar(1 - f)
	return true
}

export function sequence(n: number, seed: number) {
	const attr = new Float32Array(n * 3)
	let state = seed
	for (let i = 0; i < attr.length; i++) {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0
		attr[i] = state / 4294967296
	}
	return new T.BufferAttribute(attr, 3)
}

/** One indexed quad per parcel. Both streams keep their positions on the GPU. */
export function instancedQuad() {
	const geo = new T.InstancedBufferGeometry()
	const plane = new T.PlaneGeometry(1, 1)
	geo.index = plane.index
	geo.setAttribute('position', plane.attributes.position)
	geo.setAttribute('uv', plane.attributes.uv)
	return geo
}
