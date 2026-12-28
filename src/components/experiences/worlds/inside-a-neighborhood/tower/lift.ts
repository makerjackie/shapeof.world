import * as T from 'three'
import { ball, bake, box, group, mat, mesh, pipe, rod, softSpot } from '../kit'
import { smooth } from '../model'
import { B1, floorY, LEVELS, type Frame } from '../plan'
import {
  bendPath, carHitch, drive, liftX, liftZ, machineSlab, motion, redirect,
  returnHitch, returnX, ropeZ,
} from './mechanics'
import { brass, dark, gold, graphite, ink, lamp, ledDigits, oak, safety, steel, stone, teal, zinc } from './palette'
import { passenger } from './passenger'

const carWidth=1.89, front=.994
const silver=0xc5cccb, gunmetal=0x49565d, milk=0xe9deca

/** Guide rail webs and heads are separate sections. The cabin shoes run on the heads. */
function guides(parent:T.Group){
  const tower=group(parent,undefined,'guideRail')
  const pit=B1-1.48, Y=(pit+machineSlab)*.5, height=machineSlab-pit
  for(const sign of [-1,1]){
    const x=liftX+sign*1.108, z=liftZ+sign*.946
    box(tower,[x,Y,liftZ],[.026,height,.162],gunmetal)
    box(tower,[x-sign*.043,Y,liftZ],[.081,height,.026],steel)
    box(tower,[x-sign*.079,Y,liftZ],[.019,height,.047],silver)
    box(tower,[returnX,Y,z],[.126,height,.022],gunmetal)
    box(tower,[returnX,Y,z-sign*.034],[.022,height,.066],steel)
    for(let i=0;i<=LEVELS;i++){
      const y=floorY(i)+1.48
      box(tower,[x+sign*.086,y,liftZ],[.177,.14,.215],zinc)
      box(tower,[x,y,liftZ-.067],[.058,.074,.026],brass)
      box(tower,[x,y,liftZ+.067],[.058,.074,.026],brass)
      box(tower,[returnX+.112,y,z],[.444,.116,.121],gunmetal)
    }
  }
  // Buffers are mounted in a local recess in the foundation, not on the B1 floor.
  box(tower,[3.505,pit-.08,liftZ],[3.32,.16,3.07],gunmetal,0,'shaft')
  for(const [x,z] of [[liftX-.54,liftZ],[liftX+.54,liftZ],[returnX,liftZ]]) {
    box(tower,[x,pit+.076,z],[.36,.15,.32],steel,0,'shaft')
    rod(tower,[x,pit+.13,z],[x,pit+.62,z],.105,gold,'shaft')
    rod(tower,[x,pit+.6,z],[x,pit+.968,z],.064,silver,'shaft')
    rod(tower,[x,pit+.968,z],[x,pit+1,z],.126,dark,'shaft')
  }
  bake(tower)
}

function cage(parent:T.Group){
  const carrier=group(parent,undefined,'lift')
  const body=group(carrier)
  const ceiling=lamp(0xf5edcf,0xffe8ad,.94)
  const floorMetal=mat(0xa4b3b3,.23,.45)
  const mirror=mat(0x718c90,.135,.57)
  const trims=mat(0xaf9168,.32,.43)
  const bronze=mat(0x7a5b3e,.49,.47)
  const glass=mat(0x81adb7,.17,.2,{transparent:true,opacity:.19,depthWrite:false})
  box(body,[0,-.102,0],[carWidth,.162,2.12],gunmetal,.024)
  box(body,[0,-.015,0],[1.774,.034,2.09],milk,.008)
  box(body,[0,2.42,-.017],[carWidth,.111,2.096],silver,.019)
  box(body,[0,2.349,0],[1.79,.046,2.02],dark,.022)
  box(body,[0,2.323,0],[1.63,.015,1.887],ceiling,.006)
  for(const d of [-1,1]){
    const x=d*.905
    // Two bright handrails against oak and brushed metal reveal the cabin depth.
    box(body,[x,1.173,-.026],[.079,2.34,1.97],floorMetal,.018)
    for(let i=0;i<6;i++){
      box(body,[x-d*.042,1.21,-.83+.304*i],[.017,2.08,.293],i%3===0?0xc09a71:oak,.004)
    }
    box(body,[x-d*.063,.165,-.029],[.033,.27,1.91],bronze,.008)
    rod(body,[x-d*.123,.935,-.82],[x-d*.123,.935,.657],.021,silver)
    for(const z of [-.78,.62])rod(body,[x-d*.056,.935,z],[x-d*.123,.935,z],.014,gunmetal)
    box(body,[x-d*.076,1.266,.709],[.044,.778,.192],graphite,.015)
    for(let k=0;k<9;k++) for(const u of [-.035,.035]) {
      const y=.984+k*.072, z=.709+u
      rod(body,[x-d*.1,y,z],[x-d*.109,y,z],.021,k===5&&u<0?ceiling:steel,undefined,8)
    }
    // The heavy crosshead is on the outside of the decorative panels.
    box(body,[d*.978,1.175,0],[.066,2.89,.138],safety,.007)
    for(const h of [-.105,2.42]) box(body,[d*.993,h,0],[.096,.23,.19],dark,.012,'guideRail')
    box(body,[d*.813,1.113,.938],[.105,2.25,.085],trims,.014)
    box(body,[d*.763,.005,-.015],[.021,.004,1.77],bronze)
    box(body,[0,.005,d*.865],[1.54,.004,.021],bronze)
  }
  box(body,[0,1.184,-1.014],[1.769,2.358,.078],bronze,.018)
  box(body,[0,1.32,-.963],[1.614,1.81,.025],mirror,.012)
  box(body,[0,.213,-.964],[1.63,.366,.029],oak,.012)
  rod(body,[-.764,.936,-.882],[.764,.936,-.882],.021,silver)
  for(const x of [-.70,.70])rod(body,[x,.936,-.88],[x,.936,-.964],.019,gunmetal)
  box(body,[0,-.23,.011],[2.004,.13,.195],safety,.01)
  box(body,[0,2.604,0],[2.019,.176,.208],safety,.01)
  box(body,[0,2.526,0],[1.863,.043,.235],graphite)
  for(const z of ropeZ){
    rod(body,[0,2.67,z-liftZ],[0,carHitch,z-liftZ],.012,gunmetal)
    for(let j=0;j<5;j++) rod(body,[0,2.698+j*.019,z-liftZ],[0,2.709+j*.019,z-liftZ],.015,steel,undefined,8)
  }
  box(body,[0,2.201,.971],[1.895,.169,.174],safety,.016)
  box(body,[0,2.183,1.063],[1.353,.116,.012],dark,.005)
  box(body,[0,2.341,.915],[1.894,.112,.295],graphite,.012)
  for(let i=0;i<4;i++){
    box(body,[.604,2.488,.405+i*.099],[.272,.035,.068],dark,.008)
    box(body,[-.604,2.488,.405+i*.099],[.272,.035,.068],dark,.008)
  }
  for(const d of [-1,1]){
    box(body,[d*.728,2.527,.017],[.088,.094,.88],gunmetal,.006)
    for(const zz of [-.39,.37]){
      rod(body,[d*.728,2.581,zz],[d*.728,2.62,zz],.019,steel,undefined,6)
    }
  }
  box(body,[0,2.474,.835],[.746,.158,.283],gunmetal,.018)
  box(body,[0,-.025,1.064],[1.404,.058,.14],zinc,.006)
  for(let i=0;i<3;i++)box(body,[0,.006,1.032+i*.039],[1.37,.005,.008],graphite)
  bake(body)
  const digits=ledDigits(group(carrier,[0,2.185,1.082],'lift'),ceiling)
  const panels=[-1,1].map(s=>{
    const panel=group(carrier,[s*.244,.01,front],'lift')
    // See-through for the cutaway. Door leaves and the sill still move as a pair.
    box(panel,[0,1.043,0],[.48,2.087,.027],glass,.004)
    box(panel,[0,.14,0],[.481,.28,.042],floorMetal,.007)
    for(const d of [-1,1])box(panel,[d*.235,1.04,.002],[.016,2.071,.037],steel,.005)
    box(panel,[0,2.084,.002],[.481,.071,.058],trims,.005)
    return bake(panel)
  })
  return (car:number,opening:number,floor:number,power:boolean,emergency:boolean)=>{
    carrier.position.set(liftX,car,liftZ)
    panels[0].position.x=-(.244+.493*opening); panels[1].position.x=.244+.493*opening
    digits(floor)
    ceiling.emissiveIntensity=power?.95:emergency?.22:0
    ceiling.color.setHex(power?0xf5edcf:emergency?0x9b8666:0x464741)
  }
}

function counter(parent:T.Group){
  const frame=group(parent,undefined,'counterweight')
  const h=2.262
  box(frame,[0,h*.5,0],[.27,h,1.603],gunmetal,.027)
  for(let i=0;i<17;i++){
    const y=.187+.117*i
    box(frame,[0,y,0],[.281,.104,1.46],i%2===0?steel:zinc,.009)
    for(const s of [-1,1])box(frame,[s*.148,y,0],[.027,.104,.282],brass,.005)
  }
  for(const s of [-1,1]){
    box(frame,[0, h*.5,s*.769],[.319,h,.09],safety,.008)
    box(frame,[s*.153,h*.5,0],[.027,h,.147],safety,.009)
    for(const y of [.108,h-.108])box(frame,[0,y,s*.829],[.197,.174,.129],dark,.013)
    box(frame,[0,s>0?h-.062:.062,0],[.321,.123,1.628],gold,.006)
  }
  box(frame,[0,h+.033,0],[.138,.065,.284],gunmetal,.012)
  for(const z of ropeZ)rod(frame,[0,h+.055,z-liftZ],[0,returnHitch,z-liftZ],.012,dark)
  bake(frame)
  return frame
}

function wheel(parent:T.Group,w:typeof drive) {
  const rotor=group(parent,[w.x,w.y,liftZ],'machine')
  const r=w.r
  rod(rotor,[0,0,-.103],[0,0,.103],r-.012,gunmetal,undefined,48)
  for(let i=0;i<6;i++){
    const z=-.075+i*.03
    rod(rotor,[0,0,z-.005],[0,0,z+.005],r-.002,steel,undefined,48)
  }
  for(const s of [-1,1]) {
    rod(rotor,[0,0,s*.098],[0,0,s*.114],r,safety,undefined,48)
    rod(rotor,[0,0,s*.114],[0,0,s*.117],r*.86,graphite,undefined,48)
    for(let i=0;i<8;i++){
      const theta=i*Math.PI*.25
      box(rotor,[r*.56*Math.cos(theta),r*.56*Math.sin(theta),s*.127],[r*.73,.045,.034],i===0?stone:gold,.009).rotation.z=theta
      const x=r*.172*Math.cos(theta), y=r*.172*Math.sin(theta)
      rod(rotor,[x,y,s*.154],[x,y,s*.169],.013,silver,undefined,6)
    }
    rod(rotor,[0,0,s*.115],[0,0,s*.157],r*.29,brass)
    rod(rotor,[0,0,s*.154],[0,0,s*.181],r*.146,silver)
  }
  bake(rotor)
  return rotor
}

function traction(parent:T.Group){
  const frame=group(parent,undefined,'machine')
  const {x,y}=drive, z=liftZ, foot=machineSlab
  // The machine-room slab has two slots precisely above the rope hitches.
  for(const [a,b] of [[1.582,3.131],[3.369,4.671],[4.909,5.467]]){
    box(frame,[(a+b)*.5,foot-.104,z],[b-a,.204,2.943],0x7e8987)
  }
  for(const x0 of [liftX,returnX]){
    for(const side of [-1,1]){
      box(frame,[x0,foot-.104,z+side*.819],[.239,.204,1.306],0x7e8987)
      box(frame,[x0+side*.124,foot+.019,z],[.033,.044,.341],gold,.007)
      box(frame,[x0,foot+.019,z+side*.158],[.229,.044,.032],gold,.006)
    }
  }
  box(frame,[3.524,foot-.027,z-1.44],[3.899,.188,.106],graphite)
  box(frame,[1.613,foot-.029,z],[.131,.16,2.961],graphite)
  for(let i=0;i<3;i++){
    const xx=1.636+i*.93
    rod(frame,[xx,foot+.014,z-1.412],[xx,foot+.92,z-1.412],.021,dark)
  }
  for(const h of [.42,.92])rod(frame,[1.636,foot+h,z-1.412],[3.496,foot+h,z-1.412],.026,brass)
  // Machine bed with clear rope slots below both suspension endpoints.
  for(const d of [-1,1]){
    const zz=z+.417*d
    for(const h of [foot+.014,foot+.197])box(frame,[3.92,h,zz],[2.72,.036,.224],dark,.006)
    box(frame,[3.92,foot+.105,zz],[2.72,.156,.036],zinc,.006)
    box(frame,[x,foot+.322,zz],[.935,.247,.213],teal,.012)
    for(const k of [-1,1]){
      const xx=x+k*.388
      rod(frame,[xx,foot+.429,zz],[xx,foot+.488,zz],.041,silver,undefined,6)
    }
  }
  // Gearless motor, cooling fins and brake shoes on the back of the drive sheave.
  for(const dx of [-.29,.29])box(frame,[x+dx,foot+.695,z-.502],[.104,.378,.322],0x315c5d,.019)
  box(frame,[x,foot+.49,z-.47],[.89,.349,.61],0x23464a,.036)
  rod(frame,[x,y,z-.917],[x,y,z-.243],.497,0x225a5c,undefined,36)
  for(let j=0;j<19;j++){
    const a=j*Math.PI*2/19
    box(frame,[x+Math.cos(a)*.511,y+Math.sin(a)*.511,z-.589],[.056,.029,.559],teal,.006).rotation.z=a
  }
  for(const offset of [-.944,-.273])rod(frame,[x,y,z+offset],[x,y,z+offset+.062],.539,0x418784,undefined,48)
  rod(frame,[x,y,z-.245],[x,y,z-.108],.104,steel)
  for(const d of [-1,1]) {
    box(frame,[x+d*.377,y+.297,z-.18],[.221,.327,.143],0x873d31,.033).rotation.z=d*-.71
    box(frame,[x+d*.381,y+.291,z-.102],[.151,.207,.033],0xad5a37,.012).rotation.z=d*-.71
  }
  box(frame,[redirect.x,foot+.337,z-.357],[.524,.435,.173],0x527575,.023)
  rod(frame,[redirect.x,redirect.y,z-.442],[redirect.x,redirect.y,z-.109],.083,steel)
  // Local control cabinet and insulated conduit.
  box(frame,[2.245,foot+.988,-9.589],[.759,1.976,.641],stone,.037)
  box(frame,[2.245,foot+.997,-9.249],[.724,1.854,.068],zinc,.014)
  box(frame,[2.245,foot+1.398,-9.206],[.463,.253,.033],dark,.006)
  for(let i=0;i<9;i++)box(frame,[2.245,foot+.232+i*.043,-9.207],[.382,.02,.019],graphite,.003)
  for(let i=0;i<3;i++)ball(frame,[2.131+.118*i,foot+1.4,-9.185],[.056,.056,.022],[gold,teal,stone][i])
  pipe(frame,[[2.62,foot+.217,-9.714],[2.861,foot+.217,-9.714],[2.861,foot+.069,-9.96],[x,foot+.069,-9.96],[x,y-.21,-9.858]],.044,ink)
  bake(frame)
  const driveWheel=wheel(parent,drive), deflector=wheel(parent,redirect)
  return (theta:number,phi:number)=>{
    driveWheel.rotation.z=theta
    deflector.rotation.z=phi
  }
}

/** From far enough away to see both ends, the car, the weight and the rope would be a few pixels.
 * Each gets a glow, and the rope a coloured line of its own. */
function beacons(parent:T.Group){
  const lights=[[liftX,0xffa53c],[returnX,0x35d6c4]].map(([x,colour])=>{
    const glow=new T.MeshBasicMaterial({color:colour,map:softSpot(),transparent:true,depthWrite:false,toneMapped:false,opacity:0})
    const solid=new T.MeshBasicMaterial({color:colour,toneMapped:false,transparent:true,opacity:0})
    const halo=mesh(parent,new T.PlaneGeometry(),glow,[x,0,liftZ+1.25]), line=mesh(parent,new T.BoxGeometry(),solid,[x,0,liftZ+.4])
    const body=mesh(parent,new T.BoxGeometry(),solid,[x,0,liftZ+(x===returnX?.92:1.12)])
    for(const m of [halo,line,body]){m.castShadow=m.receiveShadow=false;m.userData.baked=true;m.raycast=()=>{}}
    halo.renderOrder=3
    return {halo,line,body,glow,solid}
  })
  return (cabin:number,weight:number,far:number)=>{
    lights.forEach(({halo,line,body,glow,solid},i)=>{
      const y=(i?weight+1.1:cabin+1.2), h=i?returnHitch:carHitch, end=i?redirect.y:drive.y, from=(i?weight:cabin)+h
      for(const m of [halo,line,body])m.visible=far>.01
      halo.position.y=y; halo.scale.set(13,13,1); glow.opacity=.85*far
      line.position.y=(from+end)*.5; line.scale.set(.13*far+.001,Math.max(.01,end-from),.06)
      body.position.y=y; body.scale.set(i?.8:2.2,i?3:2.9,.05)
      solid.opacity=far
    })
  }
}

/** Five independent ropes. Straight legs change length, wrapped arcs keep fixed geometry. */
function suspension(parent:T.Group) {
  const bends=group(parent,undefined,'rope')
  const toCar=group(parent,[liftX,drive.y,liftZ],'rope'), toWeight=group(parent,[returnX,redirect.y,liftZ],'rope')
  const metallic=mat(0xbabeca,.29,.62)
  for(const z of ropeZ){
    const color=z===ropeZ[ropeZ.length-1]?gold:metallic
    pipe(bends,bendPath(z),.008,color,undefined,0,8)
    for(const run of [toCar,toWeight]){
      rod(run,[0,-1,z-liftZ],[0,0,z-liftZ],.008,color,undefined,8)
    }
  }
  for(const g of [bends,toCar,toWeight])bake(g)
  return (left:number,right:number)=>{
    toCar.scale.y=left; toWeight.scale.y=right
  }
}

export function makeLift(parent:T.Group) {
  const elevator=group(parent)
  guides(elevator)
  const car=cage(elevator), weight=counter(elevator), ropes=suspension(elevator), glow=beacons(elevator)
  const motor=traction(elevator), journey=passenger(elevator)
  return (v:Frame)=>{
    const m=motion(v.liftY,v.doors)
    motor(m.driven,m.free)
    car(m.cabin,m.opening,m.floor,v.grid,v.emergency)
    weight.position.set(returnX,m.counterweight,liftZ)
    ropes(m.toCar,m.toCounter)
    glow(m.cabin,m.counterweight,v.step==='lift'?smooth(v.distance,55,130):0)
    journey(m.cabin,v.rider,m.floor===0,m.opening,v.time,v.step!=='evening')
  }
}
