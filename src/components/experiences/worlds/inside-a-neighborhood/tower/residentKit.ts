import * as T from 'three'
import { ball, bake, box, group, pipe, rod, shade, mat } from '../kit'
import type { Action } from '../household'
import { brass, dark, ink } from './palette'

const canvas=0x204649

export function daypack(body:T.Group){
  const straps=group(body)
  for(const s of [-1,1]){
    const strap=group(straps,[s*.143,.365,.08])
    strap.rotation.y=s*.33
    box(strap,[0,0,0],[.042,.251,.029],canvas,.012).rotation.x=-.02
    box(strap,[0,-.067,.012],[.049,.027,.013],0x587878,.003)
    box(strap,[0,-.072,.021],[.033,.008,.007],ink,.002)
    pipe(straps,[[s*.144,.369,.08],[s*.143,.51,.062],[s*.133,.535,-.061],[s*.12,.392,-.161]],.021,canvas)
    pipe(straps,[[s*.145,.25,.076],[s*.185,.154,.005],[s*.151,.098,-.175]],.014,canvas)
  }
  bake(straps)
  const pack=group(body),fabric=group(pack,[0,-.055,.159])
  pack.name='Backpack'
  // Canvas daypack with an outer zip pocket, brass slider and a small flask.
  box(fabric,[0,.272,-.159],[.316,.433,.162],canvas,.068)
  box(fabric,[0,.196,-.239],[.272,.17,.058],0x396664,.027)
  box(fabric,[0,.248,-.269],[.236,.008,.007],0x1b3032,.003)
  box(fabric,[.089,.231,-.277],[.012,.035,.006],brass,.003).rotation.z=-.23
  box(fabric,[0,.348,-.242],[.074,.041,.008],0xbc8253,.004)
  pipe(fabric,[[-.045,.461,-.164],[-.032,.52,-.156],[.031,.52,-.156],[.047,.461,-.164]],.009,dark)
  rod(fabric,[.153,.16,-.182],[.153,.284,-.182],.038,0xd1cdad)
  rod(fabric,[.153,.27,-.182],[.153,.302,-.182],.033,0x2b4851)
  box(fabric,[.151,.169,-.18],[.079,.129,.116],canvas,.029)
  bake(fabric)
  const hanging=group(pack)
  for(const s of [-1,1]){
    pipe(hanging,[[s*.12,.405,.048],[s*.089,.335,.136],[s*.116,.089,.131],[s*.137,.02,.04]],.016,canvas)
    box(hanging,[s*.105,.137,.133],[.041,.025,.025],0x547777,.004)
  }
  bake(hanging)
  const patch=shade(pack,[0,.002,0],.61,.42,.49)
  const destination=new T.Vector3(),orient=new T.Quaternion()
  return (pose:Action,floor:number)=>{
    const bag=pose.bag
    pack.position.set(0,.055,-.159)
    pack.quaternion.identity()
    straps.visible=!bag||bag.loose<.32
    hanging.visible=!straps.visible
    patch.visible=!!bag&&bag.base[1]<.023
    if(!bag||!bag.loose)return
    const [x,h,z]=bag.base
    destination.set(x,h+floor,z)
    body.worldToLocal(destination)
    body.getWorldQuaternion(orient).invert()
    pack.position.lerp(destination,bag.loose)
    pack.quaternion.slerp(orient,bag.loose)
  }
}

/** A universal remote rests on the sofa arm until the returning resident picks
 * it up. Its emitter follows the actual hand including IK reach limits. */
export function control(parent:T.Group){
  const device=group(parent)
  device.name='Remote control'
  const housing=group(device)
  box(housing,[0,.018,.016],[.059,.026,.172],0xf6efda,.009)
  box(housing,[0,.019,.104],[.042,.012,.004],ink,.001)
  box(housing,[0,.032,.037],[.049,.005,.043],0x46625b,.002)
  for(let i=0;i<4;i++)for(let j=-1;j<=1;j++)box(housing,[j*.015,.033,.003-i*.016],[.011,.005,.008],i===0?0xce7347:ink,.002)
  bake(housing)
  const light=mat(0x769487)
  const lamp=ball(device,[0,.034,.078],[.014,.007,.014],light)
  const led=lamp.scale.clone()
  const grip=ball(device,[.008,.037,.018],[.028,.019,.068],0xce936a)
  grip.rotation.y=-.45
  const orient=new T.Quaternion(),hand=new T.Vector3(),aim=new T.Vector3(),forward=new T.Vector3(0,0,1)
  const atRest=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI*.5)
  return (pose:Action,wrist:T.Group,floor:number)=>{
    const state=pose.remote
    device.visible=!!state
    if(!state)return
    const {held,press,rest}=state
    hand.set(0,-.241,0)
    wrist.localToWorld(hand)
    device.position.set(rest[0],floor+rest[1]-.017,rest[2]).lerp(hand,held)
    aim.set(...state.aim);aim.y+=floor
    device.quaternion.setFromUnitVectors(forward,aim.sub(device.position).normalize()).slerp(atRest,1-held)
    parent.worldToLocal(device.position)
    device.quaternion.premultiply(parent.getWorldQuaternion(orient).invert())
    grip.visible=held>.5
    grip.position.y=.043-.006*press
    grip.position.z=.018+.027*press
    lamp.scale.copy(led).multiplyScalar(1+press*.46)
    light.emissive.setHex(0x61ffc0)
    light.emissiveIntensity=press*1.8
  }
}
