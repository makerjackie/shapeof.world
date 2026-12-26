import * as T from 'three'
import { bake, ball, box, group, mat, mesh, rod, type Ink } from '../kit'
import type { Journey } from '../journey'
import { port, type Frame, type P } from '../plan'

// One full turn is 1 L. Only the small odometer strip changes texture.
function instrument(parent:T.Group) {
  const paper=document.createElement('canvas'), display=document.createElement('canvas')
  paper.width=paper.height=512;display.width=448;display.height=80
  const p=paper.getContext('2d')!,d=display.getContext('2d')!
  const ink='#202f3e',red='#b6372f'
  p.fillStyle='#f7f5e9';p.fillRect(0,0,512,512)
  p.strokeStyle=ink;p.lineWidth=4
  p.beginPath();p.arc(256,256,246,0,Math.PI*2);p.stroke()
  p.fillStyle=ink;p.textAlign='center';p.textBaseline='middle'
  p.font='bold 36px sans-serif'
  p.fillText('m³',256,77)
  p.fillStyle='#366181';p.fillRect(84,169,344,4)
  p.fillStyle=ink;p.font='bold 18px sans-serif'
  p.fillText('1 L',256,375)
  p.translate(256,312)
  for(let n=0;n<100;n++){
    const angle=n*Math.PI/50
    p.save();p.rotate(angle)
    p.fillStyle=n%10===0?red:ink
    p.fillRect(n%10===0?-2:-1,-156,n%10===0?4:2,n%10===0?18:n%5===0?13:7)
    p.restore()
    if(n%10===0){
      p.font='bold 22px sans-serif'
      p.fillStyle=red
      p.fillText(String(n/10),123*Math.sin(angle),-123*Math.cos(angle))
    }
  }
  const face=new T.CanvasTexture(paper), counter=new T.CanvasTexture(display)
  face.colorSpace=counter.colorSpace=T.SRGBColorSpace
  face.anisotropy=counter.anisotropy=4
  const faceMat=mat(0xffffff,.72,0,{map:face})
  const dial=mesh(parent,new T.CircleGeometry(.046,80),faceMat,[0,.066,0])
  dial.rotation.x=-Math.PI/2
  const odo=mesh(parent,new T.PlaneGeometry(.059,.01055),mat(0xffffff,.56,0,{map:counter}),[0,.06615,-.02384])
  odo.rotation.x=-Math.PI/2
  const needle=group(parent,[0,.067,.010])
  box(needle,[0,0,-.0097],[.00126,.00065,.033],0xc23b2f,.00029)
  box(needle,[0,0,.005],[.00261,.00069,.005],0xc23b2f,.00029)
  rod(needle,[0,-.0009,0],[0,.0015,0],.00285,0xab392f,'meter',22)
  rod(needle,[0,.0013,0],[0,.00183,0],.00143,0xcca072,'meter',18)
  bake(needle)
  d.font='bold 65px monospace';d.textAlign='center';d.textBaseline='middle'
  let last=''
  return (litres:number)=>{
    needle.rotation.y=-Math.PI*2*(litres%1)
    const next=String(Math.floor(litres*10)).padStart(8,'0').slice(-8)
    if(next===last)return
    last=next
    d.fillStyle=ink;d.fillRect(0,0,448,80)
    for(let i=0;i<8;i++){
      d.fillStyle=i<4?'#182632':'#9b362e'
      d.fillRect(i*56+1,3,54,74)
      d.fillStyle='#f6f3ea'
      d.fillText(next[i],i*56+28,43)
    }
    counter.needsUpdate=true
  }
}

export function meter(parent:T.Group,j:Journey){
  const root=group(parent,port.meter,'meter')
  root.rotation.y=-Math.PI/2
  const body=group(root)
  const bronze=mat(0xb1854e,.33,.79), light=mat(0xe2b174,.27,.72), black=mat(0x293139,.64,.2)
  const enamel=mat(0x287086,.32,.38),casing=mat(0x1d536a,.41,.26)
  const steel=mat(0xb9c3be,.31,.84)
  const pipe=mat(0x758886,.47,.36), grip=mat(0xc05335,.31,.13)
  const across=(a:number,b:number,r:number,c:Ink,sides=40,key='meter')=>
    rod(body,[a,0,0],[b,0,0],r,c,key,sides)
  // Real run along +z, from the vertical riser towards the apartment wall.
  across(-.183,.312,.0155,pipe)
  for(const side of [-1,1]){
    const at=(x:number)=>side*x
    across(at(.043),at(.082),.0175,bronze)
    across(at(.043),at(.066),.0202,bronze,8)
    across(at(.069),at(.092),.0186,light)
    for(let i=0;i<5;i++)across(at(.072+.0028*i),at(.073+.0028*i),.0193,bronze)
    across(at(.084),at(.091),.025,bronze)
    across(at(.091),at(.093),.0233,black)
    across(at(.093),at(.111),.0272,light,6)
    across(at(.111),at(.116),.0221,bronze)
    across(at(.116),at(.129),.0171,bronze)
    for(const x of [.118,.126])across(at(x),at(x+.002),.0179,light)
    const z=side*.033
    box(body,[0,-.046,z],[.065,.009,.016],bronze,.003)
    for(const s of [-1,1])rod(body,[s*.022,-.046,z],[s*.022,-.039,z],.005,light,'meter',6)
  }
  ball(body,[0,-.007,0],[.106,.08,.094],bronze,'meter',48)
  rod(body,[0,-.041,0],[0,.025,0],.039,bronze,'meter',56)
  function disk(y:number,r:number,h:number,c:Ink) {
    rod(body,[0,y,0],[0,y+h,0],r,c,'meter',80)
  }
  disk(.008,.048,.009,bronze);disk(.017,.0485,.002,black)
  disk(.019,.052,.009,light);disk(.028,.053,.033,casing)
  disk(.048,.055,.011,enamel)
  disk(.059,.052,.004,steel);disk(.063,.050,.0025,black)
  disk(.0654,.0469,.0003,enamel)
  for(let n=0;n<48;n++){
    const a=n*Math.PI/24
    const q:P=[Math.sin(a)*.0525,.0375,Math.cos(a)*.0525]
    box(body,q,[.0035,.016,.0027],enamel,.00066).rotation.y=a
  }
  for(const [r,y,thick,c] of [[.052,.059,.002,enamel],[.047,.066,.00115,steel],[.046,.066,.00062,black]] as const){
    const rim=mesh(body,new T.TorusGeometry(r,thick,8,66),c,[0,y,0])
    rim.rotation.x=-Math.PI/2
  }
  const glass=mat(0xe1f1fa,.09,.15,{transparent:true,opacity:.116,depthWrite:false})
  const crystal=mesh(body,new T.CircleGeometry(.046,66),glass,[0,.070,0])
  crystal.rotation.x=-Math.PI/2
  crystal.castShadow=false
  // Two lugs and a tipped-back protective cap.
  for(const x of [-.016,.016])box(body,[x,.057,-.05],[.013,.017,.018],casing,.002)
  rod(body,[-.025,.061,-.058],[.025,.061,-.058],.0046,steel,'meter',28)
  const cap=group(body,[0,.061,-.058])
  cap.rotation.x=1.10
  rod(cap,[0,-.005,-.053],[0,0,-.053],.0535,casing,'meter',64)
  rod(cap,[0,0,-.053],[0,.002,-.053],.048,enamel,'meter',64)
  mesh(cap,new T.TorusGeometry(.045,.0017,8,64),casing,[0,-.006,-.053]).rotation.x=Math.PI/2
  box(cap,[0,0,-.109],[.019,.004,.016],casing,.002)

  const valve=group(body,[.175,0,0],'valve')
  ball(valve,[0,0,0],[.064,.052,.052],bronze,'valve',36)
  for(const s of [-1,1]){
    rod(valve,[s*.015,0,0],[s*.046,0,0],.0198,bronze,'valve',28)
    rod(valve,[s*.031,0,0],[s*.044,0,0],.0241,light,'valve',6)
    rod(valve,[s*.044,0,0],[s*.0465,0,0],.021,black,'valve',32)
  }
  rod(valve,[0,0,0],[0,.038,0],.0133,bronze,'valve',28)
  rod(valve,[0,.033,0],[0,.043,0],.016,light,'valve',6)
  rod(valve,[0,.043,0],[0,.054,0],.0081,steel,'valve',22)
  const handle=group(root,[.175,.054,0],'valve')
  box(handle,[.032,0,0],[.095,.0055,.023],steel,.002)
  box(handle,[.064,.003,0],[.080,.0109,.0242],grip,.004)
  for(let i=0;i<6;i++)box(handle,[.08+i*.0035,.0084,0],[.0016,.001,.021],0xa3432e,.00049)
  rod(handle,[0,.0026,0],[0,.0105,0],.0098,light,'valve',6)
  rod(handle,[0,.0105,0],[0,.0125,0],.005,steel,'valve',24)
  bake(body);bake(handle)
  const updateDisplay=instrument(root)
  return {root,update(v:Frame){
    updateDisplay(j.d.used)
    handle.rotation.y=j.o.valveClosed?-Math.PI/2:0
  }}
}
