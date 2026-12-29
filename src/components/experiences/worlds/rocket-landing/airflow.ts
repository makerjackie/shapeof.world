import * as T from 'three'

import type { View } from './camera'
import { NOISE_GLSL } from './glsl'
import { COLD_GAS, CENTER_HEIGHT } from './rocket-geometry'

// Lagrangian wisps. The cold jet is emitted in the inertial frame and
// detaches from the rotating pod. On re-entry the streaks run up the skirt.
// At deck level the same batch draws smoke, a small pool fire or sea spray.
export function airflow() {
	const geometry = new T.InstancedBufferGeometry()
	const plane = new T.PlaneGeometry()
	geometry.setIndex(plane.index)
	geometry.setAttribute('position', plane.attributes.position)
	geometry.setAttribute('uv', plane.attributes.uv)
	const uniforms = {
		axis: { value: new T.Matrix4() },
		pulses: { value: new T.Vector4() },
		event: { value: new T.Vector4() },
		clock: { value: 0 },
		band: { value: 0 },
		impact: { value: new T.Vector3() },
	}
	const material = new T.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms,
		vertexShader: /*glsl*/ `
     ${NOISE_GLSL}
     uniform mat4 axis;
     uniform vec4 pulses,event;
     uniform vec3 impact;
     uniform float clock,band;
     varying vec4 tint;
     varying vec3 plumeUV;
     varying float burn;
     void main(){
       float i = float(gl_InstanceID);
       vec2 a = rlHash22(vec2(i,7.1));
       vec2 b = rlHash22(vec2(i,25.9));
       vec2 c = rlHash22(vec2(i,8.17));
       vec2 d = 2.*a-1.;
       vec2 size = vec2(1.);
       float age = 0.;
       float spin = b.y*6.28;
       vec3 centre = vec3(0.);
       burn=0.;
       if(band<.5){
         float side=i<52.?-1.:1.;
         float t=side<0.?pulses.x:pulses.z;
         float rotation=side<0.?pulses.y:pulses.w;
         age = t-.182*c.x;
         float fly = max(age,0.);
         float dist=(15.+15.*b.x)*fly;
         centre=vec3((2.18+dist)*side,${(COLD_GAS.height - CENTER_HEIGHT).toFixed(4)}+dist*d.x*.32,dist*d.y*.33);
         float co=cos(rotation), si=sin(rotation);
         centre.xy=mat2(co,si,-si,co)*centre.xy;
         size*=.51+fly*(5.+8.*c.y);
         float opacity=step(0.,age)*(1.-smoothstep(0.,.56,age));
         tint=vec4(.871,.926,.99,.43*opacity/(1.+fly*4.));
       } else if (band<1.5) {
         age=fract(c.x+clock*(.53+b.y*.48));
         float h=age*43.-3.;
         float radius=1.953+b.x*(1.1+max(h,0.)*.12)+.6*sin(6.*age+5.*c.y);
         vec2 az=vec2(sin(a.y*6.28),cos(a.y*6.28));
         centre=vec3(radius*az.x,h,radius*az.y);
         float plume=event.x;
         float hot=event.y;
         float strength=plume*.83+hot*.4;
         float fade=smoothstep(-2.8,.5,h)*(1.-smoothstep(.0,.86,age));
         tint=vec4(mix(vec3(1.,.24,.032),vec3(1.,.804,.571),plume),strength*fade*(.13+.19*c.y));
         size=vec2(1.6+a.x,4.+a.x*6.)*(1.+age*.73);
         vec3 dir=mat3(viewMatrix)*mat3(axis)*vec3(0.,1.,0.);
         spin=-atan(dir.x,dir.y)+.089*d.y;
       } else if(i<132.) {
         float u=event.z;
         float hot=1.-step(54.,i);
         age=fract(c.x+u*mix(.41,1.74,hot));
         float rise=age*(.52+.88*b.y);
         float alive=smoothstep(0.,.22,u-age*mix(2.,.48,hot));
         centre=vec3(d.x*2.4-rise*rise*(1.-hot)*8.,.21+rise*mix(12.,4.,hot),d.y*2.47);
         centre.x+=impact.x;
         centre.y+=impact.y;
         vec3 colour=mix(vec3(.095,.099,.115),vec3(.57,.59,.63),rise*.48+b.x*.26);
         colour+=vec3(.88,.266,.086)*exp(-4.*rise)*event.w;
         float density=alive*(1.-age*age)*(.21+c.y*.16)*impact.z;
         size*=3.+9.*rise;
         if(hot>.5) {
           colour=mix(vec3(1.65,.911,.247),vec3(1.086,.236,.044),age);
           density=.97*alive*(1.-age)*event.w;
           size=vec2(2.+b.x,4.4)*(1.-age*.44);
           spin=.19*d.x;
           burn=1.;
         }
         tint=vec4(colour,density);
       } else {
         // Each sheet opens out to either side of the wet length.
         // The spray subsides once the engine end follows the nose in.
         float u=event.z;
         float wet=event.x;
         float freshness=1.-smoothstep(4.45,5.97,u);
         float side=sign(d.y);
         age=fract(c.x+u*(.531+b.x*.37));
         float lift=pow(b.y,1.6)*(2.0+5.4*freshness);
         float rise=4.*age*(1.-age)*lift;
         float spread=age*(2.+10.*abs(d.y))+.87;
         float x=wet+d.x*5.+age*(3.+8.*c.y);
         centre=vec3(x,-3.16+rise,side*spread);
         float water=event.y*(.34+.25*b.x)*(1.-age*age)*(.54+.46*freshness);
         vec3 aerosol=mix(vec3(.414,.536,.661),vec3(.966,.953,.907),.35+.42*c.y+.21*b.y);
         float fine=step(462.,i);
         if(fine>.5){
           size=vec2(.13+.21*c.y,.38+.61*b.y);
           centre.y+=2.1*age*freshness;
           spin=side*(.61+.28*b.y);
         } else {
           size=vec2(2.7+2.4*b.x,1.95+1.7*b.y)*(.44+age);
           spin=side*(.55-.8*age);
         }
         tint=vec4(aerosol, water);
       }
       vec2 offset=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*(position.xy*size);
       vec4 eye=viewMatrix*(axis*vec4(centre,1.));
       eye.xy+=offset;
       plumeUV=vec3(uv,i*.34+age*.7);
       gl_Position=projectionMatrix*eye;
     }
   `,
		fragmentShader: /*glsl*/ `
     ${NOISE_GLSL}
     varying vec4 tint;
     varying vec3 plumeUV;
     varying float burn;
     void main(){
       if(tint.a<.002) discard;
       vec2 p=plumeUV.xy*2.-1.;
       float shape=1.-dot(p,p);
       if(shape<0.) discard;
       vec2 coord=p*2.9+plumeUV.z*vec2(7.,.713);
       float n=rlNoise2(coord)*.71+rlNoise2(coord*2.5)*.29;
       float density=smoothstep(.05,.99,shape+n*.68-.31)*shape;
       density *=mix(.854+.146*n,smoothstep(.28,.614,n),burn);
       gl_FragColor=vec4(tint.rgb,density*tint.a);
     }
   `,
	})
	const mesh = new T.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 9
	const { axis, pulses, event, clock, band, impact } = uniforms
	return {
		mesh,
		update(v: View, body: T.Group) {
			mesh.visible = true
			clock.value = v.time
			if (v.space > 0.7 && Math.min(v.leftAge, v.rightAge) < 0.755) {
				geometry.instanceCount = 104
				band.value = 0
				axis.value.makeRotationY(v.yaw).setPosition(0, v.altitude + CENTER_HEIGHT, 0)
				pulses.value.set(v.leftAge, v.leftAngle, v.rightAge, v.rightAngle)
			} else if (v.high > 0.3) {
				geometry.instanceCount = 173
				band.value = 1
				axis.value.copy(body.matrixWorld)
				event.value.set(v.light, v.heat, 0, 0)
			} else if (v.gear > 0) {
				geometry.instanceCount = v.spray > 0.001 ? 844 : 132
				band.value = 2
				axis.value.identity()
				event.value.set(v.pierce, v.spray, v.splashTime, v.fire)
				impact.value.set(Math.min(v.x, 13), v.heave, 1 - T.MathUtils.smoothstep(v.splashTime, 3.05, 5.49))
			} else mesh.visible = false
		},
		dispose() {
			geometry.dispose()
			plane.dispose()
			material.dispose()
		},
	}
}
