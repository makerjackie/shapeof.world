import * as T from 'three'
import { bake, box, group, mesh, pipe, rod, type Ink } from '../kit'
import { B1, CH, type Frame } from '../plan'
import { aura, chalk, deck, glow, ink, plate, sea, steel, stencil, surface, type Holder } from './drawing'
import { holes, slab } from './layout'

const galvanized=0xa9b9be, red=0xc44f39, blue=0x3b8189, tray=0x687882, brass=0xb9804a

function beams(g:Holder) {
  // The top 350 mm cover plate is carried up with the park. Keep the beam grid
  // rooted at the columns, so it can still be read in the lifted model.
  for(let x=-42;x<=54;x+=8){
    const bridge=(a:number,b:number)=>box(g,[x,-1.526,(a+b)*.5],[.398,.452,b-a],0xb5b9ad,0,'garage')
    if(x===-42)bridge(-36,12.2)
    else if(x===54)bridge(-4.2,44)
    else if(x>=-6&&x<=18){bridge(-36,-10.8);bridge(5.9,44)}
    else bridge(-36,44)
  }
  for(let z=-28;z<=36;z+=8){
    const l=z>12?-36.81:-50,r=z<-4.2?50.81:62
    const bridge=(a:number,b:number)=>box(g,[(a+b)*.5,-1.50,z],[b-a,.384,.373],0xb9bcb2,0,'garage')
    if(z>-10.8&&z<5.9){bridge(l,-6);bridge(18,r)}
    else bridge(l,r)
  }
}

function mainDuct(g:Holder,from:number,to:number,z:number,fine:boolean) {
  const dx=to-from,x=(from+to)/2,h=-2.442
  const trunk=group(g,[0,h,z],'fan')
  box(trunk,[x,0,0],[dx,.362,.776],galvanized)
  for(const side of [-1,1])box(trunk,[x,-.131,.381*side],[dx,.034,.049],0x899da8)
  for(let i=from+.35;i<to;i+=fine?1.473:3.5){
    box(trunk,[i,0,0],[.041,.389,.801],steel)
  }
  for(let i=from+1.25;i<to-.3;i+=4){
    for(const side of [-1,1]){
      box(trunk,[i,.453,.433*side],[.027,1.35,.027],ink)
    }
    box(trunk,[i,-.217,0],[.077,.064,.977],0x57666d)
  }
  for(let i=from+1;i<to-1;i+=fine?5.4:10.8){
    box(trunk,[i,-.194,0],[.872,.024,.51],ink)
    for(let v=0;v<6;v++)box(trunk,[i-.365+.145*v,-.211,0],[.046,.03,.456],steel)
    box(trunk,[i,0,.389],[.854,.171,.019],ink)
    for(let j=0;j<3;j++)box(trunk,[i,-.056+j*.056,.411],[.833,.019,.027],steel)
  }
}

/** Sprinkler main, pressure line, weak-current tray, hanging light and sheet-metal exhaust. */
function rack(g:Holder,from:number,to:number,z:number,regular:Ink,emergency:Ink,lit:Ink,standbyPool:Ink,fine=false) {
  const len=to-from,x=(from+to)/2
  mainDuct(g,from,to,z-.07,fine)
  rod(g,[from,-2.032,z+.45],[to,-2.032,z+.45],.073,red,'fire',8)
  rod(g,[from,-1.891,z+.865],[to,-1.891,z+.865],.072,blue,'water',8)
  rod(g,[from,-2.023,z+1.215],[to,-2.023,z+1.215],.055,0xd0c7ae,'water',8)
  box(g,[x,-2.169,z-.98],[len,.104,.456],tray,0,'panel')
  for(const s of [-1,1]){
    box(g,[x,-2.07,z-.98+.212*s],[len,.107,.047],steel,0,'panel')
    rod(g,[from,-2.085,z-.98+.072*s],[to,-2.085,z-.98+.072*s],.048,s>0?0x2c414b:0x547886,'panel',6)
  }
  box(g,[x,-2.148,z-1.462],[len,.091,.235],0x8f9ba0,0,'optical')
  if(fine)rod(g,[from,-2.087,z-1.46],[to,-2.087,z-1.46],.034,0x7a729b,'optical',7)

  let k=0
  for(let a=from+1.3;a<to-.422;a+=4){
    k++
    for(const e of [.577,1.371,-.678,-1.672])box(g,[a,-1.825,z+e],[.031,1.071,.031],steel,0,'garage')
    box(g,[a,-2.377,z-1.168],[.087,.057,1.151],0x57666d,0,'garage')
    box(g,[a,-2.377,z+.979],[.087,.057,1.155],0x57666d,0,'garage')
    for(const dz of [.45,.865,1.215]){
      const y=dz===.865?-1.891:-2.029
      rod(g,[a-.055,y,z+dz],[a+.055,y,z+dz],.092,steel,'water',7)
    }
    const head=fine&&Math.abs(a+17.4)<2?-17.4:a-.44
    rod(g,[head,-2.032,z+.45],[head,-2.344,z+.45],.027,red,'fire',7)
    rod(g,[head,-2.308,z+.45],[head,-2.382,z+.45],.046,brass,'fire',8)
    rod(g,[head,-2.384,z+.45],[head,-2.416,z+.45],.069,0xb3814a,'fire',7)
    const dz=k%2===0?1.996:-2.071,h=-2.252
    const key=fine&&k===4?'safeLight':'light'
    box(g,[a,h,z+dz],[2.235,.086,.244],0x577075,0,key)
    box(g,[a,h-.059,z+dz],[2.055,.049,.16],k%4===0?emergency:regular,0,key)
    if(k%4===0){
      box(g,[a+.84,h,z+dz+.119],[.303,.11,.062],0x226f62,0,key)
      box(g,[a+.84,h,z+dz+.155],[.241,.044,.011],emergency,0,key)
    }
    for(const s of [-1,1]) box(g,[a+.836*s,-1.76,z+dz],[.018,.912,.018],steel,0,'light')
    surface(g,[a,B1+.04,z+dz],7.92,4.875,k%4===0?standbyPool:lit,'light')
  }
}

function airHandling(g:Holder,host:Holder,land:Holder) {
  box(g,[-27.147,-2.47,-11.1],[6.938,.437,.795],galvanized,0,'fan')
  box(g,[-29,-2.47,-9.75],[.78,.432,3.02],galvanized,0,'fan')
  box(g,[-23.113,-2.47,-11.1],[1.503,.437,.795],galvanized,0,'fan')
  box(g,[-22.55,-1.74,-11.1],[.765,1.512,.795],galvanized,0,'fan')
  for(const z of [-9.01,-9.92,-10.693])box(g,[-29,-2.47,z],[.809,.471,.05],steel,0,'fan')
  for(let x=-29.1;x<-22;x+=1.29)box(g,[x,-2.47,-11.1],[.046,.458,.83],steel,0,'fan')
  const motor=group(g,[-29,-2.438,-8.07],'fan')
  rod(motor,[-.61,0,.009],[.57,0,.009],.421,0x476777,'fan',18)
  for(const s of [-1,1])rod(motor,[s*.54,0,0],[s*.607,0,0],.448,steel,'fan',20)
  for(const s of [-1,1])box(motor,[s*.43,.627,0],[.071,1.032,.691],tray)
  rod(motor,[0,-.124,.245],[0,-.124,.471],.321,ink,'fan',18)
  const fan=group(host,[-29,-2.562,-7.586],'fan')
  rod(fan,[0,0,0],[0,0,.042],.084,steel)
  for(let i=0;i<6;i++){
    const wing=plate(fan,[[.045,0],[.12,-.071],[.264,-.08],[.299,.014],[.174,.04],[.094,.043]],galvanized)
    wing.rotation.z=i*Math.PI/3
  }
  bake(fan)
  for(let j=0;j<3;j++) {
    mesh(motor,new T.TorusGeometry(.329-.098*j,.009,4,23),steel,[0,-.124,.536])
  }
  for(const n of [0,Math.PI/3,-Math.PI/3])box(motor,[0,-.124,.536],[.66,.016,.012],steel).rotation.z=n
  const outlet=group(land,[-22.55,0,-11.1],'louvre')
  box(outlet,[0,0,0],[.765,2.397,.795],galvanized)
  box(outlet,[0,1.216,0],[1.876,2.435,1.471],0xb0b1a3)
  box(outlet,[0,2.47,0],[2.006,.12,1.612],ink)
  box(outlet,[0,.128,0],[2.08,.24,1.703],steel)
  for(const s of [-1,1]){
    box(outlet,[0,1.583,.742*s],[1.698,1.246,.033],ink)
    for(let i=0;i<10;i++)box(outlet,[0,1.026+i*.122,.784*s],[1.719,.054,.136],0x586c71).rotation.x=.298*s
  }
  return (v:Frame)=>{ if(v.fan)fan.rotation.z-=v.dt*7.5 }
}

function directions(g:Holder,x:number,z:number,wide:boolean,lit:Ink) {
  const p=group(g,[x,-2.652,z],'parking')
  p.rotation.y=-Math.PI/2
  box(p,[0,0,0],[wide?2.5:1.855,.443,.066],ink,.018)
  const dx=wide?.885:.66
  for(const side of [-1,1]){
    box(p,[side*dx,.776,0],[.021,1.167,.019],steel)
  }
  box(p,[-dx,0,.036],[.573,.391,.015],sea)
  stencil(p,'B1',[-dx,0,.054],.279,chalk)
  stencil(p,wide?'E  P':'P',[.02,0,.041],.231,chalk)
  const mark=plate(p,[[-.19,-.039],[.023,-.039],[.023,-.115],[.187,0],[.023,.115],[.023,.039],[-.19,.039]],lit)
  mark.position.set(dx,0,.059)
  if(!wide)mark.rotation.z=Math.PI/2
}

export function services(g:Holder,roof:Holder) {
  const skeleton=group(roof,undefined,'garage')
  deck(skeleton,slab,holes,-1.30,-.95,0xb7b6a9,'roofSlab')
  const frame=group(g,undefined,'garage'), system=group(g), aux=group(g)
  const white=glow(0xe8faff,3.91),safe=glow(0xffdea7,3.25),floorLight=aura(0xb2efff,.146)
  const amberPool=aura(0xffd389,.139)
  white.userData.stay=safe.userData.stay=true
  beams(frame)
  rack(system,-36.58,-6.64,-8,white,safe,floorLight,amberPool,true)
  rack(system,-35.66,60,8,white,safe,floorLight,amberPool)
  rack(aux,-35.66,60,24,white,safe,floorLight,amberPool)
  rack(aux,-35.66,60,40,white,safe,floorLight,amberPool)
  rack(aux,18.65,48,-8,white,safe,floorLight,amberPool)
  rack(aux,-1,48,-24,white,safe,floorLight,amberPool)
  const fan=airHandling(system,g,skeleton)
  // The conduit and cable tray meet vertically at the charging pedestal.
  pipe(system,[[-20,-2.23,-22],[-20,-2.23,4.8],[-13,-2.23,4.8],[-13,-4.12,4.8]],.046,ink,'ev',.063,7)
  for(const x of [-33.25,27.87,43.11]){
    const z0=x<0?-8:-24
    rod(aux,[x,-1.914,z0],[x,-1.914,40],.096,0x44747b,'water',7)
    rod(aux,[x+.386,-1.901,z0],[x+.386,-1.901,40],.072,red,'fire',7)
    box(aux,[x-.844,-1.942,(z0+40)*.5],[.416,.125,40-z0],tray,0,'panel')
  }
  for(const x of [-31.533,-23.15,-14.76])directions(system,x,-10.063,x>-20,white)
  for(const z of [8,24,40])for(const x of [-24.35,-1,18.1,46.73])directions(aux,x,z+2.18,false,white)
  for(const x of [-28,-20,-12,3,13,32,44,55]) {
    for(const z of x<0?[.574,15.8,32.5]:[15.8,32.5]){
      box(aux,[x,-1.876,z],[2.531,.087,.266],ink,0,'light')
      box(aux,[x,-1.938,z],[2.435,.058,.176],white,0,'light')
      for(const side of [-1,1])box(aux,[x+side*.886,-1.583,z],[.024,.588,.024],steel,0,'light')
    }
  }
  bake(skeleton);bake(frame);bake(system);bake(aux)
  return (v:Frame)=>{
    const y=v.camera[1],f=v.focus
    frame.visible=y<-1.52||v.rise>0||v.mask===CH.structure||v.step==='ceiling'
    const clear=f==='stroll'||v.step==='charge'||v.step==='storm'||f==='ev'||f==='sump'||f==='sumpWide'
    const above=y>-1.49
    const details=!clear||!above||v.mask===CH.air
    system.visible=details
    aux.visible=details && (!above||v.rise>.05||v.step==='ceiling')
    white.emissiveIntensity=v.grid?4.18:0
    safe.emissiveIntensity=v.grid||v.emergency?3.755:0
    floorLight.opacity=v.grid?.176:0
    amberPool.opacity=v.emergency?.177:0
    fan(v)
  }
}
