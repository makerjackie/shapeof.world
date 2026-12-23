import {BackSide} from 'three'
import {cargoDrive,cargoLength} from './dimensions.js'
import {box,canvasTex,cyl,group,pi,rod,surface,torus} from './kit.js'

// Fine bands are visible near the rear of the silver cylinder. Bake
// their contrast into the surface so they fade under minification.
export function cargoBlanket(m){
 const silver=m.satin.clone()
 silver.map=canvasTex(8,1024,(ctx,w,h)=>{
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h)
  for(let i=0;i<16;i++){
   const y=h*(1-(3.87+.087*i-1.335)/(5.54-1.335))
   ctx.fillStyle=i%3?'#e6e7eb':'#d5d8dd'
   ctx.fillRect(0,y,w,3.6)
   ctx.fillStyle='#edefef';ctx.fillRect(0,y-2,w,2)
  }
 })
 return silver
}

// Lei et al. figs 1, 5 and the Shenzhou-16 fly-around show the small
// central cluster and the peripheral fittings. TZ-6 retained four orbit
// engines, but the photograph does not resolve every attitude thruster.
// The cluster spacing, bells, insulation and brackets are illustrative.
export function tianzhouAft(g,m){
 const {end,diameter}=cargoDrive
 const r=diameter/2
 const lining=m.socket.clone();lining.side=BackSide
 cyl(g,m.foil,end+.079,r,.158,r-.067)
 torus(g,m.silver,end+.145,r-.063,.052)
 cyl(g,m.gray,end+.157,1.198,.065)
 cyl(g,m.silver,end+.192,.713,.088)
 cyl(g,m.black,end+.245,.462,.048)
 for(const x of [-.173,.173])for(const y of [-.173,.173]){
  const bell=group(g,x,y,end+.256)
  const h=cargoLength-end-.256
  cyl(bell,m.foil,.129,.137,.278,.118)
  cyl(bell,m.edge,.295,.092,.117,.076)
  cyl(bell,m.black,.351,.075,.011)
  const length=h-.308
  cyl(bell,m.gray,h-length/2-.009,.079,length,.139,0,0,24,true)
  cyl(bell,lining,h-length/2-.009,.073,length,.133,0,0,24,true)
  torus(bell,m.silver,h-.009,.136,.009,0,0,24)
 }
 for(let i=0;i<4;i++){
  const flank=surface(g,end,1.084,i*pi/2+pi/4)
  box(flank,m.lacquer,0,0,.18,.417,.28,.13)
  for(const s of [-1,1]){
   rod(flank,m.silver,[.191*s,0,.21],[.284*s,-.413,.234],.027)
   const tip=group(flank,.096*s,.056,.211);tip.rotation.x=-.32
   cyl(tip,m.edge,.082,.045,.166,.071,0,0,12)
   cyl(tip,m.socket,.17,.061,.017,.061,0,0,12)
  }
 }
}
