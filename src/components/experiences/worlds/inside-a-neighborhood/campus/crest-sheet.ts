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
    const spread = Math.max(0, Math.min(1, (-s-1.45)/5.1))
    const width = 3.39 + spread*spread*(3-2*spread)*4.4
    for (const side of [-1,1]) {
      positions.push(x+side*width, rampY(s)+.058, z-s)
      // Interpolate physical metres, then divide by width per fragment.
      // Interpolating a normalized u here makes zigzags in the fan.
      uv.push(side*width,s)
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
    vertexShader:`varying vec3 channel;
      uniform float pond;
      void main(){
        channel=vec3(uv,abs(uv.x));
        vec3 p=position;
        p.y+=pond*(1.-smoothstep(-2.2,.65,uv.y));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 channel;
      uniform float seconds, discharge;
      // Smooth deterministic noise in metres. Long streaks split and rejoin
      // small eddies, instead of repeating equally spaced parallel bands.
      float grain(vec2 cell){
        vec2 p=fract(cell*vec2(.341513,.113473)+vec2(.317,.693));
        return fract(73.9*(p.x*p.x+p.y)*(p.y*p.y+p.x));
      }
      float current(vec2 at){
        vec2 grid=floor(at), t=fract(at);
        t=t*t*(3.-2.*t);
        return mix(mix(grain(grid),grain(grid+vec2(1.,0.)),t.x),
                   mix(grain(grid+vec2(0.,1.)),grain(grid+vec2(1.)),t.x),t.y);
      }
      void main(){
        float x=channel.x/channel.z, s=channel.y;
        float run=smoothstep(-1.6,3.7,s);
        float phase=s-seconds*(1.15+1.4*discharge);
        float swell=current(vec2(x*5.,phase*1.2));
        float edge=abs(x)+.078*(swell-.5);
        float extent=1.-smoothstep(.79,1.,edge);
        extent*=smoothstep(-8.25,-6.1,s+.28*sin(13.*x));
        float strand=current(vec2(x*23.+1.3*swell,phase*.46));
        float ripple=current(vec2(x*44.+2.*strand,(phase+.62*seconds)*1.5));
        float white=smoothstep(.56,.84,strand*.6+.4*ripple);
        float grate=min(abs(s-.22),37.57-s);
        float breaking=1.-smoothstep(.02,.54,grate+.3*(ripple-.5));
        float froth=white*(.24+.63*run)+breaking*(.12+.47*ripple);
        vec3 tint=mix(vec3(.012,.075,.105),vec3(.075,.26,.33),.62*swell+.38*strand);
        vec3 color=mix(tint,vec3(.50,.68,.74),min(1.,froth));
        float alpha=extent*(.20+.06*run+.16*swell+.42*froth)*sqrt(discharge);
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

// A small procedural shore fades into the floor at B1. The visible contour
// is schematic. The depth readout always uses the model's storage areas.
export function poolMask() {
  const side=64, rgba=new Uint8Array(side*side*4)
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const x=(i+.5)*2/side-1, y=(j+.5)*2/side-1
    const ripple=Math.sin(9*x+6*y)+.41*Math.sin(23*y-29*x)
    const rim=x**4+y**4+.09*ripple
    const k=(i+j*side)*4
    rgba[k]=rgba[k+1]=rgba[k+2]=Math.round(226+18*ripple)
    rgba[k+3]=Math.round(255*Math.min(1,Math.max(0,(.87-rim)*2.3)))
  }
  const map=new T.DataTexture(rgba,side,side)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
