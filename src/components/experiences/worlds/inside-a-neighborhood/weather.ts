import * as T from 'three'
import { random } from './flat/forms'
import { rampY, ramps } from './campus/drive'
import { HEIGHT, neighbours, plan, RISE, ROOF, type Frame, type Assembly } from './plan'

function stopsAt(x:number,z:number,aperture:boolean) {
  if(aperture) {
    const s=ramps[0].z-z
    return rampY(s)+.079
  }
  if(x>-6&&x<18&&z>-10.8&&z<5.9)return ROOF+.04
  for(let i=0;i<neighbours.length;i++){
    const [a,,b]=neighbours[i]
    if(Math.abs(x-a)<11.28&&Math.abs(z-b)<6.34)return .48+[19,21,18,20][i]*HEIGHT
  }
  return .133
}

/** Cohorts hit a roof, a road or the open ramp. Slender strokes have a minimum size on overview shots. */
export function createWeather():Assembly{
  const root=new T.Group()
  const values={seconds:{value:0},rain:{value:0},distanceToEye:{value:1},raised:{value:0}}
  const rnd=random(13067)
  function field(n:number,where:'site'|'ramp'|'roof') {
    const path:number[]=[],info:number[]=[],spatters:number[]=[],spray:number[]=[]
    const {site}=plan
    for(let i=0;i<n;i++){
      const ramp=where==='ramp',roof=where==='roof'
      const x=ramp?-44+6.68*rnd():roof?-5.85+23.7*rnd():site[0]+140*rnd()
      const z=ramp?12.28+32.06*rnd():roof?-10.7+16.4*rnd():site[2]+132*rnd()
      if(!ramp&&x>-44.7&&x< -36.76&&z<44.4&&z>12.2)continue
      const y=stopsAt(x,z,ramp)
      const start=rnd(),length=where==='site'?23+90*rnd():5+12*rnd(),drop=.75+.5*rnd(),brightness=.45+.55*rnd()
      path.push(x,y,z,x,y,z)
      info.push(start,length,drop,brightness,start,length,drop,-brightness)
      if(i%3===0) {
        spatters.push(x,y+.025,z);spray.push(start,length,drop,brightness)
      }
    }
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(path,3))
    geom.setAttribute('params',new T.Float32BufferAttribute(info,4))
    const stroke=new T.ShaderMaterial({
      uniforms:values,transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`attribute vec4 params;
        uniform float seconds, rain, distanceToEye, raised;
        varying float alpha;
        void main(){
          float f=fract(params.x+seconds*params.z*10.8/params.y);
          float h=(1.-f)*params.y;
          float len=clamp(distanceToEye*.009,.31,2.33)*params.z;
          float y=h+step(0.,params.w)*len;
          vec3 p=position+vec3(-.096*y,y+raised,-.028*y);
          alpha=(params.w>0.?.016:.41)*abs(params.w)*rain*smoothstep(.0,.14,f);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`varying float alpha;
        void main(){gl_FragColor=vec4(.67,.85,1.,alpha);}`,
    })
    const lines=new T.LineSegments(geom,stroke)
    const touch=new T.BufferGeometry()
    touch.setAttribute('position',new T.Float32BufferAttribute(spatters,3))
    touch.setAttribute('params',new T.Float32BufferAttribute(spray,4))
    const drops=new T.Points(touch,new T.ShaderMaterial({
      uniforms:values,transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`attribute vec4 params;
        uniform float seconds,rain,distanceToEye,raised;
        varying float alpha;
        void main(){
          float f=fract(params.x+seconds*params.z*10.8/params.y);
          float age=f*params.y/(10.8*params.z*.30);
          vec4 v=modelViewMatrix*vec4(position+vec3(0.,raised,0.),1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp((.13+age)*275./(-v.z),1.8,23.);
          alpha=max(0.,1.-age)*rain*.87;
        }`,
      fragmentShader:`varying float alpha;
        void main(){
          vec2 p=(gl_PointCoord-.5)*2.;
          float r=length(p*vec2(1.,2.1));
          float a=(1.-smoothstep(.1,.36,abs(r-.64)))*alpha;
          if(a<.01)discard;
          gl_FragColor=vec4(.67,.86,1.,a);
        }`,
    }))
    const g=new T.Group()
    for(const thing of [lines,drops]){
      thing.frustumCulled=false;thing.renderOrder=6;thing.raycast=()=>{}
      g.add(thing)
    }
    root.add(g)
    return {g,update(amount:number){
      const f=Math.min(1,.095+Math.sqrt(amount)*.91)
      geom.setDrawRange(0,2*Math.floor(f*path.length/6))
      touch.setDrawRange(0,Math.floor(f*spatters.length/3))
    }}
  }
  const wide=field(11584,'site'),drive=field(1236,'ramp'),top=field(1074,'roof')
  return {root,update(v:Frame){
    const amount=Math.min(1,v.rain/155)
    values.seconds.value=v.time
    values.raised.value=v.rise*RISE
    values.distanceToEye.value=v.distance
    values.rain.value=Math.min(1,.13+Math.sqrt(amount)*.91)
    wide.g.visible=v.place==='site'||v.place==='tower'
    top.g.visible=wide.g.visible
    drive.g.visible=v.place!=='tower'&&v.focus!=='sump'
    for(const item of [wide,drive,top])if(item.g.visible)item.update(amount)
  }}
}
