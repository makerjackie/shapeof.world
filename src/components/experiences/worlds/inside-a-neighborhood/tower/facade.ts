import * as T from 'three'
import { group, mat } from '../kit'
import { homeHours, roomHours, type Hours } from '../day'
import { floorY, HEIGHT, LEVELS, ROOF, type Frame, type P } from '../plan'
import { Slabs, windowGlass } from '../windows'
import { frontBays, mirror, sideBays } from './bays'
import { stairX } from './mechanics'
import { brass, dark, graphite, lamp, oak, pale, Panels, random, shadow, stone } from './palette'

const wall=0xe4e0d6, battens=0x986e46, rim=0x352d28
const sky=[0x566f7d,0x647f8c,0x394f5e,0x55737c,0x778987]
/** Landings are lit all night, one lamp per floor. */
const landing: Hours = [17.9, 28.5, 4.5, 6.6]

function bushes(parent:T.Group,locations:P[],rng:()=>number){
  const leaves=[0x486342,0x5a724d,0x739259,0x637b45,0x87a063]
  const count=locations.length*16
  if(!count)return
  const plants=new T.InstancedMesh(new T.IcosahedronGeometry(.5,0),mat(0xffffff,.83,.01),count)
  const part=new T.Object3D(), color=new T.Color()
  let i=0
  for(const [x,y,z] of locations)for(let j=0;j<16;j++){
    const long=j<9
    part.position.set(x-.387+rng()*.775,y+rng()*.197,z-.158+rng()*.314)
    part.rotation.set(-.34+rng()*.7,rng()*Math.PI,-.47+rng()*.94)
    part.scale.set(.19+rng()*.12,long?.33+rng()*.48:.18+rng()*.21,.18+rng()*.28)
    part.updateMatrix()
    plants.setMatrixAt(i,part.matrix)
    plants.setColorAt(i++,color.setHex(leaves[Math.floor(rng()*leaves.length)]))
  }
  plants.userData.pick='balcony'; plants.castShadow=true; plants.receiveShadow=true
  plants.computeBoundingSphere(); parent.add(plants)
}

/** A concrete frame behind recessed bronze reveals. All joints register with the apartment. */
export function envelope(parent:T.Group) {
  const base=group(parent,undefined,'tower')
  const mass=new Panels(), glass=new Slabs(), frame=new Panels()
  const extra=new Panels(), glassRail=new Panels(), lightBands=new Panels()
  const leaves:P[]=[]
  const rng=random(72635)
  const tints=()=>sky[Math.floor(rng()*sky.length)]
  const granite=0x676b68
  const total=LEVELS*HEIGHT, halfway=ROOF-total*.5
  const near=group(base)
  // Window sashes and flashed recesses. Every pane knows the household behind it, so the
  // same rooms light up each evening and go dark together in a power cut.
  function window(parent:Panels,y:number,a:number,b:number,sill:number,head:number,plane:number,sign:number,side:boolean,bays:number,hours:Hours){
    const unit=(b-a)/bays, center=(a+b)*.5, h=head-sill, cy=y+(sill+head)*.5
    function bar(target:Panels,x:number,Y:number,offset:number,w:number,H:number,d:number,fill:number){
      const z=plane+sign*offset
      if(side)target.add(z,Y,x,d,H,w,fill,'window')
      else target.add(x,Y,z,w,H,d,fill,'window')
    }
    bar(parent,center,cy,-.056,b-a+.096,h+.111,.062,graphite)
    const tint=tints()
    const cloth=rng()>.24?.12+rng()*.6:0, hue=rng()
    for(let i=0;i<bays;i++){
      const x=a+unit*(i+.5), z=plane+sign*.003, w=unit-.046, H=h-.063
      if(side)glass.add(z,cy,x,.036,H,w,tint,hours,cloth,hue)
      else glass.add(x,cy,z,w,H,.036,tint,hours,cloth,hue)
      if(i>0)bar(frame,a+unit*i,cy,.048,.049,h,.073,dark)
      if(i===0&&bays>1)bar(extra,x,y+sill+h*.693,.048,unit-.037,.047,.073,dark)
    }
    for(const d of [-1,1]){
      bar(frame,center+d*(b-a)*.5,cy,.049,.069,h+.065,.094,graphite)
      bar(frame,center,cy+d*h*.5,.041,b-a,.059,.081,dark)
    }
    if(sill>.1){
      bar(frame,center,y+sill-.031,.085,b-a+.14,.079,.244,granite)
      bar(frame,center,y+head+.057,.073,b-a+.29,.087,.212,pale)
      bar(extra,center,y+head+.003,.087,b-a+.13,.037,.139,shadow)
    }
  }

  function balcony(y:number,cx:number,west:boolean){
    const x=mirror(cx,west), b='balcony'
    mass.add(x,y-.123,5.19,4.2,.181,1.419,pale,'slab')
    mass.add(x,y-.131,5.946,4.347,.236,.169,wall,b)
    mass.add(x,y-.251,5.907,4.31,.037,.179,shadow,b)
    mass.add(x,y+.067,5.834,4.132,.134,.078,stone,b)
    for(const sign of [-1,1]){
      const post=x+sign*2.043
      frame.add(post,y+.633,5.169,.047,1.17,.051,dark,b)
      glassRail.add(post,y+.64,5.159,.017,1.087,1.299,0x9cc1c0,b)
      frame.add(post,y+1.211,5.155,.077,.067,1.385,dark,b)
      frame.add(post,y+.061,5.155,.059,.096,1.385,pale,b)
    }
    glassRail.add(x,y+.632,5.838,4.102,1.088,.028,0x96b9bb,b)
    frame.add(x,y+1.211,5.838,4.167,.067,.088,dark,b)
    for(let k=-2;k<=2;k++)frame.add(x+k*1.021,y+.644,5.844,.039,1.156,.066,dark,b)
    if(rng()>.29){
      const px=x+(rng()>.5?1.24:-1.27)
      extra.add(px,y+.206,5.413,.969,.443,.418,rng()>.5?0x846548:0xbeb296,b)
      extra.add(px,y+.41,5.413,1.01,.084,.462,0xc6b697,b)
      extra.add(px,y+.451,5.413,.914,.019,.349,rim,b)
      leaves.push([px,y+.581,5.418])
    }
    if(rng()>.53){
      const dx=west?.65:-.65
      extra.add(x+dx,y+.422,5.214,.47,.061,.421,oak,b)
      extra.add(x+dx,y+.672,5.055,.47,.51,.063,brass,b)
      for(const d of [-1,1])extra.add(x+dx+d*.194,y+.172,5.214,.053,.432,.369,dark,b)
    }
    // The drain at the eastern end coincides with the washing-machine stack.
    frame.add(mirror(2.284,west),y+1.389,5.698,.091,HEIGHT,.091,0x919086,'balconyStack')
    const acx=mirror(2.83,west)
    mass.add(acx,y-.123,4.972,.874,.183,.948,pale,'outdoor')
    extra.add(acx,y+.544,4.932,.693,.811,.495,0xb9bcb1,'outdoor')
    frame.add(acx,y+.664,5.278,.848,1.339,.127,0x62594e,'outdoor')
    for(let i=0;i<7;i++)extra.add(acx,y+.14+i*.169,5.375,.831,.064,.115,0xc5ad8f,'outdoor')
  }

  for(let f=1;f<=LEVELS;f++){
    const y=floorY(f), band=f%6===1, high=f>LEVELS-2
    // The wall columns stop at the actual clear openings. No false windows on blind side walls.
    for(const west of [true,false]){
      const home=(f-1)*2+(west?0:1)
      let start=-6, room=0
      for(const [a,b,sill,head] of frontBays){
        const hours=sill?roomHours(home,++room):homeHours(home)
        mass.add(mirror((a+start)*.5,west),y+1.408,4.452,a-start,HEIGHT,.292,wall,'facade')
        const center=mirror((a+b)*.5,west)
        if(sill)mass.add(center,y+sill*.5-.090,4.438,b-a,sill+.18,.314,wall,'facade')
        mass.add(center,y+(head+2.956)*.5,4.438,b-a,2.956-head,.314,high?pale:stone,'facade')
        window(frame,y,west?a:12-b,west?b:12-a,sill,head,4.462,1,false,sill?3:4,hours)
        start=b
      }
      mass.add(mirror((6+start)*.5,west),y+1.408,4.452,6-start,HEIGHT,.292,wall,'facade')
      const plane=west?-5.98:17.98, side=west?-1:1
      let edge=-4.5
      for(const [a,b,sill,head] of sideBays){
        const x=mirror(-5.95,west)
        mass.add(x,y+1.406,(edge+a)*.5,.297,HEIGHT,a-edge,stone,'facade')
        mass.add(x,y+sill*.5-.089,(a+b)*.5,.297,sill+.18,b-a,pale,'facade')
        mass.add(x,y+(head+2.959)*.5,(a+b)*.5,.297,2.959-head,b-a,wall,'facade')
        window(frame,y,a,b,sill,head,plane,side,true,2,roomHours(home,++room))
        edge=b
      }
      mass.add(mirror(-5.95,west),y+1.404,(edge+4.50)*.5,.297,HEIGHT,4.50-edge,wall,'facade')
      mass.add(mirror(-5.95,west),y+1.404,-7.638,.297,HEIGHT,6.278,pale,'facade')
      for(const z of [1.114,3.886,-4.873,-10.02])frame.add(mirror(-6.129,west),y+1.413,z,.109,HEIGHT,.18,z>0?0xa08c72:0x837766,'facade')
      // Northern stair window, landing glazing, and a small lobby wash light.
      const sx=west?stairX[0]:stairX[1]
      mass.add(sx,y+.181,-10.717,3.26,.721,.306,stone,'facade')
      mass.add(sx,y+2.637,-10.717,3.26,.639,.306,stone,'facade')
      for(const d of [-1,1])mass.add(sx+d*1.358,y+1.435,-10.717,.54,1.866,.306,wall,'facade')
      window(frame,y,sx-1.091,sx+1.091,.521,2.349,-10.774,-1,false,2,landing)
      lightBands.add(sx,y+.804,-10.89,1.894,.048,.051,0xf7d2a5,'stairs')
      balcony(y,.3,west)
    }
    if(f>1){
      for(const [a,b,n] of [[-2.817,1.641,3],[8.456,14.811,4]]){
        const cx=(a+b)*.5
        mass.add(cx,y+.441,-10.71,b-a,1.239,.273,wall,'facade')
        mass.add(cx,y+2.743,-10.71,b-a,.434,.273,wall,'facade')
        window(frame,y,a,b,1.053,2.58,-10.751,-1,false,n,landing)
      }
    }else{
      mass.add(11.618,y+1.428,-10.727,6.384,HEIGHT,.298,pale,'facade')
      mass.add(-2.364,y+1.431,-10.727,1.09,HEIGHT,.298,pale,'facade')
    }
    mass.add(5.033,y+1.396,-10.754,6.794,HEIGHT,.359,0xd4c4a8,'facade')
    for(const z of [4.6,-10.892]){
      mass.add(6,y-.146,z,24.36,.204,.165,band?stone:0xd6d0c1,'slab')
      extra.add(6,y-.266,z,24.284,.043,.211,shadow,'slab')
      if(band||high)mass.add(6,y-.109,z,24.624,.192,.318,stone,'facade')
    }
    for(const x of [-6.123,18.123]){
      mass.add(x,y-.145,-3.117,.16,.195,15.594,band?stone:0xcec9bd,'slab')
      if(band||high)mass.add(x,y-.11,-3.117,.36,.196,15.854,stone,'facade')
    }
  }
  // Two broad ribbons turn the corners and visually carry the upper terraces.
  for(const x of [-5.908,-2.203,5.921,6.079,14.203,17.908]){
    const end=x<-5||x>17
    mass.add(x,halfway-.048,4.638,end?.479:.229,total,.379,wall,'facade')
    frame.add(x,halfway-.051,4.854,end?.176:.094,total,.086,end?0x987d60:battens,'facade')
  }
  for(const west of [true,false]){
    const x=mirror(-1.996,west)
    mass.add(x,halfway-.054,5.093,.264,total,1.178,0xbfae91,'facade')
    for(let i=0;i<6;i++)frame.add(x,halfway-.053,4.713+i*.175,.347,total,.066,battens,'facade')
  }
  for(let i=0;i<14;i++)frame.add(1.902+i*.478,halfway-.012,-11.008,.10,total,.246,i%4===0?stone:battens,'facade')
  mass.add(6,.147,-3.161,24.128,.315,15.416,granite,'tower')
  for(const x of [.3,11.7])mass.add(x,.159,5.235,4.173,.311,1.414,granite,'slab')

  // Small, readably different silhouettes at the balcony line.
  const emergencyLight=lamp(0xffffff,0xffc165,0)
  const trimMat=mat(0xffffff,.51,.12)
  const handrail=mat(0xffffff,.196,.21,{transparent:true,opacity:.43,depthWrite:false})
  mass.build(base); frame.build(base,trimMat); glass.build(base,windowGlass(true))
  glassRail.build(base,handrail,false)
  extra.build(near,trimMat,false); lightBands.build(base,emergencyLight,false)
  bushes(near,leaves,rng)
  return (v:Frame)=>{
    near.visible=v.distance<(v.mobile?150:300)
    const spare=v.grid?.2+v.night*.9:v.emergency?1.7:0
    emergencyLight.emissiveIntensity=spare
    emergencyLight.color.setHex(v.grid||v.emergency?0xffdfa0:0x44494e)
  }
}
