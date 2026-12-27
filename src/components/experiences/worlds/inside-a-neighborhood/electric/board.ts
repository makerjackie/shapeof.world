import * as T from 'three'
import { bake, box, group, mat, pipe, rod } from '../kit'
import { bound, ratings, VOLTS, type Circuit } from '../model'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bone, brass, carbon, fastener, lead, plate, porcelain, print, slate, steel, type, type Host } from './forms'

const ways:[Circuit,string][]=[
  ['main','main'],['light','lamp'],['general','socket'],['cool','ac'],
  ['bath','dryer'],['kitchen','hob'],['laundry','washer'],
]
const pitch=61, middle=3
const sides=[-1,1]
const ink=0x294758
const muted=0x637980
const amber=0xeb9845

/** Original pictograms are printed on the polycarbonate bezel above each breaker. */
function symbol(c:CanvasRenderingContext2D,k:Circuit) {
  c.lineWidth=2.3;c.lineJoin='round';c.lineCap='round'
  c.strokeStyle=c.fillStyle='#204051'
  const line=(...xy:number[])=>{
    c.beginPath();c.moveTo(xy[0],xy[1])
    for(let j=2;j<xy.length;j+=2)c.lineTo(xy[j],xy[j+1])
    c.stroke()
  }
  const circ=(x:number,y:number,r:number)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()
  }
  const rect=(x:number,y:number,w:number,h:number,r:number)=>{
    c.beginPath();c.roundRect(x,y,w,h,r);c.stroke()
  }
  switch(k){
    case 'main':
      c.lineWidth=3
      c.beginPath();c.arc(0,1,11,-.34*Math.PI,1.34*Math.PI);c.stroke()
      line(0,-13,0,0)
      break
    case 'light':
      c.beginPath();c.moveTo(-3.7,5.4);c.lineTo(-4.5,3)
      c.bezierCurveTo(-13,-3,-7.8,-12,0,-12)
      c.bezierCurveTo(7.8,-12,13,-3,4.5,3);c.lineTo(3.7,5.4);c.closePath();c.stroke()
      line(-3,9,3,9);line(-1.4,12.1,1.4,12.1)
      break
    case 'general':
      rect(-11.4,-11.4,22.8,22.8,4)
      line(0,-6.6,0,-2.6);line(-6.2,6,-4,2.1);line(6.2,6,4,2.1)
      break
    case 'cool':
      for(let i=0;i<6;i++){
        line(0,0,0,-12.3);line(-3.5,-9.6,0,-6.5,3.5,-9.6);c.rotate(Math.PI/3)
      }
      break
    case 'bath':
      c.beginPath();c.moveTo(-11,11);c.lineTo(-11,-5)
      c.bezierCurveTo(-11,-13,-.3,-14,.9,-8);c.stroke()
      line(-2,-1,1.3,-8,6.5,-3.9,-2,-1)
      for(let n=0;n<3;n++)line(.5+n*3.7,4-n*1.5,2.2+n*3.7,9.3-n*1.5)
      break
    case 'kitchen':
      rect(-10.1,-3.5,20.2,13,3.2)
      line(-13.2,0,-10.5,0);line(13.2,0,10.5,0)
      line(-10.1,-7,10.1,-7);line(-2,-10.7,2,-10.7)
      break
    case 'laundry':
      rect(-9.4,-12,18.8,24,2)
      circ(0,2.7,5.7);line(-9.4,-6,9.4,-6);line(-5,-9,-3,-9)
  }
}

function enclosure(g:Host){
  plate(g,[0,0,-55],[526,398,14],13,2.7,slate)
  plate(g,[0,0,-20],[525,397,66],12,1.7,bone,[[0,0,507,379,7]])
  plate(g,[0,0,13],[535,408,17.8],16,4.2,porcelain,[[0,0,472,338,9.3]])
  plate(g,[0,0,4.6],[481,346,11.4],8.6,2.23,lead,[[0,0,458,322,5]])
  plate(g,[0,0,-47],[497,370,6],7,.9,muted)
  for(const s of sides){
    for(const t of sides){
      fastener(g,s*246,t*178,22,5.3)
      box(g,[s*182,t*162,16],[41,7,6],steel,1.4)
    }
    const x=222*s
    box(g,[x,0,-25],[12,309,39],lead,1.92)
    for(let i=0;i<23;i++)box(g,[x,i*13-143,-4],[8,5,4],carbon,1.45)
    for(const j of [-1,1]) {
      const y=157*j
      box(g,[0,y,-32],[440,11,17],steel,2)
      box(g,[0,y,-13],[440,5.2,4.7],lead,1.35)
    }
  }
  box(g,[0,1,-22],[438,36,15],steel,2)
  for(const t of sides)box(g,[0,1+19*t,-15],[438,5.4,8.2],lead,1.2)
  // The wiring loom is cropped by the service channel rather than free in space.
  for(const [i,[k,pick]] of ways.entries()){
    const x=(i-middle)*pitch
    const row=group(g,[x,0,0],pick)
    for(const s of sides) {
      const r=k==='main'?5.15:k==='light'?2.6:3.45
      pipe(row,[[s*13,54,-4],[s*13,81,-4],[s*13,101,-27],[s*7,117,-27],[s*7,155,-27]],r,
        s>0?0xac412f:0x1e68a5,pick,11,10)
      rod(row,[s*13,62,-4],[s*13,71,-4],r+1.5,steel)
      pipe(row,[[s*13,-52,-1],[s*13,-74,-1],[s*17,-92,-21],[s*17,-155,-21]],r,
        s>0?0xa54a35:0x236296,pick,9,10)
      rod(row,[s*13,-63,-1],[s*13,-70,-1],r+1.4,lead)
    }
    box(row,[0,-141,-23],[52,13,11],brass,1.86)
    for(const s of sides)fastener(row,s*14,-141,-16.5,3.8)
    pipe(row,[[0,-141,-23],[0,-148,-23],[3,-156,-23]],3.78,0x38934c,pick,3)
    rod(row,[0,-141,-20],[0,-151,-20],1.1,0xe8d04f)
  }
  box(g,[0,-141,-28],[424,11,9],brass,1.42)
  // Perimeter details include panel latch, hinges and recessed air slots.
  box(g,[0,-185,21.8],[74,14,5.6],lead,2.3)
  box(g,[0,-186,25.1],[59,6,3],carbon,1.32)
  for(const s of sides){
    for(let i=0;i<14;i++)box(g,[s*(83+i*8),-185,21.99],[3.88,12.8,1.55],lead,.6)
    rod(g,[s*128,184,27],[s*211,184,27],6.7,steel)
    for(const i of [0,1,2])rod(g,[s*(134+i*29),184,27],[s*(148+i*29),184,27],8.83,bone)
  }
  box(g,[0,113,-8],[437,50,35],lead,3.1)
  box(g,[0,113,11],[433,43,7],bone,2.5)
  for(let i=0;i<ways.length;i++)box(g,[(i-middle)*pitch,113,15.4],[pitch-.5,41,4],porcelain,1.4,ways[i][1])
  print(g,[0,113,17.6],427,40,1024,c=>{
    ways.forEach(([k],i)=>{
      c.save();c.translate(pitch*(i+.5),20);symbol(c,k);c.restore()
      if(i){c.fillStyle='#b5b6ac';c.fillRect(i*pitch,4,.67,32)}
    })
  }).surface.userData.pass=true
}

function breaker(g:Host,i:number) {
  const [k,key]=ways[i],main=k==='main'
  const x=(i-middle)*pitch
  const unit=group(g,[x,0,0],key)
  box(unit,[0,0,-6],[58,124,31],main?ink:bone,3.33)
  box(unit,[0,0,16],[56.5,118,21],main?slate:porcelain,2)
  box(unit,[0,0,33],[55.6,95,27],main?ink:porcelain,2.6)
  for(const s of sides){
    for(const t of sides){
      rod(unit,[s*13,t*54,21],[s*13,t*54,27.5],6.81,main?carbon:slate,undefined,20)
      fastener(unit,s*13,t*54,27.5,3.64)
    }
    for(let n=0;n<4;n++)box(unit,[s*(8.36+n*4.82),42.8,46.77],[2.11,4.87,1.1],main?slate:lead,.43)
  }
  box(unit,[0,2,47.15],[43,40,3.21],main?carbon:lead,1.42)
  box(unit,[0,2,49],[37,35,2.48],carbon,1)
  box(unit,[0,-24,46.66],[46.2,3.67,1.54],main?amber:muted,.44)
  box(unit,[14,32,47.12],[12.4,7.51,1.92],lead,.96)
  box(unit,[-14,32,47.12],[12.4,7.51,1.92],slate,.96)
  box(unit,[-14,32,48.38],[9.6,5.35,2.5],main?amber:steel,.91)
  return {x,k,key}
}

function lever(root:Host,x:number,key:string,main:boolean) {
  const pivot=group(root,[x,2,51],key)
  const handle=main?amber:ink
  rod(pivot,[-17,0,0],[17,0,0],4.9,slate)
  box(pivot,[0,0,6.24],[25,12,15],handle,1.77)
  box(pivot,[0,0,14.1],[36,13.8,8.1],handle,1.71)
  for(let n=0;n<3;n++)box(pivot,[0,n*3.13-3.13,18.17],[30.25,1,1.17],main?0xffcd83:muted,.39)
  bake(pivot)
  const flag=mat(0xbc4032,.34)
  box(root,[x+14,32,48.26],[10,5.38,1.26],flag,.48,key)
  return (closed:boolean,trip:boolean)=>{
    pivot.rotation.x=closed?-.737:.737
    flag.color.set(closed?0xb53927:trip?0xff9934:0x20876c)
    flag.emissive.set(trip?0xa4400e:0)
  }
}

/** One shared display texture is only repainted when a reading actually changes. */
function readings(g:Host,j:Journey){
  box(g,[0,-102,-2],[436,63,24],lead,3.68)
  for(let i=0;i<ways.length;i++)box(g,[(i-middle)*pitch,-102,12],[pitch-.32,59,9],carbon,1.77,ways[i][1])
  const {c,map,surface,material}=print(g,[0,-102,16.83],427,53,1280,()=>{})
  surface.userData.pass=true
  material.emissiveMap=map;material.emissive.set(0xffffff);material.emissiveIntensity=.62
  let last=''
  return ()=>{
    const {e,d,o}=j
    const key=[Number(e.feed.grid),Number(o.sockets),...ways.map(([k])=>
      e.wattsBy[k]+'-'+d.trip[k]+'-'+Math.round(d.heat[k]*18))].join('/')
    if(key===last)return
    last=key
    c.clearRect(0,0,427,53)
    if(e.feed.grid) {
      ways.forEach(([k],i)=>{
        const x=i*pitch,mid=x+pitch*.5
        const trip=!!d.trip[k]
        const off=k==='general'&&!o.sockets||!!d.trip.main||trip
        const power=e.wattsBy[k]
        const ratio=power/(VOLTS*ratings[k])
        const alert=trip||ratio>1
        const col=alert?'#ff8767':off?'#b6c2bf':k==='main'?'#ffcd79':'#a2f0de'
        if(i){c.fillStyle='#364249';c.fillRect(x,5,.72,43)}
        if(off){
          if(trip){
            c.lineWidth=2.2;c.strokeStyle=c.fillStyle=col
            c.beginPath();c.moveTo(mid,8);c.lineTo(mid-11,27);c.lineTo(mid+11,27);c.closePath();c.stroke()
            type(c,'!',mid,20.9,12,col,800)
          }else type(c,'○',mid,21,25,col,600)
        }else{
          type(c,String(power),mid,19,17,col,600)
          type(c,'W',mid,33,8.1,col,500)
        }
        for(let n=0;n<10;n++){
          c.fillStyle=(!off&&n<Math.ceil(10*bound(ratio)))?col:'#37474d'
          c.fillRect(x+6.8+n*4.84,40,3.43,4.35)
        }
        const heat=d.heat[k]
        if(heat>.01) {
          c.fillStyle='#ff6736'
          c.fillRect(x+6.8,47.3,47*heat,2.53)
        }
      })
    }
    map.needsUpdate=true
  }
}
export function board(j:Journey):Assembly {
  const root=new T.Group()
  root.userData.pick='main'
  const body=group(root)
  enclosure(body)
  const switches=ways.map((_,i)=>breaker(body,i))
  const inscription=print(body,[0,-35,46.91],427,17,1024,c=>{
    ways.forEach(([k],i)=>{
      type(c,ratings[k]+' A',pitch*(i+.5),9,11.9,i?'#314453':'#e7eeeb')
    })
  })
  inscription.surface.userData.pass=true
  const updateReadings=readings(body,j)
  bake(body)
  body.traverse(obj=>{
    if(obj instanceof T.Mesh&&obj.material.map)obj.userData.pass=true
  })
  const levers=switches.map(({x,key,k})=>lever(root,x,key,k==='main'))
  return {
    root,
    update(){
      for(let i=0;i<ways.length;i++) {
        const [k]=ways[i],trip=!!j.d.trip[k]
        // Loss of the utility supply does not physically move a breaker handle.
        levers[i](!trip && (k!=='general'||j.o.sockets),trip)
      }
      updateReadings()
    },
  }
}
