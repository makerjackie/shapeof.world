// Lacquered rails, decorated sleeves, posts and cast bearers. All coordinates
// in metres except the reusable bearer, exported with a unit height.
import { RACK as R, SEATS } from '../../src/components/experiences/worlds/bianzhong/layout.ts'
import { bake,grid,pack } from './bake.mjs'
import { bead,castTube,part,slab,surface,turn,up,vec } from './form.mjs'

const pi=Math.PI, tau=pi*2, {sin,cos}=Math
const rails=part(), figure=part(), base=part()
const dark=14, metal=12, sash=19, face=18, bronze=17
const axis=vec(0,0,1)

// An elliptical lathe with varying forward offset and depth.
function oval(g,path,kind,n=18) {
  grid(g,n,path.length-1,true,(u,v,i,j)=>{
    const [h,w,d,wear=.12,shift=0]=path[j], a=u*tau
    return surface(vec(w*sin(a),h,d*cos(a)+shift),kind,wear,u,h)
  })
}

// Flared robe, tied belt, neck and flat cap. A bronze figure has a
// frontal, almost architectural stance. Both palms touch the beam.
oval(figure,[
  [0,.109,.072,.54],[.022,.111,.074,.16],[.038,.099,.072],[.126,.088,.069],
  [.386,.072,.064],[.468,.068,.056],[.51,.072,.051],[.54,.065,.048],
  [.577,.069,.05],[.637,.113,.061],[.704,.126,.061],[.724,.124,.058],
  [.747,.061,.057],[.757,.042,.045],[.811,.044,.043],
],bronze)
oval(figure,[[.494,.079,.059,.47],[.505,.083,.06,.27],[.54,.081,.059,.49],[.546,.068,.051]],sash)
oval(figure,[
  [.777,.022,.032,.12,.016],[.794,.055,.05,.26,.012],[.829,.073,.061,.21,.004],
  [.875,.078,.068,.34,.003],[.901,.079,.064,.33],[.945,.069,.063],
],face,22)
oval(figure,[
  [.906,.079,.069],[.923,.082,.077,.1],[.948,.083,.075],[.96,.101,.076,.38],
  [.989,.098,.082],[1,.122,.095,.6],
],dark,20)
oval(figure,[[.902,.083,.073,.42],[.916,.085,.074,.27],[.923,.082,.076,.5]],sash)
bead(figure,0,.845,.073,.013,.031,.012,face,.53,10,5)
bead(figure,0,.811,.067,.026,.004,.006,dark,.21,9,4)
for(const s of [-1,1]){
  const arm=(points,kind=bronze,segments=10,steps=12)=>castTube(figure,
    points.map(([x,y,z,r])=>[s*x,y,z,r]),kind,segments,steps)
  arm([[.093,.688,0,.055],[.149,.697,0,.044],[.203,.728,0,.037],
    [.22,.765,0,.038],[.221,.857,.002,.029],[.215,.943,.005,.029],[.211,.985,0,.036]])
  arm([[.229,.954,.005,.025],[.217,.984,.005,.034],[.17,.984,0,.022]],face,9,5)
  for (const y of [.917,.935])turn(figure,vec(s*.215,y,.004),up,[[.034,-.006,.4],[.035,.006,.54]],9,sash)
  arm([[.079,.85,0,.017],[.077,.873,.018,.017],[.073,.824,.016,.011]],face,6,5)
  arm([[.009,.863,.065,.005],[.033,.866,.064,.008],[.06,.861,.049,.003]],dark,6,5)
  arm([[.008,.883,.069,.005],[.035,.89,.063,.006],[.061,.884,.044,.003]],face,6,5)
  arm([[.078,.737,.049,.009],[.042,.67,.058,.008],[.016,.638,.064,.009]],sash,7,6)
  arm([[.044,.473,.048,.006],[.049,.291,.054,.006],[.073,.054,.052,.007]],bronze,6,5)
}
// A diagonal scabbard and sword hilt at the belt.
castTube(figure,[[.159,.326,.057,.011],[.117,.435,.071,.019],
  [.046,.544,.081,.018],[-.047,.617,.079,.015]],dark,8,7)
castTube(figure,[[-.048,.571,.081,.011],[.001,.636,.083,.011]],metal,7,2)
bead(figure,-.054,.646,.086,.021,.018,.013,metal,.72,8,5)
bake([figure],false)
await pack('bearer',figure)

// Bell-shaped foot with three courses of bosses and hooked bronze scrolls.
turn(base,vec(),up,[
  [.399,0,.41],[.405,.017,.13],[.401,.034,.52],[.376,.042,.04],
  [.358,.092,.07],[.309,.161,.09],[.249,.195,.25],[.236,.205,.68],[.032,.208,.33],
],32,bronze)
for (let j=0;j<2;j++)for (let i=0;i<14;i++) {
  const r=.365-j*.064,y=.069+j*.079,a=(i+.5*j)*tau/14
  const p=(da,dh,dr,w)=>[(r+dr)*sin(a+da),y+dh,(r+dr)*cos(a+da),w]
  castTube(base,[p(-.174,.025,-.029,.012),p(-.093,.047,-.027,.017),p(.06,.04,-.012,.018),
    p(.126,.003,.014,.014),p(.03,-.023,.031,.012),p(-.035,0,.024,.009)],bronze,6,9,.51)
}
bake([base],true)
await pack('foot',base)

function assembly(cross,y,start,end,H,D,finish=10) {
  const pos=t=>cross ? [R.left,y,t] : [t,y,0]
  const beam=(x,w,h,d,material,edge)=>slab(rails,...pos(x),w,h,d,material,edge,cross?pi/2:0)
  beam((start+end)*.5,end-start,H,D,finish,.007)
  // Bands and the ends sheathed in relief-decorated bronze.
  const cap=y===R.top?.29:y===R.middle?.524:.682
  const ends=cross && y!==R.top?[end-cap/2]:[start+cap/2,end-cap/2]
  for(const x of ends){
    beam(x,cap,H+.035,D+.024,11,.013)
    for(const side of [-1,1])beam(x+side*(cap*.5-.023),.018,H+.041,D+.032,metal,.004)
    const size=H*.414
    for(let k=0;k<3;k++) {
      const cx=x+(k-1)*cap*.234
      const scroll=[]
      for(let j=0;j<=9;j++){
        const a=j*1.42,r=size*(1.-j*.079)
        const h=y+r*sin(a), l=cx+r*cos(a), z=.5*D+.015+size*.061*j
        scroll.push(cross ? [R.left+z,h,l,.012] : [l,h,z,.012])
      }
      castTube(rails,scroll,bronze,6,13,.43)
    }
  }
}

for(const y of [R.bass,R.middle]){
  const H=y===R.middle?.194:.207
  assembly(false,y,-R.length/2,R.length/2,H,.153)
  assembly(true,y,.079,R.depth-.096,H,.154)
}
for(const a of [R.first,R.second,R.third]){
  const cross=a===R.first
  assembly(cross,R.top,a[0]-.221,a[1]+.221,.124,.112,16)
  for(const x of a)turn(rails,cross?vec(R.left,R.middle,x):vec(x,R.middle,0),up,
    [[.039,.09,.4],[.042,.133,.33],[.026,.149],[.026,.465],[.044,.47,.58],[.041,.511,.38]],12,13)
}
// Two tall central posts run to the floor, the other six carry the top tier.
for(const x of [-1.12,1.108]){
  turn(rails,vec(x,0,.182),up,[[.097,.011],[.106,.044,.34],[.043,.077,.16],[.036,.084],
    [.032,1.12],[.044,1.16,.63],[.036,1.249],[.032,1.34],[.035,2.116,.36]],12,13)
  for(const y of [R.bass,R.middle])
    turn(rails,vec(x,y,.06),axis,[[.062,0,.4],[.069,.148,.39],[.039,.153,.45]],12,metal)
}
// The outer rims overhang the narrow sill. Seat their full width
// on three shallow pads that touch the floor.
for(const [x,z] of [[R.left,0],[R.left,R.end],[R.right,0]]) {
  turn(rails,vec(x,0,z),up,[
    [.388,-.007,.06],[.389,.014,.18],[.384,.024,.32],[.382,.042,.21],[.366,.044,.14],[.176,.044,.05],
  ],28,dark)
}
// A broad dark sill, with gilt edging along the lacquered foot.
for(const dy of [0,1]) {
  const w=dy?.402:.429
  slab(rails,0,.012+dy*.023,0,7.4,dy?.015:.038,w,dy?16:14,.004)
  slab(rails,R.left,.012+dy*.023,1.71,3.017,dy?.015:.038,w,dy?16:14,.004,pi/2)
}
for(const seat of SEATS){
  const {cross,x,y,z,lean,h,at,beam,jaw}=seat
  const local=(u,v,w)=> {
    const shift=(sin(lean)*v+cos(lean)*w)*h
    return [x+(cross?shift:u*h),y+(cos(lean)*v-sin(lean)*w)*h,z+(cross?-u*h:shift)]
  }
  const p=cross?vec(R.left,beam,at):vec(at,beam,0)
  const q=(height,off=0)=>[p.x+(cross?off:0),height,p.z+(cross?0:off)]
  if(lean){
    const r=h*.019+.004
    const path=[[-.069,1.128,.161],[-.02,1.085,.161],[.061,1.102,.161],[.062,1.171,.16]]
      .map(([u,v,w])=>[...local(u,v,w),r])
    path.push([...q(jaw+.026,-.051*h),r*1.22],[...q(beam-.081),r*1.07],[...q(beam-.052),r*1.36])
    castTube(rails,path,dark,6,10,.32)
    const pin=D=>cross?vec(R.left+D,beam,at):vec(at,beam,D)
    const cap=beam===R.bass?.063:.039
    turn(rails,pin(.074),cross?vec(1,0,0):axis,[
      [cap,.0,.36],[cap,.028,.56],[cap*.66,.037,.35],[.003,.047,.61],
    ],9,12)
    if(beam===R.bass) {
      for(const s of [-1,1]) {
        const limb=(l,t)=>[...pin(.118).add(cross ? vec(0,t,l) : vec(l,t,0)).toArray(),.013]
        castTube(rails,[limb(s*.031,.018),limb(s*.059,-.024),limb(s*.024,-.068),limb(s*.057,-.097)],bronze,6,6,.51)
      }
    }
  }else{
    const r=seat.style==='bo'?.015:.006
    const link=[[-.022,jaw+.03],[-.016,jaw-.063*h],[.018,jaw-.061*h],
      [.027,jaw+.013],[.0,beam-.021]].map(([v,w])=>[...q(w,v),r])
    castTube(rails,link,metal,6,8,.41)
  }
}
await pack('rails',rails,8192)

