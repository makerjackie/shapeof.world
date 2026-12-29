import * as T from 'three'

import { smooth } from './descent'
import { NOISE_GLSL } from './glsl'
import type { View } from './camera'

// The rig and prediction share a local tangent plane. Magnify the whole
// recovery area high above the ocean so the small deck remains legible.
export function sights() {
	const ship = new T.Vector2()
	const wash = new T.Mesh(
		new T.PlaneGeometry(94, 226).rotateX(-Math.PI / 2),
		new T.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			vertexShader: /*glsl*/ `
      varying vec2 foam;
      void main(){
        foam=position.xz+vec2(0.,-33.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
			fragmentShader: /*glsl*/ `
      ${NOISE_GLSL}
      varying vec2 foam;
      void main(){
         float t=smoothstep(-141.,-39.,foam.y)*(1.-smoothstep(22.,59.,foam.y));
         float side=abs(foam.x)-23.;
         vec2 uv=foam*vec2(.39,.245);
         float eddy=rlNoise2(uv*.43);
         float noise=rlNoise2(uv*2.39)+eddy*.859;
         float a=abs(side+3.+foam.y*.165+8.*(eddy-.53));
         float edge=exp(-a*.236)*t;
         float wake=exp(-abs(side+6.)*.23)*smoothstep(-42.,-52.,foam.y);
         float density=max(edge,wake*.64*t)*smoothstep(.324,1.46,noise);
         gl_FragColor=vec4(.815,.911,.935,density*.86);
      }
    `,
		}),
	)
	wash.position.set(0, -3.18, -33)
	const projected = new T.Vector3()
	const geometry = new T.PlaneGeometry(2, 2)
	const focus = new T.Vector2(),
		half = new T.Vector2(),
		mode = new T.Vector4(),
		size = new T.Vector2()
	const material = new T.ShaderMaterial({
		uniforms: { focus: { value: focus }, halfSize: { value: half }, mode: { value: mode }, viewport: { value: size } },
		transparent: true,
		depthWrite: false,
		depthTest: false,
		toneMapped: false,
		vertexShader: /*glsl*/ `
     uniform vec2 focus, halfSize, viewport;
     varying vec2 toCentre;
     void main() {
       toCentre = position.xy*vec2(1.,-1.)*halfSize;
       gl_Position=vec4((focus+toCentre)/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
     }
   `,
		fragmentShader: /*glsl*/ `
     ${NOISE_GLSL}
     varying vec2 toCentre;
     uniform vec4 mode;
     void main(){
       vec2 p=toCentre;
       vec3 amber=vec3(1.,.654,.254);
       float d,alpha;
       if(mode.w>.5){
         // The amber flashes mark the instant the nozzles are level with
         // the nominal ignition altitude. They stay in world space.
         p=abs(p);
         p.x-=mode.z;
         d=abs(p.x-1.44*p.y);
         d=max(d,max(p.y-8.5,-p.x));
         d=min(d,length(vec2(p.y,max(-p.x+2.1,p.x-26.))))-.71;
         alpha=.93;
       } else {
         p.y*=1.19;
         d=abs(length(p)-mode.z);
         alpha=1.;
       }
       float core=1.-smoothstep(.63,1.7,d);
       float haze=exp(-d*.216);
       vec3 color=mix(amber,vec3(1.,.986,.772),core*.954);
       gl_FragColor=vec4(color,alpha*mode.x*min(1.,core+.55*haze));
     }
   `,
	})
	const mesh = new T.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.renderOrder = 12
	return {
		mesh,
		ship,
		update(camera: T.PerspectiveCamera, boat: T.Group, v: View, w: number, h: number) {
			mesh.visible = false
			size.set(w, h)
			const tall = w < h * 0.92
			const aerial = v.glide + v.flyby
			if (!wash.parent) boat.add(wash)
			wash.visible = aerial > 0.31 && v.altitude > 620
			ship.set(tall ? 0.755 : 0.816, tall ? 0.716 : h < 500 ? 0.714 : 0.69)
			if (aerial > 0.013 && v.altitude > 620) {
				// Screen size from projected hull length. The model is the same one
				// seen at touchdown. It remains well inside the camera's far plane.
				// Keep enough depth precision to separate the painted deck from
				// the steel under it when the entire ship is only 65 px long.
				const distance = 235
				const magnification = smooth(0.18, 0.93, aerial)
				const length = (v.glide > 0.5 ? Math.min(0.17 * w, 0.135 * h) : Math.min(0.096 * w, 0.056 * h)) * magnification
				const ratio = (distance * 2 * Math.tan((camera.fov * Math.PI) / 360)) / h
				const x = (ship.x - v.centerX) * w * ratio,
					y = (v.centerY - ship.y) * h * ratio
				boat.position.set(x, y, -distance).applyMatrix4(camera.matrixWorld)
				boat.rotation.set(0, -0.365, 0)
				boat.scale.setScalar(Math.max(0.001, (length / 91) * ratio))
				boat.visible = length > 2
				if (v.glide > 0.1) {
					const delta = v.distance
					const offset = Math.tanh(delta / 206) * (delta > 0 ? 0.145 : tall ? 0.182 : 0.192) * w
					const r = Math.max(17, Math.min(length * 0.45, 46))
					focus.set(w * ship.x + offset, h * ship.y + 0.116 * offset)
					half.set(r + 25, r + 25)
					mesh.visible = true
					mode.set(smooth(0.45, 0.97, v.glide), 0, r, 0)
				}
			}
			if (v.guide > 0.01) {
				projected.set(0, v.mark, 0).project(camera)
				const x = (projected.x + 1) * w * 0.5,
					y = (1 - projected.y) * h * 0.5
				const alpha = v.guide * smooth(0.82, 0.76, y / h) * smooth(tall ? 0.33 : 0.08, tall ? 0.39 : 0.16, y / h)
				mesh.visible = alpha > 0.01
				const delta = Math.max((h * 3.56) / v.span, 22)
				focus.set(x, y)
				half.set(delta + 48, 23)
				mode.set(alpha, 0, delta, 1)
			}
		},
		dispose() {
			geometry.dispose()
			material.dispose()
			wash.geometry.dispose()
			wash.material.dispose()
		},
	}
}
