import * as T from 'three'
import { build, PI, TAU, group, sign } from './workshop'
import { trace, mark } from './flow'
import type { StepId } from './story'

const lining = 0x688493, water = 0x1778bc
const rainSteps: StepId[] = ['inlet','storm','tide','outfall']
const tapSteps: StepId[] = ['tap','source']

/** The camera-facing section of the barrel is missing, exposing a free surface
 * below an air gap. A pair of rims locates the original diameter. */
function barrel(root: T.Object3D, a: number, b:number, y1:number, y2:number, z:number, r:number, runoff:boolean) {
  const l = Math.hypot(b-a,y2-y1), tilt=Math.atan2(y2-y1,b-a)
  const tube=group(root,runoff?'Storm sewer':'Sanitary sewer',[(a+b)/2,(y1+y2)/2,z])
  tube.rotation.z=tilt
  const shell=new T.Mesh(new T.CylinderGeometry(r,r,l,30,1,true,1.032,TAU-2.064),
    new T.MeshStandardMaterial({ color: runoff?0x7895a5:0x80675d, metalness:.18,roughness:.54,side:T.DoubleSide }))
  shell.rotation.z=-PI/2
  tube.add(shell)
  build(tube,'Cast barrel, band clamps and saddles',c=>{
    for(const k of [-1,1]) c.box(0,k*.858*r,.514*r,l,.042,.069,0xc0bdad,'steel')
    for(let x=-l*.5+.26; x<l*.5; x+=4.02) {
      c.ring(x,0,0,r+.025,lining,'steel','x')
      c.ring(x+.141,0,0,r+.025,0x53687a,'paint','x')
      c.box(x,-r-.21,0,.32,.399,1.15*r,0x405365,'wall')
      for(const side of [-1,1])c.box(x,side*r*.79,r*.71,.351,.172,.18,0x88a4ab,'steel')
    }
  })
  const mat=new T.ShaderMaterial({
    uniforms:{time:{value:0},lengthM:{value:l}, flow:{value:1}, tint:{value:new T.Color(runoff?0x2599c2:0x90684c)}},
    vertexShader:`
      varying vec2 tex;
      void main(){tex=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 tex;
      uniform float lengthM, time, flow;
      uniform vec3 tint;
      void main(){
        float s=tex.x*lengthM-time*flow;
        float n=sin(tex.y*26.+s*2.3)*.3+cos(s*4.+11.*tex.y)*.23+sin(11.*s+5.*tex.y)*.27;
        float f=sin(s*2.3+n*3.+tex.y*13.)*.5+.5;
        vec3 c=tint*(.88+n*.27+smoothstep(.91,1.,f)*.56);
        c+=vec3(.33,.39,.37)*pow(f,12.)*(.5+.5*n);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const fluid=new T.Mesh(new T.CylinderGeometry(r*.874,r*.874,l,24,1,true,PI/2,PI),mat)
  fluid.rotation.z=-PI/2
  fluid.rotation.order='ZXY'
  fluid.rotation.y=PI/2
  tube.add(fluid)
  const head = new T.Mesh(new T.PlaneGeometry(l,r*1.778),mat)
  head.rotation.x=-PI/2
  tube.add(head)
  return (time:number,speed:number,fill:number)=>{
    mat.uniforms.time.value=time
    mat.uniforms.flow.value=(runoff?1:-1)*speed
    fluid.visible=head.visible=!runoff || fill>.002
    head.position.y=-.405*r+fill*r*.764
    fluid.position.y=head.position.y
    fluid.scale.x=fluid.scale.z=.57+.43*fill
  }
}

export function buildPipes(parent:T.Group){
  const root=group(parent,'Separated water mains')
  const clean=group(root,'Drinking water')
  const sewer=group(root,'Sanitary sewer')
  const drain=group(root,'Gully and collector')
  const inletX=2.62
  const pitch=6.7, wet=7.25
  build(clean,'Ductile iron water main', c=>{
    c.bend([[-60,.25,pitch],[51.091,.25,pitch],[51.091,.25,-1.4]],.435,water,'paint',1.18,24)
    for(const z of [4.237,1.943])c.rod([51.091,.25,z-.09],[51.091,.25,z+.09],.508,0x87a4b5,'steel',24)
    for(let x=-58;x<49.4;x+=4.85){
      c.flange(x,.25,pitch,.435,0x76a4c5,Math.abs(x)<14)
      c.box(x,-.743,pitch,.398,1.032,.536,0x586a7a,'steel')
      c.box(x,-1.226,pitch,.697,.098,.88,0x7b8991,'steel')
      c.box(x+.56,.25,pitch+.435,.16,.098,.029,0xc0daec,'light')
      c.box(x+.717,.25,pitch+.435,.169,.097,.029,0x4da6cf,'light')
    }
    for (const x of [-52,-11.57,14,40]) c.valve(x,.25,pitch,.43,0x225783,0xe86236)
    for(const x of [-45,-36,-18.64,17,32,47]){
      c.bend([[x,.25,pitch],[x,.25,3.5],[x,7.8,3.5],[x,7.8,-.58]],.146,0x2675aa)
      c.rod([x,.25,pitch],[x,.25,pitch-.62],.239,0x9aaebb,'steel')
    }
    c.bend([[-8.11,.25,pitch],[-8.11,.25,8.902],[-8.11,8.139,8.902],[-8.11,8.139,7.918],[-8.11,9.57,7.918]],.162,0x418ac3)
    for(const y of [1.027,3.86,5.15,7.414]) {
      c.rod([-8.11,y,8.902],[-8.11,y+.16,8.902],.206,0xacc6d4,'steel')
      c.box(-8.11,y+.081,8.662,.136,.087,.51,0x8c969d,'steel')
    }
    c.rod([-8.11,.25,7.03],[-8.11,.25,7.28],.213,0x38759c)
  })
  build(sewer,'Greywater downpipe',c=>{
    c.bend([[-7.38,9.51,8.06],[-7.38,8.226,8.06],[-7.38,8.226,9.052],[-7.38,-2.203,9.052],[-7.38,-2.203,wet],[-7.38,-3.083,wet],[-8.36,-3.083,wet]],.217,0x996545)
    for(const y of [-1.63,.35,2.63,5.243,7.391]){
      c.rod([-7.38,y,9.052],[-7.38,y+.13,9.052],.252,0xac9580,'steel')
    }
    c.ellipsoid(-8.27,-3.002,wet,.564,.552,.552,0x7e6252)
    for (const x of [-54,-30,-20]){
      c.bend([[x,-3.186,wet],[x,-3.186,3.65],[x,7.5,3.65]],.208,0x916345)
    }
  })
  const grey=barrel(sewer,-60,-8.31,-3.65,-3.081,wet,.591,false)
  const storm=barrel(drain,2.68,53,-3.417,-4.36,wet,.89,true)
  build(drain,'Catch basin and downshaft',c=>{
    c.box(inletX,7.98,6.469,1.614,1.595,1.566,0x445662,'wall')
    c.box(inletX,8.197,7.258,1.413,1.089,.034,0x0a2435,'black')
    for (const side of [-1,1]){
      c.box(inletX+side*.715,8.121,7.453,.129,1.194,.443,0x8095a7,'wall')
      c.rod([inletX+side*.49,7.025,8.948],[inletX+side*.49,-3.041,8.948],.074,0x90a6b0,'steel')
    }
    c.bend([[inletX,7.972,6.561],[inletX,7.972,8.685],[inletX,7.073,8.685]],.541,0x5c8193)
    c.bend([[inletX,-2.416,8.685],[inletX,-3.386,8.685],[inletX,-3.386,7.262]],.617,0x466479)
    c.ellipsoid(inletX,-3.41,wet,.914,.904,.907,0x49687e)
    for(let j=0;j<6;j++){
      const y=-2.35+j*1.858
      c.ring(inletX,y,8.685,.626,0xb4bbc6,'steel','y')
      c.ring(inletX,y-.148,8.685,.603,0x496271,'paint','y')
      c.box(inletX,y,8.116,1.419,.216,.184,0x486270,'steel')
      for(const s of [-1,1])c.rod([inletX+.416*s,y,9.04],[inletX+.416*s,y,9.278],.048,0xdbd0b9,'steel',6)
    }
  })
  const throat=new T.Mesh(new T.CylinderGeometry(.591,.591,10.007,32,1,true,.947,TAU-1.894),
    new T.MeshStandardMaterial({ color:0x5a7183,roughness:.35,metalness:.42,side:T.DoubleSide }))
  throat.position.set(inletX,2.283,8.685)
  drain.add(throat)
  const fallMat=new T.ShaderMaterial({
    uniforms:{ time:{value:0}, strength:{value:1} }, transparent:true, depthWrite:false,
    vertexShader:`
      varying vec2 uvF;
      void main(){
        uvF=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 uvF;
      uniform float time, strength;
      void main(){
        float t=uvF.y*11.+time*2.7;
        float rib=sin(uvF.x*232.+sin(t*2.)*.22);
        float white=smoothstep(.55,1., .48*sin(uvF.x*144.+t*.8)+.52*cos(t*5.+rib));
        gl_FragColor=vec4(mix(vec3(.03,.32,.48),vec3(.91,.99,1.),white),(.68+rib*.19+white*.11)*strength);
        #include <colorspace_fragment>
      }
    `,
  })
  const stream=new T.Mesh(new T.CylinderGeometry(.416,.351,10.23,22,1,true),fallMat)
  stream.position.copy(throat.position)
  drain.add(stream)
  const intake=trace(drain,'Falling rainwater',[[inletX,8.631,7.57],[inletX,8.62,9.36],[inletX,-3.421,9.36],[inletX,-3.421,8.19],[53,-4.36,8.19]],.116,0x7ce5ff,rainSteps,3.8)
  const supply=trace(clean,'Water to the spout',[[-60,.25,7.157],[-8.11,.25,7.157],[-8.11,.25,9.076],[-8.11,8.33,9.076],[-8.11,8.33,7.918],[-8.11,9.465,7.918]],.091,0x50ceff,tapSteps,3)
  const waste=trace(sewer,'Wastewater to treatment',[[-7.38,8.43,9.31],[-7.38,-3.04,9.31],[-7.38,-3.04,7.84],[-60,-3.641,7.84]],.091,0xffb183,['sewer','tap'],2)
  const ring=build(drain,'Sight glass',c=>{
    c.ring(0,0,0,.362,0x67e2ff,'light')
    for(let i=0;i<8;i++)c.rod([0,0,0],[Math.cos(TAU*i/8)*.31,Math.sin(TAU*i/8)*.31,.022],.055,0x8aa5b7,'steel',7)
    c.rod([0,0,-.06],[0,0,.08],.123,0xcfd6d8,'steel')
  },[5.47,-3.41,8.14])
  mark(clean,'tap');mark(sewer,'sewer');mark(drain,'inlet')
  sign(clean,[-9.716,.298,7.167],1.44,.36,'给水   WATER  →','#134e71','#caedff')
  sign(sewer,[-12.1,-3.41,7.902],2.3,.46,'←  污水    SEWER','#654430','#fff2d2')
  sign(drain,[7.624,-3.098,8.022],2.536,.485,'雨水   STORM   →','#245169','#daf6ff')
  // Integrate discharge over time. Multiplying total time by the latest
  // rate would make the flow jump in reverse as soon as rain eased.
  let last=0,volute=0
  return (t:number, stage:StepId, tap:number, flow:number, filling:number)=>{
    const dt=t-last
    last=t
    const moving=Math.min(1,Math.sqrt(flow)*1.26)
    if(dt<0)volute=0
    else volute+=Math.min(dt,.2)*moving
    fallMat.uniforms.time.value=volute
    fallMat.uniforms.strength.value=Math.min(1,flow*6)
    stream.scale.x=stream.scale.z=.26+.74*flow
    stream.visible=flow>.001
    ring.rotation.z=-volute*2.7
    grey(t,.67,.34+.2*tap)
    storm(volute,1,.33*moving+filling*.65)
    intake(volute,stage,Math.min(1,flow*5))
    supply(t,stage,stage==='tap'?tap:1)
    waste(t,stage,stage==='tap'?tap:1)
  }
}
