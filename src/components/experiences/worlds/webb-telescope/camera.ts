import type * as T from 'three'
import { DEG, ease, lerp } from './model'
import { splitDirection } from './fairing'

export type View = { close: number; release: number; time: number }

// An orbit measured in deployment distance. Reversing the mechanism retraces
// exactly the same camera path. Each end is a stationary composition.
type Shot = [yaw: number, altitude: number, roll: number, height: number, y: number, z: number, x: number, width: number]
function cross(a: Shot, b: Shot, t: number): Shot {
  return a.map((v,i) => lerp(v,b[i],t)) as Shot
}

export function frame(camera: T.PerspectiveCamera, state: View, w: number, h: number) {
  const { close, release, time } = state
  const aspect = w / h
  // Match the two arrangements of the shared controls.
  const phone = (w <= 720 && h >= 511) || aspect <= .9 ? 1 : 0
  const short = 1 - ease(420,835,h)
  const narrow = 1 - ease(1.02,1.52,aspect)
  const stowed: Shot = [splitDirection/DEG-3, -6, 17-14*phone, 14.57, 3.75, 0, .667 + .037*narrow, phone ? 12.32 : 18.64]
  const closed: Shot = [-49, 5, 20-12*phone, 22.64, 5.81, 0, .66, 8.71]
  const solar: Shot = [-64, -12, 14-8*phone, 14.95, 3.37, -1.16, .588, 9.24]
  const radio: Shot = phone ? [-58, -23, 4, 13.85, 3.36, -2.29, .5, 10.91]
    : h <= 510 || w < 1050 ? [-61, -24, 9, 14.55, 3.23, -1.92, .566, 10.74]
    : [-60, -25, 10, 9.48, .813, -1.91, .543, 9.4]
  const trays: Shot = [-51, 8, 5-5*phone, 16.63, 3.68, .13, .546, 20.36]
  const flap: Shot = [-45, 13, 1, 17.56, 3.89, -.41, .531, 20.12]
  const pull: Shot = [-18, 27, -6, 19.68, 2.18, .25, .609, 14.83]
  const gap: Shot = [-33, -13, -5, 16.88, 3.02, .56, .584, 16.5]
  const secondary: Shot = [-59, 11, 3, 19.4, 5.25, 1.08, .543, 20.47 + 1.28*phone]
  const radiator: Shot = [-102, 17, 5, 19.7, 3.86, .19, .562, 22.64 + 1.42*phone]
  const whole: Shot = [-28+6*phone, 23+2*phone, -8-12*phone, 16.62, 2.21, .82, .606, 14.45]

  let shot = cross(stowed, closed, ease(0,1,close))
  shot = cross(shot,solar,ease(.045,1,release))
  shot = cross(shot,radio,ease(.002,.082,time))
  shot = cross(shot,trays,ease(.101,.20,time))
  shot = cross(shot,flap,ease(.233,.396,time))
  shot = cross(shot,pull,ease(.395,.597,time))
  shot = cross(shot,gap,ease(.587,.717,time))
  shot = cross(shot,secondary,ease(.751,.824,time))
  shot = cross(shot,radiator,ease(.813,.872,time))
  shot = cross(shot,whole,ease(.872,.969,time))
  const [az, alt, roll, height, y, z, x, width] = shot
  const fov = 29 - 6*phone
  const inFlight = ease(.02,1,release)
  const squat = 1 - ease(620,817,h)
  const swing = ease(.886,.923,time)*(1-ease(.935,.968,time))
  const tall = lerp(31.84+4.18*squat, height*(1.52+.21*squat), inFlight)
  // The top bar and transport have fixed touch targets in short portrait views.
  const clearance = 1 + Math.max(0,580-h)/300
  const size = phone ? Math.max(tall,width*1.043/aspect)*(1+.077*swing)*clearance
    : Math.max(height,width*1.19/aspect) * (1+.093*short)
  const distance = size / (2*Math.tan(fov * DEG / 2))
  const R = distance*Math.cos(alt*DEG)
  camera.position.set(R*Math.sin(az*DEG), y+distance*Math.sin(alt*DEG), z+R*Math.cos(az*DEG))
  camera.lookAt(0,y,z)
  camera.rotateZ(roll*DEG)
  camera.fov = fov
  const back = ease(.73,.839,time)*(1-ease(.882,.928,time))
  const array = ease(.015,.083,time)*(1-ease(.101,.153,time))
  const horizontal = phone ? .5+.034*back+.045*array : lerp(x,.5,narrow*.45*inFlight)
  const vertical = phone ? lerp(.661-.058*ease(0,1,close)+squat*.022,.511-.02*squat,inFlight)
    : .468 - .014*short
  camera.setViewOffset(w,h,(.5-horizontal)*w,(.5-vertical)*h,w,h)
  camera.updateMatrixWorld()
}
