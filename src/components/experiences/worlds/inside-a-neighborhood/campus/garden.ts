import * as T from 'three'
import { ball, bake, box, group, mat, mesh, rod, shade, softSpot, type Ink } from '../kit'
import { hub, lightPole, parkLights, type Frame, type P } from '../plan'
import { aura, chalk, glow, honey, ink, jade, random, sea, steel, surface, type Holder } from './drawing'
import { collection } from './collection'
import { ribbon } from './paths'
import { gardenRing } from './gardenLoop'
import { plaza } from '../folk'
import { shafts } from './layout'

const wood=0x996336, oak=0xc18e55, stone=0xc3b7a1

function bench(g:Holder,x:number,z:number,yaw:number) {
  const b=group(g,[x,.056,z],'garden')
  b.rotation.y=yaw
  for(const s of [-1,1]) {
    box(b,[.813*s,.215,0],[.153,.42,.545],ink)
    box(b,[.813*s,.541,-.241],[.076,.632,.058],ink)
  }
  for(let i=0;i<4;i++)box(b,[0,.457,i*.145-.218],[2.147,.085,.121],i%2?wood:oak)
  for(let i=0;i<2;i++)box(b,[0,.652+i*.132,-.205],[2.14,.103,.089],wood)
  shade(b,[0,.023,0],3.22,1.733,.46)
}
function pergola(g:Holder,x:number,z:number,yaw:number) {
  const b=group(g,[x,.012,z],'garden')
  b.rotation.y=yaw
  box(b,[0,.074,0],[7.718,.1,3.64],stone)
  for(let k=0;k<15;k++)box(b,[0,.126,-1.627+k*.23],[7.607,.064,.212],k%2?wood:0x986f4c)
  for(const s of [-1,1]){
    angular(b,[3.353*s,0,1.36],[3.253*s,2.58,1.36],.149,ink)
    angular(b,[3.353*s,0,-1.36],[3.253*s,2.58,-1.36],.149,ink)
    box(b,[0,2.521,s*1.325],[7.418,.212,.18],0x573f32)
    box(b,[s*3.252,2.598,0],[.192,.228,3.674],ink)
  }
  for(let i=0;i<23;i++)box(b,[-3.492+.317*i,2.727,0],[.155,.158,3.645],oak).rotation.z=-.29
  for(const v of [-1,1]){
    box(b,[v*1.702,.348,-.932],[2.967,.379,.548],stone)
    box(b,[v*1.702,.576,-.932],[3.084,.116,.606],oak)
  }
  for(let i=0;i<8;i++)box(b,[-3.1+.22*i,1.319,-1.314],[.121,2.426,.178],wood)
  shade(b,[0,.143,0],10.28,5.892,.38)
}
function angular(g:Holder,a:P,b:P,d:number,c:Ink) {
  const A=new T.Vector3(...a),B=new T.Vector3(...b),delta=B.clone().sub(A)
  const m=box(g,A.clone().lerp(B,.5).toArray(),[d,delta.length(),d],c)
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize())
}
function playground(g:Holder) {
  const p=group(g,[48,.045,18.161],'garden')
  rod(p,[0,-.022,0],[0,.061,0],5.392,0xb77250,undefined,32)
  rod(p,[.423,.057,.226],[.423,.081,.226],4.629,0xe0b387,undefined,32)
  rod(p,[1.722,.076,1.486],[1.722,.109,1.486],2.07,0x83b7b5,undefined,24)
  for(let k=0;k<5;k++){
    const x=-2.39+k*.596,h=.147+.326*k
    box(p,[x,h*.5+.094,-1.376],[.586,h,1.519],k%2?jade:sea)
    box(p,[x,h+.116,-1.376],[.612,.05,1.56],chalk)
  }
  for(const a of [-1,1]){
    const z=-1.376+.668*a
    rod(p,[-2.45,.78,z],[0,2.208,z],.059,oak)
    for(const x of [-2.41,-1.24,0])rod(p,[x,.116,z],[x,2.208+x*.583,z],.048,oak)
    rod(p,[0,2.16,z],[2.815,.548,z],.057,honey)
    rod(p,[0,1.641,z],[2.806,.188,z],.106,honey)
  }
  const chute=box(p,[1.414,.863,-1.376],[3.19,.105,1.32],0xe8dbab,.039)
  chute.rotation.z=-.471
  for(const x of [-1.8,.693]){
    for(const s of [-1,1]) rod(p,[x,.073,2.128+s*.999],[x,2.492,2.128],.097,0x96704b)
    for(const d of [-.099,.448])rod(p,[-.882+d,2.464,2.128],[-.882+d,.621,2.128],.026,ink)
  }
  box(p,[-.72,.611,2.128],[.881,.12,.391],jade,.047)
  rod(p,[-2.251,2.469,2.128],[1.04,2.469,2.128],.117,wood)
}
const highLights=[
  [-48,-26],[-21,-26],[7,-26],[42,-46],[63,-29],[63,12],[63,40],[28,44],[-3,44],[-48,44],
  [-50,10],[-50,-33],[-50,-66],[-7,-65],[21,-65],[43,-65],[lightPole[0],lightPole[2]],[13.129,-15.714],
]
export function canopyClearance(x:number,z:number,r:number){
  // Allow for the horizontal arm above the walkway as well as the post.
  return Math.hypot(x-hub.pa[0],z-hub.pa[2])>r*1.25&&
    highLights.every(([a,b])=>Math.hypot(x-a,Math.max(0,b-z,z-b-1.23))>r*1.25)
}

function gardenLighting(g:Holder,source:T.Material,pools:T.Material) {
  function lantern(x:number,z:number,high:boolean) {
    const lamp=group(g,[x,.023,z],'light')
    const h=high?4.355:.976
    rod(lamp,[0,0,0],[0,h,0],high?.101:.072,ink,'light',7)
    rod(lamp,[0,0,0],[0,.232,0],.174,steel,'light',7)
    if(high){
      box(lamp,[0,h-.218,.376],[.102,.104,.966],ink)
      box(lamp,[0,h-.188,.859],[.386,.142,.738],ink)
      box(lamp,[0,h-.284,.859],[.362,.088,.69],source)
      if(x===lightPole[0]&&z===lightPole[2]){
        box(lamp,[0,.085,0],[.459,.117,.459],ink,.012)
        for(const sx of [-1,1])for(const sz of [-1,1])
          rod(lamp,[sx*.172,.128,sz*.172],[sx*.172,.177,sz*.172],.031,steel,'light',6)
        for(const y of [.58,.981,h-.422])rod(lamp,[0,y,0],[0,y+.024,0],.113,steel,'light',14)
        box(lamp,[0,.776,-.092],[.095,.349,.023],steel,.008)
        rod(lamp,[0,h-.611,0],[0,h-.245,.527],.031,ink)
        for(let i=0;i<9;i++)box(lamp,[0,h-.102,.585+i*.066],[.323,.039,.024],steel)
      }
    }else{
      rod(lamp,[0,h-.345,0],[0,h-.073,0],.135,source,'light',8)
      rod(lamp,[0,h-.091,0],[0,h+.011,0],.174,ink,'light',8)
    }
    surface(lamp,[0,.136,high?1.24:0],high?13:4.4,high?15:4.4,pools,'light')
  }
  for(const [x,z] of highLights)lantern(x,z,true)
  for(let i=0;i<12;i++){
    const a=Math.PI*i/6
    lantern(9+9.91*Math.cos(a),21+8.29*Math.sin(a),false)
  }
  // Pavilion public-address loudspeaker.
  const pa=group(g,[hub.pa[0],.038,hub.pa[2]],'pa')
  rod(pa,[0,0,0],[0,3.9,0],.092,ink)
  box(pa,[0,3.862,0],[.46,.634,.429],0xe0d6c3,.044)
  for(const side of [-1,1])for(let i=0;i<6;i++)box(pa,[.215*side,3.713+i*.059,0],[.061,.021,.32],ink)
}

function rainGarden(g:Holder) {
  const rng=random(411)
  const gravel=group(g,[gardenRing.x,0,gardenRing.z],'garden')
  for(const sign of [1,-1]){
    const edge=Array.from({length:49},(_,i)=>new T.Vector3((gardenRing.rx+sign*1.166)*Math.cos(i*Math.PI/24),0,(gardenRing.rz+sign*1.166)*Math.sin(i*Math.PI/24)))
    ribbon(gravel,edge,true,.294,0,.112,stone,'garden')
  }
  // Slope the colour into the centre. A separate bank and partly buried
  // stones anchor the water when seen at walking height.
  const pts=Array.from({length:36},(_,i)=>{
    const q=i*Math.PI/18
    const p=new T.Vector2(2.186*Math.cos(q)+Math.sin(q*2)*.378+1.487,1.428*Math.sin(q)-.492*Math.cos(q*2)+.516)
    const toDrain=new T.Vector2(3.65,-.46).sub(p),d=toDrain.length()
    if(d<.665)p.addScaledVector(toDrain,(d-.665)/d)
    return p
  })
  const bank=mesh(gravel,new T.ShapeGeometry(new T.Shape(pts)),0x615748,[0,.014,0],'garden')
  bank.rotation.x=-Math.PI/2
  bank.scale.set(1.063,1.091,1)
  bank.position.x=-.095
  const xyz=[1.487,.047,-.516],color:number[]=new T.Color(0x2e6762).toArray(),idx:number[]=[]
  for(const [t,tone] of [[.31,0x306963],[.59,0x377973],[.84,0x538777],[1,0x819278]]){
    for(let i=0;i<pts.length;i++){
      const {x,y}=pts[i],j=xyz.length/3
      xyz.push(1.487+(x-1.487)*t,.044+rng()*.006,-.516-(y-.516)*t)
      const col=new T.Color(tone).multiplyScalar(.906+rng()*.183)
      color.push(col.r,col.g,col.b)
      const k=j+(i===pts.length-1?1-pts.length:1)
      if(j<=pts.length)idx.push(0,j,k)
      else idx.push(j-pts.length,j,k,k,k-pts.length,j-pts.length)
    }
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  surface.setAttribute('color',new T.Float32BufferAttribute(color,3))
  surface.setIndex(idx)
  surface.computeVertexNormals()
  mesh(gravel,surface,mat(0xffffff,.152,.19,{vertexColors:true}),undefined,'garden')
  for(let i=0;i<pts.length;i++){
    const {x,y}=pts[i],h=.168+rng()*.27
    const tint=[0x999079,0x7a8477,0x8b8475,0x89806a][i%4]
    const b=ball(gravel,[x,h*.203,-y],[.41+rng()*.229,h,.346+rng()*.136],tint,'garden',7)
    b.rotation.y=rng()*Math.PI
    b.rotation.z=(rng()-.5)*.301
    shade(gravel,[x,.017,-y],.936,.781,.43)
  }
  const cap=group(gravel,[3.65,.032,.46],'grate')
  rod(cap,[0,-.032,0],[0,.056,0],.345,ink,'grate',16)
  for(let j=-4;j<=4;j++)box(cap,[j*.072,.065,0],[.032,.02,2*Math.sqrt(.342**2-(j*.072)**2)],steel)
  const vent=group(g,[-35.65,.003,9.6],'pumpOutlet')
  box(vent,[.706,.273,0],[1.711,.619,.732],stone,.052)
  rod(vent,[0,-.975,0],[0,.345,0],.095,sea)
  for(let j=0;j<14;j++)box(vent,[-.034+j*.118,.59,0],[.081,.049,.52],ink)
}
function vents(g:Holder) {
  for(const [a,b,c,d] of shafts) {
    const x=(a+b)/2,z=(c+d)/2
    const vent=group(g,[x,0,z],'fan')
    box(vent,[0,-.526,0],[b-a,1.595,d-c],steel)
    box(vent,[0,.42,0],[b-a+.123,.461,d-c+.153],stone)
    box(vent,[0,1.641,0],[b-a,2.046,d-c],ink)
    for(let i=0;i<12;i++){
      box(vent,[0,.746+i*.163,0],[b-a+.045,.074,d-c+.06],0x61726c)
    }
    box(vent,[0,2.728,0],[b-a+.298,.171,d-c+.298],0xd9d6bd)
  }
}

/** Shared furniture dimensions keep the site legible alongside its residents. */
export function garden(g:Holder){
  const permanent=group(g)
  const led=glow(0xffdd95,.14),pools=aura(0xfbb34f,.211)
  for(const [x,z,a] of [[5,29.211,Math.PI],[-.633,19.503,.963],[18.61,22.37,-1.84],[18.397,11.88,-.421],[-24.32,9.89,.18],[39.82,21.5,1.26]])bench(permanent,x,z,a)
  pergola(permanent,7.78,10.064,-.213)
  pergola(permanent,-29.33,-34.762,.24)
  playground(permanent)
  collection(permanent)
  rainGarden(permanent)
  vents(permanent)
  gardenLighting(permanent,led,pools)
  // Two floodlights on the gate make the square bright enough to dance on.
  surface(permanent,[plaza.x,.18,plaza.z],plaza.w*1.25,plaza.d*1.9,pools,'light')
  bake(permanent)
  // The close view has one soft highlight, anchored to the emitting face.
  const halo=new T.Sprite(new T.SpriteMaterial({map:softSpot(),color:0xffce76,depthWrite:false,
    transparent:true,blending:T.AdditiveBlending,toneMapped:false}))
  halo.position.set(...hub.light)
  halo.position.y-=.055
  halo.scale.set(2.05,1.48,1)
  halo.raycast=()=>{}
  g.add(halo)
  return (v:Frame)=>{
    const lit=parkLights(v.grid,v.night)
    led.emissiveIntensity=lit?3.03*v.night:0
    pools.opacity=lit?v.night*.66:0
    halo.visible=lit&&v.focus==='light'&&v.camera[1]<hub.light[1]+.12&&v.distance<20
    halo.material.opacity=v.night*.41
  }
}
