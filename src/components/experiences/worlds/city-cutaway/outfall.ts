import * as T from 'three'
import { build, group, sign, PI, TAU, seeded, type Workshop, type XYZ } from './workshop'
import { mark, trace } from './flow'
import { waterSheet, discharge } from './discharge'
import { clamp, mix, smooth } from './model'
import type { StepId } from './story'

const teal=0x2f838e, iron=0x7894a3, sand=0xcdac77, grey=0x626f76
function manifold(c:Workshop) {
  // Parallel discharge line, raised above the river at the top of the cycle.
  for(const z of [3.32,5.77]) {
    const x=z>5?55.91:57.35
    c.rod([x,-5.74,z],[x,-4.555,z],.728,teal,'paint',28)
    c.rod([x,-5.82,z],[x,-5.612,z],.86,iron,'steel')
    c.rod([x,-4.688,z],[x,-4.494,z],.837,iron,'steel')
    c.rod([x,-4.458,z],[x,1.826,z],.113,0x9fa6a7,'steel')
    c.bend([[x,-4.956,z],[x+.907,-4.956,z],[x+.907,-.61,z],[62.175,-.61,z],[62.175,-1.268,z]],.398,0x45838f,'paint',.938,24)
    c.rod([x,-1.69,z],[x,1.376,z],.297,0x598891,'steel')
    c.rod([x,1.076,z],[x,1.284,z],.795,iron,'steel')
    c.rod([x,1.215,z],[x,2.872,z],.629,teal,'paint')
    for(let i=0;i<20;i++) {
      const theta=i/20*TAU
      c.rod([x+.639*Math.sin(theta),1.455,z+.639*Math.cos(theta)],[x+.639*Math.sin(theta),2.713,z+.639*Math.cos(theta)],.039,0x76acaf,'paint',6)
    }
    c.rod([x,2.786,z],[x,2.976,z],.7,0x587380,'steel')
    c.rod([x,2.986,z],[x,3.05,z],.461,0x152f3e,'black',20)
    c.box(x-1.34,1.86,z,.886,1.397,.446,0xd2d4bc)
    c.box(x-1.34,2.17,z+.239,.588,.352,.042,0x152532,'black')
    c.valve(60.12,-.61,z,.392,0x437e89)
    c.rod([62.175,-1.135,z],[62.175,-1.34,z],.441,iron,'steel')
  }
  c.box(56.544,1.018,4.161,7.012,.319,7.452,0x8d9591,'wall')
  c.box(56.56,3.71,4.1,7.31,.232,7.567,0x6c8e97,'steel')
  c.box(56.56,3.525,7.774,6.94,.082,.085,0xffedc1,'light')
  for(const x of [53.34,59.78])for(const z of [1.1,7.61]) c.box(x,2.104,z,.149,3.42,.167,iron,'steel')
  c.rail(53.34,59.65,1.16,7.767)
}

// A branch leaves the same feeder as the lamp. Each pump has a drive
// cabinet, a watertight roof entry and a short flexible lead to the motor.
const feeders: XYZ[][]=[[55.91,5.77],[57.35,3.32]].map(([x,z]):XYZ[]=>[
  [x-2.035,5.38,6.746],[x-2.035,5.38,z+.377],
  [x-2.035,1.752,z+.377],[x-1.295,1.752,z+.377],
  [x-.927,1.752,z+.511],[x-.296,1.752,z+.511],
])
function drives(c:Workshop){
  for(const path of feeders) {
    const [left,,front]=path[1]
    c.bend(path,.071,0xd59844,'paint',.172,9)
    c.box(left,5.36,6.458,.553,.547,1.09,0x596e7e,'steel')
    c.box(left,5.361,7.041,.392,.266,.063,0x192839,'black')
    for(let i=0;i<3;i++)c.box(left+(i-1)*.105,5.36,7.078,.063,.088,.028,0xffbf5a,'light')
    for(const y of [2.137,3.081,3.876,4.699]) c.rod([left,y,front],[left,y+.092,front],.108,0x848d94,'steel')
    c.rod([left,3.814,front],[left,3.889,front],.186,0x374651,'black')
    const cx=left+.695
    c.box(cx,1.82,front-.129,.766,1.152,.03,0xbbbdb0)
    c.box(cx,2.166,front-.091,.601,.357,.05,0x152532,'black')
    for(let i=0;i<4;i++)c.box(cx,1.334+i*.055,front-.091,.526,.023,.052,0x40505a,'black')
    c.box(cx+.295,1.924,front-.061,.052,.19,.054,0xa3acad,'steel')
    c.box(left+1.368,1.787,front+.082,.32,.414,.237,0x457880)
  }
}

export function buildOutfall(parent:T.Group) {
  const dock=group(parent,'Tidal river and lift station')
  const rand=seeded(137)
  build(dock,'Stone embankments',c=>{
    for(const s of [-1,1]) {
      const x=68+s*7.719
      c.box(x,-7.733,-12,.56,16.33,54,0x3d5660,'wall')
      for(let i=-38;i<15;i+=3.447) {
        c.box(x-s*.322,-6,i,.247,11.7,.61,0x536873,'wall')
        c.box(x-s*.395,-.227,i,.13,.282,.435,0xffb856,'paint')
        c.box(x,.574,i,.835,.266,3.384,0x878b89,'wall')
        c.box(x,.927,i,.105,.715,.111,iron,'steel')
      }
      c.rod([x,1.321,-39],[x,1.321,15],.065,sand)
    }
    c.box(68,-15.648,-12,16,.717,54,0x273741,'black')
    c.box(68,-10.924,14.648,16,9.329,.427,0x334b5c,'wall')
    c.box(68,-6.219,14.648,16,.117,.501,0x728487,'wall')
    for(let i=0;i<42;i++)c.ellipsoid(74.727+rand()*.591,-4.68,-37+rand()*47,.56+rand(),.88+rand(),.75+rand(),0x45535b,'wall')
    // Gravity outlet and its hinged flap.
    c.rod([58.083,-4.396,8.396],[61.961,-4.396,8.396],1.031,0x758996,'paint',36)
    c.rod([61.936,-4.396,8.396],[61.977,-4.396,8.396],.923,0x0f3646,'black',36)
    c.flange(61.83,-4.396,8.396,1.07,0x608393,true)
    c.rod([62.056,-3.273,7.235],[62.056,-3.273,9.56],.122,0xf3ad47,'steel')
    c.box(56.42,-5.23,3.44,7.486,4.029,.66,0x1a2a34,'wall')
    c.box(56.429,-6.715,6.457,7.58,.32,6.638,grey,'wall')
    for(const x of [52.725,59.689])c.box(x,-3.201,5.61,.28,7.01,4.8,0x677382,'wall')
    c.box(56.319,-6.328,9.38,7.43,.749,.26,0x374854,'wall')
    for(let i=0;i<13;i++)c.box(59.682,-6.149+i*.417,9.578,i%2?.164:.333,.094,.073,0xf9dd96,'light')
    // Power cables span the river in a separate utility bridge.
    c.box(68,4.918,6.374,16.07,.344,2.76,0x53666d,'steel')
    for(const z of [5.162,7.622]) {
      c.box(68,5.917,z,16.23,.137,.128,0xabb2ad,'steel')
      for(let j=0;j<8;j++){
        c.box(61+j*2,5.434,z,2.16,.123,.118,0x849aa8,'steel',j%2?.46:-.46)
      }
    }
    for(let i=0;i<3;i++)c.rod([60,5.38,6.06+i*.34],[76,5.38,6.06+i*.34],.139,0xb7883d)
    manifold(c)
    drives(c)
  })
  const flap=build(dock,'Non-return flap',c=>{
    c.rod([.071,-1.125,0],[.267,-1.125,0],1.033,teal,'paint',36)
    c.box(.264,-1.12,0,.079,1.816,.15,iron,'steel')
    c.box(.264,-1.12,0,.079,.157,1.811,iron,'steel')
    for(const z of [-.47,.47])c.box(.17,-.48,z,.135,1.02,.115,iron,'steel')
  },[62.06,-3.27,8.396])
  const water=waterSheet(15.092,53.658)
  water.position.set(68,-5.29,-12)
  dock.add(water)
  const face=new T.Mesh(new T.PlaneGeometry(15.132,1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 tex;
      void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 tex;
      void main(){
        vec3 c=mix(vec3(.003,.04,.074),vec3(.021,.186,.225),tex.y);
        gl_FragColor=vec4(c+vec3(.155,.489,.51)*smoothstep(.984,.998,tex.y),.903-tex.y*.458);
        #include <colorspace_fragment>
      }
    `,
  }))
  face.position.set(68,-5.5,14.76)
  dock.add(face)
  const well=waterSheet(6.832,5.725,false)
  well.position.set(56.344,-5.14,6.44)
  dock.add(well)
  const side=new T.Mesh(new T.BoxGeometry(6.809,1,5.63),new T.MeshStandardMaterial({
    color:0x1e96a9,roughness:.22,transparent:true,opacity:.438,depthWrite:false,
  }))
  dock.add(side)
  build(dock,'Pump housing sight port',c=>{
    c.ring(55.913,-4.915,6.51,.686,0xb9c6c8,'steel')
    c.ring(55.913,-4.915,6.528,.613,0x364d5d,'paint')
    for(let i=0;i<10;i++){
      const a=i*TAU/10
      const x=55.913+Math.cos(a)*.69,y=-4.915+Math.sin(a)*.69
      c.rod([x,y,6.538],[x,y,6.593],.042,0xd6be85,'steel',6)
    }
  })
  const rotor=build(dock,'Pump impeller',c=>{
    for(let i=0;i<9;i++){
      const a=i/9*TAU
      c.box(.394*Math.cos(a),.394*Math.sin(a),0,.65,.162,.095,0xeab675,'steel',a+.47)
    }
    c.rod([0,0,0],[0,0,.143],.2,0x8dc1ca,'steel')
  },[55.913,-4.915,6.587])
  const jets=discharge(dock)
  let last=0,turn=0
  const led=build(dock,'Pump running',c=>{
    for(const [x,z] of [[55.91,5.77],[57.35,3.32]]) {
      c.rod([x-1.34,2.16,z+.315],[x-1.34,2.16,z+.368],.11,0x85ffae,'light')
      c.ring(x,2.775,z,.64,0x5cffba,'light','y')
    }
  })
  const power=feeders.map(path=>trace(dock,'Pump power',path,.106,0xffc54c,['storm','tide','outfall'],5.6))
  const bridge=trace(dock,'Grid bridge',[[76,5.38,6.8],[60,5.38,6.8]],.15,0xffba42,['lamp','generator','furnace'],7.7)
  const flow=trace(dock,'Powered lift',[[55.913,-5.365,6.26],[56.98,-5.365,6.26],[56.98,-.61,6.26],[62.21,-.61,6.26],[62.21,-1.365,6.26]],.116,0x87faff,['outfall','tide','storm'],4.7)
  sign(dock,[56.61,3.903,7.961],5.7,.81,'潮湾泵站    PUMP  02','#235269','#ece9d0')
  mark(dock,'outfall')
  return (t:number,stage:StepId,tide:number,pump:number,fill:number,gravity:number)=>{
    const y=mix(-5.332,-2.614,tide)
    water.position.y=y
    face.scale.y=y+6.37;face.position.y=(y-6.37)/2
    const high=clamp(fill)
    const h=1.15+high*5.507
    well.position.y=-6.535+h
    side.position.set(56.344,-6.535+h*.5,6.44);side.scale.y=h
    water.material.uniforms.time.value=well.material.uniforms.time.value=t
    const falling=gravity*(1-smooth(-5.17,-4.61,y))
    well.material.uniforms.power.value.set(.551*high+pump*.44,pump*.64)
    water.material.uniforms.power.value.set(pump,falling)
    flap.rotation.z=1.26*clamp(falling)
    jets(t,y,pump,falling)
    turn=t<last?0:(turn+Math.min(.2,t-last)*pump*5.447)%TAU
    rotor.rotation.z=-turn
    last=t
    led.visible=pump>.1
    bridge(t,stage)
    for(const feed of power)feed(t,stage,pump)
    flow(t,stage,pump)
  }
}
