import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, shade, type Ink } from '../kit'
import { bound } from '../model'
import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import { axial, down, grid, metalwork, random, ring, section, sector, Specks, tau, type Host, type Metals } from './form'

// The 616 mm barrel and two 50 mm deep half-ellipsoids together enclose 60 L.
const radius=Math.sqrt(.060/(Math.PI*(.616+4*.050/3)))
const eggshell='#eeeae1'
function mounting(parent:Host,m:Metals) {
  const g=group(parent,undefined,'wall')
  box(g,[0,-.009,-.266],[.978,.637,.102],'#b8b5ac',.002)
  box(g,[0,-.009,-.213],[.978,.637,.006],'#d3c9b7')
  for(let i=0;i<4;i++)for(let k=0;k<3;k++) {
    const w=.978/4,h=.637/3
    const c=(i+k)%3===1?'#c4cfc9':'#c9d0c7'
    box(g,[(i-1.5)*w,-.009+(k-1)*h,-.206],[w-.0026,h-.0026,.008],c,.00135)
  }
  const contact=shade(g,[0,-.020,-.2017],.935,.558,.59)
  contact.rotation.x=0
  for(const sign of [-1,1]){
    const x=sign*.28
    box(g,[x,0,-.195],[.066,.334,.014],m.steel,.003)
    for(const side of [-1,1]){
      const y=side*.143
      rod(g,[x,y,-.19],[x,y,-.183],.012,m.nut)
      rod(g,[x,y,-.184],[x,y,-.174],.009,m.nickel,undefined,6)
      box(g,[x,y*.68,-.182],[.051,.026,.033],m.nut,.002)
    }
  }
}

function casing(parent:Host,m:Metals) {
  const ceramic=mat('#f7f7f4',.22,.15)
  const foam=mat('#d2a870',.85,.025),lining=mat('#5b787e',.3,.29)
  const barrel=[axial(-.308),axial(.308)]
  function layer(outer:number,inner:number,finish:Ink,inside:Ink,edge:Ink){
    sector(parent,barrel,outer,finish,0,Math.PI,44)
    sector(parent,barrel,inner,inside,0,Math.PI,44,true)
    // Two apertures in the section face leave both water passages contiguous.
    const y=(outer+inner)*.5
    box(parent,[0,y,0],[.616,outer-inner,.0012],edge,.00024)
    for(const [a,b] of [[-.308,-.248],[-.224,.224],[.248,.308]]) {
      box(parent,[(a+b)/2,-y,0],[b-a,outer-inner,.0012],edge,.00024)
    }
  }
  layer(.201,.198,ceramic,m.steel,eggshell)
  layer(.198,radius+.003,foam,foam,'#f2d6a0')
  layer(radius+.003,radius,m.steel,lining,m.nickel)
  // The back remains intact when the section is rotated away from the viewer.
  for(const sign of [-1,1]){
    const path=[],profile=[]
    for(let k=0;k<=12;k++){
      const a=(sign>0?k:12-k)*Math.PI/24
      path.push(axial(sign*(.323+.079*Math.sin(a))))
      profile.push(.201*Math.cos(a))
    }
    sector(parent,path,profile,ceramic,0,tau,56)
    const x=sign*.316
    sector(parent,[axial(x-.008),axial(x+.008)],.201,ceramic,0,tau,56)
    ring(parent,sign*.322,0,.2002,.0021,m.nut,false)
    ring(parent,sign*.318,0,.2005,.00155,m.nickel,false)
    // Cut edges have concentric steel, insulation, gasket and vitreous lining.
    const end=group(parent,[sign*.308,0,0])
    end.rotation.y=sign<0?Math.PI:0
    for(const [r,c] of [[.201,ceramic],[.198,foam],[radius+.003,m.nickel],[radius,m.nut]] as const) {
      const a=r>.2?.0006:r>.19?.001:r>radius?.0014:.0017
      sector(end,[axial(-a),axial(-a)],[.0001,r],c,0,tau,56)
    }
    ring(parent,sign*.305,0,radius-.002,.0031,m.brass,false)
    for(let k=0;k<7;k++){
      const a=(k+.5)*Math.PI/7
      const y=.183*Math.cos(a),z=.183*Math.sin(a)
      rod(parent,[sign*.307,y,z],[sign*.302,y,z],.0044,m.steel,undefined,6)
    }
  }
}

/** These short runs align to the two wall elbows in the apartment. */
function nipples(parent:Host,m:Metals) {
  for(const side of [-1,1]){
    const g=group(parent,[side*.236,0,0],side>0?'hotTee':'coldTee')
    const c=side>0?m.hot:m.cold
    for(const [a,b,r,k] of [[-.227,-.203,.017,m.steel],[-.207,-.193,.026,m.nut],[-.222,-.214,.018,m.brass],[-.245,-.234,.015,c]] as const) {
      section(g,[down(b),down(a)],r,.010,k,m.bore,k)
    }
    const level=side>0?.110:-.115
    section(g,[down(level),down(-.261)],.012,.0095,m.nickel,m.bore,m.nickel,m.cover)
    const trim=side>0?'#b14e3a':'#247ba5'
    for(let k=0;k<3;k++){
      const top=level-k*.007
      section(g,[down(top),down(top-.003)],.014,.012,k===0?c:trim,m.bore,m.brass)
    }
    section(g,[down(-.14),down(-.169)],.016,.012,m.brass,m.bore,m.brass)
    section(g,[down(-.168),down(-.186)],.0185,.012,m.nut,m.bore,m.steel)
    pipe(g,[[0,-.254,0],[0,-.274,0],[0,-.274,-.227]],.0105,m.nickel,undefined,.022,18)
    for(const sign of [-1,1]){
      box(g,[sign*.014,-.232,.001],[.005,.024,.003],c,.0008)
      box(g,[sign*.0135,-.180,.001],[.004,.024,.003],m.brass,.0007)
    }
    for(let i=0;i<12;i++){
      const z=-.036-.010*i
      rod(g,[0,-.274,z],[0,-.274,z-.0028],.0117,m.steel)
    }
    rod(g,[0,-.274,-.155],[0,-.274,-.186],.019,m.brass,undefined,6)
    rod(g,[0,-.274,-.182],[0,-.274,-.205],.023,m.nickel)
    rod(g,[0,-.274,-.190],[0,-.274,-.202],.033,m.steel,undefined,24)
  }
}

function hardware(parent:Host,m:Metals) {
  const element=mat('#bd7949',.29,.76,{emissive:'#ff772b'})
  element.userData.live=true
  // A flanged immersion element projects into the store. Thermostat and anode are separate.
  const jacket=group(parent,[.309,-.055,.047])
  rod(jacket,[0,0,0],[-.023,0,0],.065,m.nut,undefined,36)
  rod(jacket,[-.012,0,0],[-.027,0,0],.062,m.brass,undefined,36)
  rod(jacket,[-.026,0,0],[-.028,0,0],.052,m.steel,undefined,36)
  for(let k=0;k<8;k++){
    const a=k*tau/8,y=.055*Math.cos(a),z=.055*Math.sin(a)
    rod(jacket,[-.026,y,z],[-.032,y,z],.005,m.nickel,undefined,6)
  }
  for(const dz of [-.019,.019]){
    const reach=dz<0?.421:.456
    const pts:P[]=[[-.025,.028,dz],[-reach,.028,dz]]
    for(let n=1;n<=16;n++){
      const a=n*Math.PI/16
      pts.push([-reach-.028*Math.sin(a),.028*Math.cos(a),dz])
    }
    pts.push([-.025,-.028,dz])
    pipe(jacket,pts,.0065,element,undefined,.0011,12)
    for(const sign of [-1,1]){
      const y=sign*.028
      rod(jacket,[-.027,y,dz],[-.045,y,dz],.011,m.nut)
      rod(jacket,[-.042,y,dz],[-.052,y,dz],.009,m.brass)
    }
  }
  rod(jacket,[-.025,0,0],[-.191,0,0],.0065,m.nickel)
  rod(jacket,[-.027,0,0],[-.044,0,0],.012,m.brass,undefined,6)
  const mg=group(parent,[0,.064,.008])
  rod(mg,[-.313,0,0],[-.279,0,0],.033,m.nut,undefined,28)
  rod(mg,[-.281,0,0],[-.268,0,0],.026,m.brass,undefined,6)
  rod(mg,[-.269,0,0],[-.238,0,0],.015,m.steel,undefined,24)
  rod(mg,[-.256,0,0],[.099,0,0],.011,'#9e9d94',undefined,23)
  rod(mg,[.097,0,0],[.104,0,0],.0095,m.steel)
  ring(mg,-.251,0,.014,.0022,m.nickel,false)
  for(let k=0;k<6;k++)ring(mg,-.25+.0026*k,0,.015,.0008,m.steel,false)
  for(let k=0;k<6;k++){
    const a=k*Math.PI/3
    rod(mg,[-.279,.023*Math.cos(a),.023*Math.sin(a)],[-.275,.023*Math.cos(a),.023*Math.sin(a)],.0029,m.nickel,undefined,6)
  }
  return element
}

function tank(parent:Host){
  const tint=new T.Color()
  const ocean=new T.Color('#117d9e'),honey=new T.Color('#d07144')
  const uniforms={tint:{value:tint},time:{value:0},draw:{value:0},heat:{value:0}}
  const water=new T.ShaderMaterial({
    clipping:true,side:T.DoubleSide,uniforms,
    vertexShader:`
      varying vec3 local;
      #include <clipping_planes_pars_vertex>
      void main(){
        local=position;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`
      varying vec3 local;
      uniform vec3 tint;
      uniform float time,draw,heat;
      #include <clipping_planes_pars_fragment>
      void main(){
        #include <clipping_planes_fragment>
        vec2 p=local.xy;
        float sheen=.5+.5*sin(20.*p.y+1.03*sin(31.*p.x+time)*draw+.16*sin(62.*p.y));
        float a=smoothstep(-.153,.161,p.y);
        float edge=1.-smoothstep(.235,.31,abs(p.x));
        vec2 nozzle=(p-vec2(-.236,-.108))*vec2(8.,14.);
        float cool=draw*exp(-dot(nozzle,nozzle));
        float shift=sin(p.y*59.+time*2.2)+.6*sin(p.x*67.+time*1.4);
        float plumage=sin(76.*p.x+2.*shift)+sin(34.*p.x+3.*shift-time);
        float haze=smoothstep(.025,.32,p.y+.105);
        float convect=heat*(.07+.035*plumage)*haze;
        vec3 c=mix(tint,vec3(.025,.30,.62),cool)*(.40+.52*a+.07*sheen);
        c+=vec3(.25,.10,.02)*(heat*exp(-abs(p.y+.052)*20.)+convect);
        c+=vec3(.014,.044,.060)*cool*(plumage+.36);
        gl_FragColor=vec4(c*(.62+.38*edge),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const path=[axial(-.306),axial(.306)]
  const inside=sector(parent,path,radius-.001,water,0,Math.PI,56,true)
  inside.castShadow=false
  const window=mat('#dab994',.16,.06,{transparent:true,opacity:.135,depthWrite:false})
  const shell=sector(parent,path,radius-.001,window,Math.PI,tau,56)
  shell.renderOrder=3
  shell.raycast=()=>{}
  const fluid=mesh(parent,grid(2,2,(i,k)=>[i?.306:-.306,(k?1:-1)*(radius-.001),0]),
    mat('#357baa',.16,.12,{transparent:true,opacity:.092,depthWrite:false,side:T.DoubleSide}))
  fluid.raycast=()=>{}
  const rnd=random(281)
  const marker=new Specks(parent,110,new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.88,depthWrite:false}))
  marker.mesh.renderOrder=4
  const data=Array.from({length:100},()=>[rnd(),rnd(),rnd()])
  const blue=new T.Color('#8be0ff'),amber=new T.Color('#ffc493')
  const heated=new T.Color('#ffb170'),cloud=new T.Color()
  return (v:Frame,temp:number,rate:number)=>{
    const t=v.time,f=bound((temp-18)/42)
    marker.size=v.mobile?1+.45*bound(v.distance-.72):1
    tint.copy(ocean).lerp(honey,f)
    window.color.copy(tint)
    uniforms.time.value=t
    uniforms.draw.value=bound(rate/6)
    uniforms.heat.value=+v.powered.heater
    const heat=bound((temp-22)/28)
    if(rate>.001){
      const speed=bound(rate/6,.2,1.7)
      cloud.copy(blue).lerp(amber,heat)
      for(let k=0;k<12;k++){
        const u=(t*.73*speed+k/12)%1
        const f=(t*1.98*speed+k/12)%1
        marker.add(-.236,-.26+.145*f,.004,.0026,.005,.002,0,blue)
        marker.add(.236,.11-.37*u,.004,.003,.007,.0028,0,cloud)
      }
      for(let k=0;k<39;k++){
        const [p,a,b]=data[k],u=(p+t*.51*speed)%1
        const hot=k>17,q=hot?1-u:u
        const x=hot?.236-q*(.05+.15*b):-.236+q*(.03+.16*b)
        const y=hot?.11+q*(.016-a*.09):-.114+q*(.024+a*.119)
        const r=(.0025+.0025*b)*(1-q)
        marker.add(x,y,.013+q*a*.072,r*1.8,r,r,hot?a-.5:a,hot?cloud:blue)
      }
    }
    if(v.powered.heater)for(let k=0;k<31;k++){
      const [p,a,b]=data[k+39]
      const u=(p+t*.49)%1,r=(1-u)*.0017
      marker.add(-.133+b*.395+.011*Math.sin(u*6+a*4),-.02+u*.145,.029+a*.045,r,r*2.8,r,0,heated)
    }
    marker.show()
  }
}

export function heater(parent:Host,j:Journey){
  const root=group(parent,[3.46,2.07,-4.19],'heater')
  const shell=group(root),m=metalwork()
  mounting(shell,m)
  casing(shell,m)
  nipples(shell,m)
  const element=hardware(shell,m)
  bake(shell)
  const fluid=tank(root)
  return {root,update(v:Frame){
    const {shower,tub,sink}=v.flows
    const draw=(shower+tub+sink*.5)*bound(21/Math.max(.1,j.d.hot-18))
    element.emissiveIntensity=v.powered.heater?.53+.035*Math.sin(v.time*3):0
    fluid(v,j.d.hot,draw)
  }}
}
