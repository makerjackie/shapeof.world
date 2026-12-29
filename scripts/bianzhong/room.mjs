// Geometry of the timber hall in the wide shot. The floor is a continuous
// plane so light reflected in adjacent boards has one coherent perspective.
import { LAMPS } from '../../src/components/experiences/worlds/bianzhong/layout.ts'
import { grid, pack } from './bake.mjs'
import { part, slab, surface, turn, up, vec } from './form.mjs'
const g=part(),pi=Math.PI
function beam(x,y,z,w,h,d,kind=22,angle=0){
  slab(g,x,y,z,w,h,d,kind,.012,angle)
}
function column(x,z,r) {
  turn(g,vec(x,0,z),up,[
    [r*1.58,.001,.05],[r*1.57,.06,.12],[r*1.4,.09,.3],[r*1.32,.257,.08],[r*1.15,.29,.27],
    [r,.291,.22],[r,.35,.07,23],[r,4.32,.09,23],[r*1.14,4.39,.32],[r*1.17,4.71,.06],
  ],16,22)
  for(const h of [.36,.48,3.55,4.056])
    turn(g,vec(x,h,z),up,[[r,-.029,.05],[r*1.08,-.021,.5],[r*1.08,.018,.09],[r,.024,.6]],16,26)
  for(const i of [-1,1])beam(x+i*r*.6,3.845,z,.45,.151,.36,23)
  beam(x,4.03,z,1.031,.216,.38)
  beam(x,4.19,z,1.432,.194,.41,23)
}

grid(g,1,1,false,(u,v)=>surface(vec(26*u-13,-.007,14-26*v),21,0,u,v))
beam(0,2.47,-4.69,14,5.56,.25)
beam(-6.49,2.47,.04,14,5.56,.25,22,pi/2)
beam(0,5.3,.17,14,.22,14)
beam(0,.055,-3.043,13.4,.168,2.2)
beam(-5.48,.055,.352,7.21,.168,1.54,22,pi/2)
for(const h of [.026,.109]){
  beam(.20,h,-1.94,11.5,.027,.022,23)
  beam(-4.71,h,1.015,6.098,.027,.022,23,pi/2)
}
for(const x of [-5.316,-2.662,.04,2.64,5.337]) column(x,-3.345,.196)
for(const z of [-.764,1.98,4.967]) column(-5.324,z,.236)
column(5.63,-1.26,.253)
for(const z of [-3.48,-.766,1.98]){
  beam(0,4.436,z,12.27,.342,.48,22)
  beam(0,4.29,z+.226,12.28,.056,.056,23)
}
for(let i=0;i<14;i++) beam(-5.734+.888*i,4.829,0,12.6,.379,.244,22,pi/2)
for(const h of [.593,3.333,3.57,3.74]){
  beam(0,h,-4.183,13,.164,.158,h===3.57?23:22)
  beam(-6.207,h,0,12.8,.164,.158,h===3.57?23:22,pi/2)
}
// Lattice screens: the lattice is resolved on the panel rather than in
// hundreds of very thin triangles. Casings are separate physical rails.
for(let i=0;i<5;i++){
  const x=-5.36+i*2.68, z=-3.48+i*2.74
  if(i<4){
    beam(x+1.345,1.949,-4.402,2.522,2.767,.16,24)
    beam(-6.333,1.949,z+1.33,2.553,2.767,.16,24,pi/2)
  }
  for(const u of [x,x+.955,x+1.754])beam(u,1.93,-4.251,.081,2.921,.107)
  for(const u of [z,z+.948,z+1.765])beam(-6.21,1.93,u,.087,2.921,.106,22,pi/2)
}
for(const s of [-1,1]){
  const x=s*1.759
  beam(x,.504,-2.657,1.461,.074,.61)
  beam(x,.529,-2.657,1.472,.008,.624,23)
  for(const i of [-1,1])beam(x+i*.529,.306,-2.651,.082,.384,.441)
  // Wine vessel and neck rings.
  turn(g,vec(x+s*.447,.541,-2.671),up,[[.15,0],[.12,.085,.3],[.088,.114],
    [.213,.203],[.226,.325],[.176,.459],[.111,.514],[.115,.632],[.131,.639,.4],[.087,.639]],16,26)
}
beam(-5,.506,.159,.571,.066,1.67)
for(const z of [-.38,.78])beam(-5,.305,z,.504,.374,.094)
for(const [x,y,z,k] of LAMPS) {
  turn(g,vec(x,y,z),up,[
    [.11,0],[.126,.016],[.122,.027,.64],[.069,.051],[.047,.068,.21],
    [.033,.118],[.024,.133,.38],[.017,.284],[.041,.306,.28],[.043,.337,.46],
    [.019,.352],[.017,.515],[.029,.573,.24],[.091,.61,.32],[.144,.669,.15],
    [.151,.683,.63],[.152,.701,.46],[.135,.697,.09],[.105,.637],[.001,.634],
  ].map(([r,h,w=.09])=>[k*r,h*k,w]),18,26)
  for(const h of [.12,.58,.684]) {
    const r=(h===.684?.158:.044)*k
    turn(g,vec(x,y+k*h,z),up,[[r*.72,-.009,.2],[r,-.006,.57],[r,.004,.41],[r*.72,.009,.21]],12,26)
  }
  const lean=sinHash(x)
  const flame=[[.003,.673],[.017,.701],[.023,.721],[.021,.736],
    [.016,.751],[.011,.772],[.007,.79],[.004,.806],[.0005,.822]]
  grid(g,10,flame.length-1,true,(u,v,i,j)=>{
    const [r,h]=flame[j]
    const shift=.018*(lean*v*v-.33*Math.sin(v*pi*2))
    const p=vec(x+k*(shift+r*Math.sin(2*pi*u)),y+h*k,z+k*.74*r*Math.cos(2*pi*u))
    return surface(p,27,0,u,v)
  })
}
function sinHash(x){return Math.sin(173.11*x)}
await pack('room',g,2048)

