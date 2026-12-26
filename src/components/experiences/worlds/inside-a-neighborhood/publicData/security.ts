import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, roundPath } from '../kit'
import { aperture, body, disk, gold, ink, led, live, mint, panel, type Path, screw, tau, traffic } from '../communications/forms'
import { caps, chip, jack, parts, shield } from '../communications/pcb'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { smooth } from '../model'
import { reveal } from './lens'
import { alloy, board, carbon, dark, ice, removable, ring, signal } from './parts'

function frame(root:T.Group){
  const g=group(root),metal=alloy(),steel=dark(),rack=mat(0x385361,.43,.33)
  const power=live(),link=live()
  // A section of adjacent bays. The top of the selected bay stays on the rack.
  for(const s of [-1,1]){
    box(g,[329*s,0,37],[41,743,838],steel,7)
    box(g,[329*s,0,453],[37,742,21],carbon,3)
    box(g,[309*s,0,404],[11,734,64],metal,2)
    for(let i=-12;i<=12;i++){
      const y=i*29.5
      box(g,[330*s,y,464],[14,16,2],0x10171c,1)
      if(i%5===0)screw(g,[330*s,y,465],6)
    }
    box(g,[301*s,-47,235],[13,15,479],metal,2)
  }
  box(g,[0,0,-360],[656,735,43],carbon)
  box(g,[0,59,220],[602,5,488],steel,1)
  for(const i of [-2,-1,1,2]){
    const slot=group(g,[0,i*153,0])
    panel(slot,[0,0,65],[593,117,786],8,4,ink)
    panel(slot,[0,0,460],[615,118,36],8,3,rack)
    for(const s of [-1,1]){
      for(const y of [-41,41])screw(slot,[s*288,y,478],4.5)
      pipe(slot,[[s*260,-29,476],[s*260,-29,510],[s*260,29,510],[s*260,29,476]],6.5,steel,undefined,10)
    }
    panel(slot,[-186,0,480],[102,46,7],7,3,metal)
    panel(slot,[-186,0,483],[94,36,6],5,2,carbon)
    for(let k=0;k<8;k++)box(slot,[-220+k*10,0,487],[5,23,2],0x10161a)
    for(let k=-5;k<=5;k++)box(slot,[k*8-62,0,478],[3.6,49,3],0x1e343d,1.1)
    panel(slot,[126,0,479],[211,44,6],8,2,ink)
    for(let k=0;k<12;k++)panel(slot,[39+15.6*k,0,483],[8.7,12,3],3,1,k%5?link:power)
  }
  const backdrop=removable(g)
  return (on:boolean,active:boolean,visibility:number)=>{
    backdrop(visibility)
    led(power,on,'#83dcc1',.54)
    led(link,active,'#7fb7ca',.35)
  }
}

function cooling(g:T.Group,x:number,y:number){
  const chassis=group(g,[x,y,0]),rotor=group(chassis)
  const shroud=group(chassis),steel=dark()
  panel(shroud,[0,0,7],[92,92,14],9,2,steel)
  disk(shroud,[0,0,14.4],43,1.7,0x11191e,48)
  ring(shroud,[0,0,17],42,2.7,0x556570,48)
  for(const i of [-1,1])for(const j of [-1,1])screw(shroud,[i*39,j*39,14.3],3.5)
  for(let i=0;i<7;i++){
    const vane=group(rotor)
    vane.rotation.z=i*tau/7
    const v=new T.Shape()
    v.moveTo(9,-5);v.quadraticCurveTo(28,-6,37,-16);v.quadraticCurveTo(41,-5,39,5)
    v.quadraticCurveTo(25,12,9,1);v.closePath()
    const blade=mesh(vane,new T.ExtrudeGeometry(v,{depth:2,bevelSize:.5,bevelThickness:.6,bevelSegments:1,curveSegments:5}),0x46555d,[0,0,20])
    blade.rotation.x=.156
  }
  disk(rotor,[0,0,20],15.5,9,ink,36);disk(rotor,[0,0,25],10.5,1.6,0x78898a,34)
  for(let i=0;i<3;i++)disk(rotor,[5*Math.cos(i*tau/3),5*Math.sin(i*tau/3),26],1.5,.6,carbon)
  bake(shroud);bake(rotor)
  return rotor
}

/** Relief icons identify the message endpoints. They describe functions, not terminal numbers. */
function symbol(parent:T.Group,x:number,y:number,kind:'camera'|'speaker'|'display'|'bell'|'arrival',color:T.Material) {
  const g=group(parent,[x,y,0])
  panel(g,[0,0,4],[85,59,8],10,2.5,ink)
  panel(g,[0,0,8.6],[79,53,2],8,.7,0x27343f)
  const line=(points:number[][])=>pipe(g,points.map(([a,b])=>[a,b,10.5]),2.19,color,undefined,2.5)
  const dot=(a:number,b:number,r:number)=>disk(g,[a,b,10.5],r,2.3,color)
  if(kind==='camera'){
    line([[-19,-14],[-19,10],[-8,10],[-5,15],[5,15],[8,10],[19,10],[19,-14],[-19,-14]])
    ring(g,[0,-2,11],6.8,2,color,26)
  }else if(kind==='speaker'){
    line([[-20,-6],[-20,6],[-12,6],[-2,15],[-2,-15],[-12,-6],[-20,-6]])
    for(const r of [13,22])ring(g,[-1,0,11],r,2,color,18,1.54).rotation.z=-.77
  }else if(kind==='display'){
    line([[-21,-8],[-21,16],[21,16],[21,-8],[-21,-8]])
    line([[0,-8],[0,-15]]);line([[-9,-15],[9,-15]])
  }else if(kind==='bell'){
    line([[-15,-7],[-11,-2],[-10,8],[-4,13],[4,13],[10,8],[11,-2],[15,-7],[-15,-7]])
    dot(0,-14,3.2);dot(0,15,2.5)
  }else{
    line([[-20,-11],[-20,0],[-13,12],[13,12],[20,0],[20,-11],[-20,-11]])
    line([[-18,1],[18,1]]);dot(-13,-5,2.6);dot(13,-5,2.6)
    line([[-14,-12],[-14,-16]]);line([[14,-12],[14,-16]])
  }
}

function front(g:T.Group,lights:T.Material[]){
  const blue=mat(0x466778,.41,.37),metal=alloy(),graphite=dark()
  panel(g,[0,0,461],[614,116,24],9,3,blue)
  panel(g,[0,-36,473],[577,19,7],5,3,carbon)
  // A retained loop in each lead terminates in the moving cable comb.
  panel(g,[0,-58,494],[518,17,44],6,2,graphite)
  panel(g,[0,-58,515],[499,10,6],4,1,carbon)
  const jackets=[0x469699,0x7d72a5,0xcd9545,0x4882a1,0x806bb2]
  for(let i=0;i<5;i++){
    const x=(i-2)*103
    panel(g,[x,10,474],[87,43,8],6,2,graphite)
    const row=group(g,[x,9,481]);row.rotation.x=-Math.PI/2
    for(let m=0;m<4;m++){
      const c=m===1?jackets[i]:m===2&&i%2===1?0x88a5ae:undefined
      const dx=(m-1.5)*20,side=Math.sign(dx)
      jack(row,dx,0,0,c,'security')
      if(c){
        const tail=x+dx+side*11
        pipe(g,[[x+dx,9,504],[x+dx,9,537+i%2*5],[tail,-52,537+i%2*5],[tail,-58,516]],3.93,c,undefined,21,10)
        disk(g,[tail,-58,518],5.5,4,ink)
      }
      box(g,[x+dx,24,478.9],[9,4,2.4],c?lights[i]:0x182a31,1.1)
    }
    for(let m=0;m<10;m++)box(g,[x+(m-4.5)*7.5,-36,477],[3.7,12,2],0x0c1721)
  }
  for(const s of [-1,1]){
    for(const y of [-42,42])screw(g,[s*287,y,473],5.2)
    pipe(g,[[s*278,-26,471],[s*278,-26,525],[s*278,26,525],[s*278,26,471]],7.2,metal,undefined,15,12)
    box(g,[s*286,-34,254],[19,26,401],metal,3)
    box(g,[s*287,-34,218],[20,8,295],graphite,2)
  }
}

export function security(j:Journey):Assembly{
  const root=body('security'),pull=group(root)
  const rack=frame(root),chassis=group(pull),faces=group(pull,[0,-26,252])
  const guides=group(root)
  for(const s of [-1,1]){
    box(guides,[295*s,-37,239],[14,24,441],alloy(),2)
    box(guides,[295*s,-37,239],[15,6,418],carbon,2)
    for(const z of [46,418])rod(guides,[286*s,-37,z],[304*s,-37,z],6.1,ink)
  }
  const guideSkin=removable(guides)
  const metal=alloy(),lead=live(),ready=live()
  const lamps=[live(),live(),live(),live(),live()]
  panel(chassis,[0,-49,249],[575,12,421],5,2,metal)
  for(const s of [-1,1]){
    panel(chassis,[s*284,0,248],[11,105,411],4,1.5,metal)
    box(chassis,[s*278,42,245],[11,8,405],0x516775,2)
    for(let i=0;i<14;i++)box(chassis,[s*290,0,78+i*15],[1.6,58,5.8],carbon)
  }
  panel(chassis,[0,0,42],[564,99,11],8,2,carbon)
  front(chassis,lamps)
  aperture(chassis,[0,45,473],5,ready)
  for(const x of [-20,20])aperture(chassis,[x,44,473],3.5,lead)
  // Horizontal board. Local y points into the rack and local z is height.
  faces.rotation.x=-Math.PI/2
  const pcb=board(faces,[0,0,0],542,378,'#144e55')
  const heatsink=mat('#97aab2',.29,.67)
  for(const s of [-1,1]){
    chip(pcb,s*101,44,30,47,true)
    chip(pcb,s*131,44,17,42)
    parts(pcb,s*159,10,14,true)
    shield(pcb,s*96,119,43,46)
    caps(pcb,s*134,95,6,true)
    parts(pcb,s*102-26,79,15)
    for(let i=0;i<10;i++)box(pcb,[s*(66+i*7),170,2],[4,6,3],gold)
    parts(pcb,s*215-28,28,16)
    caps(pcb,s*211-22,51,5)
    shield(pcb,s*210,0,75,31)
  }
  const fans=[cooling(faces,-208,121),cooling(faces,208,121)]
  chip(pcb,0,33,84,82)
  panel(pcb,[0,33,6],[77,75,7],6,2,heatsink)
  panel(pcb,[0,33,10],[69,67,3.3],5,1.2,ink)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    const pin=box(pcb,[26*Math.cos(a),33+26*Math.sin(a),12],[6.2,3,1.5],gold)
    pin.rotation.z=a
  }
  disk(pcb,[0,33,12],21,3,0x162b33,48)
  ring(pcb,[0,33,14],15,2.3,lead,42)
  disk(pcb,[0,33,14],8.3,4,ready,28)
  chip(pcb,0,126,65,49,true)
  parts(pcb,-28,161,17)
  const routes:Path[]=[]
  const names=['camera','bell','speaker','display','arrival'] as const
  for(let i=0;i<5;i++){
    const x=(i-2)*103
    symbol(pcb,x,-98,names[i],lamps[i])
    const lane=52-12*Math.abs(i-2)
    const points:Path['points']=[[x-10,-194,27],[x,-145,22],[x,-78,17],[x,-lane,8],
      [x*.23,-lane+23,8],[x*.115,0,18],[0,33,18]]
    routes.push({points,r:5.1})
    for(const s of [-1,1])pipe(pcb,points.map(([a,b])=>[a+s*5.2,b,2.1]),1.34,0xc8a06a,undefined,9)
    for(let k=0;k<4;k++)panel(pcb,[x+(k-1.5)*20.7,-167,8],[18,31,16],2,1.3,carbon)
    for(let k=0;k<5;k++)box(pcb,[x-17+8.5*k,-176,16.6],[5,7,1.3],0x7d9196)
    parts(pcb,x-20,-65,12)
  }
  bake(chassis);bake(faces)
  const curves=routes.map(r=>roundPath(r.points,16).getLength()/140)
  const blank=routes.map(()=>false)
  const activity=[
    [true,false,false,false,true],
    [false,true,false,true,false],
    [false,false,true,false,false],
  ]
  const incoming=traffic(faces,routes,[[0,1,ice,0],[1,1,ice,0]])
  const outgoing=traffic(faces,routes,[[2,-1,signal,0],[3,-1,signal,0],[4,-1,signal,0]])
  return {root,update(v){
    const u=reveal(j,v),on=v.emergency,active=j.net.lan,t=v.time
    pull.position.z=435*u
    guides.position.z=pull.position.z*.5
    // Once the drawer is out, peel adjacent bays away on a reverse orbit.
    const front=(v.camera[2]-v.target[2])/Math.max(.01,v.distance)
    const context=1-smooth(u,.45,.94)*(1-smooth(front,-.32,.075))
    rack(on,active,context);guideSkin(context)
    const phase=Math.floor(t/4.5)%3
    const mode=j.track==='gate'?0:j.track==='call'?1:j.track==='broadcast'?2:phase
    const enabled=active?activity[mode]:blank
    led(ready,on,active?mint:'#ffb259')
    led(lead,active,'#b39aff',.88+.32*Math.sin(t*tau))
    for(let i=0;i<5;i++)led(lamps[i],on,enabled[i]?i<2?'#74deff':'#c198ff':'#7c9291',enabled[i]?1.46:.025)
    for(const fan of fans)if(on)fan.rotation.z=t*6.7
    // Trace only the highlighted path, with a hand-off at the central symbol.
    const phaseTime=(t%4.5)/4.5*3%1
    const source=mode===0?0:1,destination=4-mode
    const i=mode!==2&&phaseTime<.5
    incoming(phaseTime*2*curves[source],i?enabled:blank)
    outgoing((mode===2?phaseTime:Math.max(0,phaseTime*2-1))*curves[destination],i?blank:enabled)
  }}
}
