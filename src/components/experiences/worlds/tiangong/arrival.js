// Arrival images show loads secured for launch. These additions are
// visible only in the photo comparison, not in the navigable aisle.
// Relative silhouettes are taken from CNS, never the contents or manifests.
import {SphereGeometry} from 'three'
import {group,box,plane,mesh,rod,cyl,cable,pi,sin,cos,torus} from './kit.js'
import {pack} from './fittings.js'

export function arrival(root,m,room){
 if(room===0)tianhe(root,m)
 if(room===1)wentian(root,m)
 if(room===2)mengtian(root,m)
}
function tianhe(root,m){
 // Loose harness loops in the lower left of the entry frame.
 const left=group(root,-.789,-.554,2.85)
 left.rotation.set(.028,.058,.021)
 pack(left,m,0,0,0,.433,.43,.428,2)
 box(left,m.ink,0,.016,.252,.36,.256,.023)
 plane(left,m.paper,0,.016,.266,.337,.233)
 for(let n=0;n<7;n++){
  const height=-.779+n*.054
  cable(root,[m.gasket,m.ink,m.tape,m.line][n%4],
   [[-1.113,height,2.964],[-.972,height-.029,3.187],[-.772,height-.17,3.235],
    [-.615,height-.113,3.192],[-.652,height-.014,2.98]],.006+n%3*.002,19)
 }
 const boxTop=group(root,.564,-.296,2.458)
 boxTop.rotation.set(.124,-.159,-.066)
 for(let s of [-1,1]){
  pack(boxTop,m,s*.152,.011,0,.275,.141,.53,2)
  cable(boxTop,m.webbing,[[s*.294,-.102,.393],[s*.238,.116,.326],
   [-s*.262,.133,-.157],[-s*.297,-.046,-.217]],.01,20)
 }
 // Bundles beyond the large case. Tie straps run into the deck fittings.
 for(let s of [-1,1]){
  const b=group(root,s*.678,-.592,1.05)
  b.rotation.y=-s*.071
  for(let j=0;j<2;j++)pack(b,m,.008*j,-.194+j*.411,0,.591,.377,.519,s<0?1:2)
  pack(root,m,s*.656,.885,2.452,.491,.233,.542,2)
  const k=group(root,s*.324,.864,2.048+s*.106)
  pack(k,m,0,0,0,.367,.356,.38,3)
  box(k,m.webbing,0,-.12,.206,.384,.045,.021)
 }
}
function wentian(root,m){
 // Bound overhead bundle partially masks the centreline of the hatch.
 const overhead=group(root,-.027,.688,1.788)
 overhead.rotation.y=pi
 pack(overhead,m,0,0,0,.869,.732,.501,1)
 for(const x of [-.318,.016,.311]){
  box(overhead,m.olive,x,.001,.302,.051,.71,.022)
  box(overhead,m.olive,x,-.391,0,.047,.024,.582)
  box(overhead,m.rim,x,-.163,.317,.057,.046,.018)
  box(overhead,m.gasket,x,.312,0,.047,.298,.056)
 }
 const left=group(root,.811,-.529,-1.569)
 left.rotation.y=pi
 pack(left,m,0,0,0,.522,.638,.478,3)
 for(const s of [-1,1])box(left,m.webbing,s*.13,0,.273,.041,.633,.039)
 pack(root,m,-.716,-.919,-.287,.41,.285,.339,2).rotation.y=pi
 const unit=group(root,-.703,-.206,.521)
 unit.rotation.set(-.283,.093,.11)
 box(unit,m.orange,.004,.012,0,.101,.163,.108,.029)
 cyl(unit,m.rust,-.043,.041,.058,.042,0,.035,10)
 cable(unit,m.webbing,[[0,.036,0],[-.097,.084,-.113],[-.106,.11,.109],[0,.119,.055]],.012)
 for(const s of [-1,1]){
  box(root,m.ink,s*.301,-1.034,2.754,.034,.081,.248)
  pack(root,m,s*.675,-.921,2.524,.362,.29,.391,2)
 }
}
function mengtian(root,m){
 // White wrapped upright at the left edge, blue transverse webbing
 // across the top, cylinder tied across the lower edge of the entrance.
 const bolster=group(root,.824,-.238,2.474)
 bolster.rotation.z=.031
 const wrap=new SphereGeometry(1,36,62)
 const p=wrap.attributes.position
 for(let i=0;i<p.count;i++){
  const v=p.getY(i),x=p.getX(i),z=p.getZ(i)
  const y=.696*Math.sign(v)*Math.abs(v)**.847
  const draw=1-.153*Math.exp(-(((y+.214)/.043)**2))-.161*Math.exp(-(((y-.252)/.044)**2))
  const r=.191*draw*(1-.043*cos(32*x+7*y)-.04*sin(28*z+7*y))
  p.setXYZ(i,r*Math.sign(x)*Math.abs(x)**.417,y,r*Math.sign(z)*Math.abs(z)**.432)
 }
 wrap.computeVertexNormals()
 mesh(bolster,wrap,m.pouch)
 for(const y of [-.214,.252]){
  torus(bolster,m.webbing,0,.178,.016,0,y,35).rotation.x=pi/2
  box(bolster,m.bezel,-.074,y,-.179,.047,.032,.013)
  cable(bolster,m.webbing,[[.089,y,.143],[.196,y,.092],[.257,y,.056],[.31,y,.013]],.016)
 }
 box(root,m.cobalt,-.563,.642,2.17,.892,.052,.034)
 for(const x of [-.859,-.421,-.116]){
  box(root,m.webbing,x,.753,2.17,.031,.259,.039)
  box(root,m.silver,x,.64,2.15,.048,.059,.021)
 }
 const rodTop=group(root,-.039,-.372,3.552)
 rodTop.rotation.z=.051
 rod(rodTop,m.pouch,[-.791,0,0],[.791,0,0],.081,24)
 for(let j=-4;j<=4;j++){
  const x=j*.172
  rod(rodTop,j?m.webbing:m.sand,[x,0,0],[x+.031,0,0],.088,18)
  if(!j||j%3===0)box(rodTop,m.bezel,x,-.02,-.087,.042,.052,.017)
 }
 for(const side of [-1,1]){
  for(let j=0;j<2;j++){
   const x=side*(.123+j*.271)
   box(root,m.olive,x,-.804,3.376,.024,.552,.022)
  }
  rod(root,m.webbing,[.679*side,-.382,3.566],[.739*side,-.024,3.469],.021)
 }
 // Subtle hardware on the connecting port. No modelled inner mechanism.
 for(let j=0;j<8;j++){
  const a=j*pi/4
  const g=group(root,0,0,4.22)
  g.rotation.z=a
  box(g,m.silver,.304,0,.005,.099,.053,.023,.011)
  box(g,m.ink,.351,0,-.009,.029,.032,.022)
 }
 torus(root,m.rim,4.187,.313,.022,0,0,56)
 for(let i=0;i<3;i++){
  const x=.625-i*.62
  box(root,m.rust,x,-.517+.092*sin(i),4.24,.059,.088,.025)
 }
}
