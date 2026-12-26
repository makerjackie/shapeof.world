import * as T from 'three'
import { curve, type XYZ } from './workshop'
import { clamp } from './model'
import type { StepId } from './story'

/** Direction of propagation is independent of the direction of the camera.
 * The travelling band is a diagram over a solid pipe, not the fluid speed. */
export function trace(parent:T.Object3D, name:string, points:XYZ[], radius:number, color:number, steps:StepId[], pace=4, offset=.01) {
  const path=curve(points,Math.max(.23,radius*2))
  const length=path.getLength()
  const geo = new T.TubeGeometry(path, Math.max(4,Math.ceil(length*2.25)),radius,8,false)
  // Across the full district a pipe can be thinner than a pixel. Only the
  // basin drain, water supply and electricity trunks get a wider light band.
  const trunk=steps.includes('inlet')||steps.includes('source')||(steps.includes('lamp')&&steps.includes('generator'))
  const groundSpeed=steps.includes('lamp')?16:-11
  const uniforms={ aerial:{value:0}, travel:{value:0}, tint:{value:new T.Color(color)}, head:{value:offset}, lengthM:{value:length},power:{value:0},focus:{value:0} }
  const mat = new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,
    uniforms,
    vertexShader:`
      uniform float aerial;
      varying float reach, broad;
      varying float axial;
      varying vec3 eye;
      varying vec3 direction;
      void main(){
        axial=uv.x;
        vec4 p=modelViewMatrix*vec4(position,1.);
        broad=smoothstep(103.,239.,-p.z)*aerial;
        reach=(modelMatrix*vec4(position,1.)).x;
        p.xyz+=(modelViewMatrix*vec4(normal,0.)).xyz*(.242*broad);
        gl_Position=projectionMatrix*p;
        eye=-p.xyz;
        direction=normalMatrix*normal;
      }
    `,
    fragmentShader:`
      uniform float travel;
      varying float reach, broad;
      varying float axial;
      varying vec3 eye;
      varying vec3 direction;
      uniform float lengthM, head, power, focus;
      uniform vec3 tint;
      void main(){
        float u=axial*lengthM;
        float d=fract((head-u)/4.91);
        float wave=exp(-d*9.7)*smoothstep(.0,.023,d);
        float shell=abs(dot(normalize(eye),normalize(direction)));
        float ring=.18+.2*pow(1.-shell,2.);
        float alpha=(focus*ring+wave*(.62+.3*focus))*power;
        // World coordinates keep the fronts continuous across the
        // bridge joints and the boundary between waterworks and street.
        if(broad>0.) {
          float phase=fract((reach+travel)/28.);
          float crest=smoothstep(.0,.15,phase)*(1.-smoothstep(.15,.98,phase));
          wave=mix(wave,crest,broad);
          alpha=mix(alpha,(.37+.83*crest)*power,broad);
        }
        gl_FragColor=vec4(tint+pow(wave,3.)*.51,alpha);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(geo,mat)
  mesh.renderOrder=2
  mesh.name=name
  parent.add(mesh)
  return (t:number, stage:StepId, power=1, speed=1)=>{
    const selected=steps.includes(stage)
    uniforms.power.value = clamp(power)*(selected?1:stage==='slice'||stage==='street'||stage==='return'?.78:.16)
    uniforms.focus.value = selected?1:.06
    uniforms.head.value = t*pace*speed+offset
    uniforms.aerial.value = trunk && stage==='return'?1:0
    uniforms.travel.value = groundSpeed*t
    mesh.visible=uniforms.power.value>.001
  }
}

export function mark(root:T.Object3D, id:StepId) {
  root.traverse(o=>{if(o instanceof T.Mesh && !o.userData.stop) o.userData.stop=id})
  return root
}
