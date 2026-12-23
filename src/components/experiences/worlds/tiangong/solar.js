import * as T from 'three'
import {box,cable,canvasTex,cyl,group,metal,pi,plane,random,rod} from './kit.js'
import {wings} from './dimensions.js'

// A texture tile spans two folds and the full width of one blanket.
// The repeated lines describe the visible pitch, not a flight cell count.
function solarSkin(flexible){
 const cell=canvasTex(768,flexible?320:512,(c,w,h)=>{
  const rng=random(124)
  c.fillStyle='#070b16';c.fillRect(0,0,w,h)
  for(let x=0;x<w;x+=32)for(let y=0;y<h;y+=16){
   const l=10+Math.round(rng()*9)
   c.fillStyle=flexible?'rgb('+(l-8)+','+(l-5)+','+(l+8)+')':'rgb('+(l-6)+','+(l+2)+','+(l+28)+')'
   c.beginPath();c.roundRect(x+.45,y+.32,31.1,15.36,1.8);c.fill()
   c.fillStyle=flexible?'rgba(134,144,155,.085)':'rgba(105,125,168,.14)'
   for(let i=0;i<6;i++)c.fillRect(x+3+i*5.1,y+1,.51,14)
   c.fillStyle=flexible?'rgba(148,151,152,.115)':'rgba(150,150,151,.17)';c.fillRect(x,y,32,.56);c.fillRect(x,y,.57,16)
   c.fillStyle=flexible?'#514e43':'#978768';c.fillRect(x+12,y,6,.88)
  }
  if(!flexible)return
  for(let x=128;x<w;x+=128){
   c.fillStyle='#524c44';c.fillRect(x-2.24,0,4.48,h)
   c.fillStyle='#bdbba6';c.fillRect(x-.68,0,1.36,h)
   for(let j=4;j<h;j+=32){c.fillStyle='#d4c8a0';c.fillRect(x-2.7,j,5.4,2.3)}
  }
  for(let y=0;y<=h;y+=h/2){
   c.fillStyle='#494043';c.fillRect(0,y-3.79,w,7.58)
   c.fillStyle='#9e978b'
   for(const d of [-3.47,.96])c.fillRect(0,y+d,w,2.51)
  }
  for(const x of [0,w-24]){
   c.fillStyle='#7e351c';c.fillRect(x,0,24,h)
   for(let y=0;y<h;y+=16){
    c.fillStyle='rgba(255,173,70,'+(.035+rng()*.24)+')';c.fillRect(x,y,24,9)
   }
  }
 },true)
 // Let the scene lighting and actual view angle drive the reflection.
 // No painted horizon or moving sinusoidal flare on the rigid panels.
 if(!flexible)return metal(0xc8d5ed,.64,.35,{map:cell,side:T.DoubleSide,envMapIntensity:.37})
 // A slight alternating tilt on the two folds and small differences
 // between cells break up the highlight. Keep the envelope planar.
 const slopes=canvasTex(192,160,(c,w,h)=>{
  const rng=random(218)
  for(let x=0;x<w;x+=8)for(let y=0;y<h;y+=8){
   const dx=Math.round(127.5+(rng()-.5)*31)
   const dy=Math.round(127.5+(rng()-.5)*39+(y<h/2?14:-14))
   c.fillStyle='rgb('+dx+','+dy+',255)';c.fillRect(x,y,8,8)
  }
 },true,false)
 return metal(0xe4e4f4,.734,.225,{
  map:cell,normalMap:slopes,normalScale:new T.Vector2(.174,.174),
  side:T.DoubleSide,envMapIntensity:.238
 })
}

function laminate(g,mat,x,z,len,width){
 const p=plane(g,mat,x,0,z,width,len)
 p.rotation.x=-pi/2;p.rotation.z=-pi/2
 p.castShadow=true
}

// Tianhe fig. 8A and the Wentian array close-up resolve the light chords
// and fine diagonal members. Bay count and section are schematic.
function lattice(g,m,start,end){
 const rails=[[.099,-.172],[.099,.172],[-.198,0]]
 for(const [y,z] of rails)rod(g,m.silver,[start,y,z],[end,y,z],.014,6)
 const count=Math.round((end-start)/.385)
 const pitch=(end-start)/count
 for(let j=0;j<=count;j++){
  const x=start+j*pitch
  const frame=rails.map(([y,z])=>[x,y,z])
  for(let i=0;i<3;i++){
   const a=frame[i],b=frame[(i+1)%3]
   rod(g,m.socket,a,b,.0055,4)
   if(i<2&&j<count){
    // Two diagonal runs converge on the third chord in the next bay.
    rod(g,m.edge,a,[x+pitch,...rails[2]],.006,4)
   }
  }
 }
}

function drive(g,m,core,start){
 const reach=start-1.34
 // The narrow shaft emerges from the rotary joint. The sleeved canister
 // sits against the inboard frame, with the open truss beyond it.
 const base=core?1.62:2.92
 const shell=group(g);shell.rotation.y=pi/2
 cyl(shell,m.lacquer,1.34+reach*.5,.078,reach,.078,0,0,12)
 cyl(shell,m.silver,1.57,.124,.2)
 cyl(shell,m.sheet,(start+base)/2,.258,start-base,.258,0,0,16)
 for(const t of [.05,.35,.65,.95]){
  const z=base+(start-base)*t
  cyl(shell,m.silver,z,.273,.033,.273,0,0,16)
  box(shell,m.lacquer,0,.267,z,.185,.065,.063)
 }
 for(const s of [-1,1]){
  box(shell,m.lacquer,s*.074,.25,(base+start)/2,.025,.036,start-base)
  box(shell,m.silver,s*.155,.214,base+.071,.077,.045,.103)
 }
 // Lugs and short harnesses on the outside of the canister.
 for(const s of [-1,1]){
  box(g,m.lacquer,start-.085,.016,.443*s,.102,.093,.394)
  box(g,m.silver,start-.093,.07,.518*s,.121,.078,.088)
  box(g,m.edge,start-.051,.095,.518*s,.038,.086,.049)
  for(const t of [.186,.412,.741]){
   const x=base+t*(start-base)
   box(g,m.lacquer,x,.204,s*.178,.062,.099,.091)
   box(g,m.silver,x,.235,s*.199,.036,.072,.06)
  }
  cable(g,m.foil,[[1.46,.156,s*.06],[base-.12,.118,.09*s],[base+.04,.248,.12*s],[base+.481,.234,.191*s],[start-.24,.221,.177*s],[start-.095,.057,.272*s]],.016)
  cable(g,m.white,[[base+.057,.215,.154*s],[base+.109,.336,.153*s],[base+.23,.342,.106*s],[base+.264,.243,.111*s]],.014,10)
 }
}

function blanket(g,m,start,end,dz,width,core){
 const cap=.44,edge=.083
 const len=end-start,span=len-2*cap
 // In the lab photo a transverse strip lies about 73% of the way out.
 // It leaves the deployer and the gap between the two blankets open.
 const pairs=core?11:22,step=span/pairs
 for(let i=0;i<pairs;i++){
  const x=start+cap+(i+.5)*step
  if(!core&&i===16){
   box(g,m.pvStrip,x,0,dz,step,.022,width)
   for(const s of [-1,1]){
    box(g,m.edge,x+s*(step/2-.024),0,dz,.026,.033,width)
    for(const t of [-1,1]){
     for(let k=0;k<2;k++)box(g,m.silver,x+.32*s,0,dz+t*(width/2-.16-k*.20),.068,.031,.077)
    }
   }
  }else{
   laminate(g,m.pv,x,dz,step,width)
   for(const s of [-1,1]){
    const z=dz+s*(width-edge)/2
    box(g,m.pvTape,x,0,z,step,.016,edge)
    for(const u of [-.5,0]){
     box(g,m.copper,x+step*u,0,z,.065,.028,edge+.022)
     box(g,m.silver,x+step*u,0,z,.021,.032,edge*.57)
    }
   }
  }
 }
 for(const s of [-1,1]){
  const x=s<0?start:end
  box(g,m.pvTape,x-s*cap/2,0,dz,cap,.014,width)
  box(g,m.copper,x,0,dz,.069,.065,width+.016)
  const rail=s<0?start-.069:end+wings.tipInset-.034
  box(g,m.silver,rail,0,dz,s<0?.138:.057,s<0?.13:.065,width+.052)
  for(let k=-2;k<=2;k++){
   const z=dz+k*width*.241
   box(g,m.gray,rail,0,z,.065,.107,.087)
   if(s>0)rod(g,m.silver,[x,0,z],[rail,0,z],.009,4)
   else{
    box(g,m.lacquer,rail-.047,.027,z,.093,.101,.137)
    for(const u of [-1,1])box(g,m.silver,rail-.017,.052,z+u*.053,.124,.074,.026)
    box(g,m.socket,rail-.034,.083,z,.044,.02,.049)
   }
  }
 }
}

export function flexibleWings(g,m,core,tilt){
 m.pv??=solarSkin(true)
 const start=core?wings.coreStart:wings.start
 const tip=(core?wings.coreSpan:wings.span)/2
 const width=core?wings.coreWidth:wings.width
 const gap=core?wings.coreGap:wings.gap
 const size=(width-gap)/2,z=core?wings.coreAxis:0
 for(const side of [-1,1]){
  const wing=mount(g,m,z,side,tilt)
  drive(wing,m,core,start)
  lattice(wing,m,start,tip-.034)
  for(const x of [start-.069,tip-.034]){
   box(wing,m.silver,x,0,0,.059,.066,gap+.12)
   box(wing,m.gray,x,-.055,0,.065,.32,.409)
  }
  for(const s of [-1,1])blanket(wing,m,start,tip-wings.tipInset,s*(size+gap)/2,size,core)
 }
}

function mount(g,m,z,side,tilt){
 const base=group(g,0,0,z)
 // Reverse the local span without inverting the sun-facing side.
 if(side<0)base.rotation.y=pi
 const joint=group(base);joint.rotation.y=pi/2
 cyl(joint,m.gray,.81,.31,1.47)
 cyl(joint,m.lacquer,1.22,.37,.53)
 cyl(joint,m.rail,1.4,.39,.12)
 const wing=group(base);wing.rotation.x=side*tilt
 return wing
}

/** @param {{axis:number, start:number, span:number, chord:number, panels:number,
 *    panel?:number, gap?:number, thickness?:number}} dimensions */
export function vehicleWings(g,m,dimensions){
 const {axis,start,span,chord,panels,panel,gap=0,thickness}=dimensions
 m.fixedPanel??=solarSkin(false)
 const cargo=panels===3,length=panel??(span/2-start)/panels
 for(const sign of [-1,1]){
  // The three views are consistent with nearly flat projected panels.
  // Only one representative orientation is shown.
  const wing=mount(g,m,axis,sign,0)
  const hub=cargo?1.62:1.79
  box(wing,m.edge,1.45+(hub-1.45)/2,0,0,hub-1.45,.238,.427)
  box(wing,cargo?m.gray:m.lacquer,hub+.08,0,0,.175,.144,.56)
  for(const side of [-1,1]){
   rod(wing,m.silver,[hub,0,side*.187],[start,0,side*(chord*.5-.027)],.018,6)
   rod(wing,m.silver,[hub+.08,0,side*.144],[start,0,side*.203],.021,6)
  }
  for(let j=0;j<panels;j++){
   const x=start+j*(length+gap)+length/2
   laminate(wing,m.fixedPanel,x,0,length-.032,chord-.038)
   for(const s of [-1,1]){
    box(wing,m.edge,x,0,s*(chord-.023)/2,length,thickness??.04,.023)
    box(wing,m.silver,x+s*(length-.018)/2,0,0,.018,thickness??.047,chord-.046)
    // Two rows of three light marks on each board in the fly-around.
    if(cargo)for(const t of [-1,0,1])box(wing,m.silver,x+s*length*.263,0,t*chord*.369,.113,.012,.191)
   }
   if(gap&&j>0)for(const t of [-1,1]){
    const at=x-(length+gap)*.5
    box(wing,m.gray,at,0,t*chord*.26,gap+.022,.022,.092)
    rod(wing,m.silver,[at,0,t*chord*.26-.045],[at,0,t*chord*.26+.045],.016,6)
   }
   if(!cargo)box(wing,m.pvStrip,x,0,0,.019,.019,chord)
  }
 }
}
