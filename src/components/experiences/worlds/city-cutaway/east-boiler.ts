import * as T from 'three'
import { build, group, glow, glowMap, PI, seeded, TAU, type Workshop, type XYZ } from './workshop'
import { smooth } from './model'
import { trace } from './flow'
import { amber, blue, chevrons, chute, cone, copper, enamel, ink, iron, ivory, ladder, loads,
  orange, Sheet, silver, yellow, zinc } from './east-tools'

const bayZ = -14.49
const yellowSteel = 0xe39b32

function bunker(c:Workshop,mobile:boolean) {
  // The near wall is sectioned to reveal the buffer between deliveries and
  // the steady feed to the furnace. The grab runs on two recessed rails.
  c.box(86.141,1.831,bayZ,15.773,.644,9.411,0x758187,'wall')
  c.box(86.154,5.628,-19.24,16.013,8.206,.407,0x475660,'wall')
  for(const x of [78.241,93.963]){
    c.box(x,4.619,bayZ,.438,6.291,9.825,0x84939b,'wall')
    c.box(x,7.823,bayZ,.643,.18,9.961,iron,'steel')
    c.box(x,4.588,-9.426,.494,6.343,.117,yellow)
  }
  c.box(86.113,2.521,-9.644,15.837,2.04,.318,0x8a9394,'wall')
  c.box(86.116,3.606,-9.638,16.093,.139,.552,iron,'steel')
  c.box(86.116,1.684,-9.434,15.776,.363,.245,0x52616b,'wall')
  c.box(86.116,3.691,-9.658,16.104,.045,.582,0xb9c6c5,'steel')
  // Alternating reference marks on the two uprights of the storage pit.
  for (const x of [78.241,93.963]) {
    c.box(x,5.602,-9.351,.299,3.91,.064,0x1d3646)
    for(let i=0;i<9;i++){
      c.box(x,3.922+i*.416,-9.311,i%2 ? .117 : .26,.064,.028,i%2?ivory:yellow)
    }
    c.box(x,1.887,-9.421,.697,.801,.328,0x5a6976,'wall')
  }
  chevrons(c,86.102,3.372,-9.455,15.067)
  for(let j=0;j<9;j++){
    c.box(79.164+j*1.735,2.217,-9.387,.153,1.391,.233,0x526977,'wall')
    c.box(79.164+j*1.735,8.024,-18.881,.251,3.144,.217,0x556e78,'steel')
  }
  const random = seeded(2736)
  if(mobile) loads(c,random,[86.121,2.476,bayZ],10,5,2,1.431,1.064,1.753,true)
  else loads(c,random,[86.121,2.435,bayZ],16,7,3,.913,.786,1.215,true)
  loads(c,random,[85.236,4.152,bayZ-.047],7,4,1,1.181,.757,1.356,true)
  for (const z of [-18.601,-10.572]) {
    c.box(88.235,17.273,z,21.021,.359,.485,iron,'steel')
    c.box(88.235,17.547,z,21.134,.137,.149,zinc,'steel')
    c.box(88.235,17.097,z,21.183,.078,.641,yellowSteel)
    for(const x of [78.511,93.865,98.032]){
      c.box(x,12.46,z,.316,9.528,.406,blue)
      c.box(x,7.914,z,.577,.473,.682,silver,'steel')
      c.rod([x,15.412,z],[x+1.303,17.094,z],.091,zinc,'steel')
    }
  }
  c.box(84.456,11.153,-18.228,7.618,.249,1.392,0x58636b,'steel')
  c.rail(80.689,88.169,11.233,-17.578,yellow)
  for (const x of [81.149,84.465,87.883]){
    c.rod([x,9.416,-19.038],[x,11.044,-17.659],.083,zinc,'steel')
    c.box(x,10.494,-19.046,.141,2.113,.172,iron)
  }
  ladder(c,78.915,7.846,17.347,-10.348)
}

function crane(parent:T.Group) {
  const bridge=build(parent,'Travelling hoist',c=>{
    for(const s of [-1,1]){
      c.box(s*.61,.448,0,.303,.806,9.261,yellowSteel)
      c.box(s*.61,.869,0,.463,.103,9.344,ivory,'steel')
      for(const end of [-1,1]){
        c.rod([s*.71,.158,end*3.833],[s*.71,.158,end*4.264],.236,iron,'steel')
        c.box(s*.692,.422,end*4.194,.452,.242,.65,orange)
      }
    }
    c.box(0,.275,0,2.318,1.006,2.166,blue)
    c.box(0,.138,1.12,2.07,.518,.153,ink)
    for(const s of [-1,1]){
      c.box(s*.627,.403,4.474,.296,.206,.121,0x352f23)
      c.box(s*.627,.436,4.552,.184,.091,.061,0xffad42,'light')
      c.box(s*.72,.187,4.29,.633,.122,.376,iron,'steel')
    }
    for (let i=0;i<7;i++)c.box(-.852+.284*i,.143,1.243,.135,.334,.087,zinc,'steel')
    c.rod([-.983,.776,0],[.965,.776,0],.414,iron,'steel',16)
    c.box(0,-.314,-.051,1.713,.109,1.81,0xebc76b,'light')
  })
  const suspension=build(parent,'Paired hoist ropes',c=>{
    for(const s of [-1,1]) for(const v of [-1,1]) {
      c.rod([s*.382,0,v*.127],[s*.382,1,v*.127],.042,0x9cacb0,'steel',6)
    }
  })
  const grab=build(parent,'Orange-peel grab',c=>{
    c.rod([0,.982,0],[0,1.144,0],.481,iron,'steel')
    c.rod([0,.358,0],[0,1.091,0],.29,yellow)
    c.rod([0,.097,0],[0,.375,0],.652,0xae5926)
    c.rod([0,.276,0],[0,.427,0],.707,yellow)
    for(const s of [-1,1]){
      c.rod([s*.417,.488,-.186],[s*.417,.488,.186],.145,iron,'steel')
    }
  })
  const claw=build(new T.Group(),'Grab tine',c=>{
    const leaf = new Sheet()
    const profile=[[.024,.158,.232],[.483,-.55,.352],[.426,-1.02,.391],[.046,-1.488,.254],[-.49,-1.841,.047]]
    const point=(u:number,v:number,dz:number):XYZ=>{
      const [x,y,w]=profile[Math.round(v*4)]
      return [x+.073*Math.sin(u*PI)+dz,y,(2*u-1)*w]
    }
    leaf.patch(4,4,(u,v)=>point(u,v,.0))
    leaf.patch(4,4,(u,v)=>point(u,v,-.082),true)
    for(const u of [0,1])leaf.patch(1,4,(s,t)=>point(u,t,-.082*s),u===0)
    leaf.add(c,0xdd8124)
    for(let i=0;i<4;i++)c.rod(point(.5,i/4,.012),point(.5,(i+1)/4,.012),.064,0xf8aa31,'paint',6)
    c.rod([0,0,-.243],[0,0,.243],.115,0x586773,'paint',8)
  })
  const fingers:T.Group[]=[]
  for(let i=0;i<6;i++){
    const hinge=group(grab,'Grab hinge')
    hinge.rotation.y = i*TAU/6
    const part=claw.clone()
    part.position.x=.476
    hinge.add(part)
    fingers.push(part)
  }
  const payload=build(parent,'One charge',c=>loads(c,seeded(394),[0,-.328,0],2,2,2,.552,.578,.539,true))
  return (t:number)=>{
    const s=(t+1.364)%10.72
    const hoist=smooth(1.749,3.48,s)-smooth(9.3,10.67,s)
    const travel=smooth(3.094,5.416,s)-smooth(7.081,9.443,s)
    const closed=smooth(.811,1.706,s)-smooth(5.633,6.192,s)
    const x=85.851+10.294*travel
    const y=6.101+8.053*hoist
    bridge.position.set(x,17.653,bayZ)
    suspension.position.set(x,y+1.023,bayZ)
    suspension.scale.y=17.56-y-1.023
    grab.position.set(x,y,bayZ)
    for(const finger of fingers) finger.rotation.z=.673*(1-closed)
    const drop=Math.max(0,s-5.83)
    payload.visible=s>=1.27 && s<6.964
    payload.position.set(x,y-1.021-4.905*drop*drop,bayZ)
  }
}

function grate(c:Workshop) {
  // Receiving hopper, inclined feed throat and stepped travelling grate.
  chute(c,96.582,bayZ,8.239,11.053,1.652,2.502,3.428,4.15,0xa26931,-.423)
  c.box(96.521,8.209,bayZ,1.639,.111,2.376,ink)
  c.box(96.185,11.045,bayZ+2.07,3.62,.186,.161,zinc,'steel')
  c.box(96.534,8.436,bayZ+1.365,1.948,.174,.16,0x783f26)
  for(const x of [95.589,97.49]){
    c.box(x,6.312,bayZ+1.357,.242,4.069,.248,0x445c6b,'steel')
    c.box(x,4.226,bayZ+1.618,.423,.266,1.121,0x536b78)
    c.box(x,2.849,bayZ+1.941,.206,2.651,.214,iron,'steel')
    c.box(x,1.666,bayZ+1.941,.431,.409,.471,0x697580,'wall')
    c.rod([x,8.552,bayZ+1.381],[x,8.552,bayZ+1.576],.103,silver,'steel',6)
  }
  c.box(97.546,7.342,bayZ,3.703,1.721,2.708,iron,'steel',-.68)
  for(const s of [-1,1]){
    c.box(97.446,7.342,bayZ+s*1.405,3.618,1.683,.169,yellowSteel,'paint',-.68)
    c.box(101.948,5.587,bayZ+s*2.323,7.38,.375,.257,0x846a58,'steel',-.192)
  }
  // Furnace piers, wind boxes below each grate section and the air header.
  c.box(102.083,1.652,bayZ,9.079,.384,5.873,0x727574,'wall')
  for(const x of [98.169,105.784]) for(const side of [-1,1]){
    const z=bayZ+side*2.169
    c.box(x,3.221,z,.376,3.052,.388,iron,'steel')
    c.box(x,2.081,z,.732,.621,.661,0x73838e,'wall')
    c.box(x,4.184,z,.578,.236,.586,zinc,'steel')
  }
  for(let i=0;i<3;i++){
    const x=99.32+1.852*i
    chute(c,x,bayZ,3.229,6.021-.346*i,.746,1.321,1.789,3.788,0x586878)
    c.rod([x,2.646,bayZ],[x,3.249,bayZ],.319,blue)
    c.box(x,3.239,bayZ+.963,.614,.24,.242,0x253c50)
  }
  c.bend([[96.517,3.143,bayZ],[96.517,2.648,bayZ],[103.216,2.648,bayZ]],.367,blue,'paint',.227)
  c.box(102.063,9.181,-17.156,8.594,10.664,.607,0x433b3c,'wall')
  for(let i=0;i<10;i++){
    const x=98.535+i*.73,y=6.292-i*.143
    c.box(x,y,bayZ,.797,.322,4.639,i%2?0x676769:0x4f5457,'steel')
    c.box(x+.331,y+.121,bayZ,.067,.076,4.567,0xff9e3d,'light')
    c.box(x,y-.326,bayZ+2.86,.565,.285,.22,0x844b28)
    c.box(x,y-.292,bayZ+2.984,.443,.057,.039,0xf08934,'light')
  }
  for(const x of [98.177,105.807]){
    c.box(x,9.493,bayZ,.492,10.614,5.26,0x70665e,'wall')
    c.box(x,9.434,bayZ+2.74,.353,10.865,.218,0xd7963c)
    const dx=x<102 ? .251 : -.251
    for (let k=0;k<15;k++) {
      const y=5.113+.601*k
      c.box(x+dx,y,bayZ,.062,.575,4.821,k<8?0x8e4930:0x655149,'wall')
      if(k<8)c.box(x+dx*1.151,y,bayZ,.046,.043,4.42,0xb4522a,'light')
    }
    for(let i=0;i<6;i++)c.box(x,5.943+i*1.523,bayZ+2.877,.509,.09,.116,silver,'steel')
  }
  c.box(102.015,14.475,bayZ,8.628,.385,5.698,iron,'steel')
  c.box(101.953,14.653,-11.564,3.831,1.012,.16,0x435969,'steel')
  c.box(102.015,14.256,-11.557,8.595,.09,.107,0x97adaf,'steel')
  for(const x of [98.171,105.811]){
    const front=bayZ+2.973
    c.box(x,9.798,front,.62,1.206,.137,0x414852,'steel')
    c.box(x,9.789,front+.08,.479,1.017,.078,0x6d4937)
    c.rod([x,9.874,front+.086],[x,9.874,front+.194],.181,zinc,'steel',12)
    c.rod([x,9.874,front+.198],[x,9.874,front+.228],.111,0xc76c23,'light',10)
    for(const h of [9.421,10.194]){
      c.box(x-.237,h,front+.085,.157,.129,.134,iron,'steel')
      c.box(x+.219,h,front+.127,.164,.083,.091,0xaba697,'steel')
    }
  }
  // A steam drum feeds tube banks; flue gas takes the separate blue duct.
  c.rod([98.663,15.411,bayZ],[105.811,15.411,bayZ],.701,zinc,'steel',24)
  for (const x of [98.811,100.861,103.618,105.662]){
    c.rod([x,15.411,bayZ],[x+.127,15.411,bayZ],.774,blue,'paint',22)
  }
  for(let j=0;j<11;j++){
    const x=98.886+j*.57
    c.bend([[x,15.553,bayZ-.314],[x,15.553,bayZ-1.855],[x,10.646,bayZ-1.855],
      [x,10.646,bayZ+1.577],[x,14.069,bayZ+1.577],[x,14.069,bayZ+.173]],.117,
      j%3===0?0xbd885f:0xd1a174,'paint',.329,8)
    c.rod([x,11.033,bayZ+1.649],[x,12.908,bayZ+1.649],.048,0xffb355,'light',6)
  }
  c.rod([98.67,14.143,bayZ+.013],[105.086,14.143,bayZ+.013],.262,0xaa7443,'steel',16)
  c.bend([[98.981,14.079,bayZ+.063],[98.679,14.079,bayZ+.063],[98.679,15.341,bayZ]],.19,copper)
  // Bottom ash drops into a collector; fly ash falls into different sealed bins.
  chute(c,105.283,bayZ,2.707,4.929,1.363,1.654,2.161,3.883,iron)
  c.box(105.965,2.291,bayZ,4.271,1.326,3.431,0x694d36)
  c.box(105.975,2.783,bayZ,4.456,.167,3.57,0xca8c49)
  c.box(105.963,1.646,bayZ,4.719,.284,3.856,0x394c5b,'steel')
  for(const x of [104.943,107.044]){
    c.box(x,1.861,bayZ+1.839,.673,.235,.097,0x1d2f3d)
    c.box(x,2.609,bayZ+1.878,.105,.404,.136,silver,'steel')
  }
  for(let j=0;j<7;j++)c.box(104.064+j*.629,2.21,bayZ+1.776,.086,.986,.119,0xb9915a)
  c.bend([[96.357,1.478,-13.346],[96.357,4.4,-13.346],[99.343,4.4,-13.346],[100.38,5.248,-13.346]],.327,enamel)
  c.rod([96.534,3.262,-14.656],[96.534,3.262,-12.635],.823,zinc,'steel')
  c.rod([96.534,3.262,-12.614],[96.534,3.262,-12.438],.523,ink)
  c.box(101.651,16.5,-17.339,8.865,.217,.97,0x7e8c96,'steel')
  c.rail(97.316,105.946,16.597,-16.923)
}

/** The grate feeds a field of rising, tapered volumes. They are advected
 * from a sloped bed and recycled only after their opacity has fallen. */
function fire(parent:T.Group,mobile:boolean) {
  const n=mobile?63:106, random=seeded(5051)
  const cones=new T.CylinderGeometry(.063,.575,1,mobile?6:8,mobile?5:8,true)
  const seed=new Float32Array(n*4)
  // Render the far side of the glowing flame bed first.
  for(let i=0;i<n;i++)seed.set([random(),(i+random())/n,random(),random()],4*i)
  cones.setAttribute('parameters0',new T.InstancedBufferAttribute(seed,4))
  const time={value:0}
  const mat=new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 parameters0;
      uniform float time;
      varying vec4 state;
      varying vec2 noiseCoord;
      void main(){
        vec4 p = parameters0;
        float t = fract(time*(.59+.62*p.z)+p.w);
        float h = position.y+.5;
        float x = p.x*6.33 - 3.16;
        float base = -.195*x;
        float span = .61+.81*p.z;
        float heat = (1.29+2.81*p.w)*(1.-smoothstep(.61,1.,t));
        float drift = .317*sin(15.*p.x+time*6.13+6.*h+t*3.)+.141*sin(9.*t+14.*p.y+time*4.8+h*9.);
        float breadth=span*(1.+.25*cos(h*14.-10.*time-21.*p.w));
        vec3 q=vec3(x+position.x*breadth+drift*h,base+h*heat+t*t*.92,position.z*breadth+3.62*(p.y-.5));
        state=vec4(h,t,p.z,abs((normalMatrix*normal).z));
        noiseCoord=vec2(6.*q.x,3.*q.y-5.*time)+vec2(p.y,p.z)*17.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`
      varying vec4 state;
      varying vec2 noiseCoord;
      float rand2(vec2 q){
        vec3 p=fract(q.xyx*vec3(.109,.217,.081));
        p+=dot(p,p.zyx+12.73);
        return fract((p.x+p.z)*p.y);
      }
      float flicker(vec2 st){
        vec2 p=floor(st),u=fract(st);
        u=u*u*(3.-2.*u);
        return mix(mix(rand2(p),rand2(p+vec2(1.,0.)),u.x),
          mix(rand2(p+vec2(0.,1.)),rand2(p+1.),u.x),u.y);
      }
      void main() {
        float dust=flicker(noiseCoord);
        float h=clamp(state.x+(dust-.43)*.308,0.,1.);
        float a=smoothstep(.0,.15,state.y)*(1.-smoothstep(.63,.99,state.y));
        a*=(1.-smoothstep(.16,.92,h))*(.26+.64*state.w)*(.48+.45*dust);
        vec3 coal=vec3(.677,.026,.001);
        vec3 hot=vec3(1.,.369+.237*state.z,.044);
        vec3 c=mix(coal,hot,smoothstep(.0,.123,h));
        c=mix(c,vec3(1.,.073,.004),smoothstep(.11,.49,h));
        c=mix(c,vec3(.572,.013,.001),smoothstep(.49,.83,h));
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,
  })
  const flames = new T.InstancedMesh(cones,mat,n)
  flames.name='Moving grate combustion chamber'
  flames.position.set(102.043,5.919,bayZ)
  const unit=new T.Matrix4()
  for(let i=0;i<n;i++)flames.setMatrixAt(i,unit)
  flames.boundingSphere = new T.Sphere(new T.Vector3(0,1.7,0),6)
  parent.add(flames)
  const glowTexture=glowMap()
  for (const dx of [-1.72,1.725]) glow(parent,glowTexture,[101.926+dx,7.21,-11.965],8.6,7.4,0xff6e22,.33)
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    color:0xffb036,toneMapped:false,
  }),mobile?21:47)
  sparks.name='Rising embers'
  sparks.position.copy(flames.position)
  sparks.boundingSphere=new T.Sphere(new T.Vector3(0,2,0),6)
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(sparks)
  return (t:number)=>{
    time.value=t
    for(let i=0;i<sparks.count;i++){
      const j=i*4, u=(t*(.521+.46*seed[j])+seed[j+1])%1
      const x=(seed[j+2]-.5)*6.12+u*.311*Math.sin(t*5.266+i)
      const r=(.022+.022*seed[j+3])*Math.sin(PI*u)
      unit.makeScale(r,r*2.41,r).setPosition(x,.422-.17*x+u*3.741,(seed[j+3]-.5)*3.87)
      sparks.setMatrixAt(i,unit)
    }
    sparks.instanceMatrix.needsUpdate=true
  }
}


const gasPath:XYZ[] = [
  [105.918,13.693,bayZ],[110.291,13.693,bayZ],[110.291,8.381,bayZ],
  [114.912,8.381,bayZ],[114.912,11.327,bayZ],[119.301,11.327,bayZ],
  [119.301,5.089,bayZ],[122.819,5.089,bayZ],[122.819,22.596,bayZ],
]
function cleanup(c:Workshop) {
  const z=bayZ
  c.bend(gasPath,.433,0x548296,'paint',.9,16)
  for(const x of [106.633,108.244,109.297]) c.flange(x,13.693,z,.436,0x6d8d9d)
  // Neutralisation reactor before the particulate filter.
  c.rod([110.288,6.545,z],[110.288,12.215,z],1.455,0x437c8b,'paint',24)
  cone(c,110.288,z,12.214,12.972,1.455,.529,0x79909a,'steel')
  cone(c,110.288,z,4.143,6.545,.321,1.455,0x72909f,'steel')
  for(const h of [6.52,7.053,11.743,12.176])c.rod([110.288,h,z],[110.288,h+.102,z],1.518,ivory,'steel',24)
  c.rod([110.288,2.155,z],[110.288,4.151,z],.308,iron,'steel')
  for(const x of [109.38,111.174]) {
    for(const s of [-1,1]){
      c.box(x,4.028,z+s*1.06,.163,5.222,.168,iron)
      c.box(x,1.661,z+s*1.06,.526,.42,.523,0x697d85,'wall')
      c.box(x,1.912,z+s*1.06,.413,.127,.402,zinc,'steel')
    }
  }
  ladder(c,110.323,2.084,12.865,z+1.799)
  // Cutaway baghouse, with filter sleeves hung from a clean-air plenum.
  c.box(115.151,8.709,z-1.556,4.107,4.738,.216,ink)
  for(const x of [113.148,117.153]){
    c.box(x,8.691,z,.157,4.699,3.219,blue)
    for(const side of [-1,1]) c.box(x,3.959,z+side*1.398,.113,5.028,.21,iron)
  }
  c.box(115.087,11.185,z,4.456,.784,3.465,0x6b96a1)
  c.box(115.108,6.379,z,4.344,.264,3.241,0x7b909f,'steel')
  for(let i=0;i<7;i++){
    const x=113.501+i*.536
    for(const offset of [-.872,.088,1.041]) {
      c.rod([x,6.909,z+offset],[x,10.816,z+offset],.192,0xc7bea5,'wall',10)
      c.rod([x,6.864,z+offset],[x,7.028,z+offset],.203,iron,'steel',10)
      c.rod([x,10.474,z+offset],[x,10.66,z+offset],.206,silver,'steel',10)
    }
    c.box(x,11.047,z+1.76,.294,.083,.061,0x8dffff,'light')
  }
  for(const x of [114.115,116.15]){
    chute(c,x,z,4.367,6.292,.452,.758,1.976,3.128,0x658997)
    c.rod([x,3.326,z],[x,4.467,z],.232,iron,'steel')
    c.box(x,2.418,z,1.762,1.765,2.716,0x426b91)
    c.box(x,3.312,z,1.866,.158,2.814,zinc,'steel')
    c.box(x,2.696,z+1.383,1.532,.223,.078,0xb8dabd)
    c.box(x,1.588,z,1.811,.207,2.818,0x32414d,'steel')
    for(const dx of [-.563,.563]){
      c.box(x+dx,3.169,z+1.431,.152,.402,.112,0x9eb5bc,'steel')
      c.box(x+dx,1.875,z+1.388,.332,.193,.091,ink)
    }
  }
  // Induced-draft fan, separate sampling platform and monitored stack.
  c.rod([119.38,5.091,z-1.261],[119.38,5.091,z+1.126],1.264,enamel)
  c.rod([119.38,5.091,z+1.088],[119.38,5.091,z+1.209],1.09,ink,'steel')
  c.box(119.38,2.716,z,1.795,2.715,2.347,iron,'wall')
  const x=122.819
  // Keep the clean flue path visible inside the chimney. The near wall is
  // sectioned below the sampling platform. Show the insulated lining and
  // both cut edges instead of painting a second flow on the outside.
  const radius=(y:number)=>1.401-(1.401-.837)*(y-1.46)/(22.686-1.46)
  const section=new Sheet(), lining=new Sheet()
  const sleeve=(u:number,v:number,d:number):XYZ=>{
    const angle=.1+u*(TAU-1.113), h=3.255+v*12.289
    return [x+Math.sin(angle)*(radius(h)-d),h,z+Math.cos(angle)*(radius(h)-d)]
  }
  section.patch(24,1,(u,v)=>sleeve(u,v,0))
  lining.patch(24,1,(u,v)=>sleeve(u,v,.178),true)
  for(const u of [0,1]) section.patch(1,1,(d,v)=>sleeve(u,v,d*.178),u===0)
  section.add(c,0xd3d8cd)
  lining.add(c,0x354955,'wall')
  cone(c,x,z,15.54,22.686,radius(15.54),.837,0xd3d8cd)
  c.rod([x,1.447,z],[x,3.309,z],1.526,iron,'wall')
  for(const y of [18.274,20.132,21.974]) {
    cone(c,x,z,y,y+.718,radius(y)+.022,radius(y+.718)+.022,0xc25e38)
  }
  c.rod([x,22.662,z],[x,22.792,z],.904,zinc,'steel')
  c.rod([x,22.781,z],[x,22.811,z],.744,ink,'black')
  c.rod([x,15.51,z],[x,15.68,z],1.781,iron,'steel')
  for(let i=0;i<15;i++) {
    const a=i*TAU/15, b=(i+1)*TAU/15
    const at=(t:number,y:number):XYZ=>[x+1.666*Math.cos(t),y,z+1.666*Math.sin(t)]
    c.rod(at(a,15.611),at(a,16.641),.045,yellow)
    c.rod(at(a,16.641),at(b,16.641),.048,yellow)
  }
  c.box(x,16.179,z+1.119,.626,.857,.403,blue)
  c.box(x,16.392,z+1.325,.322,.116,.051,0x77ffbe,'light')
  ladder(c,x+1.076,1.595,15.546,z+1.376)
  c.box(113.897,11.743,z-1.497,8.065,.2,1.343,zinc,'steel')
  c.rail(109.772,117.82,11.8,z-.919)
  c.rod([113.172,1.963,z+1.401],[117.137,5.974,z+1.401],.057,iron,'steel',6)
  c.rod([117.172,1.963,z+1.401],[113.137,5.974,z+1.401],.057,iron,'steel',6)
  c.box(119.38,1.694,z,2.503,.427,2.746,0x647883,'wall')
  c.box(119.38,3.81,z,2.151,.146,2.427,0x7b909c,'steel')
}

export function buildBoiler(parent:T.Group,mobile:boolean) {
  const structure=group(parent,'Moving-grate waste and energy recovery hall')
  build(structure,'Refuse storage pit, boiler and flue treatment',c=>{
    bunker(c,mobile)
    grate(c)
    cleanup(c)
  })
  const charge=crane(structure)
  const flames=fire(structure,mobile)
  const impeller=build(structure,'Draught fan impeller',c=>{
    for(let i=0;i<10;i++){
      const a = TAU*i/10
      c.box(.61*Math.cos(a),.61*Math.sin(a),0,.671,.176,.125,0x9ab7c2,'steel',a+.37)
    }
    c.rod([0,0,-.133],[0,0,.141],.314,silver,'steel')
  },[119.38,5.091,bayZ+1.288])
  const exhaust=trace(structure,'Gas to neutraliser, filter and stack',gasPath,.466,0x88dcff,['furnace'],4.1)
  return (t:number,on:boolean)=>{
    charge(t)
    flames(t)
    impeller.rotation.z = -1.52*t
    exhaust(t,on?'furnace':'generator',.87)
  }
}
