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
// Low headdress seated against the underside, a broad jaw, arched lids
// and a wedge-shaped nose. See the Hubei Provincial Museum detail in SOURCES.
const recess=20
oval(figure,[
  [.769,.028,.028,.15,.029],[.782,.043,.047,.24,.019],[.798,.056,.06,.29,.017],
  [.824,.07,.066,.11,.011],[.851,.076,.072,.29,.009],[.867,.079,.072,.24,.007],
  [.882,.079,.067,.11,.005],[.901,.08,.073,.28,.004],[.928,.078,.069,.22,.002],
  [.946,.071,.064,.12],[.966,.053,.052],
],face,26)
oval(figure,[
  [.93,.071,.071,.13],[.943,.074,.073,.46],[.959,.067,.068,.13],
  [.967,.083,.078,.33],[.978,.085,.08,.3],[.989,.081,.075,.51],
  [1,.069,.067,.16],[1,.001,.001,.16],
],bronze,22)
oval(figure,[[.939,.077,.074,.24],[.946,.081,.076,.39],[.951,.079,.075,.28]],sash)
// The nasal bridge and mouth are continuous facets, not painted marks.
oval(figure,[
  [.835,.013,.005,.17,.079],[.839,.026,.011,.24,.081],[.848,.023,.016,.55,.085],
  [.874,.014,.017,.42,.079],[.905,.006,.006,.28,.074],
],face,10)
bead(figure,0,.835,.077,.018,.004,.008,recess,.05,10,4)
castTube(figure,[[-.033,.813,.072,.002],[0,.815,.078,.004],[.033,.813,.072,.002]],recess,7,8,.05)
bead(figure,0,.808,.077,.023,.004,.005,face,.28,10,4)
for(const s of [-1,1]){
  const arc=(points,kind=bronze,segments=9,steps=9,wear=.19)=>castTube(figure,
    points.map(([x,y,z,r])=>[s*x,y,z,r]),kind,segments,steps,wear)
  arc([[.078,.697,0,.058],[.134,.697,0,.05],[.189,.732,0,.043],[.227,.766,.003,.037],
    [.232,.824,.006,.034],[.231,.899,.008,.03],[.228,.946,.009,.027]],bronze,13,17)
  // Palms turned up to the beam. Fingers curl over the front lip,
  // with a short opposing thumb on the inside of each wrist.
  arc([[.229,.916,.006,.025],[.23,.95,.013,.032],[.231,.974,.029,.043],
    [.235,.973,.053,.036]],face,12,8,.23)
  for(let i=0;i<4;i++) {
    const x=.204+i*.02, tip=.992+.01*sin(i)
    arc([[x,.969,.038,.013],[x,.962,.061,.012],[x+.004,.968,.075,.011],
      [x+.008,tip,.081,.01],[x+.007,tip+.015,.078,.004]],face,6,6,.33)
  }
  arc([[.205,.949,.026,.017],[.19,.962,.04,.015],[.176,.975,.056,.012],
    [.175,.988,.069,.006]],face,7,7,.42)
  turn(figure,vec(s*.23,.902,.008),up,[[.029,0,.21],[.033,.004,.45],
    [.033,.016,.33],[.029,.018,.31]],12,sash)
  // Scroll ears with an inset ear well.
  bead(figure,s*.078,.869,.003,.02,.034,.015,face,.17,10,6)
  bead(figure,s*.082,.869,.014,.01,.021,.005,recess,.04,9,4)
  arc([[.078,.891,.015,.006],[.094,.881,.014,.006],[.086,.856,.016,.008],
    [.076,.846,.013,.005]],face,7,7,.41)
  arc([[.012,.875,.074,.003],[.036,.875,.07,.006],[.061,.879,.05,.002]],recess,6,6,.025)
  arc([[.014,.876,.075,.003],[.033,.884,.072,.005],[.062,.881,.051,.002]],face,7,6,.47)
  arc([[.016,.873,.075,.003],[.036,.869,.073,.004],[.057,.875,.054,.001]],face,6,6,.22)
  arc([[.009,.895,.078,.005],[.039,.903,.071,.008],[.068,.897,.042,.004]],bronze,8,7,.32)
  arc([[.078,.737,.049,.009],[.042,.67,.058,.008],[.016,.638,.064,.009]],sash,7,6)
  arc([[.044,.473,.048,.006],[.049,.291,.054,.006],[.073,.054,.052,.007]],bronze,6,6)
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
for(const x of [-1.083,.923]){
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

