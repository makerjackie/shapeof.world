import * as T from 'three'
import { build, group, PI, type Workshop } from './workshop'
import {
  deck, gateMarks, ink, line, nickel, Panels, railY, ruby,
  steel, stopX, warm, type Finishes, type Mark,
} from './metro-kit'
import { Riders } from './metro-people'

const west=-39.5,east=15.5,length=east-west
const screenZ=4.787, deckEdge=4.935

function lining(c:Workshop,a:number,b:number){
  const r=3.12
  for(let i=0;i<14;i++){
    const angle=(i+.5)*PI/14
    const y=1.83+r*Math.cos(angle),z=line-r*Math.sin(angle)
    c.box((a+b)/2,y,z,b-a,.204,.724,i%2?0xcfc9bc:0xc3bdb0,'wall',0,-angle)
  }
  for(let x=a+.7;x<b;x+=2.24){
    for(let i=0;i<14;i++){
      const angle=(i+.5)*PI/14
      const y=1.83+(r-.15)*Math.cos(angle),z=line-(r-.15)*Math.sin(angle)
      c.box(x,y,z,.098,.118,.715,0xaaa497,'wall',0,-angle)
    }
    c.box(x,2.16,line-2.857,.23,1.57,.112,0x1c2b36,'black')
    c.rod([x,2.92,line-2.88],[x,3.31,line-2.88],.108,0xffda9e,'light')
  }
  for(const k of [0,1,2])c.rod([a,1.14+.18*k,line-2.81],[b,1.14+.18*k,line-2.81],.072,k===1?0x905643:ink,'paint',8)
}

function track(c:Workshop,mobile:boolean) {
  lining(c,east,80)
  c.box(20.25,-.692,5.118,119.5,.739,6.31,0xa9a398,'wall')
  c.box(20.25,-.464,line,119.5,.361,3.391,0x8b857a,'wall')
  for(let x=-39.2;x<80;x+=.672){
    c.box(x,-.223,line,.247,.146,2.284,0x666872,'wall')
    const detail=!mobile&&x>-26&&x<12
    for(const k of [-1,1]) {
      const z=line+k*.719
      c.box(x,-.144,z,.216,.047,.363,0x32434c,'paint')
      if(detail)for(const s of [-1,1]){
        c.box(x,-.11,z+s*.129,.125,.044,.081,0x94785e,'paint')
        c.rod([x,-.093,z+s*.129],[x,-.066,z+s*.129],.036,steel,'steel',6)
      }
    }
  }
  for(const k of [-1,1]) {
    const z=line+k*.719
    c.box(20.25,-.084,z,119.5,.108,.039,0x69584d,'paint')
    c.box(20.25,-.019,z,119.5,.038,.089,0xc1c5bc,'steel')
    c.box(20.25,-.141,z,119.5,.035,.148,steel,'steel')
    c.rod([-39.5,-.069,line+k*1.416],[80,-.069,line+k*1.416],.057,0x364751,'paint',8)
  }
  c.box(20.25,4.908,line+.104,119.5,.095,.123,0x665856,'steel')
  c.box(20.25,4.833,line+.104,119.5,.035,.054,0xcd885f,'steel')
  for(let x=-38;x<80;x+=4.5)c.box(x,5.192,line+.104,.082,.625,.128,0x989fa8,'steel')
}

/** A local low point and a pair of submersible pumps. This pit is separate
 * from the road drainage and stays below the running rails. */
function sump(c:Workshop) {
  const x=-8.24,z=9.089
  const lo=x-1.449,hi=x+1.449
  c.box((lo-39.5)*.5,-.692,z,39.5+lo,.739,1.704,0xb4aea2,'wall')
  c.box((hi+80)*.5,-.692,z,80-hi,.739,1.704,0xb4aea2,'wall')
  c.box(x,-1.165,z,2.898,.174,1.713,0xb4aea2,'wall')
  c.box(x,-.948,z,2.89,.301,1.691,0x3f9ab8,'paint')
  c.box(x,-.741,z-.766,2.894,.882,.119,0x53626a,'wall')
  c.box(x,-.319,z+.793,2.962,.084,.118,0x8c9ca2,'steel')
  for(let i=0;i<13;i++) c.box(x-1.333+i*.222,-.282,z,.088,.069,1.593,steel,'steel')
  for(const sign of [-1,1]){
    const u=x+sign*.569
    c.rod([u,-.983,z],[u,-.569,z],.195,0x317989,'paint',13)
    c.rod([u,-.591,z],[u,-.501,z],.211,0x5d848b,'paint',13)
    c.bend([[u,-.756,z],[u+.287,-.756,z],[u+.287,.324,z],[u+.287,.324,z-.378]],.056,0x528294,'paint',.135,7)
    c.rod([u+.287,-.051,z],[u+.287,.081,z],.079,0x627d89,'steel',9)
  }
  c.rod([x-.41,.324,z-.378],[x+1.287,.324,z-.378],.069,0x557684,'paint',8)
  c.rod([x+1.237,.281,z-.378],[x+1.237,1.071,z-.378],.069,0x557684,'paint',8)
  for(let j=0;j<4;j++)c.box(x-1.175,-.49-j*.139,z+.652,j%2?.188:.134,.037,.044,0xe3d8b6)
}

function islands(c:Workshop,p:Panels,shade:Mark) {
  c.box(stopX,-1.63,4.179,length,.796,11.769,0xa9a398,'wall')
  c.box(stopX,.086,1.914,length,1.971,6.022,0xb4aea2,'wall')
  c.box(stopX,1.134,1.915,length,.14,6.04,0xd6d9d3)
  // A narrow section of the near island shows the train floor at platform
  // level while keeping the axle and drainage cut visible underneath.
  c.box(stopX,1.133,9.089,length,.138,1.701,0xcdd0ca,'wall')
  c.box(stopX,1.049,9.919,length,.081,.093,0x516675,'steel')
  c.box(stopX,1.169,9.944,length,.044,.047,0xe3b868)
  for(let x=west+.782;x<east;x+=4.485) {
    if(Math.abs(x+8.24)<1.628)continue
    c.box(x,.369,9.505,.113,1.444,.218,0x4d626f,'steel')
    c.box(x,.943,9.514,.419,.229,.272,0x667582,'paint')
    c.box(x,-.278,9.518,.336,.177,.449,0x637480,'wall')
  }
  c.box(stopX,3.185,-1.138,length,4.716,.166,0xe9e6dc,'wall')
  c.box(stopX,3.106,-1.034,length,.316,.063,ruby)
  c.box(stopX,1.384,-1.047,length,.363,.136,0x576874)
  for(let x=west+.53;x<east;x+=.942)c.box(x,3.22,-1.046,.019,4.163,.03,0x788482)
  for(let y=1.932;y<5;y+=.707)c.box(stopX,y,-1.044,length,.017,.025,0x77858a)
  for(let j=0;j<10;j++){
    const x=west+2.75+j*5.5
    shade(x,1.207,1.07,1.177,.917)
    c.box(x,3.281,1.217,.567,4.164,.653,0xb6bfc1,'wall')
    c.box(x,2.54,1.217,.593,.185,.673,ruby)
    c.box(x,1.429,1.217,.605,.444,.693,0x657783,'steel')
    c.box(x,5.072,1.217,.931,.483,.975,0x536475,'steel')
    c.box(x,5.253,4.153,.236,.191,10.42,0x8c9099,'steel')
    c.box(x,3.064,1.556,.491,.779,.036,0x244151)
    p.label('map',x,3.066,1.587,.448,.721)
    c.box(x,2.603,-.923,1.336,1.862,.147,0x1e3445)
    p.label(j%3===0?'map':'poster',x,2.603,-.835,1.227,1.752)
    if(j>=9)continue
    const u=x+2.736
    shade(u,.222,1.851,.872,.932)
    c.box(u,1.63,.206,2.538,.098,.552,0x557d8d)
    c.box(u,1.868,-.043,2.538,.486,.092,0x7298a3)
    for(const s of [-1,1])c.box(u+s*.914,1.431,.196,.123,.411,.402,steel,'steel')
    for(let k=-2;k<=2;k++)c.box(u+.507*k,1.696,.207,.477,.055,.497,0x769eab)
    p.label(j%2?'station':'route',u,3.124,-.963,3.381,j%2?.562:.363)
  }
  for(let z=-.494;z<=9.689;z+=.42){
    if(Math.abs(z-6.65)<.68)continue
    c.box(stopX,5.217,z,length,.166,.089,0xcfcac0)
  }
  for(const z of [.207,2.611,4.693,8.101,9.732]){
    c.box(stopX,5.028,z,length,.103,.183,0xa9b0b0)
    c.box(stopX,4.954,z,length,.058,.144,warm,'light')
  }
  // Suspended station names are visible above a stopped train from the cut.
  for(const [i,x] of [-33.563,-22.172,-10.213,1.38,11.648].entries()){
    for(const k of [-1,1])c.rod([x+k*1.73,4.834,8.497],[x+k*1.73,5.381,8.497],.027,steel,'steel',7)
    c.box(x,4.641,8.497,4.544,.803,.173,0x102939)
    p.label('station',x,4.641,8.599,4.422,.736)
    if(i===4)continue
    c.box(x+4.41,4.672,8.502,2.447,.715,.183,0x162b33)
    c.box(x+4.41,5.104,8.513,.038,.447,.059,steel)
    p.label('exit',x+4.41,4.672,8.612,2.304,.622)
  }
}

function screenWall(c:Workshop,p:Panels,shade:Mark) {
  c.box(stopX,3.629,screenZ,length,.483,.189,0x354b58)
  c.box(stopX,3.43,screenZ+.104,length,.038,.023,0xffda95,'light')
  c.box(stopX,3.869,screenZ,length,.041,.231,nickel,'steel')
  const fixed=(a:number,b:number)=>{
    const mid=(a+b)*.5,span=b-a
    c.box(mid,1.381,screenZ,span,.353,.106,0x6f8388)
    c.box(mid,1.596,screenZ,span,.061,.119,ruby)
    c.box(mid,2.227,screenZ,span,.047,.093,0xc7d4cc)
    p.glass(mid,2.469,screenZ,span,1.842)
    if(span>3.1)c.box(mid,2.301,screenZ,.12,2.191,.121,steel)
  }
  let edge=west
  for(const [i,x] of gateMarks.entries()){
    fixed(edge,x-.891)
    edge=x+.891
    for(const k of [-1,1]){
      const u=x+.891*k
      c.box(u,2.323,screenZ,.115,2.227,.159,steel)
      c.box(u,2.289,screenZ+.097,.054,.382,.061,ink)
      shade(u,screenZ,.325,.318,.875)
    }
    c.box(x,1.21,screenZ,1.854,.031,.258,nickel,'steel')
    p.label(i%3===2?'exit':'station',x,3.66,screenZ+.106,i%3===2?1.052:1.635,.279)
    c.box(x,4.563,screenZ,.062,1.373,.081,steel,'steel')
  }
  fixed(edge,east)
}

function slidingScreen(parent:T.Group,side:number,m:Finishes) {
  const leaf=group(parent,side<0?'Platform screens L':'Platform screens R')
  const p=new Panels()
  build(leaf,'Sliding screen leaves',c=>{
    const z=screenZ+.115
    for(const x of gateMarks) {
      const u=x+side*.421
      for(const k of [-1,1])c.box(u+k*.398,2.336,z,.043,2.083,.047,k===side?steel:ink)
      c.box(u,1.313,z,.839,.179,.047,steel)
      c.box(u,3.32,z,.839,.147,.061,steel)
      c.box(u,2.16,z,.798,.04,.046,0xc9d3c0)
      c.box(u,1.574,z,.793,.038,.045,ruby)
      p.glass(u,2.325,z,.782,1.871)
    }
  })
  p.finish(leaf,m,true)
  return leaf
}

/** The morning crowd is four batches, each at different doors, so that the
 * platform fills up instead of switching from empty to full. */
function waiting(parent:T.Group,mark:Mark,mobile:boolean) {
  const people=new Riders(mobile)
  for(const [i,x] of gateMarks.entries()){
    if(i%3!==1)continue
    const s=i%2?1:-1
    people.person(x+s*1.048,3.839, -s*.338,i%2?'phone':'waiting',i,mark)
    if(!mobile&&i%2)people.person(x-s*1.286,3.356,s*.232,'waiting',i+3,mark)
  }
  for(const i of [1,3,4,6,8]) {
    const x=west+5.486+i*5.5
    people.person(x-.521,.19,.028,i%3?'reading':'seated',i+4,mark)
    if(!mobile&&i%2)people.person(x+.526,.18,-.104,'seated',i+1,mark)
  }
  people.finish(parent)
  const none:Mark=()=>{}
  return Array.from({length:4},(_,wave)=>{
    const queue=new Riders(mobile), layer=group(parent,'Morning crowd '+wave)
    for(const [i,x] of gateMarks.entries()){
      const rows=mobile?2:4
      for(let k=wave%2;k<rows;k+=2){
        const s=(i+wave)%2?1:-1
        queue.person(x+s*(1.02+.36*((k*7+i)%3)),4.1-.78*k-(wave>1?.4:0),s*(.2+.17*((i+k)%4)),['phone','waiting','waiting','reading'][(i+k+wave)%4] as 'phone',i*3+k*5+wave,none)
      }
    }
    queue.finish(layer)
    layer.visible=false
    return layer
  })
}

export function station(root:T.Group,mobile:boolean,m:Finishes) {
  const local=group(root,'Tidewater Ave · platform level',[0,railY,0])
  const print=new Panels()
  const shade=deck(local,stopX,(deckEdge-1.105)*.5,length,deckEdge+1.105,true,mobile)
  deck(local,stopX,9.089,length,1.701,true,mobile)
  build(local,'Rails, service pit and mechanical platform edge',c=>{
    track(c,mobile)
    sump(c)
    islands(c,print,shade)
    screenWall(c,print,shade)
  })
  print.finish(local,m)
  const crowd=waiting(local,shade,mobile)
  const left=slidingScreen(local,-1,m),right=slidingScreen(local,1,m)
  const lamps=new T.InstancedMesh(new T.BoxGeometry(.195,.047,.043),
    new T.MeshBasicMaterial({color:0xf4a450,toneMapped:false}),gateMarks.length)
  lamps.name='Platform door state'
  const matrix=new T.Matrix4()
  gateMarks.forEach((x,i)=>lamps.setMatrixAt(i,matrix.makeTranslation(x,3.459,screenZ+.162)))
  local.add(lamps)
  return (open:number,rush:number)=>{
    crowd.forEach((layer,i)=>{layer.visible=rush>.2+.2*i})
    left.position.x=-.846*open
    right.position.x=.846*open
    lamps.material.color.setHex(open>=.99?0x52f6be:open>.001?0xffb832:0xa63c2a)
  }
}
