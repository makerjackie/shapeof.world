import * as T from 'three'
import type { Frame } from '../plan'
import { ramps, rampY } from './drive'

/** A single sloped sheet, from the road through the gate to the lower
 * trench. Direct rain remains visible as separate rivulets. Only water
 * crossing the crest feeds this layer. Metres along the real ramp set
 * both the waves and the terminal foam, independent of camera angle. */
export function crestSheet(parent: T.Object3D) {
  const {x,z} = ramps[0]
  const positions:number[] = [], uv:number[] = [], index:number[] = []
  for (let i=0; i<=92; i++) {
    const s = Math.min(37.57, i*.5-8.25)
    const width = 3.39 + Math.max(0, Math.min(1, (-s-2.15)/3.4))*6.28
    for (const side of [-1,1]) {
      positions.push(x+side*width, rampY(s)+.058, z-s)
      uv.push(side,s)
    }
    if (i>0) {
      const a=2*i
      index.push(a-2,a-1,a, a,a-1,a+1)
    }
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv,2))
  shape.setIndex(index)
  const uniforms = {seconds:{value:0}, discharge:{value:0}, pond:{value:0}}
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false, uniforms,
    vertexShader:`varying vec2 channel;
      uniform float pond;
      void main(){
        channel=uv;
        vec3 p=position;
        p.y+=pond*(1.-smoothstep(-2.2,.65,uv.y));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec2 channel;
      uniform float seconds, discharge;
      void main(){
        float x=channel.x, s=channel.y;
        float run=smoothstep(-2.,3.,s);
        float phase=s-seconds*(.8+1.85*discharge);
        float edge=abs(x)+.025*sin(phase*3.+sin(x*21.));
        float extent=1.-smoothstep(.84,.99,edge);
        extent*=smoothstep(-8.25,-6.1,s+.28*sin(13.*x));
        float wave=sin(phase*3.7+x*6.2+sin(8.*x-1.9*phase));
        float band=sin(47.*x+1.1*sin(11.*x+.8*phase)+.5*wave);
        float high=smoothstep(.58,.98,band)*(.42+.58*wave*wave);
        float eddy=smoothstep(.45,.99,wave)*(.53+.47*sin(x*24.-phase));
        float breaking=1.-smoothstep(.02,.56,abs(s-.22-.16*sin(x*12.+phase)));
        float froth=high*run*.52+eddy*.38+breaking*(.36+.34*high);
        vec3 tint=mix(vec3(.018,.28,.41),vec3(.04,.58,.74),.5+.23*band+.26*wave);
        vec3 color=mix(tint,vec3(.74,.97,1.),min(1.,froth));
        float alpha=extent*(.36+.31*run+.26*froth)*sqrt(discharge);
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`,
  })
  const sheet = new T.Mesh(shape,material)
  sheet.renderOrder=3
  sheet.raycast=()=>{}
  parent.add(sheet)
  return (v:Frame)=>{
    const flow = v.crestLps ?? 0
    sheet.visible = flow>0
    if (!sheet.visible) return
    uniforms.pond.value = v.street
    uniforms.seconds.value = v.time
    uniforms.discharge.value = Math.min(1,flow/55)
  }
}
