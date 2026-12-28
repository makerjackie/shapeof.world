import * as T from 'three'
import { curve, type XYZ } from './workshop'
import { clamp } from './model'
import type { StepId } from './story'

/** Beads of colour that travel along a pipe or a cable. They show which way
 * things go, at a readable pace, not the speed of the water or the current. */
export function trace(parent:T.Object3D, name:string, points:XYZ[], radius:number, color:number, steps:StepId[], pace=4) {
  const path=curve(points,Math.max(.23,radius*2))
  const length=path.getLength()
  const geo=new T.TubeGeometry(path,Math.max(4,Math.ceil(length*2.25)),radius,10,false)
  const uniforms={ tint:{value:new T.Color(color)}, head:{value:0}, span:{value:length}, power:{value:0} }
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,uniforms,
    vertexShader:`
      varying float axial;
      varying vec3 eye, n;
      void main(){
        axial=uv.x;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz; n=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying float axial;
      varying vec3 eye, n;
      uniform float span, head, power;
      uniform vec3 tint;
      void main(){
        float d=fract((head-axial*span)/5.6);
        float bead=smoothstep(0.,.04,d)*(1.-smoothstep(.14,.52,d));
        float core=pow(abs(dot(normalize(eye),normalize(n))),2.);
        float a=bead*(.35+.65*core)*power;
        gl_FragColor=vec4(mix(tint,vec3(1.),.72*core*bead),a);
        #include <colorspace_fragment>
      }
    `,
  }))
  mesh.renderOrder=2
  mesh.name=name
  parent.add(mesh)
  return (t:number,stage:StepId,power=1)=>{
    uniforms.power.value=clamp(power)*(steps.includes(stage)?1:0)
    uniforms.head.value=t*pace
    mesh.visible=uniforms.power.value>.004
  }
}

export function mark(root:T.Object3D, id:StepId) {
  root.traverse(o=>{if(o instanceof T.Mesh && !o.userData.stop) o.userData.stop=id})
  return root
}
