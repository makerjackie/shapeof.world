import * as T from 'three'
import { clamp, fade, lerp, tau, v, type Point } from './fabrication'
import { isMotor, onRoad as onTestRoad, within, type Stop, type Visit } from './tour'

type Shot = {
  aim:Point; from:Point; width:number; height:number; distance:number
}
const shot=(aim:Point,from:Point,width:number,height:number,distance:number):Shot=>({aim,from,width,height,distance})
const shots:Record<Stop,Shot>={
  car:shot([-.085,.706,0],[-.795,.24,1],4.796,2.12,8.28),
  layers:shot([0,1.44,0],[-.41,.315,1],5.72,4.08,10.82),
  frame:shot([0,.37,0],[-.54,.878,1],5.29,3.12,8.65),
  pack:shot([0,.28,0],[.35,1.29,.97],2.91,1.99,4.38),
  inverter:shot([1.345,.49,.055],[-.34,.68,.43],.93,.596,1.09),
  motor:shot([1.725,.32,.10],[.32,.26,1],.614,.461,.842),
  rotor:shot([1.725,.32,.26],[1,.38,.48],1.077,.693,1.53),
  gears:shot([1.59,.34,-.26],[.38,.2,-1],.79,.555,1.02),
  launch:shot([.05,.63,0],[-.455,.67,1],5.21,2.87,8.14),
  grade:shot([0,.61,0],[-.15,.43,1],5.26,2.70,8.5),
  lift:shot([0,.63,0],[.47,.633,1],5.32,2.768,8.06),
  brake:shot([.28,.49,0],[.6,.71,1],5.51,3.23,8.62),
  heat:shot([0,.337,0],[-.47,1.3,.85],5.24,3.37,8.12),
  plug:shot([1.42,.802,.75],[.55,.38,1],4.95,2.69,6.2),
  front:shot([-1.005,.886,.158],[.79,.371,.179],1.43,1.15,.882),
  rear:shot([-.125,.707,.139],[.792,.438,.107],1.66,1.36,.911),
  cargo:shot([1.594,.97,0],[1,.383,.23],2.94,2.12,3.57),
  whole:shot([.02,.695,0],[.82,.21,1],5.27,2.51,7.66),
}

type Lens={
  x:number;y:number;z:number
  yaw:number;pitch:number;span:number;radius:number
  centreX:number;centreY:number
}
const keys=['x','y','z','yaw','pitch','span','radius','centreX','centreY'] as const
export const wrap=(a:number)=>T.MathUtils.euclideanModulo(a+Math.PI,tau)-Math.PI
const flat = new T.Vector3()
const facing = new T.Vector3()
const axle = new T.Vector3(0,0,1)

/** Frame the full projected vehicle within the space left by World Kit. A lens
 * shift keeps the body parallel to the film plane even with a left-hand title. */
function compose(s:Visit,w:number,h:number,lift:number,auto:number,clean:boolean,split:number,card:number):Lens {
  const {id,view}=s
  const close=s.detail
  const gap=close&&id==='motor'
  const disc=close&&id==='brake'
  const base=gap?shot([1.725,.396,.095],[.016,-.02,.121],.158,.112,.124):
    disc?shot([-1.433,.372,.908],[.495,.26,1],.718,.522,.899):
    close&&id==='pack'?shot([.182,.454,.416],[.49,.465,.99],1.106,.782,1.542):shots[id]
  const interior=within(id), tall=w/h<.9 || (w<=720 && w<h), short=h<=510&&!tall
  const hero=id==='car', far=id==='whole'
  const controls=!['car','frame','whole'].includes(id)
  let centreX=clean? .5:tall? .5:hero? .657:short? .662:.616
  let centreY=clean? .5:tall?hero? .567:controls? .513:.528:hero? .503:short? .467:controls? .45:.48
  let roomX=clean? .92:tall? .957:hero? .646:short? .65:.718
  let roomY=clean? .86:tall?hero? .449:.409:short?controls? .564:.624:controls? .644:.701
  if(tall&&!clean) {
    if(hero)centreX=.548
    if(far)centreX=.437
    if(id==='layers'||id==='frame')centreX=.527
    if(id==='launch'||id==='grade')centreX=.546
    if(id==='brake'&&!disc){centreX=.487;centreY=h>=805?.554:.512}
  }
  if(short&&!clean&&controls)centreY=.432
  const origin=v(base.aim)
  const from=v(base.from).normalize()
  let width=base.width, height=base.height, distance=base.distance
  if(id==='layers') {
    origin.y=lerp(.676,1.795,lift)
    height=lerp(2.19,4.81,lift)
    if(!tall&&!short&&!clean)roomY=.678
    if (tall) {from.x=-.761; from.y=.342}
  }
  if(id==='rotor'){
    // Travel with the shaft, then look back at the magnet faces as the
    // bearing clears them. Use the real separation, not the slider target.
    const turn=fade(split,.57,.99)
    origin.z=lerp(.126,.277,split)
    from.x=lerp(.56,.98,split)-.33*turn
    from.z+=.178*turn
    width-=.077*turn
    height-=.058*turn
  }
  if(id==='brake'&&s.skin!==0&&!disc) origin.y=.396
  if(onTestRoad(id)&&tall&&!disc) {
    from.set(id==='lift'||id==='brake'? .985:-.955,.883,.675)
    width=id==='brake'?4.86:4.42;height=3.81;distance=7.87
    if(!clean) {
      const compact=1-fade(h,640,845)
      if(id==='lift')centreX=.436
      if(id==='grade') {
        // Leave the second slider and the power readings clear of the bonnet.
        centreY-=.061*compact
        height+=.38*compact+.59*(1-fade(h,555,640))
        from.x+=.32*compact;from.y-=.08*compact;from.z+=.185*compact
      } else if(id==='launch'||id==='lift') {
        centreY-=.013*compact
        height+=.21*compact+.36*(1-fade(h,555,640))
      }
    }
  }
  if(id==='cargo'&&!tall) {
    // Keep the latch as well as the raised hatch within the available
    // height. Looking a little further up also exposes the boot lining.
    origin.y=1.294
    height=short?2.85:2.745
    centreY=clean?.5:short?.439:.464
  }
  if(id==='cargo' && tall && !clean) {
    // From this low rear viewpoint the lifted hatch reaches 1.87 projected
    // metres above the aim point, much farther than the bumper reaches below.
    const full=fade(h,655,768)
    const top=lerp(174,218,full)
    const usable=Math.max(146,h-top-lerp(195,248,full))
    height=Math.max(height,3.04*roomY*h/usable)
    centreY=(top+.62*usable)/h
  }
  if(id==='plug'&& !tall&& !clean) {
    origin.set(1.16,.742,.77)
    from.set(.205,.375,1)
    height=short?3.16:3.123
    centreX=short?.667:.655
    centreY=short?.44:.448
  }
  if(id==='plug'&&s.skin!==0) {
    from.set(-.32,.977,1)
    origin.set(.793,.542,.523)
    width=6.18;height=3.93
    if(!clean&&!tall)centreX=.638
  }
  if(id==='plug' && tall) {
    origin.set(2.012,.863,1.03);from.set(.16,.522,1); width=3.959;height=2.71;distance=5.82
  }
  if(id==='pack'&&!tall&&!clean) {
    // Look back towards the e-axle, leaving the front suspension below
    // the caption. Stay on the same side of the case for the module lift.
    if(close) {
      from.set(-.823,.538,1)
      height=.84
      centreX=.646
      centreY=.466
    } else {
      from.set(-.327,1.34,1)
      width=4.84;height=2.72
      if(short)height=2.813
      centreY=short?.428:.438
      centreX=.612
    }
  }
  if(id==='pack'&&tall&&!close) {
    from.set(.93,1,.336)
    // Keep the nearest wheel and both crash bars above the lid slider.
    width=3.28;height=3.45;distance=5.78
    if(!clean) {
      const tight=1-fade(h,640,743)
      height+=tight*.268+.56*(1-fade(h,568,640))
      centreX=.477;centreY=.483+.016*tight
    }
  }
  if(id==='plug'&&s.skin!==0&&tall) {
    from.set(-.92,1.22,.761);origin.set(.305,.54,.624);width=6.46;height=5.55
  }
  if(id==='inverter'&&!clean) {
    if(tall) {
      // Keep the upright lid below the scope so the whole lift is grabbable.
      const compact=1-fade(h,720,875),small=1-fade(h,568,640)
      width=.949;height=lerp(.921,1.045,compact)+.335*small
      distance=lerp(1.17,1.36,compact)+.264*small
      centreX=.545;centreY=.596-.014*small
    } else if(short) {
      // Aim across the half-shaft to keep its boot clear of the slider.
      from.set(-.721,.766,.623)
      width=1.01;height=.91;distance=1.36;centreY=.49
    } else {
      from.set(-.778,.742,.629)
      width=1.093;height=.81;centreX=.638;centreY=.527
    }
  }
  if(id==='motor'&&!close&&!tall) {
    from.set(.762,.302,1)
    width=.602;height=.477;distance=.836
    if(!clean)centreY=short?.527:.479
    if(!clean&&short) {
      from.set(.927,.448,1)
      height=.522
    }
  }
  if(id==='gears'&&!tall&&!clean) {
    width=short?.86:.716;height=short?.62:.504
    centreX=short?.577:.633
  }
  if(gap&&!view.manual) {
    // Glide along the lip of the rotor, where the four-millimetre model
    // clearance, fixed teeth, copper and alternating poles meet.
    from.x=.012*Math.cos(auto*.49)
    from.y=-.016-.009*Math.sin(auto*.44)
    distance*=1+.07*Math.sin(auto*.6)
  }
  if(id==='frame' && tall || id==='heat' && tall) {
    from.set(-1.143,1.341,.605);width=4.07;height=4.47
  }
  if (short && !clean && (hero||far)) {
    centreX=.616
    roomX=.56
  }
  if (id==='motor'&&!close&&!clean) {
    if (tall) centreY=.54
    else centreX+=short?.028:.079
  }
  if(hero||far) {
    if(tall) {
      from.x=(hero?-1:1)*1.16;from.y=.336;from.z=.88
      width=4.603; height=2.988
    }
    if(!view.manual) {
      const axis=hero?-1:1
      from.applyAxisAngle(T.Object3D.DEFAULT_UP,axis*(.13*Math.cos(auto*.30)+.021*Math.sin(auto*.54)))
      distance*=1+.04*Math.sin(auto*.37)
    }
  }
  if(s.downhill) {
    // Keep the car moving left to right, like the overview. The near-side
    // cut, brake inspection and exterior all keep the same screen direction.
    if(!clean) {
      centreX=tall?.46:short?.622:.616
      centreY=tall?.486:short?.37:.444
      roomX=tall?.848:short?.512:.568
      roomY=tall?.31:short?.382:.474
      if (tall && h < 768) {
        // A short phone still needs room for both rows above the vehicle
        // and a separate line of tools below it.
        const room=fade(h,568,744)
        centreX=lerp(.482,.46,room)
        centreY=disc?.482:lerp(.502,.486,room)
        roomX=lerp(.78,.848,room)
        roomY=lerp(.19,.31,room)
      } else if(short && h < 385) {
        const room=fade(h,320,385)
        roomY=lerp(.30,.382,room)
      } else if (!tall && !short && h < 720) {
        const room=fade(h,510,720)
        centreY=lerp(.38,.444,room)
        roomY=lerp(.36,.474,room)
      }
      if(tall&&h>744&&!disc) {
        // Tall phones put the 37 px tools beside the front bumper.
        // Preserve the rear margin and leave 10 px ahead of the car.
        const inset=Math.max(0,centreX+roomX*.5+47/w-.975)
        centreX-=inset*.5
        roomX-=inset
      }
    }
    if(disc) {
      // Aim at the outboard swept face, in the pitched car's coordinates.
      origin.set(-1.45,.36,-.931).applyAxisAngle(axle,-Math.atan(s.grade/100))
      from.set(-.46,.28,-1)
      width=.548;height=.474;distance=.82
      if(tall&&!clean)roomX=.726
    } else {
      const half=s.skin===1, tray=s.skin===2
      origin.set(-.05,tray?.365:half?.614:.774,0)
      from.set(tray?-.32:half?-.41:-.535,tray?.756:half?.471:.121,-1)
      width=tray?5.35:half?5.21:4.96
      height=tray?3.14:half?3.04:2.40
      distance=8.64
      if(clean) { roomX=.79;roomY=.717 }
    }
    // The part card replaces the dashboard. Leave a clear view of the
    // highlighted hardware on the right or, on a phone, above the card.
    // Only the lens changes here. Keep the visitor's orbit and the clock.
    if (card && !clean) {
      const below=w/h<=.9 || (w<=720 && h>510)
      const margin=short?18/w:.04
      const reserved=margin+Math.min(360/w,short?.51:.36)
      const shift=fade(card)
      centreX=lerp(centreX,below?.5:(1+reserved)*.5,shift)
      centreY=lerp(centreY,below?.277:short?.45:.48,shift)
      roomX=lerp(roomX,below?.86:(1-reserved)*.90,shift)
      roomY=lerp(roomY,below?.285:short?.49:.584,shift)
    }
  }
  from.normalize()
  const homeYaw=Math.atan2(from.x,from.z),homePitch=Math.asin(from.y)
  const yaw=homeYaw+view.yaw, pitch=clamp(homePitch+view.pitch,interior?-.41:gap?-.506:s.downhill?.095:.025,interior?1.048:1.525)
  let span=Math.max(width/(roomX*w/h),height/roomY)
  if(interior) {
    // In-cabin controls pan around one fixed eye. They never orbit through the roof.
    const eye=origin.clone().addScaledVector(from,distance)
    if(id==='front') eye.x+=s.slide
    eye.z=id==='front'? .377:.125
    facing.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    origin.copy(eye).addScaledVector(facing,-distance)
    span=distance*(tall?2.39:id==='front'?1.594:1.76)
    centreX=clean?.5:tall?.5:id==='front'?.654:.633
    centreY=clean?.5:tall?.508:id==='front'?.374:.441
  }
  const zoom=clamp(view.zoom,interior? .68:.275,interior?1.36:2.65)
  span*=zoom
  if(!interior) {
    distance*=Math.sqrt(zoom)
    distance=Math.max(distance,span*.455)
  }
  // The motor is small enough for a true macro perspective. Keep the lens
  // outside the machine when going in for a closer look with the scroll wheel.
  if(isMotor(id)) distance=Math.max(distance,gap? .059:.48)
  return {x:origin.x,y:origin.y,z:origin.z,yaw,pitch,span,radius:distance,centreX,centreY}
}

/** Blend lens and aim independently. Zoom out slightly half-way through long
 * moves, and always travel the shortest arc when crossing the ±π seam. */
export class Director {
  private pose?:Lens
  private previous?:Lens
  private phase=1
  private shot=''
  private seconds=1.35
  private inset=0
  private targetInset=0
  get reframing(){return this.inset!==this.targetInset}
  readonly eye=new T.PerspectiveCamera(38,1,.014,185)
  get settled(){return this.phase>=1}

  update(s:Visit,dt:number,w:number,h:number,lift:number,calm:boolean,clean:boolean,epoch:number,split=s.open,card=false) {
    const revision=s.id+'-'+epoch+'-'+Number(s.detail)+'-'+(s.id==='plug'||s.downhill?s.skin:0)+'-'+Number(!!s.downhill)
    const changed=revision!==this.shot
    if(changed) {
      this.previous=this.pose?{...this.pose}:undefined
      this.seconds=s.downhill?.65:within(s.id)||isMotor(s.id)?1.43:1.21
      this.shot=revision
      this.phase=this.previous&&!calm?0:1
    }
    if(!s.paused&&!calm&&!s.view.manual) s.lensTime+=dt
    this.targetInset=s.downhill&&card&&!clean?1:0
    this.inset=calm||clean||!s.downhill ? this.targetInset :
      clamp(this.targetInset,this.inset-dt/.28,this.inset+dt/.28)
    const goal=compose(s,w,h,lift,calm?0:s.lensTime,clean,split,this.inset)
    // A brief, interruptible move from the front quarter to the marked
    // road. The user still owns t=0. A link, a retry and a clean capture
    // all open on the requested pose, as does reduced motion.
    if (!this.pose && !calm && !clean && !s.view.manual && s.hill?.source==='ready'
        && !s.hill.previous && !s.detail && !s.skin) {
      this.previous={ ...goal,yaw:goal.yaw+.27,pitch:goal.pitch+.045,
        radius:goal.radius*Math.sqrt(1.07),span:goal.span*1.07 }
      this.seconds=1.15
      this.phase=0
    }
    this.phase=calm||s.view.manual||s.downhill&&clean?1:Math.min(1,this.phase+dt/this.seconds)
    const begin=this.previous
    if(begin&&this.phase<1) {
      const mix=fade(this.phase)
      const orbit=Math.abs(wrap(goal.yaw-begin.yaw))
      const bow=1+.12*Math.sin(mix*Math.PI)*Math.min(1,orbit)
      goal.yaw=begin.yaw+wrap(goal.yaw-begin.yaw)
      for(const key of keys) goal[key]=lerp(begin[key],goal[key],mix)
      goal.radius*=bow;goal.span*=bow
    }
    this.pose=goal
    const cam=this.eye
    flat.set(goal.x,goal.y,goal.z)
    facing.set(Math.sin(goal.yaw)*Math.cos(goal.pitch),Math.sin(goal.pitch),Math.cos(goal.yaw)*Math.cos(goal.pitch))
    cam.position.copy(flat).addScaledVector(facing,goal.radius)
    cam.lookAt(flat)
    cam.fov=T.MathUtils.radToDeg(2*Math.atan(goal.span/(2*goal.radius)))
    cam.near=clamp(goal.radius*.012,.00072,.084)
    cam.far=s.downhill?356:185
    cam.setViewOffset(w,h,(.5-goal.centreX)*w,(.5-goal.centreY)*h,w,h)
    cam.updateMatrixWorld()
  }
  /** The share well is much squarer than either page layout. Keep the
   * current orbit, zoom and perspective. Remove only the caption shift and
   * leave room at the bottom where the site's card fades to its footer. */
  photo(s:Visit,w:number,h:number) {
    const eye=this.eye.clone()
    const aspect=eye.aspect
    const portrait=aspect<.9
    const tallParts=['layers','pack','inverter','cargo'].includes(s.id)
    const socket=s.id==='plug'&&!s.skin
    const scale=portrait
      ? Math.min(.75,aspect*(tallParts||socket?1.36:1.08))
      : clamp(.68*aspect,.96,1.17)
    // A narrow screen is aimed at the charging socket, far aft of the
    // midpoint between the nose and the charging post.
    const x=socket&&!s.view.manual?(portrait?.66:.546):.5
    const y=portrait&&s.id==='pack'&&!s.detail?.355:portrait&&s.id==='inverter'?.485:.434
    eye.fov=2*Math.atan(Math.tan(eye.fov*Math.PI/360)*scale)*180/Math.PI
    eye.setViewOffset(w,h,(.5-x)*w,(.5-y)*h,w,h)
    return eye
  }
  take(s:Visit,w:number,h:number,lift:number,clean:boolean,split=s.open) {
    if(!this.pose||s.view.manual) return
    s.view.manual=true
    const home=compose(s,w,h,lift,0,clean,split,this.inset)
    s.view.yaw=wrap(this.pose.yaw-home.yaw)
    s.view.pitch=this.pose.pitch-home.pitch
    s.view.zoom=clamp(this.pose.span/home.span,.275,2.65)
  }
}
