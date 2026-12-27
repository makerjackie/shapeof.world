import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'
import { lerp, smooth } from '../model'

// Millimetres in the socket's own frame. +Z is the room, +Y is up.
// The plug and trim clear one another before the trim rises out of the way.
export function terminalPose(t:number){
  const slide=smooth(t,.11,.64), open=smooth(t,.56,.91)
  const jack=59*slide+40*open
  const plug=jack+46*smooth(t,0,.18)-20*open
  const cover=jack+19*smooth(t,.16,.29)
  const lift=72*smooth(t,.30,.50)+58*open+78*smooth(t,.73,1)
  const fan=smooth(t,.17,.72)
  const jacket=-12+jack-42*fan
  return {jack,plug,cover,lift,open,fan,jacket}
}

export const facing=(k:string)=>k==='roomPort'?-1:1

function point(j:Journey,v:Frame){
  const [x,y,z]=j.layout.p[v.focus], k=facing(v.focus)*.001
  return (u:number,h:number,d:number):P=>[x+d*k,y+h*.001,z-u*k]
}

/** Anchors for leaders on moving parts. Only the living-room run has a TV attached. */
export function terminalPoints(j:Journey,v:Frame) {
  const at=point(j,v)
  const {jack,plug,cover,lift,jacket}=terminalPose(v.progress)
  return {
    face:at(-14,lift+3,cover+18),
    power:at(94,-11,21),
    conduit:at(-8,-68,-30),
    pairs:at(-4,4,(jacket+jack-8)*.5),
    board:at(-7.65,3,jack-.2),
    contact:at(-2.55,3.6,jack+8.5),
    plug:at(-5.6,1.1,plug+13),
    latch:at(-2.1,-6.4,plug+18.2),
  }
}

export function terminalLens(j:Journey,v:Frame):Lens|undefined {
  const {focus:k,progress:t}=v
  if(k!=='livingPort'&&k!=='roomPort'&&k!=='bedPort')return
  const tv=k==='livingPort', turn=smooth(t,.025,.52), close=smooth(t,.52,.985)
  const dir=facing(k), at=point(j,v)
  const x=(tv?43:0)*(1-turn), y=lerp(lerp(-16,1,turn),1.6,close)
  const z=lerp(lerp(5,tv?48:29,turn),tv?102:85,close)
  const width=lerp(lerp(tv?232:152,tv?285:212,turn),tv?114:87,close)
  const height=lerp(lerp(180,239,turn),tv?79:61,close)
  const pitch=lerp(tv?.19:-.155,.39,turn)+.16*close
  return {at:at(x,y,z),from:[dir*(lerp(1,.53,turn)-.09*close),pitch,dir*lerp(tv?.315:.19,1,turn)],
    width:width*.001,height:height*.001,fov:26-5*close}
}
