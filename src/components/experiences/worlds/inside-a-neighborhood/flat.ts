import * as T from 'three'
import { bake, box, group, mesh, softSpot } from './kit'
import { CH, DECK, type Assembly, type Frame } from './plan'
import { floorArea } from './flat/area'
import { condenser } from './flat/condenser'
import { createCeiling } from './flat/ceiling'
import { dressNorth, dressSide } from './flat/dressing'
import { finishes } from './flat/materials'
import { createFloor } from './flat/floors'
import { ash, brass, library, oak, palette, walnut, type Host } from './flat/forms'
import { kitchen } from './flat/kitchen'
import { living } from './flat/living'
import { createMedia } from './flat/media'
import { rooms } from './flat/rooms'
import { createWalls } from './flat/walls'
import { wetRooms } from './flat/wet'

function shelf(parent:Host){
  const frame=group(parent,[3.064,0,3.665],'furniture')
  box(frame,[0,.52,0],[.5,1.04,.957],oak,.016)
  box(frame,[-.001,1.051,0],[.52,.04,.976],ash,.009)
  for(let i=0;i<3;i++) {
    const h=.207+.322*i
    box(frame,[.244,h,0],[.024,.302,.904],walnut)
    for(let n=0;n<14;n++) {
      const t=.177+(n*7+i*5)%9*.011
      box(frame,[.185,h-.148+t/2,-.395+n*.06],[.208,t,.057],library[(n+i)%library.length])
      box(frame,[.291,h-.096,-.395+n*.06],[.008,.016,.042],brass)
    }
  }
  return bake(frame)
}
function lighting(parent:Host){
  const lights=group(parent)
  const glow=new T.MeshBasicMaterial({
    color:'#ffb351', map:softSpot(), transparent:true, depthWrite:false, blending:T.AdditiveBlending, toneMapped:false,
  })
  glow.userData.ambient=true
  const plane=new T.PlaneGeometry()
  const pool=(x:number,y:number,z:number,w:number,d:number)=>{
    const item=mesh(lights,plane,glow,[x,y,z])
    item.rotation.x=-Math.PI/2; item.scale.set(w,d,1); item.receiveShadow=false; item.raycast=()=>{}
  }
  pool(1.798,.007,3.699,1.43,1.53)
  pool(-.924,.781,-2.463,1.297,1.295)
  pool(5.361,.005,.794,1.509,1.517)
  pool(-5.364,.005,3.805,1.551,1.484)
  pool(-5.158,.783,-.70,.803,.718)
  pool(-5.12,.913,-3.869,1.237,.57)
  pool(-4.165,.916,-3.968,1.067,.67)
  bake(lights)
  return (v:Frame)=>{
    lights.visible=v.powered.lights&&v.explode<.002
    glow.opacity=.107+.38*v.night
  }
}

/** One apartment lives on the active floor. Every part is in apartment metres. */
export function createFlat():Assembly {
  const root=new T.Group()
  root.position.y=DECK
  const inks=palette()
  const surface=finishes()
  const floor=createFloor(root,surface)
  const walls=createWalls(root,inks)
  const roof=createCeiling(root,inks)
  const outdoor=condenser(root)
  const measure=floorArea(root)
  const fit=group(root)
  const items=group(fit)
  living(items,inks)
  const closet=group(fit)
  rooms(items,inks,closet)
  const north=group(fit),west=group(fit),east=group(fit)
  kitchen(items,inks,north)
  dressNorth(north,inks)
  dressSide(west,inks,true)
  dressSide(east,inks,false)
  const lights=lighting(fit)
  const wet=wetRooms(fit,inks,items,north)
  const media=createMedia(fit,inks,items,north)
  for(const g of [items,north,west,east,closet]) {
    surface(g)
    bake(g)
  }
  const cabinet=shelf(root)
  return {
    root,
    update(v){
      root.position.y=v.y
      floor(v); walls(v); roof(v); outdoor(v); measure(v)
      fit.visible=v.peel<.18&&(!(v.mask&CH.structure)||v.step==='weight')
      fit.position.y=4.52*v.explode
      closet.visible=!(v.target[0]>2.61&&v.target[2]<-1.4&&v.camera[2]>-1.46&&v.camera[1]-v.y<5.5)
      const full=v.roof>.66||v.explode>.60||v.place==='core'||v.camera[1]-v.y<1.15
      north.visible=full||v.camera[2]>-4.18
      west.visible=full||v.camera[0]>-5.48
      east.visible=full||v.camera[0]<5.91
      cabinet.visible=v.furniture>.01
      cabinet.position.y=fit.position.y
      if(!fit.visible)return
      lights(v); wet(v); media(v)
      inks.lamp.emissiveIntensity=v.powered.lights?1.14+.38*v.night:0
      inks.lamp.color.set(v.powered.lights?'#ffdc99':'#dfd4bf')
      inks.hob.emissiveIntensity=v.powered.hob?1.49:0
      inks.hob.color.set(v.powered.hob?'#e17e42':'#29343b')
    },
  }
}
