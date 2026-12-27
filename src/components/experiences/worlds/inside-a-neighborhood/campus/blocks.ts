import * as T from 'three'
import { bake, box, group, mat, mesh, rod, shade } from '../kit'
import { HEIGHT, neighbours, type Frame,type P } from '../plan'
import { Faces, ink, random, steel, type Holder } from './drawing'

const floors=[19,21,18,20]
const glass=[0x385362,0x406370,0x35505e,0x5c797d,0x687e82,0x2e4755]
const cream=0xe5e0d5,tan=0xc9bda8,stone=0xb2b4a8,frame=0x32464c,copper=0xaa8258

/** A facade primitive without one Object3D per joint. */
class Prefab{
  data:number[]=[]
  colors:number[]=[]
  tint=new T.Color()
  add(x:number,y:number,z:number,w:number,h:number,d:number,color:number) {
    this.data.push(x,y,z,w,h,d)
    this.tint.setHex(color)
    this.colors.push(this.tint.r,this.tint.g,this.tint.b)
  }
  finish(g:Holder) {
    const m=new T.InstancedMesh(new T.BoxGeometry(),mat(0xffffff,.76,.025),this.colors.length/3)
    m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(this.colors),3)
    const local=new T.Matrix4()
    const a=this.data
    for(let i=0,j=0;i<m.count;i++,j+=6) {
      local.makeScale(a[j+3],a[j+4],a[j+5])
      local.setPosition(a[j],a[j+1],a[j+2]);m.setMatrixAt(i,local)
    }
    m.castShadow=true;m.receiveShadow=true
    m.userData.pick='neighbour'
    m.computeBoundingSphere()
    g.add(m)
  }
}

/** The neighbours are shallow relief models. Window positions repeat every
 * 3.10 m, with a stable distribution of drawn shades and rooms lit at dusk. */
export function neighbourhood(parent:Holder){
  const g=group(parent,undefined,'neighbour'), stonework=group(g)
  const bays=new Prefab(),fine=new Prefab(), panes=new Faces(), warm=new Faces()
  const rnd=random(3919)
  const glazed=mat(0xffffff,.248,.31,{vertexColors:true})
  const dusk=mat(0xffffff,.255,.27,{vertexColors:true,emissive:0xffb456,emissiveIntensity:0})
  dusk.userData.live=true
  for(const [j,[x,,z]] of neighbours.entries()){
    const h=.45+floors[j]*HEIGHT, front=z+6.2, rear=z-6.2
    const mass=group(stonework,[x,0,z])
    const base=j%2?cream:0xe3d9c8
    box(mass,[0,h/2,0],[22.4,h,12.4],base)
    box(mass,[0,1.246,0],[22.61,2.5,12.53],0x9d9584)
    shade(mass,[0,.136,0],38.5,23.2,.41)
    for(const side of [-1,1]){
      box(mass,[side*11.112,h/2,0],[.546,h+.27,12.86],0xc1bba9)
      box(mass,[side*10.262,h/2,6.32],[1.31,h,.36],cream)
      box(mass,[side*10.78,h/2,6.54],[.113,h,.19],copper)
      box(mass,[side*4.892,h/2,-6.43],[1.19,h,.872],tan)
      box(mass,[side*2.247,h/2,-6.52],[1.811,h,.875],0x475c68)
      box(mass,[side*2.185,h/2,-7.014],[.101,h,.132],copper)
      const centre=side*5.15
      for(const a of [-1,1]){
        box(mass,[centre+2.32*a,h/2,6.976],[.307,h+.44,1.59],base)
        box(mass,[centre+2.32*a,h/2,7.794],[.128,h,.089],copper)
      }
      box(mass,[side*5.294,.159,-7.064],[2.46,.32,1.46],stone)
      box(mass,[side*5.294,1.704,-6.959],[2.226,2.8,.244],ink)
      box(mass,[side*5.294,3.219,-7.447],[3.189,.256,2.16],tan)
      box(mass,[side*5.294,1.607,-7.085],[1.76,2.4,.069],0x455e64)
      box(mass,[side*5.294,1.607,-7.136],[.066,2.49,.097],copper)
    }
    box(mass,[0,h/2,6.37],[.627,h+.713,.558],0xb39979)
    box(mass,[0,h/2,-6.61],[1.365,h,1.13],cream)
    const pane=(cy:number,cx:number,cz:number,w:number,height:number,orientation:'x'|'z',sign:number,lit=false)=>{
      const p=(dx:number,dy:number):P=>orientation==='z'?[cx+dx*sign,cy+dy,cz]:[cx,cy+dy,cz-dx*sign]
      const tint=glass[Math.floor(rnd()*glass.length)]
      const inside=lit?warm:panes
      inside.quad(p(-w/2,-height/2),p(w/2,-height/2),p(w/2,height/2),p(-w/2,height/2),tint,.756,1.4)
    }
    for(let i=0;i<floors[j];i++){
      const y=.45+i*HEIGHT
      if(i===0||i%5===0||i===floors[j]-1)bays.add(x,y+.03,z,22.943,.263,13.055,tan)
      for(const side of [-1,1]){
        const lit=rnd()>.55
        for(const [dx,w] of [[1.511,1.926],[5.15,4.28],[8.644,1.765]]){
          const X=x+side*dx, balcony=dx===5.15
          const height=balcony?2.56:1.857,cy=y+1.616
          pane(cy,X,front+.093,w,height,'z',1,lit&&rnd()>.187)
          fine.add(X,cy,front+.139,.085,height,.096,frame)
          if(i%5===0)fine.add(X,cy+.033,front+.175,w,.056,.123,ink)
          if(balcony){
            bays.add(X,y-.047,front+.787,4.512,.199,1.625,cream)
            bays.add(X,y-.16,front+1.511,4.552,.061,.154,0x71645a)
            pane(y+.664,X,front+1.478,4.227,.984,'z',1)
            bays.add(X,y+1.17,front+1.486,4.285,.087,.118,frame)
            for(const v of [-1,1])fine.add(X+v*1.021,cy,front+.125,.065,2.48,.068,ink)
            if(rnd()<.43){
              bays.add(X+side*1.355,y+.203,front+1.057,1.143,.268,.611,stone)
              bays.add(X+side*1.355,y+.492,front+1.057,1.099,.329,.56,0x607c52)
            }
          }else{
            bays.add(X,y+.637,front+.143,w+.27,.146,.358,frame)
            fine.add(X,cy+.93,front+.103,w+.28,.097,.336,tan)
          }
        }
        for(const dz of [-4.357,-1.278,2.877]){
          const a=dz===2.877?2.598:1.758
          pane(y+1.68,x+side*11.458,z+dz,a,1.927,'x',side,lit&&rnd()>.67)
          fine.add(x+side*11.51,y+1.672,z+dz,.106,1.966,.071,frame)
          bays.add(x+side*11.489,y+.674,z+dz,.256,.119,a+.19,tan)
        }
        for(const offset of [6.805,9.371]) {
          pane(y+1.703,x+offset*side,rear-.117,1.927,1.66,'z',-1,lit&&rnd()>.452)
          fine.add(x+offset*side,y+1.653,rear-.17,.066,1.763,.08,ink)
          bays.add(x+offset*side,y+.825,rear-.152,2.144,.141,.351,frame)
        }
        bays.add(x+2.26*side,y+.172,rear-.751,2.02,.211,.06,tan)
      }
    }
    // Flashings, outdoor units, elevator overruns and parapet.
    box(mass,[0,h+.023,0],[23.047,.281,13.444],0xcec5b3)
    box(mass,[0,h+.375,0],[22.458,.55,12.99],base)
    box(mass,[0,h+.637,0],[22.061,.097,12.587],0x99988b)
    box(mass,[0,h+1.561,-2.67],[7.151,3.122,5.214],tan)
    box(mass,[0,h+3.17,-2.67],[7.579,.214,5.64],base)
    for(const side of [-1,1]){
      box(mass,[side*5.16,h+.257,6.974],[4.94,.597,1.801],base)
      box(mass,[side*7.74,h+1.205,-2.43],[2.39,1.21,3.766],0x8d9d9b)
      for(const a of [-1,1])rod(mass,[side*7.74,h+1.8,-2.43+a*.84],[side*7.74,h+1.884,-2.43+a*.84],.717,ink,'neighbour',9)
      box(mass,[side*7.313,h+.847,2.846],[1.435,.576,1.97],frame)
      for(let k=0;k<6;k++)box(mass,[side*7.313,h+1.18,2.13+k*.29],[1.349,.116,.107],steel)
      for(let k=0;k<3;k++)rod(mass,[side*2.757,h+1.56,.9+k*1.078],[side*2.757,h+2.636,.9+k*1.078],.163,ink,'neighbour',7)
      box(mass,[side*8.287,h/2,-6.267],[.195,h,.172],stone)
    }
  }
  bake(stonework);bays.finish(g)
  const trim=group(g)
  fine.finish(trim)
  mesh(g,panes.geometry(),glazed,[0,0,0],'neighbour')
  mesh(g,warm.geometry(),dusk,[0,0,0],'neighbour')
  return (v:Frame)=>{
    trim.visible=!v.mobile||v.distance<108
    dusk.emissiveIntensity=(v.grid?v.night:0)*1.68
  }
}
