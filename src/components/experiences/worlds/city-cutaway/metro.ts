import * as T from 'three'
import { build, glow, group, sign } from './workshop'
import { smooth } from './model'
import { finishes } from './metro-kit'
import { rollingStock } from './metro-car'
import { station } from './metro-station'

const ruby=0xc43e36

/** A jerk-free run, including the dwell. Train velocity is precisely zero while the doors move. */
export function trainPhase(seconds:number) {
  const t=(seconds%28+28)%28
  const depart=smooth(4.5,18,t)
  const arrive=smooth(17.2,27.5,t)
  const x=t<17.6?-12+103*depart:-115+103*arrive
  const open=smooth(.22,1.17,t)*(1-smooth(3.16,4.1,t))
  return {x, open}
}

function stationEntrance(surface:T.Group,map:T.Texture) {
  const station=group(surface,'Metro entrance',[-17,.15,8.227])
  build(station,'Stainless canopy',c=>{
    c.box(-1.347,-1.144,0,4.725,.109,2.798,0x14212a,'black')
    c.box(-3.792,-.484,0,.144,1.279,2.802,0x284156,'wall')
    c.box(3.845,.082,0,.48,.162,2.86,0x52616a,'wall')
    // The first flight descends into the landing above the service deck.
    for(let i=0;i<8;i++){
      const x=3.447-i*.331, y=.06-i*.151
      c.box(x,y-.103,0,.334,.196,2.729,0x354553,'wall')
      c.box(x,y,0,.341,.018,2.741,0x829097,'wall')
      c.box(x+.137,y+.014,0,.045,.014,2.664,i===0||i===7?0xe3b252:0xcacfcb,'paint')
      for(const z of [-1.13,1.13])c.box(x+.176,y-.083,z,.018,.037,.136,0xffdfa6,'light')
    }
    for(const s of [-1,1]){
      c.box(0,-.407,s*1.384,7.764,1.366,.076,0x293943,'wall')
      for(let i=0;i<3;i++){
        c.rod([3.42-i*1.147,.072-i*.526,s*1.219],[3.42-i*1.147,.973-i*.526,s*1.219],.032,0x9aafbf,'steel')
      }
      c.bend([[3.816,.768,s*1.219],[3.816,1.061,s*1.219],[3.432,1.061,s*1.219],[.93,-.096,s*1.219],[.367,-.096,s*1.219]],.051,0xc2cfd1,'steel',.111,12)
    }
    c.box(0,3.33,0,8.5,.183,3.38,0xa5b3c2,'steel')
    c.box(0,3.185,0,8.425,.274,3.324,0x182a3a)
    c.box(0,2.959,0,8.27,.146,3.28,ruby)
    c.box(-3.911,1.481,0,.148,2.94,3.23,0x345664)
    for(const s of [-1,1]){
      const z=s*1.514
      for(const x of [-3.84,-1.21,1.27,3.92]) c.box(x,1.525,z,.103,2.86,.122,0xb8ced8,'steel')
      c.box(0,.118,z,8,.221,.141,0x415f71,'paint')
      c.box(0,1.084,z,8,.096,.164,0xbfc1b9,'steel')
      c.box(0,2.833,z*.76,7.8,.04,.112,0xffdfa0,'light')
    }
    c.box(-2.889,1.832,1.51,1.984,1.427,.186,0x102634)
    c.box(-2.889,1.821,1.611,1.759,1.214,.037,0x97b5ba,'light')
    for(let i=0;i<8;i++) c.box(-3.597+i*.198,1.867+.271*Math.sin(i*1.9),1.636,.159,.044,.048,i%2?ruby:0x357483)
    for(let i=0;i<2;i++)c.box(0,3.083,i?1.674:-1.674,8.364,.079,.034,0xff694a,'light')
    c.box(4.275,.076,0,.539,.152,3.237,0x8c9896,'steel')
  })
  const glazing=new T.MeshStandardMaterial({color:0x82bdd4,transparent:true,opacity:.26,roughness:.13,metalness:.18,depthWrite:false,side:T.DoubleSide})
  const glass=new T.PlaneGeometry(7.887,.845)
  for(const s of [-1,1]){
    const panel=new T.Mesh(glass,glazing)
    panel.position.set(0,.637,s*1.515)
    station.add(panel)
  }
  build(station,'Sill, floor channel and guide posts',c=>{
    c.box(4.11,.158,0,.255,.05,3.234,0x192532,'black')
    c.box(4.416,.162,0,.185,.032,3.048,0x2d3b47,'steel')
    for(let i=-19;i<=19;i++) c.box(4.416,.181,.077*i,.157,.013,.028,0x94a8ae,'steel')
    for(const side of [-1,1]){
      const z=side*1.578
      c.box(4.112,.71,z,.335,1.342,.174,0x3a5666,'paint')
      c.box(4.274,.71,z,.045,1.294,.157,0x9dacb7,'steel')
      c.box(4.119,1.399,z,.372,.067,.214,0x859aa5,'steel')
      c.box(4.287,1.247,z,.052,.111,.081,0x182839,'black')
      c.box(4.314,1.247,z,.009,.064,.055,0xffdb84,'light')
      c.box(4.11,.744,side*1.491,.206,1.091,.031,0x203545,'black')
      for(let i=0;i<4;i++){
        c.rod([4.278,.268+i*.262,z],[4.319,.268+i*.262,z],.021,0xc0c4bb,'steel',6)
        c.box(4.18,.315+i*.247,side*1.672,.152,.086,.018,i%2?0x26303a:0xf4b439)
      }
    }
  })
  const lights=[-1,1].map(s=>glow(station,map,[4.353,1.244,s*1.578],.67,.67,0xff8f28,.01))
  const barrier=build(station,'Rising flood barrier',c=>{
    c.box(4.11,.643,0,.142,1.127,3.079,0xf6aa36)
    for(let i=0;i<5;i++){
      c.box(4.194,.189+.216*i,0,.037,.024,3.011,0x674732,'steel')
      for(const s of [-1,1])c.rod([4.179,.222+.216*i,s*1.393],[4.198,.222+.216*i,s*1.393],.019,0xc7b994,'steel',6)
    }
    c.box(4.1,1.171,0,.204,.087,2.989,0xfcbd4e)
    c.box(4.1,1.213,0,.18,.013,2.991,0xd6cfbd,'steel')
    for(let j=-3;j<=3;j++) c.box(4.221,.878,j*.393,.021,.203,.182,0x1a2b37,'paint',0,.58)
  })
  sign(station,[.035,3.167,1.705],6.73,.628,'M   潮湾大道   TIDEWATER AVE     A','#132b3d','#fff3de')
  return (seconds:number,rise:number)=>{
    // Slide a rigid board inside its two guide posts, flush when stowed.
    barrier.position.y=(rise-1)*1.037
    for(const light of lights){
      light.visible=rise>.003
      light.material.opacity=rise*(.56+.165*Math.sin(seconds*4.1))
    }
  }
}

export function buildMetro(below:T.Group,surface:T.Group,map:T.Texture,mobile:boolean) {
  const root=group(below,'Line 2')
  const materials=finishes()
  const screens=station(root,mobile,materials)
  const barrier=stationEntrance(surface,map)
  // Materials on the consist carry the section clipping shader. The station
  // only shares their maps, so it can never inherit the moving stock's trim.
  const stock=rollingStock(root,map,mobile,{
    signs:materials.signs.clone(),
    glazing:materials.glazing.clone(),
  })
  const lamp=new T.PointLight(0xffdcab,26,7.8,1.8)
  lamp.position.set(-10,-8.4,4.165)
  root.add(lamp)
  return {
    root,
    update(seconds:number,rise:number) {
      const {x,open}=trainPhase(seconds)
      barrier(seconds,rise)
      screens(open)
      stock(x,open)
      return x
    },
  }
}
