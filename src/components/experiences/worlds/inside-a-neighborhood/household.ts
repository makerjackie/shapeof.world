import { lerp, smooth } from './model'
import { port, type P } from './plan'
import { roomSteps, type Stance } from './walk'

export type Action=Stance & {
  turn?:number; crouch?:number; seated?:number
  left?:P; support?:number
  bag?:{base:P;loose:number}
  remote?:{held:number;aim:P;press:number;rest:P}
  stowed?:boolean
}

const rest:P=[1.302,.690,.563]
const pi=Math.PI
const ramp=(t:number,a:number,b:number,c:number,d:number)=>smooth(t,a,b)*(1-smooth(t,c,d))
const mix=(a:P,b:P,k:number):P=>[lerp(a[0],b[0],k),lerp(a[1],b[1],k),lerp(a[2],b[2],k)]

/** From the dining chairs to the sofa. The bag handle, remote and hands are
 * placed in room coordinates so scrubbing is independent of playback order. */
export function settle(t:number):Action{
  const {cross,walk,steps,pace}=roomSteps(t)
  const loose=smooth(t,.757,.765), put=smooth(t,.765,.774)
  const bend=ramp(t,.763,.774,.775,.781)
  const sit=smooth(t,.803,.814)
  const fetch=ramp(t,.780,.785,.7855,.790)
  const turn=smooth(t,.798,.803), ac=ramp(t,.7855,.790,.794,.800)
  const tv=ramp(t,.934,.944,.950,.960)
  const x=.518+.381*cross+.067*walk+.026*turn+.50*sit,z=-1.779+1.614*cross+2.037*walk
  const pack:P=[lerp(1.285,1.352,put),lerp(.655,.002,put),lerp(-.285,.04,put)]
  const carry=mix([1.105,1.351,-.218],[pack[0],pack[1]+.464,pack[2]],loose)
  const aim=mix(port.ac,port.tv,smooth(t,.800,.815))
  const held=smooth(t,.785,.786)
  const reachBag=ramp(t,.754,.760,.775,.779)
  const handle=mix(rest,[x-.362,1.428,z+.157],smooth(t,.7855,.790))
  const lower=mix([x+.175-.372*turn,1.01,z+.254],[x-.367,.71,z+.182],sit)
  const hand=mix(mix(handle,lower,smooth(t,.794,.801)),[x-.473,1.062,z+.154],tv)
  return {x,z,
    yaw:.053+(cross<1?.157*pace:0)+.30*bend-.053*cross-.113*ac*(1-turn)-pi*.5*turn,
    steps,pace,
    turn:.18*reachBag+.22*bend+.28*fetch-.999*ac*(1-turn),
    lean:.038*cross+.556*bend+.33*fetch+.29*ramp(t,.798,.806,.807,.817)-.114*sit+.171*tv,
    crouch:.357*bend+.183*fetch,seated:sit,
    nod:.43*bend+.44*fetch-.30*ac+.08*sit+.169*ramp(t,.932,.935,.936,.942),
    look:.47*reachBag+.31*fetch-1.267*ac*(1-turn)-.55*ramp(t,.817,.833,.913,.934),
    hand:mix([x-.181,.645,z+.203],[x-.238,.684,z-.174],sit),reach:bend+sit,
    left:t<.78?carry:hand,support:reachBag+smooth(t,.781,.785),
    bag:{base:pack,loose},stowed:t>.752,
    remote:{held,aim,rest,press:ramp(t,.789,.790,.7908,.792)+ramp(t,.944,.945,.946,.948)}}
}

/** The cook turns from the sink and steadies the lidded pot with a cloth.
 * Before the camera leaves the kitchen, the cook glances towards the sofa. */
export function supper(t:number):Action{
  const move=smooth(t,.868,.887),turn=smooth(t,.864,.890)
  const greet=ramp(t,.777,.786,.794,.805)
  const dry=(1-smooth(t,.862,.868))*(1-greet),wipe=Math.sin(t*436)
  const steady=ramp(t,.886,.892,.907,.915)
  const pad=ramp(t,.889,.895,.896,.904)
  const glance=ramp(t,.913,.924,.945,.957)
  const [hx,hy,hz]=port.hob
  return {
    x:lerp(-4.732,-4.273,move),z:lerp(-2.611,-3.331,move),
    yaw:-pi*.5-pi*turn*.5-.78*glance+1.11*greet,turn:-.486*glance+.66*greet,
    steps:.857*move,pace:.65*Math.sin(pi*move),
    lean:.157*dry+.395*steady+.04*glance,nod:.352*dry+.42*steady+.21*move-.24*glance,
    look:-.465*glance+1.39*greet+.178*steady-.41*Math.sin(pi*turn),
    reach:dry+pad, support:dry+steady,
    hand:dry>0?[-5.06,.999+.035*wipe,-2.675+.065*wipe]:[hx-.125,hy+.06,hz+.171],
    left:dry>0?[-5.08,1.023,-2.524+.04*wipe]:[hx-.328,hy+.151,hz-.016]}
}
