import * as T from 'three'
import { lanterns, overcast, supplyAt, twilight, mainsPower } from './light-cycle'
import { chassis, type Chassis } from './vehicle-body'
import { LIFT } from './levels'

/** A small luminous core and its falloff. All lights, including the two
 * independent circuits of the entrance and the street, share one draw. */
export function avenueLights(parent:T.Group, cars:Chassis[], lanes:number[]) {
  const count=lanterns.length+8+cars.length*4
  const plane=new T.PlaneGeometry()
  const halo=new T.InstancedMesh(plane,new T.ShaderMaterial({
    depthWrite:false, transparent:true, toneMapped:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 xy;
      varying vec3 glow;
      void main() {
        vec4 p=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
        xy=position.xy*2.;
        glow=instanceColor;
        // Bring the emitting surface just past the lip of its housing.
        p.z+=instanceMatrix[2].z;
        p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 xy;
      varying vec3 glow;
      void main(){
        float d=dot(xy,xy);
        float core=exp(-112.*d)+.475*exp(-28.*d);
        float haze=.25*exp(-4.2*d)*(1.-smoothstep(.77,1.,d));
        gl_FragColor=vec4(glow*(core+haze),1.);
      }`,
  }),count)
  halo.name='Lights on the avenue'
  halo.instanceMatrix.setUsage(T.DynamicDrawUsage)
  halo.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  halo.frustumCulled=false
  halo.renderOrder=5
  parent.add(halo)
  const matrix=new T.Matrix4(), tint=new T.Color()
  const add=(x:number,y:number,z:number,w:number,h:number,ink:number,strength:number,lip=.085)=>{
    if (strength<=.002||x< -60||x>80) return
    const i=halo.count++
    halo.setColorAt(i,tint.setHex(ink).multiplyScalar(strength))
    halo.setMatrixAt(i,matrix.makeScale(w,h,lip).setPosition(x,y,z))
  }
  const streaks=roadReflections(parent,cars.length*2)
  let dusk=0,cloud=0
  function begin(t:number,water:number) {
    dusk=twilight.value
    cloud=overcast.value
    halo.count=0
    streaks.start(t,water)
    if(dusk+cloud<.003)return
    const lit=(x:number)=>supplyAt(x,mainsPower.value)*(dusk+.24*cloud)
    for(const x of lanterns) add(x,8.344,4.93,4.64,3.85,0xffc679,1.48*lit(x),.57)
    for(const x of [-15.4,-12.5,-9.6]) add(x,2.911,-7.5,4.19,1.3,0xffedcd,.56*lit(-12.5),.19)
    for(const x of [-20.1,-16.96,-13.93])add(x,2.975,9.58,3.84,1.24,0xffe2a9,.67*(dusk+.2*cloud),.23)
    add(-2.88,2.65,-7.127,.86,.91,0xff5931,.98*lit(-2.88))
    add(12.1,1.695,8.904,.55,.47,0xffd983,.9*lit(12.1))
  }
  function vehicle(i:number,x:number,camera:T.PerspectiveCamera) {
    const on=dusk+.64*cloud
    if(on<.003)return
    const spec=cars[i], lane=lanes[i],sign=Math.sign(lane)
    const bus=spec===chassis.bus, bike=spec===chassis.bike, truck=spec===chassis.truck
    const bearing=(camera.position.x-x)*sign/Math.max(1,Math.hypot(camera.position.x-x,camera.position.z-lane))
    const half=bike?0:bus?.87:spec.width*.5-(truck?.226:.317)
    for(const f of [-1,1]) {
      const nose=f===1
      const along=x+f*sign*(bike?(nose?.484:.76):spec.length*.5-(bus||truck&&!nose?-.072:.031))
      const y=bike?(nose?.941:.57):bus?.81:!nose?(truck?.573:.734):spec===chassis.suv?.72:i===0?.566:.62
      const gain=Math.min(1,Math.max(0,.39+1.6*bearing*f))*(bike?.77:1)
      const size=bike?.67:bus?1.79:1.27
      const ink=nose?0xffefd6:0xff4125
      if(gain>.01){
        add(along,y,lane+half,size,size*.7,ink,gain*on)
        if(!bike)add(along,y,lane-half,size,size*.7,ink,gain*on)
      }
      streaks.add(along,y,lane,half,f*sign,nose,gain*on,on,bike)
    }
  }
  function end(){
    halo.visible=!!halo.count
    if(halo.visible) {
      halo.instanceMatrix.needsUpdate=true
      halo.instanceColor!.needsUpdate=true
    }
    streaks.end()
  }
  return {begin,vehicle,end}
}

/** One pair of lenses per patch. The reflection falls at the intersection
 * of the wet ground with the eye-to-virtual-source ray. Its long axis
 * points to the observer, whereas the dipped beam follows the car. */
function roadReflections(parent:T.Group,count:number) {
  const clock={value:0}, water={value:0}
  const patch=new T.PlaneGeometry()
  const light=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  patch.setAttribute('lens',light)
  const strips=new T.InstancedMesh(patch,new T.ShaderMaterial({
    uniforms:{clock,water,overcast},transparent:true,toneMapped:false,
    blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 lens;
      uniform float water;
      varying vec4 bulb;
      varying vec2 p;
      varying vec3 source;
      void main(){
        source=instanceMatrix[3].xyz;
        bulb=lens;
        vec2 toEye=normalize(cameraPosition.xz-source.xz+vec2(.00001));
        p=source.xz+position.xy*vec2(11.8,9.3)+vec2(lens.y,0.)+toEye*.51;
        float pond=water*(1.-smoothstep(3.,6.,abs(source.x-5.)))*smoothstep(2.,4.,source.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,.024+pond,p.y,1.);
      }`,
    fragmentShader:`
      varying vec4 bulb;
      varying vec2 p;
      varying vec3 source;
      uniform float clock,overcast;
      float noise(vec2 p){
        vec3 v=fract(p.xyx*vec3(.109,.131,.173));
        v+=dot(v,v.yzx+19.19);
        return fract((v.x+v.y)*v.z);
      }
      void main() {
        if(abs(p.y)>6.495||p.x< -60.||p.x>80.)discard;
        vec2 q=p-source.xz;
        q.y=sign(q.y)*max(abs(q.y),.00001)-sign(q.y)*bulb.x;
        vec2 aim=vec2(q.x*bulb.y,q.y);
        float flux=abs(bulb.w);
        float cone=smoothstep(-.04,.65,aim.x)*(1.-smoothstep(.91,5.4,aim.x));
        float beam=cone*(1.-smoothstep(.08,.56+.245*aim.x,abs(aim.y)));
        vec3 color=bulb.w>0.?vec3(1.,.837,.566):vec3(1.,.074,.036);
        float reflection=0.;
        if(overcast>.001 && bulb.z>.001){
          vec2 d=cameraPosition.xz-source.xz;
          vec2 axis=d/max(.001,length(d));
          float u=dot(q,axis),v=dot(q,vec2(-axis.y,axis.x));
          float centre=length(d)*source.y/max(.1,cameraPosition.y-${LIFT.toFixed(1)}+source.y);
          float j=noise(floor(p*vec2(21.,63.)+vec2(0.,clock*3.)));
          float width=.165+.057*abs(u-centre);
          float spot=1.-smoothstep(.03,width*1.48,abs(v+.172*(j-.5)));
          float tail=1.-smoothstep(0.,3.32,abs(u-centre));
          float reach=1.-smoothstep(2.8,3.71,length(q));
          reflection=overcast*bulb.z*spot*tail*reach*(.19+.81*j)*smoothstep(.012,.194,u);
        }
        float a=(bulb.w>0.?.255*beam*flux:.0)+1.22*reflection;
        gl_FragColor=vec4(color*a,1.);
      }`,
  }),count)
  strips.name='Dipped beams and their reflections'
  strips.frustumCulled=false
  strips.renderOrder=3
  parent.add(strips)
  const matrix=new T.Matrix4()
  return {
    start(t:number,height:number) {strips.count=0;clock.value=t;water.value=height},
    add(x:number,y:number,z:number,half:number,dir:number,front:boolean,glint:number,gain:number,bike:boolean){
      if(!front && (overcast.value<.005||glint<.01))return
      const i=strips.count++
      strips.setMatrixAt(i,matrix.makeTranslation(x,y,z))
      light.setXYZW(i,half,dir,glint,(front?1:-1)*gain*(bike?.37:1))
    },
    end(){
      strips.visible=!!strips.count
      if(strips.visible){strips.instanceMatrix.needsUpdate=true;light.needsUpdate=true}
    },
  }
}
