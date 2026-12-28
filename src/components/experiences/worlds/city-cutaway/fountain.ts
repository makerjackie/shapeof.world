import * as T from 'three'
import { build, group, seeded, TAU, texture } from './workshop'
import { ripples } from './ripples'

function stainless(parent:T.Group) {
  const shape=[
    [.211,.878],[.319,.913],[.406,.938],[.431,.954],[.442,.982],[.441,1.007],
    [.432,1.019],[.41,1.025],[.386,1.023],[.369,1.017],[.355,.995],
    [.336,.974],[.309,.967],[.236,.949],[.137,.931],[.091,.926],[.075,.921],[.068,.915],
  ].map(([x,y])=>new T.Vector2(x,y))
  const mat=new T.MeshStandardMaterial({ color:0xc1d4e3, metalness:.91, roughness:.253, envMapIntensity:1.03,side:T.DoubleSide })
  const bowl=new T.Mesh(new T.LatheGeometry(shape,92),mat)
  bowl.name='Rolled rim and sloped drain pan'
  parent.add(bowl)
  const plaque=texture(384,248,c=>{
    c.fillStyle='#e9ddbb';c.fillRect(0,0,384,248)
    c.fillStyle='#123a49';c.fillRect(6,6,372,236)
    c.fillStyle='#c2eced'
    c.beginPath()
    c.moveTo(192,23);c.bezierCurveTo(185,40,155,69,155,90)
    c.bezierCurveTo(155,140,229,140,229,90);c.bezierCurveTo(229,69,199,40,192,23)
    c.fill()
    c.fillStyle='#f6f3db'
    c.font='600 49px sans-serif';c.textAlign='center'
    c.fillText('饮  水  台',192,181)
    c.font='600 26px sans-serif';c.fillText('DRINKING  WATER',192,221)
  })
  const enamel=new T.Mesh(new T.PlaneGeometry(.234,.152),new T.MeshBasicMaterial({map:plaque,toneMapped:false}))
  enamel.position.set(.118,.644,.253)
  enamel.rotation.y=.438
  parent.add(enamel)
  const shadow=new T.Mesh(new T.PlaneGeometry(1.63,1.51),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:texture(160,160,c=>{
      const g=c.createRadialGradient(80,80,1,80,80,79)
      g.addColorStop(0,'rgba(30,26,20,0.62)')
      g.addColorStop(.536,'rgba(30,26,20,0.5)')
      g.addColorStop(.647,'rgba(30,26,20,0.2)')
      g.addColorStop(1,'rgba(30,26,20,0)')
      c.fillStyle=g;c.fillRect(0,0,160,160)
    }),
  }))
  shadow.position.set(-.042,.003,-.03)
  shadow.rotation.x=-Math.PI/2
  parent.add(shadow)
  return shape
}

/** A contracting aerated stream. Residual spray leaves the basin on short
 * ballistic arcs, with the clock shared by the handle and spout. */
function spout(parent:T.Group,shape:T.Vector2[]) {
  const values={clock:{value:0},open:{value:0}}
  const jet=new T.Mesh(new T.CylinderGeometry(.015,.009,.351,18,37,true),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:values,
    vertexShader:`
      uniform float clock,open;
      varying vec2 st;
      varying vec3 eye, n;
      void main(){
        st=uv;
        vec3 p=position;
        float d=1.-uv.y;
        float k=sin(d*44.-clock*21.)*.0052+cos(d*61.+clock*37.)*.0038;
        p.xz*=sqrt(open)*(.93+9.*k);
        p.z+=.003*sin(d*22.-clock*18.)*d;
        p.y=.1755-.351*d*min(1.,open*2.2);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        eye=-mv.xyz;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      uniform float clock;
      varying vec2 st;
      varying vec3 eye, n;
      ${ripples}
      void main(){
        float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),.8);
        float thread=capillary(st*vec2(13.,7.)+vec2(0.,clock*5.),clock*.53);
        float gas=wetNoise(st*vec2(27.,73.)+vec2(0.,clock*21.2));
        float f=smoothstep(.42,.83,thread*.55+.31*gas+rim*.4);
        vec3 water=mix(vec3(.071,.26,.332),vec3(.879,.982,1.),.13+.87*f);
        gl_FragColor=vec4(water,.53+.43*f);
        #include <colorspace_fragment>
      }
    `,
  }))
  jet.name='Aerated water'
  jet.position.set(-.007,1.091,-.08)
  const film=new T.Mesh(new T.LatheGeometry(shape.slice(11),68),new T.ShaderMaterial({
    uniforms:values,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      varying vec2 plane;
      void main(){
        plane=position.xz;
        vec3 p=position;
        p.y+=.0025;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      uniform float clock,open;
      varying vec2 plane;
      ${ripples}
      void main(){
        float t=clock*1.8;
        float d=length(plane+vec2(.007,.08));
        float a=wetNoise(plane*57.+t);
        float r=sin(d*166.-t*11.+a*2.4);
        float spark=pow(.5+.5*r,6.);
        float foam=1.-smoothstep(.0,.063,d);
        vec3 color=mix(vec3(.039,.205,.319),vec3(.78,.949,1.),.23+spark*.45+foam*.45);
        float wet=(1.-smoothstep(.045,.308,d))*(.38+.33*spark+foam*.47)*open;
        gl_FragColor=vec4(color,wet);
        #include <colorspace_fragment>
      }
    `,
  }))
  const random=seeded(35452)
  const g=new T.BufferGeometry(), seeds=[]
  for(let i=0;i<157;i++)seeds.push(random(),random(),random())
  g.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.97,-.08),.23)
  const spray=new T.Points(g,new T.ShaderMaterial({
    uniforms:values,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,open;
      varying float opacity;
      void main(){
        float v=.37+.822*position.y;
        float life=fract(position.x+clock*4.905/v);
        float a=position.z*6.283185;
        float age=life*v/4.905;
        vec3 p=vec3(-.007,.927,-.08)+vec3(.68*cos(a),v-4.905*age,.68*sin(a))*age;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        opacity=open*(1.-life*life);
        gl_PointSize=clamp((3.+7.*position.y)/max(.1,-mv.z),.7,4.);
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.63,.861,.932,opacity*(1.-smoothstep(.13,.5,length(gl_PointCoord-.5))));
        #include <colorspace_fragment>
      }
    `,
  }))
  parent.add(jet,film,spray)
  return(t:number,open:number)=>{
    jet.visible=open>.012
    film.visible=spray.visible=open>.41
    values.clock.value=t
    values.open.value=open
  }
}

export function fountain(parent:T.Group) {
  const tap = group(parent,'Street fountain',[-7.65,.153,8.02])
  build(tap,'Basin and spout',c=>{
    c.rod([0,0,0],[0,.018,0],.423,0x243740,'black',48)
    c.rod([0,.015,0],[0,.069,0],.415,0x526677,'steel',48)
    c.rod([0,.059,0],[0,.11,0],.322,0x345563,'paint',44)
    c.rod([0,.107,0],[0,.14,0],.296,0x8b999e,'steel',48)
    c.rod([0,.111,0],[0,.89,0],.26,0x216578,'paint',40)
    for(let i=0;i<8;i++){
      const a=i*TAU/8, x=.369*Math.cos(a),z=.369*Math.sin(a)
      c.rod([x,.067,z],[x,.079,z],.02,0xccd3ca,'steel',6)
    }
    for(let i=0;i<30;i++) {
      const a=TAU*i/30
      c.rod([.26*Math.sin(a),.16,.26*Math.cos(a)],[.26*Math.sin(a),.84,.26*Math.cos(a)],.014,0x40879d,'steel',6)
    }
    c.rod([0,.849,0],[0,.877,0],.28,0x96bfbd,'steel',44)
    c.rod([0,.875,0],[0,.914,0],.294,0x526677,'paint',44)
    c.rod([0,.915,0],[0,.923,0],.078,0x445158,'steel',36)
    c.rod([0,.915,0],[0,.925,0],.064,0xb7c2c3,'steel',36)
    for(let i=0;i<12;i++){
      const a=i*TAU/12, x=.048*Math.cos(a), z=.048*Math.sin(a)
      c.rod([x,.925,z],[x,.927,z],.0076,0x192d39,'black',9)
    }
    c.rod([0,.923,0],[0,.928,0],.013,0x1a303b,'black')
    c.bend([[-.305,.982,-.08],[-.305,1.414,-.08],[-.007,1.414,-.08],[-.007,1.295,-.08]],.037,0xe4f1ff,'steel',.13,16)
    c.rod([-.007,1.307,-.08],[-.007,1.268,-.08],.045,0x768b97,'steel')
    for(let i=0;i<3;i++)c.rod([-.007,1.275+i*.009,-.08],[-.007,1.278+i*.009,-.08],.046,0xcdd4d1,'steel',24)
    c.rod([-.007,1.268,-.08],[-.007,1.265,-.08],.038,0x273442,'black',24)
    c.rod([-.32,1.116,-.08],[-.32,1.116,.01],.053,0x8ba9bb,'steel')
    c.rod([-.32,1.116,.01],[-.32,1.116,.023],.039,0x1fb1d8)
    c.rod([-.305,.956,-.08],[-.305,1.037,-.08],.069,0xd6e6f1,'steel')
  })
  const handle=build(tap,'Tap handle',c=>c.rod([0,0,0],[.126,0,0],.023,0xdbe6ec,'steel'),[-.32,1.116,.012])
  const pour=spout(tap,stainless(tap))
  return (t:number,open:number)=>{
    handle.rotation.z=-open*1.3
    pour(t,open)
  }
}
