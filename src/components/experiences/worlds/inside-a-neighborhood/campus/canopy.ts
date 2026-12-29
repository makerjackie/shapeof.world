import { bake, box, group, shade } from '../kit'
import type { Frame } from '../plan'
import { random, type Holder } from './drawing'
import { nursery } from './foliage'
import { canopyClearance } from './garden'
import type { Reserve } from './paths'

const leaf=[0x628b56,0x76954d,0x94ad5c,0x507b57,0x71a25e,0x699052,0x85a849,0x4c7957]
const fall=[0xdb923d,0xd6a441,0xb8653b,0xcdb44c,0xe1ab53]
const shrubs=[0x669362,0x6b915a,0x87a65b,0x8da94d,0x627347,0x4c6f51]

export function vegetation(g:Holder,reserve:Reserve) {
  const plants=group(g,undefined,'garden'),soil=group(plants)
  const {tree,tuft,bloom,finish}=nursery(plants)
  const rnd=random(541)
  const flower=random(726)
  const tone=(range:number[])=>range[Math.floor(rnd()*range.length)]
  function plant(x:number,z:number,h:number,r:number,col:number){
    tree(x,z,h,r,col)
    shade(soil,[x,.014,z],r*3.24,r*3.14,.43)
    shade(soil,[x,.018,z],r*1.08,r*1.082,.57)
  }
  function bush(x:number,z:number,size:number,col=tone(shrubs),y=0) {
    tuft([x,y+size*.33,z],[size*1.353,size,size*1.265],col,1.046+rnd()*.322)
    if(!y)shade(soil,[x,.012,z],size*2.23,size*2.18,.43)
  }
  // Keep sightlines clear above the ramp and leave room around the play
  // equipment, the two pergolas and the sloping entrance walk.
  const beds=[
    [-36.55,-32,12.2,44.5],[-46.9,-45.1,12.2,44.5],
    [42.6,53.4,12.76,23.56],[3.62,11.94,7.35,12.78],[-33.45,-25.2,-37.46,-32.06],
    [-3.2,8.5,-14.24,-10.78],
    // The square by the south gate, the parcel lockers, the pump, its pipe, and the cut of soil.
    [-7.6,18.6,37.6,46.6],[-12,2,25,37.6],[-35,-21,30.6,46.2],[4.4,22.8,5.9,11.4],[20.4,22.6,10,54],[-35.6,-26,14.4,24],
  ]
  const free=(x:number,z:number,r:number)=>!beds.some(([a,b,c,d])=>x+r>a&&x-r<b&&z+r>c&&z-r<d)&&reserve(x,z,r)
  const site=(x:number,z:number,h:number,autumn=false)=>{
    const r=h*(.23+rnd()*.076)
    if(!free(x,z,r*.825))return
    const colour=autumn?tone(fall):tone(leaf)
    if(canopyClearance(x,z,r))plant(x,z,h,r,colour)
  }
  for(const z of [15.48,23.1,30.95,41.94])site(-48.6,z,4.95+rnd()*.84)
  site(5.73,-15.985,4.98,true)
  site(-5.77,-16.354,4.34)
  for(let i=0;i<21;i++){
    const x=-47+i*5.42
    for(const z of [-75,-46.81,-16.815,44.635])site(x,z,5.54+.45*rnd(),z===-16.815)
  }
  for(let i=0;i<20;i++){
    const z=-61+i*5.28
    for(const x of [-60.62,-20.45,37.46,72.29])site(x,z,5.52+.57*rnd(),x===37.46)
  }
  for(let n=0;n<300;n++)site(-61.4+rnd()*134.89,-75.644+126.596*rnd(),3.524+rnd()*5.255,n%9===0)
  for(let n=0;n<374;n++){
    const x=rnd()*132.7-60.526,z=rnd()*124.76-74.32
    if(!free(x,z,1.012))continue
    for(let i=0;i<3;i++)bush(x+Math.sin(i*2.09)*.614,z+Math.cos(i*2.09)*.619,.653+.579*rnd())
  }

  // A low ribbon of planting against both retaining walls. The camera
  // column, gate and inlet stay accessible from the top of the ramp.
  for(let j=0;j<42;j++){
    const z=13.4+j*.728
    bush(-35.5+.09*Math.sin(j),z,.677+rnd()*.255,shrubs[3+Math.floor(j/6)%3])
    bush(-45.93,z,.81+rnd()*.19,shrubs[1+Math.floor(j/5)%2])
    if(j%7<4)bush(-34.852,z,.46+rnd()*.191,0x95ad55)
    if(j%7>=4)bloom(-34.812,0,z,.478+flower()*.198,.556,j%2?0xfdd190:0xffedd5)
  }

  // Planters flank the steps without reducing the landing or ramp width.
  for(const s of [-1,1]){
    const x=s*2.459,z=-13.173
    box(soil,[x,.076,z],[.666,.152,.847],0x716657,.019)
    box(soil,[x,.311,z],[.766,.462,.95],0xd6c4aa,.027)
    box(soil,[x,.543,z],[.663,.017,.848],0x66503d)
    shade(soil,[x,.021,z],1.79,2.19,.57)
    for(let j=0;j<5;j++)bush(x+.16*Math.sin(j*2.4),z+.219*Math.cos(j*2.4),.58+rnd()*.243,
      j%2?0x5e8741:0x39663e,.55)
    for(let k=0;k<4;k++)bloom(x+.19*Math.cos(k*1.57),.55,z+.22*Math.sin(k*1.57),
      .645+flower()*.245,.34,k%2?0xffaf86:0xffdfac)
  }
  for(let i=0;i<8;i++)bush(3.45+.615*i,-13.275,.671+rnd()*.205,0x6f964f)

  // The lower right quadrant opens onto the drain and pond.
  plant(5.523,20.859,6.844,2.349,0x77994a)
  plant(8.114,18.542,5.046,1.627,0xce933b)
  plant(14.16,21.105,3.842,1.314,0x568050)
  for(let i=0;i<52;i++){
    const a=i*Math.PI/26
    const x=9+6.732*Math.cos(a),z=21+5.092*Math.sin(a)
    bush(x,z,.71+rnd()*.37,shrubs[1+Math.floor(i/6)%5])
    if(i%9<6)bush(x-Math.cos(a)*.51,z-Math.sin(a)*.512,.47+rnd()*.23,0x7c974d)
    if(i%8<6)for(let j=0;j<3;j++){
      const angle=a+j*.031+(flower()-.5)*.046
      bloom(9+(6.09+flower()*.19)*Math.cos(angle),0,21+(4.526+flower()*.14)*Math.sin(angle),.504+.34*flower(),.48,
        Math.floor(i/7)%2?0xdcc5ff:0xffcc78)
    }
  }
  for(const [x,z] of [[5.67,20.59],[5.25,21.24],[9.54,18.27],[12.21,18.34],[8.05,20.813],[11.27,22.138],[13.99,21.41]]){
    shade(soil,[x,.018,z],1.36,1.26,.43)
    tuft([x,.119,z],[.914,.391,.832],0x618141)
    for(let i=0;i<6;i++)bloom(x+.56*flower()-.28,0,z+.54*flower()-.27,
      .421+.241*flower(),.414,i%3?0xffeab5:0xfff2df)
  }

  bake(soil)
  const detail=finish()
  return (v:Frame)=>{
    // X-ray skins omit texture alpha. Hide leaves and roots together so
    // those rectangular cutouts never mask the service routes below.
    plants.visible=!v.ghost
    detail(v.distance>(v.mobile?78:141)?4:v.mobile?6:7)
  }
}
