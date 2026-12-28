import * as T from 'three'
import { ball, bake, box, group, mesh, pipe, rod, shade } from '../kit'
import type { P } from '../plan'
import { stride as walkCycle } from '../walk'
import type { Action } from '../household'
import { control, daypack } from './residentKit'
import { liftX, liftZ, clamp01 } from './mechanics'
import { brass, dark, ink, stone } from './palette'

const skin=0xbf8260, cheeks=0xd09973, hair=0x2b201c, cloth=0xe0a242, jeans=0x364a5a
const seam=0xb47732, rubber=0xede2ca
/** Clothes other than the ones the two residents of the twelfth floor wear. */
export type Wear={cloth:number;pants:number;bag?:boolean;cap?:number}

/** Revolved oval sections vary the jacket, straps and trousers along each segment. */
function fabric(g:T.Group,sections:[number,number,number,number][],color:number) {
  const pos:number[]=[],indices:number[]=[],count=16
  for(let i=0;i<sections.length;i++) {
    const [y,w,d,z]=sections[i]
    for(let j=0;j<count;j++){
      const a=j*2*Math.PI/count
      pos.push(w*.5*Math.sin(a),y,z+d*.5*Math.cos(a))
      if(i){
        const k=(i-1)*count+j,l=(i-1)*count+(j+1)%count
        indices.push(k,l,k+count,k+count,l,l+count)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  mesh(g,geo,color)
}

function face(rig:T.Group,cook:boolean){
  const head=group(rig,[0,.707,.013])
  // Tapered jaw, layered fringe, light wire frames and folded earpieces.
  fabric(head,[[-.133,.017,.032,.043],[-.116,.102,.139,.026],[-.052,.174,.185,.008],
    [.012,.185,.19,.005],[.092,.141,.146,0],[.112,.032,.038,0]],cheeks)
  ball(head,[0,.036,-.023],[.207,.183,.204],hair,undefined,18)
  ball(head,[-.012,.083,.034],[.189,.109,.139],hair,undefined,18).rotation.z=-.2
  for(let i=0;i<6;i++){
    const k=i/5
    ball(head,[.05-k*.123,.069-.024*k,.077-.023*k*k],[.054,.083-.012*k,.061],
      i%2===0?0x39271f:hair).rotation.z=.94
  }
  ball(head,[0,-.036,.099],[.028,.041,.027],skin)
  ball(head,[0,-.082,.091],[.039,.006,.007],0x814737)
  if(cook){
    ball(head,[0,.044,-.11],[.154,.142,.128],0x39271f,undefined,16)
    ball(head,[.024,.095,-.135],[.121,.117,.119],hair,undefined,16)
    pipe(head,[[-.052,.031,-.113],[0,.069,-.161],[.058,.062,-.109]],.009,brass)
    for(const s of [-1,1])ball(head,[s*.091,-.054,-.013],[.016,.023,.014],brass)
  }else box(head,[0,-.015,.109],[.026,.005,.006],dark)
  for(const s of [-1,1]){
    ball(head,[.091*s,-.026,-.016],[.038,.063,.038],skin)
    ball(head,[.088*s,.011,.02],[.024,.069,.067],hair)
    ball(head,[.041*s,-.019,.093],[.012,.016,.01],ink)
    box(head,[.041*s,.011,.092],[.044,.007,.006],hair,.002).rotation.z=-s*.07
    if(cook)continue
    const rim=group(head,[.04*s,-.017,.104])
    rim.rotation.y=s*.19
    const loop:P[]=[[-.029,.018,0],[.029,.018,0],[.025,-.017,0],[-.025,-.017,0],[-.029,.018,0]]
    pipe(rim,loop,.0034,dark,undefined,.01,5)
    rod(head,[.072*s,-.006,.099],[.099*s,-.001,-.02],.0033,dark)
  }
  bake(head)
  return head
}

const apron=0xc46a48, linen=0xf0dfbf, cotton=0x394c48
function smock(rig:T.Group){
  const top=group(rig)
  fabric(top,[[.016,.336,.205,0],[.102,.358,.231,0],[.19,.328,.227,0],
    [.351,.361,.241,.013],[.435,.411,.229,.005],[.478,.412,.187,0],[.531,.209,.143,-.006]],linen)
  rod(top,[0,.499,0],[0,.636,.01],.062,skin)
  fabric(top,[[-.087,.419,.291,.004],[.03,.391,.266,.003],[.171,.348,.239,.004],
    [.203,.355,.251,.005]],apron)
  fabric(top,[[.168,.369,.258,.004],[.207,.374,.257,.004]],0x923d2c)
  box(top,[0,.283,.125],[.269,.291,.034],apron,.016)
  box(top,[0,.062,.137],[.233,.159,.019],0xad5235,.008)
  box(top,[0,.126,.15],[.227,.006,.004],linen)
  for(const s of [-1,1]){
    ball(top,[s*.099,.406,.144],[.019,.021,.006],brass)
    pipe(top,[[s*.1,.416,.129],[s*.124,.494,.074],[s*.103,.535,-.027],[-s*.118,.184,-.086]],.014,apron)
    pipe(top,[[s*.119,.19,-.088],[s*.047,.183,-.134],[0,.18,-.127],[s*.063,.018,-.166]],.01,0x91432f)
  }
  bake(top)
}

function jacket(rig:T.Group,cloth:number,seam:number){
  const coat=group(rig)
  fabric(coat,[
    [.011,.14,.14,.008],[.036,.362,.239,0],[.083,.396,.254,0],[.12,.376,.247,-.002],
    [.194,.352,.228,-.002],[.341,.366,.24,.007],[.432,.396,.222,0],[.482,.384,.2,-.006],
    [.518,.306,.178,-.01],[.548,.186,.15,-.01],[.562,.066,.043,0],
  ],cloth)
  fabric(coat,[[.036,.36,.24,0],[.04,.38,.249,0],[.069,.393,.257,0],[.073,.391,.254,0]],seam)
  rod(coat,[0,.495,0],[0,.636,.01],.062,skin)
  ball(coat,[0,.531,-.029],[.25,.086,.236],stone)
  ball(coat,[0,.488,.081],[.114,.117,.066],stone)
  pipe(coat,[[0,.043,.122],[0,.201,.117],[0,.33,.138],[0,.445,.114]],.006,brass)
  box(coat,[0,.422,.124],[.014,.04,.007],dark,.003)
  for(const s of [-1,1]){
    const flap=box(coat,[s*.116,.179,.096],[.109,.018,.019],seam,.006)
    flap.rotation.z=s*.58;flap.rotation.y=s*.39
    ball(coat,[s*.109,.528,.037],[.086,.088,.147],stone).rotation.z=s*.49
  }
  bake(coat)
}

const down=new T.Vector3(0,-1,0)
const upper=.412, sole=.086

function limbs(actor:T.Group,s:number,cook:boolean,parent:T.Group,wear?:Wear){
  const pants=wear?.pants??(cook?cotton:jeans)
  const shirt=wear?.cloth??(cook?linen:cloth)
  const cuff=wear?wear.cloth:cook?0xc89c71:seam
  const thigh=group(actor), shin=group(actor), shoe=group(actor)
  fabric(thigh,[[-.459,.011,.018,0],[-.426,.133,.128,.004],[-.356,.136,.151,0],
    [-.161,.153,.188,-.003],[-.048,.166,.198,0],[.019,.142,.149,0]],pants)
  ball(shin,[0,-.002,.002],[.139,.134,.13],pants)
  fabric(shin,[[-.388,.101,.118,-.011],[-.367,.126,.134,-.01],[-.348,.121,.118,-.009],
    [-.204,.121,.133,-.012],[-.106,.141,.15,-.02],[-.033,.13,.13,0],[.008,.113,.093,0]],pants)
  rod(shin,[0,-.352,0],[0,-.419,0],.045,0xb2bdba)
  rod(shin,[0,-.352,-.009],[0,-.372,-.009],.062,0x526675)
  box(shoe,[0,-.065,.047],[.112,.042,.258],rubber,.018)
  if(cook){
    box(shoe,[0,-.025,.042],[.114,.086,.242],0x506c6b,.038)
    box(shoe,[0,.009,.072],[.117,.051,.082],0x799d91,.024)
  }else{
    box(shoe,[0,-.022,.039],[.116,.084,.236],0x935137,.039)
    box(shoe,[0,-.01,0],[.108,.104,.154],0x75432b,.034)
    box(shoe,[0,.02,.034],[.076,.043,.105],0xa9633e,.02).rotation.x=.24
    for(let i=0;i<3;i++)rod(shoe,[-.034,.041-i*.005,.032+i*.022],[.034,.041-i*.005,.032+i*.022],.004,stone,undefined,6)
  }

  const arm=group(actor), sleeve=group(actor)
  sleeve.name=s<0?'Right sleeve':'Left sleeve'
  shin.name=s<0?'Right calf':'Left calf'
  // Sleeves narrow from the shoulder to the wrist, with a little slack at the elbow.
  fabric(arm,[[-.292,.03,.03,0],[-.268,.098,.1,0],[-.17,.108,.114,0],[-.06,.122,.134,0],[0,.122,.138,0],[.036,.094,.11,0],[.054,.03,.04,0]],shirt)
  fabric(sleeve,[[-.18,.092,.094,0],[-.09,.102,.104,0],[-.01,.108,.11,0],[.024,.08,.082,0],[.036,.02,.02,0]],shirt)
  rod(sleeve,[0,-.166,0],[0,-.196,0],.049,cuff)
  ball(sleeve,[0,-.232,0],[.078,.137,.069],cheeks)
  ball(sleeve,[-.017*s,-.234,.026],[.046,.068,.041],skin)
  if(cook&&s===1){
    box(sleeve,[0,-.247,-.014],[.102,.155,.083],0xe7c9a3,.028)
    for(const x of [-.042,.042])box(sleeve,[x,-.247,.013],[.005,.123,.009],0x609e8e,.002)
  }
  const patch=shade(actor,[0,.004,0],.25,.37,.48)
  for(const part of [thigh,shin,shoe,arm,sleeve])bake(part)
  let remote:ReturnType<typeof control>|undefined
  const phone=!cook&&!wear&&s===1?box(sleeve,[.042,-.245,.023],[.014,.146,.072],ink,.006):undefined
  if(phone)phone.rotation.x=.12
  const reach=new T.Vector3(), elbow=new T.Vector3(),target=new T.Vector3()

  return (pose:Action,hip:number,phase:number,lean:number,torsoAngle:number,floor:number)=>{
    // Stance foot moves backwards exactly as far as the root travels. The other
    // foot swings forwards in the air. Solve both knees from the two ankles.
    const q=(phase+(s<0?.5:0))%1, u=Math.max(0,2*q-1)
    const swing=Math.sin(u*Math.PI)*pose.pace
    const step=walkCycle*(.25-q+u*u*(3-2*u))*pose.pace
    const travel=step+.50*(pose.seated??0)
    const height=sole+swing*(.08+.064*(1-u))
    const x=s*.087
    const d=Math.hypot(hip-height,travel)
    const h=Math.sqrt(Math.max(0,upper*upper-.25*d*d))/d
    const dz=travel*.5+(hip-height)*h, dy=(hip-height)*.5-travel*h
    thigh.position.set(x,hip,0)
    thigh.rotation.x=Math.atan2(-dz,dy)
    shin.position.set(x,hip-dy,dz)
    shin.rotation.x=Math.atan2(dz-travel,hip-dy-height)
    shoe.position.set(x,height,travel)
    shoe.rotation.x=swing*(.66-.94*u)
    patch.position.set(x,.004,travel+.035)
    patch.visible=swing<.14

    const fore=.48*Math.sin(lean),sin=Math.sin(torsoAngle),cos=Math.cos(torsoAngle)
    arm.position.set(s*.186*cos+fore*sin,hip+.47*Math.cos(lean),fore*cos-s*.186*sin)
    // The right wrist meets the charging plug and then the actual moving lever.
    // The elbow bends away from the body on the short side of either reach.
    const swingZ=-step*.67
    reach.set(s*.045,-.486+.083*Math.abs(swingZ/.24),swingZ+.078)
    const hand=s<0?pose.hand:pose.left, strength=s<0?pose.reach:pose.support
    if(hand&&strength){
      const dx=hand[0]-pose.x,dz=hand[2]-pose.z
      const co=Math.cos(pose.yaw),si=Math.sin(pose.yaw)
      target.set(dx*co-dz*si,hand[1],dx*si+dz*co).sub(arm.position)
      reach.lerp(target,strength)
    }
    const span=Math.min(.516,reach.length())
    reach.normalize()
    elbow.set(.49*s,-.69,-.82)
    elbow.addScaledVector(reach,-elbow.dot(reach)).normalize()
    elbow.multiplyScalar(Math.sqrt(Math.max(0,.258**2-span**2*.25))).addScaledVector(reach,span/2)
    sleeve.position.copy(arm.position).add(elbow)
    arm.quaternion.setFromUnitVectors(down,elbow.normalize())
    reach.multiplyScalar(span)
    sleeve.quaternion.setFromUnitVectors(down,reach.sub(sleeve.position).add(arm.position).normalize())
    if(phone)phone.visible=!pose.stowed
    if(phone&&pose.remote)remote??=control(parent)
    remote?.(pose,sleeve,floor)
  }
}

/** One resident rig shared by the lift cutaway and the evening journey. */
export function resident(parent:T.Group,cook=false,wear?:Wear) {
  const actor=group(parent),rig=group(actor), body=group(rig)
  actor.name=cook?'Cook':'Resident'
  ball(body,[0,0,-.01],[.337,.207,.231],wear?.pants??(cook?cotton:jeans))
  if(cook)smock(body)
  else jacket(body,wear?.cloth??cloth,wear?wear.cloth:seam)
  const pack=cook||wear&&!wear.bag?undefined:daypack(body)
  const head=face(body,cook)
  if(wear?.cap!==undefined){
    ball(head,[0,.064,-.012],[.222,.15,.226],wear.cap,undefined,18)
    box(head,[0,.062,.128],[.158,.014,.112],wear.cap,.006)
  }
  const animate=[limbs(rig,-1,cook,actor,wear),limbs(rig,1,cook,actor,wear)]
  shade(actor,[0,.002,0],.84,.59,.36)
  return (y:number,t:number,pose:Action,visible=true,level=y,owner='passenger')=>{
    actor.visible=visible
    if(!visible)return
    actor.userData.pick=owner
    actor.position.set(pose.x,y,pose.z)
    actor.rotation.y=pose.yaw
    const phase=(pose.steps/walkCycle)%1
    const wave=Math.cos(phase*Math.PI*2)*pose.pace
    const standing=.900-.074*wave**2-(pose.crouch??.129*pose.lean/.56)
    const hip=standing+(.542-standing)*(pose.seated??0)
    const lean=pose.lean+.049*pose.pace+.012*Math.sin(t*1.87)
    const twist=.073*wave+.012*Math.sin(t*1.59)+(pose.turn??0)
    rig.position.x=-.026*Math.sin(phase*Math.PI*2)*pose.pace
    body.position.y=hip+.003*Math.sin(t*1.93)
    body.rotation.set(lean,twist,.016*wave,'YXZ')
    head.rotation.set(pose.nod-lean*.45,pose.look-twist,-.014*wave)
    if(pack)pack(pose,level)
    for(const update of animate)update(pose,hip,phase,lean,twist,level)
  }
}

/** The lift-only story still uses the same geometry, joints and gait. */
export function passenger(parent:T.Group){
  let draw:ReturnType<typeof resident>|undefined
  return (height:number,pass:number,basement:boolean,open:number,t:number,visible=true)=>{
    if(!visible&&!draw)return
    draw??=resident(parent)
    const path=(1-clamp01(pass))*clamp01(open/.85)
    const turn=basement?Math.PI*clamp01(path*3.6):0
    const walking=Math.sin(Math.PI*path)
    draw(height+.012,t,{x:liftX,z:liftZ+2.84*path,yaw:turn+.078,look:0,nod:0,
      steps:basement?2.84*(1-path):2.84*path,pace:Math.min(1,walking*2.2),reach:0,lean:0},visible)
  }
}
